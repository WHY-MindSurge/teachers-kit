'use strict';
/** 老师 / 管理员向家长发送通知消息（站内消息，家长端可查看） */
const { all, get, run, id, now, tx } = require('../db');
const { classAccess, accessibleClassIds, isAdmin } = require('../access');

function msgList(cond, args) {
  return all(`SELECT m.*, s.name AS student_name, s.code AS student_code, c.name AS class_name,
      u.name AS sender_name, u.role AS sender_role
    FROM parent_messages m
    LEFT JOIN students s ON s.id = m.student_id
    LEFT JOIN classes c ON c.id = m.class_id
    LEFT JOIN users u ON u.id = m.owner_id
    WHERE ${cond.join(' AND ')} ORDER BY m.created_at DESC LIMIT 300`, ...args);
}

module.exports = (route) => {
  // 老师给本班家长发消息；管理员还可以「全部班级」
  route('POST', '/api/messages/send', ({ user, body }) => {
    const title = String(body.title || '').trim();
    const content = String(body.content || '').trim();
    if (!title) throw new Error('消息标题不能为空');
    if (title.length > 60) throw new Error('消息标题最多 60 字');
    if (!content) throw new Error('消息内容不能为空');
    if (content.length > 1500) throw new Error('消息内容最多 1500 字');

    let targets = []; // [{class_id, student_id}]
    if (body.allClasses) {
      if (!isAdmin(user)) throw new Error('只有管理员可以向全部班级发送');
      targets = all('SELECT class_id, id AS student_id FROM students');
    } else {
      const classId = String(body.classId || '');
      classAccess(user, classId);
      const ids = Array.isArray(body.studentIds) ? body.studentIds.map(String) : [];
      if (ids.length) {
        for (const sid of ids) {
          const stu = get('SELECT id, class_id FROM students WHERE id = ? AND class_id = ?', sid, classId);
          if (stu) targets.push({ class_id: classId, student_id: stu.id });
        }
      } else {
        targets = all('SELECT class_id, id AS student_id FROM students WHERE class_id = ?', classId);
      }
    }
    if (!targets.length) throw new Error('这个班级还没有学生，无法发送给家长');
    tx(() => {
      for (const t of targets) {
        run(`INSERT INTO parent_messages (id, owner_id, class_id, student_id, title, content, created_at)
          VALUES (?,?,?,?,?,?,?)`, id(), user.id, t.class_id, t.student_id, title, content, now());
      }
    });
    return { sent: targets.length };
  });

  // 发送记录（管理员可按班级查看；老师只看自己有权限的班级）
  route('GET', '/api/messages', ({ user, query }) => {
    const cond = [], args = [];
    if (query.get('classId')) {
      classAccess(user, query.get('classId'));
      cond.push('m.class_id = ?'); args.push(query.get('classId'));
    } else if (!isAdmin(user)) {
      const ids = accessibleClassIds(user);
      if (!ids.length) return [];
      cond.push(`m.class_id IN (${ids.map(() => '?').join(',')})`); args.push(...ids);
    }
    if (!cond.length) cond.push('1 = 1');
    return msgList(cond, args);
  });

  /* ---------------- 家长端 ---------------- */
  route('GET', '/api/parent/messages', ({ user }) => {
    return all(`SELECT m.*, s.name AS student_name, c.name AS class_name, u.name AS sender_name
      FROM parent_messages m
      JOIN parent_students p ON p.student_id = m.student_id AND p.user_id = ?
      LEFT JOIN students s ON s.id = m.student_id
      LEFT JOIN classes c ON c.id = m.class_id
      LEFT JOIN users u ON u.id = m.owner_id
      ORDER BY m.created_at DESC LIMIT 300`, user.id);
  });

  route('POST', '/api/parent/messages/:id/read', ({ user, params }) => {
    const m = get('SELECT * FROM parent_messages WHERE id = ?', params.id);
    if (!m) throw new Error('消息不存在');
    if (!get('SELECT id FROM parent_students WHERE user_id = ? AND student_id = ?', user.id, m.student_id)) {
      throw new Error('无权查看该消息');
    }
    if (!m.read_at) run('UPDATE parent_messages SET read_at = ? WHERE id = ?', now(), m.id);
    return true;
  });
};
