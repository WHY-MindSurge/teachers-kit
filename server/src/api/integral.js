'use strict';
const { all, get, run, id, now, tx } = require('../db');

module.exports = (route) => {
  route('GET', '/api/integral/records', ({ user, query }) => {
    const cond = ['r.owner_id = ?'];
    const args = [user.id];
    if (query.get('classId')) { cond.push('r.class_id = ?'); args.push(query.get('classId')); }
    if (query.get('studentId')) { cond.push('r.student_id = ?'); args.push(query.get('studentId')); }
    if (query.get('source')) { cond.push('r.source = ?'); args.push(query.get('source')); }
    const rows = all(`SELECT r.*, s.name AS student_name, s.code AS student_code
      FROM integral_records r LEFT JOIN students s ON s.id = r.student_id
      WHERE ${cond.join(' AND ')} ORDER BY r.created_at DESC LIMIT 500`, ...args);
    return rows;
  });

  route('GET', '/api/integral/summary', ({ user, query }) => {
    const classId = query.get('classId');
    if (!classId) throw new Error('请先选择班级');
    const rows = all(`SELECT s.id AS student_id, s.name, s.code, s.group_id,
        COALESCE((SELECT SUM(delta) FROM integral_records r WHERE r.student_id = s.id), 0) AS total,
        COALESCE((SELECT SUM(delta) FROM integral_records r WHERE r.student_id = s.id AND r.source = 'behavior'), 0) AS behavior_total,
        COALESCE((SELECT SUM(delta) FROM integral_records r WHERE r.student_id = s.id AND r.source = 'work'), 0) AS work_total,
        COALESCE((SELECT SUM(delta) FROM integral_records r WHERE r.student_id = s.id AND r.source = 'manual'), 0) AS manual_total
      FROM students s WHERE s.class_id = ? ORDER BY total DESC`, classId);
    return rows;
  });

  // 手动加减分
  route('POST', '/api/integral/adjust', ({ user, body }) => {
    const classId = String(body.classId || '');
    const delta = Number(body.delta);
    if (!delta) throw new Error('分值不能为 0');
    const ids = Array.isArray(body.studentIds) ? body.studentIds : [];
    if (!ids.length) throw new Error('请选择学生');
    const reason = String(body.reason || '手动调整');
    tx(() => {
      for (const sid of ids) {
        if (!get('SELECT id FROM students WHERE id = ? AND class_id = ?', sid, classId)) continue;
        run(`INSERT INTO integral_records (id, owner_id, class_id, student_id, delta, reason, source, created_at)
             VALUES (?,?,?,?,?,?,?,?)`, id(), user.id, classId, sid, delta, reason, 'manual', now());
      }
    });
    return { applied: ids.length };
  });

  route('DELETE', '/api/integral/records/:id', ({ user, params }) => {
    run('DELETE FROM integral_records WHERE id = ? AND owner_id = ?', params.id, user.id);
    return true;
  });

  // 清零（仅清空手动/行为流水，作业分保留）
  route('POST', '/api/integral/clear', ({ user, body }) => {
    const classId = String(body.classId || '');
    if (!classId) throw new Error('请先选择班级');
    const scope = body.scope || 'all';
    if (scope === 'all') {
      run('DELETE FROM behavior_records WHERE class_id = ? AND owner_id = ?', classId, user.id);
      run('DELETE FROM integral_records WHERE class_id = ? AND owner_id = ?', classId, user.id);
    } else {
      run(`DELETE FROM integral_records WHERE class_id = ? AND owner_id = ? AND source <> 'work'`, classId, user.id);
      run('DELETE FROM behavior_records WHERE class_id = ? AND owner_id = ?', classId, user.id);
    }
    return true;
  });
};
