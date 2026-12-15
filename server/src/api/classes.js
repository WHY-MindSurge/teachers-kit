'use strict';
const { all, get, run, id, now } = require('../db');

function randCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function withCounts(cls) {
  const stu = get('SELECT COUNT(*) AS n FROM students WHERE class_id = ?', cls.id).n;
  const bound = get('SELECT COUNT(*) AS n FROM students WHERE class_id = ? AND parent_bound = 1', cls.id).n;
  const works = get('SELECT COUNT(*) AS n FROM works WHERE class_id = ?', cls.id).n;
  const teachers = get('SELECT COUNT(*) AS n FROM class_teachers WHERE class_id = ?', cls.id).n;
  return { ...cls, studentCount: stu, parentBound: bound, workCount: works, teacherCount: teachers + 1 };
}

function ensureCodes(cls) {
  let code = cls.invite_code, pcode = cls.invite_parent_code;
  if (!code) { code = randCode(); run('UPDATE classes SET invite_code = ? WHERE id = ?', code, cls.id); }
  if (!pcode) { pcode = randCode(); run('UPDATE classes SET invite_parent_code = ? WHERE id = ?', pcode, cls.id); }
  return { code, parentCode: pcode };
}

module.exports = (route) => {
  route('GET', '/api/classes', ({ user, query }) => {
    const kw = (query.get('keyword') || '').trim();
    const own = kw
      ? all('SELECT * FROM classes WHERE owner_id = ? AND name LIKE ? ORDER BY sort, created_at DESC', user.id, `%${kw}%`)
      : all('SELECT * FROM classes WHERE owner_id = ? ORDER BY sort, created_at DESC', user.id);
    // 被邀请加入的班级
    const joined = all(`SELECT c.* FROM classes c JOIN class_teachers t ON t.class_id = c.id
      WHERE t.user_id = ? AND c.owner_id <> ? ORDER BY c.sort, c.created_at DESC`, user.id, user.id);
    return [...own.map(c => ({ ...withCounts(c), mine: true })),
      ...joined.map(c => ({ ...withCounts(c), mine: false }))];
  });

  route('POST', '/api/classes', ({ user, body }) => {
    const name = String(body.name || '').trim();
    if (!name) throw new Error('班级名称不能为空');
    if (name.length > 20) throw new Error('班级名称不能超过 20 个字');
    const cid = id();
    run('INSERT INTO classes (id, owner_id, name, grade, subject, created_at, invite_code, invite_parent_code) VALUES (?,?,?,?,?,?,?,?)',
      cid, user.id, name, body.grade || '', body.subject || '', now(), randCode(), randCode());
    return withCounts(get('SELECT * FROM classes WHERE id = ?', cid));
  });

  route('PUT', '/api/classes/:id', ({ user, params, body }) => {
    const cls = get('SELECT * FROM classes WHERE id = ? AND owner_id = ?', params.id, user.id);
    if (!cls) throw new Error('班级不存在');
    const name = String(body.name ?? cls.name).trim();
    if (!name) throw new Error('班级名称不能为空');
    run('UPDATE classes SET name = ?, grade = ?, subject = ? WHERE id = ?',
      name, body.grade ?? cls.grade, body.subject ?? cls.subject, cls.id);
    return withCounts(get('SELECT * FROM classes WHERE id = ?', cls.id));
  });

  route('DELETE', '/api/classes/:id', ({ user, params }) => {
    const cls = get('SELECT * FROM classes WHERE id = ? AND owner_id = ?', params.id, user.id);
    if (!cls) throw new Error('班级不存在');
    run('DELETE FROM students WHERE class_id = ?', cls.id);
    run('DELETE FROM student_groups WHERE class_id = ?', cls.id);
    run('DELETE FROM works WHERE class_id = ?', cls.id);
    run('DELETE FROM behavior_records WHERE class_id = ?', cls.id);
    run('DELETE FROM integral_records WHERE class_id = ?', cls.id);
    run('DELETE FROM classes WHERE id = ?', cls.id);
    return true;
  });

  route('GET', '/api/classes/:id', ({ user, params }) => {
    const cls = get('SELECT * FROM classes WHERE id = ? AND owner_id = ?', params.id, user.id);
    if (!cls) throw new Error('班级不存在');
    const groups = all('SELECT * FROM student_groups WHERE class_id = ? ORDER BY sort, name', cls.id);
    return { ...withCounts(cls), groups, invite: ensureCodes(cls) };
  });

  // 邀请码（老师 / 家长）
  route('GET', '/api/classes/:id/invite', ({ user, params, query }) => {
    const cls = get('SELECT * FROM classes WHERE id = ? AND owner_id = ?', params.id, user.id);
    if (!cls) throw new Error('班级不存在');
    return ensureCodes(cls);
  });

  route('POST', '/api/classes/:id/invite/reset', ({ user, params, query }) => {
    const cls = get('SELECT * FROM classes WHERE id = ? AND owner_id = ?', params.id, user.id);
    if (!cls) throw new Error('班级不存在');
    const type = query.get('type') === 'parent' ? 'parent' : 'teacher';
    const key = type === 'parent' ? 'invite_parent_code' : 'invite_code';
    const code = randCode();
    run(`UPDATE classes SET ${key} = ? WHERE id = ?`, code, cls.id);
    return ensureCodes(get('SELECT * FROM classes WHERE id = ?', cls.id));
  });

  // 用邀请码加入班级（老师）
  route('POST', '/api/classes/join', ({ user, body }) => {
    const code = String(body.code || '').trim().toUpperCase();
    if (!code) throw new Error('请输入邀请码');
    const cls = get('SELECT * FROM classes WHERE invite_code = ?', code);
    if (!cls) throw new Error('邀请码无效');
    if (cls.owner_id === user.id) throw new Error('这是你创建的班级');
    const exists = get('SELECT id FROM class_teachers WHERE class_id = ? AND user_id = ?', cls.id, user.id);
    if (!exists) run('INSERT INTO class_teachers (id, class_id, user_id, created_at) VALUES (?,?,?,?)', id(), cls.id, user.id, now());
    return { ...withCounts(cls), mine: false };
  });

  // 学生分组
  route('GET', '/api/classes/:id/groups', ({ user, params }) => {
    return all('SELECT * FROM student_groups WHERE class_id = ? ORDER BY sort, name', params.id);
  });

  route('POST', '/api/classes/:id/groups', ({ user, params, body }) => {
    const name = String(body.name || '').trim();
    if (!name) throw new Error('分组名称不能为空');
    const gid = id();
    run('INSERT INTO student_groups (id, class_id, name, sort, created_at) VALUES (?,?,?,?,?)',
      gid, params.id, name, Number(body.sort || 0), now());
    return get('SELECT * FROM student_groups WHERE id = ?', gid);
  });

  route('PUT', '/api/groups/:id', ({ body, params }) => {
    run('UPDATE student_groups SET name = ?, sort = ? WHERE id = ?',
      body.name, Number(body.sort || 0), params.id);
    return get('SELECT * FROM student_groups WHERE id = ?', params.id);
  });

  route('DELETE', '/api/groups/:id', ({ params }) => {
    run('UPDATE students SET group_id = NULL WHERE group_id = ?', params.id);
    run('DELETE FROM student_groups WHERE id = ?', params.id);
    return true;
  });
};
