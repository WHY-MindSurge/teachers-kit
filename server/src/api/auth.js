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
/** 教师登录后：本机若还没同步码，按教师账号自动生成（同一账号在所有设备得到同一个码，自动互相同步） */
function ensureAutoSync(user) {
  if (!user || (user.role || 'teacher') !== 'teacher') return;
  try {
    const sync = require('../sync');
    if (sync.syncKey()) return;
    const key = 'T' + crypto.createHash('sha1').update('tk-acct$' + user.id).digest('hex').slice(0, 7).toUpperCase();
    // 全新安装（只有演示账号、没有真实作业）先清空再自动加入，避免把本机演示数据混进同步组
    const pristine = !get("SELECT 1 AS x FROM users WHERE account <> 'demo' LIMIT 1")
      && !get('SELECT 1 AS x FROM works LIMIT 1')
      && (get('SELECT COUNT(*) AS c FROM classes').c <= 1);
    sync.setKey(key, { wipeLocal: pristine });
    console.log('  同步：已按教师账号自动开启（' + key + '）' + (pristine ? '，本机为全新安装，已等待从其他设备拉取' : ''));
  } catch (e) {
    console.error('[sync] 自动开启失败', e.message);
  }
}

module.exports = (route) => {
  route('POST', '/api/auth/login', ({ body }) => {
    const account = String(body.account || '').trim();
    const password = String(body.password || '');
    if (!account) throw new Error('请输入账号');
    if (!password) throw new Error('请输入密码');
    const user = get("SELECT * FROM users WHERE account = ? OR (phone <> '' AND phone = ?)", account, account);
    if (!user || user.password !== hash(password)) throw new Error('账号或密码不正确');
    ensureAutoSync(user);
    return { token: makeToken(user.id), user: publicUser(user) };
  });

  /** 教师自助注册（账号 + 密码）；家长仍走「家长激活」邀请码 */
  route('POST', '/api/auth/register-teacher', ({ body }) => {
    const account = String(body.account || '').trim();
    const password = String(body.password || '');
    const name = String(body.name || '').trim() || account;
    if (!/^[A-Za-z0-9_]{3,20}$/.test(account)) throw new Error('账号需为 3-20 位字母、数字或下划线');
    if (password.length < 6) throw new Error('密码至少 6 位');
    if (get('SELECT id FROM users WHERE account = ?', account)) throw new Error('该账号已被注册');
    const uid = id();
    run('INSERT INTO users (id, account, password, name, role, created_at) VALUES (?,?,?,?,?,?)',
      uid, account, hash(password), name, 'teacher', now());
    const user = { id: uid, account, password: hash(password), name, role: 'teacher' };
    ensureAutoSync(user);
    return { token: makeToken(uid), user: { id: uid, account, name, role: 'teacher' } };
  });

  route('POST', '/api/auth/register', ({ body }) => {
    // 只允许通过激活注册：公开注册默认关闭（家长用「家长激活」邀请码+学生码创建账号）
    if (process.env.TK_ALLOW_REGISTER !== '1') {
      throw new Error('注册已关闭：请用「家长激活」邀请码 + 学生码完成激活，或联系老师开通');
    }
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
    if (!get('SELECT id FROM users WHERE phone = ?', phone)) {
      throw new Error('该手机号还没激活，请先用「家长激活」邀请码 + 学生码完成激活');
    }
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

  /** 手机验证码登录：只允许已激活账号登录，不再自动创建账号 */
  route('POST', '/api/auth/login-code', ({ body }) => {
    const phone = String(body.phone || '').trim();
    const code = String(body.code || '').trim();
    if (!PHONE_RE.test(phone)) throw new Error('请输入正确的 11 位手机号');
    if (!/^\d{6}$/.test(code)) throw new Error('请输入 6 位验证码');
    const user = get('SELECT * FROM users WHERE phone = ?', phone);
    if (!user) throw new Error('该手机号还没激活，请先用「家长激活」邀请码 + 学生码完成激活');
    const row = get('SELECT * FROM sms_codes WHERE phone = ? AND code = ? AND used = 0 ORDER BY created_at DESC LIMIT 1', phone, code);
    if (!row) throw new Error('验证码不正确或已失效');
    if (new Date(row.expire_at).getTime() < Date.now()) throw new Error('验证码已过期，请重新获取');
    run('UPDATE sms_codes SET used = 1 WHERE id = ?', row.id);
    ensureAutoSync(user);
    return { token: makeToken(user.id), user: publicUser(user) };
  });

  /**
   * 扫码登录（设备授权）：
   * 电脑端拿 ticket 显示二维码 → 手机端已登录后扫一扫确认 → 电脑端轮询拿到 token。
   * 不需要短信、微信或任何第三方资质。
   */
  route('POST', '/api/auth/qr-create', () => {
    const ticket = crypto.randomBytes(18).toString('base64url');
    const ttl = 180;
    const expireAt = new Date(Date.now() + ttl * 1000).toISOString();
    run('INSERT INTO qr_logins (id, ticket, status, created_at, expire_at) VALUES (?,?,?,?,?)',
      id(), ticket, 'pending', now(), expireAt);
    return { ticket, ttl, expireAt };
  });

  route('GET', '/api/auth/qr-poll', ({ query }) => {
    const ticket = String(query.get('ticket') || '').trim();
    const row = get('SELECT * FROM qr_logins WHERE ticket = ?', ticket);
    if (!row) throw new Error('二维码不存在或已失效');
    if (new Date(row.expire_at).getTime() < Date.now()) {
      if (row.status === 'pending') run("UPDATE qr_logins SET status = 'expired' WHERE id = ?", row.id);
      return { status: 'expired' };
    }
    if (row.status === 'approved' && row.token && !row.used) {
      run('UPDATE qr_logins SET used = 1 WHERE id = ?', row.id);
      const u = get('SELECT * FROM users WHERE id = ?', row.user_id);
      return { status: 'approved', token: row.token, user: publicUser(u) };
    }
    return { status: row.status };
  });

  /** 手机端（需已登录）：确认这次扫码登录 */
  route('POST', '/api/auth/qr-approve', ({ user, body }) => {
    const ticket = String(body.ticket || '').trim();
    const row = get('SELECT * FROM qr_logins WHERE ticket = ?', ticket);
    if (!row) throw new Error('二维码不存在或已失效');
    if (new Date(row.expire_at).getTime() < Date.now()) throw new Error('二维码已过期，请在电脑上刷新');
    if (row.status !== 'pending') throw new Error('二维码已被使用，请刷新后重试');
    run("UPDATE qr_logins SET status = 'approved', user_id = ?, token = ? WHERE id = ?",
      user.id, makeToken(user.id), row.id);
    ensureAutoSync(user);
    return { status: 'approved', name: user.name };
  });

  /**
   * 家长首次激活（不用短信）：邀请码 + 孩子学生码 + 手机号 + 自设密码。
   * 邀请码一次性：激活成功后立即作废并轮换，旧码不能再用；之后用手机号 + 密码登录。
   */
  route('POST', '/api/auth/login-invite', ({ body }) => {
    const invite = String(body.inviteCode || '').trim().toUpperCase();
    const studentCode = String(body.studentCode || '').trim().toUpperCase();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');
    if (!invite) throw new Error('请输入老师给的家长邀请码');
    if (!studentCode) throw new Error('请输入孩子的学生码');
    if (!PHONE_RE.test(phone)) throw new Error('请输入正确的 11 位手机号（用于以后登录）');
    if (password.length < 6) throw new Error('请设置至少 6 位的登录密码');
    if (password.length > 32) throw new Error('密码最多 32 位');
    const stu = get('SELECT * FROM students WHERE UPPER(code) = ?', studentCode);
    if (!stu) throw new Error('学生码不正确，请在老师那里核对');
    const cls = get('SELECT * FROM classes WHERE id = ?', stu.class_id);
    if (!cls) throw new Error('班级不存在');
    if (String(cls.invite_parent_code || '').toUpperCase() !== invite) {
      throw new Error('邀请码无效或已被使用（每个邀请码只能用一次），请向老师要新的邀请码');
    }
    const account = 'p_' + stu.code;
    if (get('SELECT id FROM users WHERE account = ? OR (phone <> \'\' AND phone = ?)', account, phone)) {
      throw new Error('该学生或手机号已激活，请选「已有账号」用手机号 + 密码登录');
    }
    const uid = id();
    run('INSERT INTO users (id, account, password, name, phone, role, created_at) VALUES (?,?,?,?,?,?,?)',
      uid, account, hash(password), '家长·' + stu.name, phone, 'parent', now());
    run('INSERT INTO parent_students (id, user_id, student_id, created_at) VALUES (?,?,?,?)', id(), uid, stu.id, now());
    run('UPDATE students SET parent_bound = 1 WHERE id = ?', stu.id);
    // 邀请码一次性：用后立即轮换，旧码失效
    run('UPDATE classes SET invite_parent_code = ? WHERE id = ?',
      crypto.randomBytes(4).toString('hex').toUpperCase(), cls.id);
    const user = get('SELECT * FROM users WHERE id = ?', uid);
    return { token: makeToken(uid), user: publicUser(user), student: { id: stu.id, name: stu.name, className: cls.name } };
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
