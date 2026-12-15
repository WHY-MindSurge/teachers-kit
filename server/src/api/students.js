'use strict';
const { all, get, run, id, now, tx } = require('../db');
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

module.exports = (route) => {
  route('GET', '/api/students', ({ user, query }) => {
    const classId = query.get('classId');
    if (!classId) throw new Error('请先选择班级');
    const cls = get('SELECT * FROM classes WHERE id = ? AND owner_id = ?', classId, user.id);
    if (!cls) throw new Error('班级不存在');
    const kw = (query.get('keyword') || '').trim();
    const groupId = query.get('groupId') || '';
    const rows = listStudents(classId, kw, groupId);
    return { list: rows, total: rows.length, className: cls.name };
  });

  route('POST', '/api/students', ({ user, body }) => {
    const classId = String(body.classId || '');
    const cls = get('SELECT * FROM classes WHERE id = ? AND owner_id = ?', classId, user.id);
    if (!cls) throw new Error('班级不存在');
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
    const cls = get('SELECT * FROM classes WHERE id = ? AND owner_id = ?', classId, user.id);
    if (!cls) throw new Error('班级不存在');
    const items = Array.isArray(body.students) ? body.students : [];
    if (!items.length) throw new Error('导入的学生名单不能为空');
    let added = 0, skipped = 0;
    tx(() => {
      for (const it of items) {
        const name = String(it.name || '').trim();
        const code = String(it.code || '').trim();
        if (!name || !code) { skipped++; continue; }
        if (get('SELECT id FROM students WHERE class_id = ? AND code = ?', classId, code)) { skipped++; continue; }
        const p = toPy(name);
        run('INSERT INTO students (id, class_id, name, code, py, created_at) VALUES (?,?,?,?,?,?)',
          id(), classId, name, code, p.py, now());
        added++;
      }
    });
    return { added, skipped };
  });

  route('PUT', '/api/students/:id', ({ body, params }) => {
    const stu = get('SELECT * FROM students WHERE id = ?', params.id);
    if (!stu) throw new Error('学生不存在');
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

  route('DELETE', '/api/students/:id', ({ params }) => {
    run('DELETE FROM students WHERE id = ?', params.id);
    return true;
  });

  route('POST', '/api/students/delete-batch', ({ body }) => {
    const ids = Array.isArray(body.ids) ? body.ids : [];
    if (!ids.length) throw new Error('请勾选学生后再删除');
    tx(() => { for (const s of ids) run('DELETE FROM students WHERE id = ?', s); });
    return { deleted: ids.length };
  });

  route('POST', '/api/students/assign-group', ({ body }) => {
    const ids = Array.isArray(body.ids) ? body.ids : [];
    if (!ids.length) throw new Error('请勾选学生');
    tx(() => { for (const s of ids) run('UPDATE students SET group_id = ? WHERE id = ?', body.groupId || null, s); });
    return { updated: ids.length };
  });

  // 学生积分汇总（行为积分 + 作业分）
  route('GET', '/api/students/:id/integral', ({ params }) => {
    const stu = get('SELECT * FROM students WHERE id = ?', params.id);
    if (!stu) throw new Error('学生不存在');
    const recs = all(`SELECT * FROM integral_records WHERE student_id = ? ORDER BY created_at DESC LIMIT 200`, params.id);
    return { student: stu, list: recs, total: recs.reduce((s, r) => s + r.delta, 0) };
  });
};
