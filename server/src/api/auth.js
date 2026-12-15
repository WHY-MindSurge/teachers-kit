'use strict';
const crypto = require('node:crypto');
const { get, run, id, now } = require('../db');

function hash(pwd) {
  return crypto.createHash('sha256').update('tk$' + pwd).digest('hex');
}
function makeToken(userId) {
  const token = crypto.randomUUID();
  run('INSERT INTO tokens (token, user_id, created_at) VALUES (?,?,?)', token, userId, now());
  return token;
}

module.exports = (route) => {
  route('POST', '/api/auth/login', ({ body }) => {
    const account = String(body.account || '').trim();
    const password = String(body.password || '');
    if (!account) throw new Error('请输入账号');
    if (!password) throw new Error('请输入密码');
    const user = get('SELECT * FROM users WHERE account = ?', account);
    if (!user || user.password !== hash(password)) throw new Error('账号或密码不正确');
    return {
      token: makeToken(user.id),
      user: { id: user.id, account: user.account, name: user.name, email: user.email, school: user.school, avatar: user.avatar }
    };
  });

  route('POST', '/api/auth/register', ({ body }) => {
    const account = String(body.account || '').trim();
    const password = String(body.password || '');
    const name = String(body.name || '').trim() || account;
    if (!/^[A-Za-z0-9_]{3,20}$/.test(account)) throw new Error('账号需为 3-20 位字母、数字或下划线');
    if (password.length < 6) throw new Error('密码至少 6 位');
    if (get('SELECT id FROM users WHERE account = ?', account)) throw new Error('该账号已被注册');
    const uid = id();
    run('INSERT INTO users (id, account, password, name, created_at) VALUES (?,?,?,?,?)',
      uid, account, hash(password), name, now());
    return { token: makeToken(uid), user: { id: uid, account, name } };
  });

  route('GET', '/api/auth/me', ({ user }) => user);

  route('PUT', '/api/auth/profile', ({ user, body }) => {
    run('UPDATE users SET name = ?, email = ?, school = ? WHERE id = ?',
      body.name ?? user.name, body.email ?? user.email, body.school ?? user.school, user.id);
    return get('SELECT id, account, name, email, school FROM users WHERE id = ?', user.id);
  });

  route('PUT', '/api/auth/password', ({ user, body }) => {
    const row = get('SELECT password FROM users WHERE id = ?', user.id);
    if (row.password !== hash(String(body.oldPassword || ''))) throw new Error('原密码不正确');
    if (String(body.newPassword || '').length < 6) throw new Error('新密码至少 6 位');
    run('UPDATE users SET password = ? WHERE id = ?', hash(body.newPassword), user.id);
    return true;
  });

  route('POST', '/api/auth/logout', ({ req, res }) => {
    const h = req.headers['authorization'] || '';
    const token = h.replace(/^Bearer\s+/i, '').trim();
    if (token) run('DELETE FROM tokens WHERE token = ?', token);
    return true;
  });
};
