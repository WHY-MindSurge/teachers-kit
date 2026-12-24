'use strict';
const { all, get, run, id, now, tx } = require('../db');
const { classAccess } = require('../access');
const pinyin = require('../pinyin');

function toPy(name) {
  const full = pinyin(name);
  return { py: full.replace(/[^a-zA-Z]/g, '').slice(0, 8).toUpperCase(), pyFull: full };
}

function listStudents(classId, keyword, groupId) {
  const cond = ['class_id = ?'];
  const args = [classId];
  if (keyword) { cond.push('(name LIKE ? OR code LIKE ? OR py LIKE ?)'); args.push(`%${keyword}%`, `%${keyword}%`, `%${keyword.toUpperCase()}%`); }
  if (groupId) { cond.push('group_id = ?'); args.push(groupId); }
  return all(`SELECT * FROM students WHERE ${cond.join(' AND ')} ORDER BY sort, code, created_at`, ...args);
}

function studentAccess(user, studentId) {
  const stu = get('SELECT * FROM students WHERE id = ?', studentId);
  if (!stu) throw new Error('学生不存在');
  const a = classAccess(user, stu.class_id);
  return { stu, ...a };
}

module.exports = (route) => {
  route('GET', '/api/students', ({ user, query }) => {
    const classId = query.get('classId');
    if (!classId) throw new Error('请先选择班级');
    const { cls } = classAccess(user, classId);
    const kw = (query.get('keyword') || '').trim();
    const groupId = query.get('groupId') || '';
    const rows = listStudents(classId, kw, groupId);
    return { list: rows, total: rows.length, className: cls.name };
  });

  route('POST', '/api/students', ({ user, body }) => {
    const classId = String(body.classId || '');
    classAccess(user, classId);
    const name = String(body.name || '').trim();
    const code = String(body.code || '').trim();
    if (!name) throw new Error('学生姓名不能为空');
    if (!code) throw new Error('学生学号不能为空');
    if (get('SELECT id FROM students WHERE class_id = ? AND code = ?', classId, code)) throw new Error('该学号已存在');
    const sid = id();
    const p = toPy(name);
    run('INSERT INTO students (id, class_id, name, code, py, group_id, created_at) VALUES (?,?,?,?,?,?,?)',
      sid, classId, name, code, p.py, body.groupId || null, now());
    return get('SELECT * FROM students WHERE id = ?', sid);
  });

  route('POST', '/api/students/batch', ({ user, body }) => {
    const classId = String(body.classId || '');
    classAccess(user, classId);
    const items = Array.isArray(body.students) ? body.students : [];
    if (!items.length) throw new Error('导入的学生名单不能为空');
    let added = 0, skipped = 0;
    tx(() => {
      let auto = 1;
      for (const it of items) {
        const name = String(it.name || '').trim();
        let code = String(it.code || '').trim();
        if (!name) { skipped++; continue; }
        if (!code) {
          while (get('SELECT id FROM students WHERE class_id = ? AND code = ?', classId, String(auto).padStart(2, '0'))) auto++;
          code = String(auto).padStart(2, '0');
        }
        if (get('SELECT id FROM students WHERE class_id = ? AND code = ?', classId, code)) { skipped++; continue; }
        const p = toPy(name);
        run('INSERT INTO students (id, class_id, name, code, py, created_at) VALUES (?,?,?,?,?,?)',
          id(), classId, name, code, p.py, now());
        added++;
      }
    });
    return { added, skipped, inserted: added };
  });

  route('PUT', '/api/students/:id', ({ user, body, params }) => {
    const { stu } = studentAccess(user, params.id);
    const name = String(body.name ?? stu.name).trim();
    if (!name) throw new Error('学生姓名不能为空');
    const code = String(body.code ?? stu.code ?? '').trim();
    if (code && code !== stu.code && get('SELECT id FROM students WHERE class_id = ? AND code = ? AND id <> ?', stu.class_id, code, stu.id)) {
      throw new Error('该学号已存在');
    }
    const p = toPy(name);
    run('UPDATE students SET name = ?, code = ?, py = ?, group_id = ? WHERE id = ?',
      name, code, p.py, body.groupId !== undefined ? body.groupId : stu.group_id, stu.id);
    return get('SELECT * FROM students WHERE id = ?', stu.id);
  });

  route('DELETE', '/api/students/:id', ({ user, params }) => {
    const { stu } = studentAccess(user, params.id);
    tx(() => {
      run('DELETE FROM parent_students WHERE student_id = ?', stu.id);
      run('DELETE FROM work_checks WHERE student_id = ?', stu.id);
      run('DELETE FROM behavior_records WHERE student_id = ?', stu.id);
      run('DELETE FROM integral_records WHERE student_id = ?', stu.id);
      run('DELETE FROM parent_messages WHERE student_id = ?', stu.id);
      run('DELETE FROM students WHERE id = ?', stu.id);
    });
    return true;
  });

  route('POST', '/api/students/delete-batch', ({ user, body }) => {
    const ids = Array.isArray(body.ids) ? body.ids : [];
    if (!ids.length) throw new Error('请勾选学生后再删除');
    let deleted = 0;
    tx(() => {
      for (const sid of ids) {
        const stu = get('SELECT * FROM students WHERE id = ?', sid);
        if (!stu) continue;
        try { classAccess(user, stu.class_id); } catch (e) { continue; }
        run('DELETE FROM parent_students WHERE student_id = ?', stu.id);
        run('DELETE FROM work_checks WHERE student_id = ?', stu.id);
        run('DELETE FROM behavior_records WHERE student_id = ?', stu.id);
        run('DELETE FROM integral_records WHERE student_id = ?', stu.id);
        run('DELETE FROM parent_messages WHERE student_id = ?', stu.id);
        run('DELETE FROM students WHERE id = ?', stu.id);
        deleted++;
      }
    });
    return { deleted };
  });

  route('POST', '/api/students/assign-group', ({ user, body }) => {
    const ids = Array.isArray(body.ids) ? body.ids : [];
    if (!ids.length) throw new Error('请勾选学生');
    let updated = 0;
    tx(() => {
      for (const sid of ids) {
        const stu = get('SELECT * FROM students WHERE id = ?', sid);
        if (!stu) continue;
        try { classAccess(user, stu.class_id); } catch (e) { continue; }
        run('UPDATE students SET group_id = ? WHERE id = ?', body.groupId || null, stu.id);
        updated++;
      }
    });
    return { updated };
  });

  // 学生积分汇总（行为积分 + 作业分）
  route('GET', '/api/students/:id/integral', ({ user, params }) => {
    const { stu } = studentAccess(user, params.id);
    const recs = all(`SELECT * FROM integral_records WHERE student_id = ? ORDER BY created_at DESC LIMIT 200`, params.id);
    return { student: stu, list: recs, total: recs.reduce((s, r) => s + r.delta, 0) };
  });
};
