'use strict';
/** 家长端：绑定孩子 + 只读查看自己孩子的加减分与作业情况 */
const { all, get, run, id, now } = require('../db');

function clsByParentCode(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) throw new Error('请输入家长邀请码');
  const cls = get('SELECT * FROM classes WHERE invite_parent_code = ?', c);
  if (!cls) throw new Error('邀请码无效，请让老师重新提供');
  return cls;
}

function binding(userId, studentId) {
  return get('SELECT * FROM parent_students WHERE user_id = ? AND student_id = ?', userId, studentId);
}

function needStudent(userId, studentId) {
  if (!binding(userId, studentId)) throw new Error('还没有绑定这个孩子');
  const stu = get('SELECT * FROM students WHERE id = ?', studentId);
  if (!stu) throw new Error('学生不存在');
  return stu;
}

function classRank(cls, studentId) {
  const rows = all(`SELECT student_id, SUM(delta) AS total FROM integral_records
    WHERE class_id = ? GROUP BY student_id ORDER BY total DESC`, cls.id);
  const total = get('SELECT COUNT(*) AS n FROM students WHERE class_id = ?', cls.id).n;
  const idx = rows.findIndex(r => r.student_id === studentId);
  const mine = rows[idx];
  return { rank: idx >= 0 ? idx + 1 : total, classmates: total, total: mine ? mine.total : 0 };
}

module.exports = (route) => {
  // 旧接口已停用：统一走登录页「家长激活」（邀请码 + 学生码 + 手机号 + 密码）
  route('GET', '/api/parent/class-students', () => {
    throw new Error('旧版家长绑定方式已停用，请让家长在登录页使用「家长激活」');
  });

  route('POST', '/api/parent/bind', () => {
    throw new Error('旧版家长绑定方式已停用，请让家长在登录页使用「家长激活」');
  });

  route('DELETE', '/api/parent/students/:id', ({ user, params }) => {
    run('DELETE FROM parent_students WHERE user_id = ? AND student_id = ?', user.id, params.id);
    const left = get('SELECT COUNT(*) AS n FROM parent_students WHERE student_id = ?', params.id).n;
    if (!left) run('UPDATE students SET parent_bound = 0 WHERE id = ?', params.id);
    return true;
  });

  route('GET', '/api/parent/children', ({ user }) => {
    const rows = all(`SELECT s.*, c.name AS class_name FROM parent_students p
      JOIN students s ON s.id = p.student_id
      JOIN classes c ON c.id = s.class_id
      WHERE p.user_id = ? ORDER BY p.created_at`, user.id);
    return rows.map(s => {
      const cls = get('SELECT * FROM classes WHERE id = ?', s.class_id);
      const rank = classRank(cls, s.id);
      return {
        id: s.id, name: s.name, code: s.code, classId: s.class_id, className: s.class_name,
        total: rank.total, rank: rank.rank, classmates: rank.classmates
      };
    });
  });

  // 孩子详情：分数、行为分布、积分流水、作业与评语
  route('GET', '/api/parent/students/:id', ({ user, params }) => {
    const stu = needStudent(user.id, params.id);
    const cls = get('SELECT * FROM classes WHERE id = ?', stu.class_id);
    const rank = classRank(cls, stu.id);

    const records = all(`SELECT delta, reason, source, created_at FROM integral_records
      WHERE student_id = ? ORDER BY created_at DESC LIMIT 120`, stu.id);

    const categories = all(`SELECT b.category AS name, COUNT(*) AS count, SUM(r.score) AS score
      FROM behavior_records r LEFT JOIN behaviors b ON b.id = r.behavior_id
      WHERE r.student_id = ? GROUP BY b.category ORDER BY count DESC`, stu.id);

    const works = all(`SELECT w.*, ck.tag_id, ck.score AS my_score, ck.comment AS my_comment, ck.updated_at
      FROM works w LEFT JOIN work_checks ck ON ck.work_id = w.id AND ck.student_id = ?
      WHERE w.class_id = ? AND w.is_show = 1
      ORDER BY w.work_date DESC, w.created_at DESC LIMIT 60`, stu.id, stu.class_id);

    const tagNames = new Map();
    const tags = all('SELECT id, name FROM tags WHERE group_id IN (SELECT tag_group_id FROM works WHERE class_id = ? AND is_show = 1)', stu.class_id);
    tags.forEach(t => tagNames.set(t.id, t.name));

    return {
      student: { id: stu.id, name: stu.name, code: stu.code },
      className: cls ? cls.name : '',
      total: rank.total, rank: rank.rank, classmates: rank.classmates,
      categories,
      records,
      works: works.map(w => ({
        id: w.id,
        title: w.title,
        subject: w.subject || '',
        workDate: w.work_date || '',
        content: w.content || '',
        status: w.tag_id ? (tagNames.get(w.tag_id) || '已批改') : (w.my_score !== null && w.my_score !== undefined ? '已批改' : '未批改'),
        score: w.is_show_score ? w.my_score : null,
        comment: w.is_show_comment ? (w.my_comment || '') : ''
      }))
    };
  });
};
