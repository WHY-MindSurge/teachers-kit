'use strict';
const { all, get, run, id, now, tx } = require('../db');
const { isAdmin, isTeacherLike, classAccess, canAdminClass } = require('../access');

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
  const owner = get('SELECT name, account FROM users WHERE id = ?', cls.owner_id);
  return {
    ...cls, ownerName: owner?.name || '', ownerAccount: owner?.account || '',
    studentCount: stu, parentBound: bound, workCount: works, teacherCount: teachers + 1
  };
}

function ensureCodes(cls) {
  let code = cls.invite_code, pcode = cls.invite_parent_code;
  if (!code) { code = randCode(); run('UPDATE classes SET invite_code = ? WHERE id = ?', code, cls.id); }
  if (!pcode) { pcode = randCode(); run('UPDATE classes SET invite_parent_code = ? WHERE id = ?', pcode, cls.id); }
  return { code, parentCode: pcode };
}

function classTeachers(classId) {
  const owner = get(`SELECT u.id, u.name, u.account, u.role, u.phone, 'owner' AS member_role
    FROM classes c JOIN users u ON u.id = c.owner_id WHERE c.id = ?`, classId);
  const joined = all(`SELECT u.id, u.name, u.account, u.role, u.phone, 'teacher' AS member_role
    FROM class_teachers t JOIN users u ON u.id = t.user_id WHERE t.class_id = ? ORDER BY t.created_at`, classId);
  return [owner, ...joined].filter(Boolean);
}

