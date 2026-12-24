'use strict';
const { all, get, run, id, now, tx } = require('../db');
const { classAccess, accessibleClassIds } = require('../access');

module.exports = (route) => {
  route('GET', '/api/integral/records', ({ user, query }) => {
    const cond = [], args = [];
    if (query.get('classId')) {
      classAccess(user, query.get('classId'));
      cond.push('r.class_id = ?'); args.push(query.get('classId'));
    } else {
      const ids = accessibleClassIds(user);
      if (!ids.length) return [];
      cond.push(`r.class_id IN (${ids.map(() => '?').join(',')})`); args.push(...ids);
    }
    if (query.get('studentId')) {
      const stu = get('SELECT class_id FROM students WHERE id = ?', query.get('studentId'));
      if (!stu) throw new Error('学生不存在');
      classAccess(user, stu.class_id);
      cond.push('r.student_id = ?'); args.push(query.get('studentId'));
    }
    if (query.get('source')) { cond.push('r.source = ?'); args.push(query.get('source')); }
    return all(`SELECT r.*, s.name AS student_name, s.code AS student_code
      FROM integral_records r LEFT JOIN students s ON s.id = r.student_id
      WHERE ${cond.join(' AND ')} ORDER BY r.created_at DESC LIMIT 500`, ...args);
  });

  route('GET', '/api/integral/summary', ({ user, query }) => {
    const classId = query.get('classId');
    classAccess(user, classId);
    return all(`SELECT s.id AS student_id, s.name, s.code, s.group_id,
        COALESCE((SELECT SUM(delta) FROM integral_records r WHERE r.student_id = s.id), 0) AS total,
        COALESCE((SELECT SUM(delta) FROM integral_records r WHERE r.student_id = s.id AND r.source = 'behavior'), 0) AS behavior_total,
        COALESCE((SELECT SUM(delta) FROM integral_records r WHERE r.student_id = s.id AND r.source = 'work'), 0) AS work_total,
        COALESCE((SELECT SUM(delta) FROM integral_records r WHERE r.student_id = s.id AND r.source = 'manual'), 0) AS manual_total
      FROM students s WHERE s.class_id = ? ORDER BY total DESC`, classId);
  });

  // 手动加减分
  route('POST', '/api/integral/adjust', ({ user, body }) => {
    const classId = String(body.classId || '');
    classAccess(user, classId);
    const delta = Number(body.delta);
    if (!delta) throw new Error('分值不能为 0');
    const ids = Array.isArray(body.studentIds) ? body.studentIds : [];
    if (!ids.length) throw new Error('请选择学生');
    const reason = String(body.reason || '手动调整');
    let applied = 0;
    tx(() => {
      for (const sid of ids) {
        if (!get('SELECT id FROM students WHERE id = ? AND class_id = ?', sid, classId)) continue;
        run(`INSERT INTO integral_records (id, owner_id, class_id, student_id, delta, reason, source, created_at)
             VALUES (?,?,?,?,?,?,?,?)`, id(), user.id, classId, sid, delta, reason, 'manual', now());
        applied++;
      }
    });
    return { applied };
  });

  route('DELETE', '/api/integral/records/:id', ({ user, params }) => {
    const rec = get('SELECT * FROM integral_records WHERE id = ?', params.id);
    if (!rec) throw new Error('记录不存在');
    classAccess(user, rec.class_id);
    run('DELETE FROM integral_records WHERE id = ?', rec.id);
    return true;
  });

  // 清零（scope=all 清空全部积分与行为流水；否则保留作业分）
  route('POST', '/api/integral/clear', ({ user, body }) => {
    const classId = String(body.classId || '');
    classAccess(user, classId);
    const scope = body.scope || 'all';
    if (scope === 'all') {
      run('DELETE FROM behavior_records WHERE class_id = ?', classId);
      run('DELETE FROM integral_records WHERE class_id = ?', classId);
    } else {
      run(`DELETE FROM integral_records WHERE class_id = ? AND source <> 'work'`, classId);
      run('DELETE FROM behavior_records WHERE class_id = ?', classId);
    }
    return true;
  });
};
