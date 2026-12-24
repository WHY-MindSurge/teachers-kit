'use strict';
/** 权限判断：创建者、协作老师、管理员都能管理同一个班级的数据 */
const { all, get } = require('./db');

function isAdmin(user) {
  return !!user && user.role === 'admin';
}

function isTeacherLike(user) {
  return !!user && (user.role === 'teacher' || user.role === 'admin' || !user.role);
}

/** 班级访问权：管理员 / 创建者 / 被邀请的协作老师 */
function classAccess(user, classId) {
  if (!classId) throw new Error('请先选择班级');
  const cls = get('SELECT * FROM classes WHERE id = ?', String(classId));
  if (!cls) throw new Error('班级不存在');
  if (isAdmin(user)) return { cls, mine: false, admin: true };
  if (cls.owner_id === user.id) return { cls, mine: true, admin: false };
  const t = get('SELECT id FROM class_teachers WHERE class_id = ? AND user_id = ?', cls.id, user.id);
  if (!t) throw new Error('无权访问该班级（请让班主任邀请你加入）');
  return { cls, mine: false, admin: false };
}

function canManageClass(user, classId) {
  try { classAccess(user, classId); return true; } catch (e) { return false; }
}

/** 当前用户可见的全部班级 ID（管理员=全部） */
function accessibleClassIds(user) {
  if (isAdmin(user)) return all('SELECT id FROM classes').map(r => r.id);
  const rows = all(`SELECT id FROM classes WHERE owner_id = ?
    UNION SELECT class_id AS id FROM class_teachers WHERE user_id = ?`, user.id, user.id);
  return rows.map(r => r.id);
}

/** 管理员 / 班主任（创建者）才能改班级名称、邀请码、成员 */
function canAdminClass(user, cls) {
  return isAdmin(user) || (cls && cls.owner_id === user.id);
}

module.exports = { isAdmin, isTeacherLike, classAccess, canManageClass, accessibleClassIds, canAdminClass };
