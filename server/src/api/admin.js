'use strict';
/** 管理员后台：查看全部用户 / 班级 / 连接设备 / 操作日志（与家长消息发送共用 /api/messages） */
const { all, get } = require('../db');
const { isAdmin } = require('../access');
const sync = require('../sync');

function adminOnly(fn) {
  return (ctx) => {
    if (!isAdmin(ctx.user)) throw new Error('需要管理员权限');
    return fn(ctx);
  };
}

module.exports = (route) => {
  route('GET', '/api/admin/overview', adminOnly(() => {
    const cnt = (sql, ...args) => get(sql, ...args).n;
    return {
      users: cnt('SELECT COUNT(*) AS n FROM users'),
      teachers: cnt("SELECT COUNT(*) AS n FROM users WHERE role = 'teacher' OR role IS NULL OR role = ''"),
      parents: cnt("SELECT COUNT(*) AS n FROM users WHERE role = 'parent'"),
      admins: cnt("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'"),
      classes: cnt('SELECT COUNT(*) AS n FROM classes'),
      students: cnt('SELECT COUNT(*) AS n FROM students'),
      works: cnt('SELECT COUNT(*) AS n FROM works'),
      messages: cnt('SELECT COUNT(*) AS n FROM parent_messages'),
      device: sync.deviceId(),
      rev: sync.rev(),
      peersOnline: sync.peersList().filter(p => p.online).length
    };
  }));

  route('GET', '/api/admin/users', adminOnly(() => {
    return all(`SELECT u.id, u.account, u.name, u.role, u.phone, u.school, u.created_at,
        (SELECT COUNT(*) FROM classes c WHERE c.owner_id = u.id) AS ownedClasses,
        (SELECT COUNT(*) FROM class_teachers t WHERE t.user_id = u.id) AS joinedClasses,
        (SELECT COUNT(*) FROM parent_students p WHERE p.user_id = u.id) AS children,
        (SELECT MAX(tk.created_at) FROM tokens tk WHERE tk.user_id = u.id) AS last_login
      FROM users u ORDER BY u.created_at DESC`);
  }));

  route('GET', '/api/admin/classes', adminOnly(() => {
    return all(`SELECT c.*, u.name AS ownerName, u.account AS ownerAccount,
        (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS studentCount,
        (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.parent_bound = 1) AS parentBound,
        (SELECT COUNT(*) FROM works w WHERE w.class_id = c.id) AS workCount,
        (SELECT COUNT(*) FROM class_teachers t WHERE t.class_id = c.id) AS teacherCount
      FROM classes c LEFT JOIN users u ON u.id = c.owner_id
      ORDER BY c.created_at DESC`);
  }));

  route('GET', '/api/admin/devices', adminOnly(() => {
    const sessions = all(`SELECT u.id AS user_id, u.name, u.account, u.role,
        COUNT(tk.token) AS sessions, MAX(tk.created_at) AS last_login
      FROM tokens tk JOIN users u ON u.id = tk.user_id
      GROUP BY u.id ORDER BY last_login DESC LIMIT 100`);
    return {
      device: sync.deviceId(),
      discoveryPort: Number(process.env.TK_SYNC_PORT || 8898),
      peers: sync.peersList().map(p => ({
        deviceId: p.deviceId, ip: p.ip, port: p.port, rev: p.rev,
        online: p.online, lastSeen: p.lastSeen
      })),
      sessions
    };
  }));

};