module.exports = (route) => {
  route('GET', '/api/classes', ({ user, query }) => {
    const kw = (query.get('keyword') || '').trim();
    const cond = [];
    const args = [];
    if (kw) { cond.push('c.name LIKE ?'); args.push(`%${kw}%`); }
    let rows;
    if (isAdmin(user)) {
      rows = all(`SELECT c.* FROM classes c ${cond.length ? 'WHERE ' + cond.join(' AND ') : ''} ORDER BY c.sort, c.created_at DESC`, ...args);
      return rows.map(c => ({ ...withCounts(c), mine: c.owner_id === user.id, admin: true }));
    }
    const own = all(`SELECT c.* FROM classes c WHERE c.owner_id = ? ${kw ? 'AND c.name LIKE ?' : ''} ORDER BY c.sort, c.created_at DESC`,
      ...(kw ? [user.id, `%${kw}%`] : [user.id]));
    const joined = all(`SELECT c.* FROM classes c JOIN class_teachers t ON t.class_id = c.id
      WHERE t.user_id = ? AND c.owner_id <> ? ${kw ? 'AND c.name LIKE ?' : ''} ORDER BY c.sort, c.created_at DESC`,
      ...(kw ? [user.id, user.id, `%${kw}%`] : [user.id, user.id]));
    return [...own.map(c => ({ ...withCounts(c), mine: true })),
      ...joined.map(c => ({ ...withCounts(c), mine: false }))];
  });

  route('POST', '/api/classes', ({ user, body }) => {
    if (!isTeacherLike(user)) throw new Error('家长账号不能创建班级');
    const name = String(body.name || '').trim();
    if (!name) throw new Error('班级名称不能为空');
    if (name.length > 20) throw new Error('班级名称不能超过 20 个字');
    const cid = id();
    run('INSERT INTO classes (id, owner_id, name, grade, subject, created_at, invite_code, invite_parent_code) VALUES (?,?,?,?,?,?,?,?)',
      cid, user.id, name, body.grade || '', body.subject || '', now(), randCode(), randCode());
    return { ...withCounts(get('SELECT * FROM classes WHERE id = ?', cid)), mine: true };
  });

  route('PUT', '/api/classes/:id', ({ user, params, body }) => {
    const { cls } = classAccess(user, params.id);
    if (!canAdminClass(user, cls)) throw new Error('只有班级创建者或管理员可以修改班级信息');
    const name = String(body.name ?? cls.name).trim();
    if (!name) throw new Error('班级名称不能为空');
    run('UPDATE classes SET name = ?, grade = ?, subject = ? WHERE id = ?',
      name, body.grade ?? cls.grade, body.subject ?? cls.subject, cls.id);
    return { ...withCounts(get('SELECT * FROM classes WHERE id = ?', cls.id)), mine: cls.owner_id === user.id };
  });

  route('DELETE', '/api/classes/:id', ({ user, params }) => {
    const { cls } = classAccess(user, params.id);
    if (!canAdminClass(user, cls)) throw new Error('只有班级创建者或管理员可以删除班级');
    tx(() => {
      run('DELETE FROM students WHERE class_id = ?', cls.id);
      run('DELETE FROM student_groups WHERE class_id = ?', cls.id);
      run('DELETE FROM works WHERE class_id = ?', cls.id);
      run('DELETE FROM work_checks WHERE work_id NOT IN (SELECT id FROM works)');
      run('DELETE FROM behavior_records WHERE class_id = ?', cls.id);
      run('DELETE FROM integral_records WHERE class_id = ?', cls.id);
      run('DELETE FROM class_teachers WHERE class_id = ?', cls.id);
      run('DELETE FROM seats WHERE class_id = ?', cls.id);
      run('DELETE FROM schedules WHERE class_id = ?', cls.id);
      run('DELETE FROM parent_messages WHERE class_id = ?', cls.id);
      run('DELETE FROM classes WHERE id = ?', cls.id);
    });
    return true;
  });

  route('GET', '/api/classes/:id', ({ user, params }) => {
    const { cls, mine, admin } = classAccess(user, params.id);
    const groups = all('SELECT * FROM student_groups WHERE class_id = ? ORDER BY sort, name', cls.id);
    const out = {
      ...withCounts(cls), groups, mine: cls.owner_id === user.id, admin,
      teachers: classTeachers(cls.id)
    };
    if (canAdminClass(user, cls)) out.invite = ensureCodes(cls);
    return out;
  });

  // 邀请码（老师 / 家长）：创建者或管理员可见
  route('GET', '/api/classes/:id/invite', ({ user, params }) => {
    const { cls } = classAccess(user, params.id);
    if (!canAdminClass(user, cls)) throw new Error('只有班级创建者或管理员可以查看邀请码');
    return ensureCodes(cls);
  });

  route('POST', '/api/classes/:id/invite/reset', ({ user, params, query }) => {
    const { cls } = classAccess(user, params.id);
    if (!canAdminClass(user, cls)) throw new Error('只有班级创建者或管理员可以重置邀请码');
    const type = query.get('type') === 'parent' ? 'parent' : 'teacher';
    const key = type === 'parent' ? 'invite_parent_code' : 'invite_code';
    const code = randCode();
    run(`UPDATE classes SET ${key} = ? WHERE id = ?`, code, cls.id);
    return ensureCodes(get('SELECT * FROM classes WHERE id = ?', cls.id));
  });

  // 用邀请码加入班级（老师）
  route('POST', '/api/classes/join', ({ user, body }) => {
    if (!isTeacherLike(user)) throw new Error('家长账号不能加入教师班级');
    const code = String(body.code || '').trim().toUpperCase();
    if (!code) throw new Error('请输入邀请码');
    const cls = get('SELECT * FROM classes WHERE invite_code = ?', code);
    if (!cls) throw new Error('邀请码无效');
    if (cls.owner_id === user.id) throw new Error('这是你创建的班级');
    const exists = get('SELECT id FROM class_teachers WHERE class_id = ? AND user_id = ?', cls.id, user.id);
    if (!exists) run('INSERT INTO class_teachers (id, class_id, user_id, created_at) VALUES (?,?,?,?)', id(), cls.id, user.id, now());
    return { ...withCounts(cls), mine: false };
  });

  // 创建者 / 管理员移除协作老师
  route('DELETE', '/api/classes/:id/members/:uid', ({ user, params }) => {
    const { cls } = classAccess(user, params.id);
    if (!canAdminClass(user, cls)) throw new Error('只有班级创建者或管理员可以移除协作老师');
    if (params.uid === cls.owner_id) throw new Error('不能移除班级创建者');
    run('DELETE FROM class_teachers WHERE class_id = ? AND user_id = ?', cls.id, params.uid);
    return true;
  });

  // 协作老师主动退出
  route('POST', '/api/classes/:id/leave', ({ user, params }) => {
    const { cls, mine } = classAccess(user, params.id);
    if (mine) throw new Error('创建者不能退出自己的班级');
    run('DELETE FROM class_teachers WHERE class_id = ? AND user_id = ?', cls.id, user.id);
    return true;
  });

  // 学生分组
  route('GET', '/api/classes/:id/groups', ({ user, params }) => {
    classAccess(user, params.id);
    return all('SELECT * FROM student_groups WHERE class_id = ? ORDER BY sort, name', params.id);
  });

  route('POST', '/api/classes/:id/groups', ({ user, params, body }) => {
    classAccess(user, params.id);
    const name = String(body.name || '').trim();
    if (!name) throw new Error('分组名称不能为空');
    const gid = id();
    run('INSERT INTO student_groups (id, class_id, name, sort, created_at) VALUES (?,?,?,?,?)',
      gid, params.id, name, Number(body.sort || 0), now());
    return get('SELECT * FROM student_groups WHERE id = ?', gid);
  });

  route('PUT', '/api/groups/:id', ({ user, body, params }) => {
    const g = get('SELECT * FROM student_groups WHERE id = ?', params.id);
    if (!g) throw new Error('分组不存在');
    classAccess(user, g.class_id);
    run('UPDATE student_groups SET name = ?, sort = ? WHERE id = ?',
      String(body.name ?? g.name).trim(), Number(body.sort ?? g.sort ?? 0), g.id);
    return get('SELECT * FROM student_groups WHERE id = ?', g.id);
  });

  route('DELETE', '/api/groups/:id', ({ user, params }) => {
    const g = get('SELECT * FROM student_groups WHERE id = ?', params.id);
    if (!g) throw new Error('分组不存在');
    classAccess(user, g.class_id);
    run('UPDATE students SET group_id = NULL WHERE group_id = ?', params.id);
    run('DELETE FROM student_groups WHERE id = ?', params.id);
    return true;
  });
};
