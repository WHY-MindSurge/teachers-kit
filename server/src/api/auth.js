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
function publicUser(u) {
  return { id: u.id, account: u.account, name: u.name, email: u.email, school: u.school, avatar: u.avatar, phone: u.phone || '', role: u.role || 'teacher' };
}
const PHONE_RE = /^1[3-9]\d{9}$/;
function randomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}
function toTime(s) {
  return new Date(String(s).replace(' ', 'T')).getTime();
}
function dayStart() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} 00:00:00`;
}

module.exports = (route) => {
  route('POST', '/api/auth/login', ({ body }) => {
    const account = String(body.account || '').trim();
    const password = String(body.password || '');
    if (!account) throw new Error('请输入账号');
    if (!password) throw new Error('请输入密码');
    const user = get('SELECT * FROM users WHERE account = ?', account);
    if (!user || user.password !== hash(password)) throw new Error('账号或密码不正确');
    return { token: makeToken(user.id), user: publicUser(user) };
  });

  route('POST', '/api/auth/register', ({ body }) => {
    const account = String(body.account || '').trim();
    const password = String(body.password || '');
    const name = String(body.name || '').trim() || account;
    if (!/^[A-Za-z0-9_]{3,20}$/.test(account)) throw new Error('账号需为 3-20 位字母、数字或下划线');
    if (password.length < 6) throw new Error('密码至少 6 位');
    if (get('SELECT id FROM users WHERE account = ?', account)) throw new Error('该账号已被注册');
    const uid = id();
    run('INSERT INTO users (id, account, password, name, role, created_at) VALUES (?,?,?,?,?,?)',
      uid, account, hash(password), name, 'teacher', now());
    return { token: makeToken(uid), user: { id: uid, account, name, role: 'teacher' } };
  });

  /** 短信通道状态：前端据此决定是否展示「演示验证码」 */
  route('GET', '/api/auth/sms-status', () => require('../sms').status());

  /**
   * 发送手机验证码。
   * - 配好短信通道时真正发送短信（smsbao / ihuyi / aliyun / webhook）
   * - 没配置时进入「演示模式」，验证码直接返回给页面
   * 同一手机号 60 秒内只能发一次，每天最多 10 次。
   */
  route('POST', '/api/auth/send-code', async ({ body }) => {
    const phone = String(body.phone || '').trim();
    if (!PHONE_RE.test(phone)) throw new Error('请输入正确的 11 位手机号');
    const last = get('SELECT created_at FROM sms_codes WHERE phone = ? ORDER BY created_at DESC LIMIT 1', phone);
    if (last) {
      const wait = 60 - Math.floor((Date.now() - toTime(last.created_at)) / 1000);
      if (wait > 0) throw new Error(`请 ${wait} 秒后再获取验证码`);
    }
    const cnt = get('SELECT COUNT(*) AS c FROM sms_codes WHERE phone = ? AND created_at >= ?', phone, dayStart()).c;
    if (cnt >= 10) throw new Error('该手机号今天获取验证码次数过多，请明天再试');

    const code = randomCode();
    const sms = require('../sms');
    const st = sms.status();
    if (st.mode === 'live') await sms.send(phone, code);

    const expireAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    run('DELETE FROM sms_codes WHERE phone = ? AND used = 0', phone);
    run('INSERT INTO sms_codes (id, phone, code, expire_at, created_at) VALUES (?,?,?,?,?)',
      id(), phone, code, expireAt, now());
    if (st.mode === 'live') return { sent: true, ttl: 300, provider: st.label };
    return { devCode: code, ttl: 300, demo: true };
  });

  /** 手机验证码登录：没注册过的手机号自动创建账号（role: teacher / parent） */
  route('POST', '/api/auth/login-code', ({ body }) => {
    const phone = String(body.phone || '').trim();
    const code = String(body.code || '').trim();
    const role = body.role === 'parent' ? 'parent' : 'teacher';
    if (!PHONE_RE.test(phone)) throw new Error('请输入正确的 11 位手机号');
    if (!/^\d{6}$/.test(code)) throw new Error('请输入 6 位验证码');
    const row = get('SELECT * FROM sms_codes WHERE phone = ? AND code = ? AND used = 0 ORDER BY created_at DESC LIMIT 1', phone, code);
    if (!row) throw new Error('验证码不正确或已失效');
    if (new Date(row.expire_at).getTime() < Date.now()) throw new Error('验证码已过期，请重新获取');
    run('UPDATE sms_codes SET used = 1 WHERE id = ?', row.id);

    let user = get('SELECT * FROM users WHERE phone = ?', phone);
    if (!user) {
      const uid = id();
      const name = (role === 'parent' ? '家长' : '老师') + phone.slice(-4);
      run('INSERT INTO users (id, account, password, name, phone, role, created_at) VALUES (?,?,?,?,?,?,?)',
        uid, phone, hash(crypto.randomUUID()), name, phone, role, now());
      user = get('SELECT * FROM users WHERE id = ?', uid);
    } else if (role === 'parent' && (user.role || 'teacher') !== 'parent') {
      // 老师账号也可以用家长身份看孩子，但身份仍保留老师，不覆盖
    }
    return { token: makeToken(user.id), user: publicUser(user) };
  });

  route('GET', '/api/auth/me', ({ user }) => user);

  route('PUT', '/api/auth/profile', ({ user, body }) => {
    run('UPDATE users SET name = ?, email = ?, school = ? WHERE id = ?',
      body.name ?? user.name, body.email ?? user.email, body.school ?? user.school, user.id);
    return get('SELECT id, account, name, email, school, phone, role FROM users WHERE id = ?', user.id);
  });

  route('PUT', '/api/auth/password', ({ user, body }) => {
    const row = get('SELECT password FROM users WHERE id = ?', user.id);
    if (row.password !== hash(String(body.oldPassword || ''))) throw new Error('原密码不正确');
    if (String(body.newPassword || '').length < 6) throw new Error('新密码至少 6 位');
    run('UPDATE users SET password = ? WHERE id = ?', hash(body.newPassword), user.id);
    return true;
  });

  route('POST', '/api/auth/logout', ({ req }) => {
    const h = req.headers['authorization'] || '';
    const token = h.replace(/^Bearer\s+/i, '').trim();
    if (token) run('DELETE FROM tokens WHERE token = ?', token);
    return true;
  });
};
