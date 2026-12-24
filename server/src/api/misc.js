'use strict';
const { all, get, run, id, now } = require('../db');
const { classAccess } = require('../access');

const os = require('node:os');
const fsx = require('node:fs');
const pathx = require('node:path');
const DATA = process.env.TK_DATA_DIR || pathx.resolve(__dirname, '..', '..', '..', 'data');

module.exports = (route) => {
  /* 服务地址：局域网可达地址与隧道公网地址（生成手机可扫的二维码） */
  route('GET', '/api/system/addresses', () => {
    const port = Number(process.env.PORT || process.env.TK_PORT) || 8899;
    const lan = [];
    const ifs = os.networkInterfaces();
    for (const name of Object.keys(ifs)) {
      for (const it of ifs[name] || []) {
        if (it.family === 'IPv4' && !it.internal) lan.push('http://' + it.address + ':' + port);
      }
    }
    let publicUrl = '';
    try {
      const f = pathx.join(DATA, 'public-url.json');
      if (fsx.existsSync(f)) {
        const raw = fsx.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').trim();
        publicUrl = raw.startsWith('{') ? String(JSON.parse(raw).url || '') : raw;
      }
    } catch (e) {}
    return { port, lan, publicUrl: publicUrl.replace(/\/+$/, '') };
  });
  /* 快捷笔记 */
  route('GET', '/api/notes', ({ user, query }) => {
    const status = query.get('status');
    return status
      ? all('SELECT * FROM notes WHERE owner_id = ? AND status = ? ORDER BY created_at DESC', user.id, status)
      : all('SELECT * FROM notes WHERE owner_id = ? ORDER BY created_at DESC', user.id);
  });

  route('POST', '/api/notes', ({ user, body }) => {
    const content = String(body.content || '').trim();
    if (!content) throw new Error('内容不能为空');
    const nid = id();
    run('INSERT INTO notes (id, owner_id, content, status, created_at) VALUES (?,?,?,?,?)',
      nid, user.id, content, body.status || 'todo', now());
    return get('SELECT * FROM notes WHERE id = ?', nid);
  });

  route('PUT', '/api/notes/:id', ({ user, params, body }) => {
    const n = get('SELECT * FROM notes WHERE id = ? AND owner_id = ?', params.id, user.id);
    if (!n) throw new Error('笔记不存在');
    run('UPDATE notes SET content = ?, status = ? WHERE id = ?', body.content ?? n.content, body.status ?? n.status, n.id);
    return get('SELECT * FROM notes WHERE id = ?', n.id);
  });

  route('DELETE', '/api/notes/:id', ({ user, params }) => {
    run('DELETE FROM notes WHERE id = ? AND owner_id = ?', params.id, user.id);
    return true;
  });

  /* 座位表 */
  route('GET', '/api/classes/:id/seats', ({ user, params }) => {
    classAccess(user, params.id);
    const row = get('SELECT * FROM seats WHERE class_id = ?', params.id);
    return row ? JSON.parse(row.layout) : { rows: 6, cols: 8, seats: [] };
  });

  route('PUT', '/api/classes/:id/seats', ({ user, params, body }) => {
    classAccess(user, params.id);
    const layout = JSON.stringify(body || {});
    const exist = get('SELECT class_id FROM seats WHERE class_id = ?', params.id);
    if (exist) run('UPDATE seats SET layout = ?, updated_at = ? WHERE class_id = ?', layout, now(), params.id);
    else run('INSERT INTO seats (class_id, layout, updated_at) VALUES (?,?,?)', params.id, layout, now());
    return true;
  });

  /* 课程表 */
  route('GET', '/api/classes/:id/schedules', ({ user, params }) => {
    classAccess(user, params.id);
    const row = get('SELECT * FROM schedules WHERE class_id = ?', params.id);
    return row ? JSON.parse(row.layout) : { subjects: [], lessons: [] };
  });

  route('PUT', '/api/classes/:id/schedules', ({ user, params, body }) => {
    classAccess(user, params.id);
    const layout = JSON.stringify(body || {});
    const exist = get('SELECT class_id FROM schedules WHERE class_id = ?', params.id);
    if (exist) run('UPDATE schedules SET layout = ?, updated_at = ? WHERE class_id = ?', layout, now(), params.id);
    else run('INSERT INTO schedules (class_id, layout, updated_at) VALUES (?,?,?)', params.id, layout, now());
    return true;
  });

  /* 公告（原系统的更新公告） */
  route('GET', '/api/announcements', () => {
    return all('SELECT * FROM announcements ORDER BY pinned DESC, created_at DESC LIMIT 20');
  });

  /* 常用科目预设 */
  route('GET', '/api/meta', () => ({
    subjects: ['语文', '数学', '英语', '物理', '化学', '生物', '政治', '历史', '地理', '科学', '道德与法治', '体育', '音乐', '美术', '信息科技'],
    grades: ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '七年级', '八年级', '九年级', '高一', '高二', '高三']
  }));
};
