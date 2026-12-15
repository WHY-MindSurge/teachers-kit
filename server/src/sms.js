'use strict';
/**
 * 真实短信通道。
 *
 * 配置来源（后者覆盖前者）：
 *   data/sms.config.json  ->  { "provider": "smsbao", "user": "...", "password": "...", "sign": "作业统计大师" }
 *   环境变量              ->  TK_SMS_PROVIDER / TK_SMS_USER / TK_SMS_PASSWORD / TK_SMS_SIGN / ...
 *
 * 支持：
 *   smsbao   短信宝（个人可注册，按条计费）  user + password + sign
 *   ihuyi    互亿无线                       account + password
 *   aliyun   阿里云短信                     accessKeyId + accessKeySecret + sign + template
 *   webhook  自定义网关                     url（POST {"phone","code","content"}）
 *   textbelt Textbelt 免费短信（每天 1 条，大陆号码被关闭）key
 *   android  旧安卓手机短信网关（完全免费，走自己的手机卡）url + user + password
 *
 * 未配置或配置不全时自动退回「演示模式」，验证码直接显示在页面上。
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const LABELS = { smsbao: '短信宝', ihuyi: '互亿无线', aliyun: '阿里云短信', webhook: '自定义网关', textbelt: 'Textbelt 免费短信', android: '旧手机短信网关' };

function configPath() {
  if (process.env.TK_SMS_CONFIG) return process.env.TK_SMS_CONFIG;
  if (process.env.TK_DATA_DIR) return path.join(process.env.TK_DATA_DIR, 'sms.config.json');
  return path.join(ROOT, 'data', 'sms.config.json');
}

function readFileConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath(), 'utf8')) || {};
  } catch (e) {
    return {};
  }
}

function envConfig() {
  const env = process.env;
  const out = {};
  if (env.TK_SMS_PROVIDER) out.provider = env.TK_SMS_PROVIDER;
  if (env.TK_SMS_USER) out.user = env.TK_SMS_USER;
  if (env.TK_SMS_PASSWORD) out.password = env.TK_SMS_PASSWORD;
  if (env.TK_SMS_SIGN) out.sign = env.TK_SMS_SIGN;
  if (env.TK_SMS_ACCOUNT) out.account = env.TK_SMS_ACCOUNT;
  if (env.TK_SMS_ACCESS_KEY_ID) out.accessKeyId = env.TK_SMS_ACCESS_KEY_ID;
  if (env.TK_SMS_ACCESS_KEY_SECRET) out.accessKeySecret = env.TK_SMS_ACCESS_KEY_SECRET;
  if (env.TK_SMS_TEMPLATE) out.template = env.TK_SMS_TEMPLATE;
  if (env.TK_SMS_WEBHOOK_URL) out.url = env.TK_SMS_WEBHOOK_URL;
  if (env.TK_SMS_URL) out.url = env.TK_SMS_URL;
  if (env.TK_SMS_KEY) out.key = env.TK_SMS_KEY;
  return out;
}

function loadConfig() {
  const cfg = Object.assign({}, readFileConfig(), envConfig());
  cfg.provider = String(cfg.provider || '').toLowerCase();
  return cfg;
}

function missingFields(cfg) {
  const need = {
    smsbao: ['user', 'password'],
    ihuyi: ['account', 'password'],
    aliyun: ['accessKeyId', 'accessKeySecret', 'sign', 'template'],
    webhook: ['url'],
    textbelt: ['key'],
    android: ['url', 'user', 'password']
  }[cfg.provider];
  if (!need) return ['provider'];
  return need.filter(k => !cfg[k]);
}

function status() {
  const cfg = loadConfig();
  if (!cfg.provider) return { mode: 'demo', reason: '未配置短信通道' };
  if (!LABELS[cfg.provider]) return { mode: 'demo', provider: cfg.provider, reason: '不支持的短信通道：' + cfg.provider };
  const miss = missingFields(cfg);
  if (miss.length) return { mode: 'demo', provider: cfg.provider, label: LABELS[cfg.provider], reason: '缺少配置：' + miss.join('、') };
  return { mode: 'live', provider: cfg.provider, label: LABELS[cfg.provider] };
}

async function http(url, init) {
  let res;
  try {
    res = await fetch(url, Object.assign({ signal: AbortSignal.timeout(15000) }, init));
  } catch (e) {
    throw new Error('短信网关连接失败：' + (e.cause?.code || e.name || e.message));
  }
  return res;
}

const SMSBAO_ERRORS = {
  '30': '短信宝密码错误', '40': '短信宝账号不存在', '41': '短信宝余额不足', '42': '短信宝账号已过期',
  '43': '短信宝 IP 地址限制', '50': '短信内容含有敏感词', '51': '手机号码不正确'
};

async function sendSmsbao(cfg, phone, content) {
  const md5 = crypto.createHash('md5').update(cfg.password).digest('hex');
  const url = 'https://api.smsbao.com/sms?u=' + encodeURIComponent(cfg.user) +
    '&p=' + md5 + '&m=' + encodeURIComponent(phone) + '&c=' + encodeURIComponent(content);
  const res = await http(url);
  const text = (await res.text()).trim();
  if (text !== '0') throw new Error(SMSBAO_ERRORS[text] || '短信宝发送失败（返回 ' + text + '）');
}

async function sendIhuyi(cfg, phone, content) {
  const body = new URLSearchParams({
    account: cfg.account, password: cfg.password, mobile: phone, content, format: 'json'
  }).toString();
  const res = await http('https://106.ihuyi.com/webservice/sms.php?method=Submit', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) { }
  if (data && String(data.code) === '2') return;
  throw new Error('互亿无线发送失败：' + (data && (data.msg || data.code)) || text.slice(0, 80));
}

function percentEncode(s) {
  return encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

async function sendAliyun(cfg, phone, code) {
  const params = {
    AccessKeyId: cfg.accessKeyId,
    Action: 'SendSms',
    Format: 'JSON',
    PhoneNumbers: phone,
    RegionId: 'cn-hangzhou',
    SignName: cfg.sign,
    SignatureMethod: 'HMAC-SHA1',
    SignatureNonce: crypto.randomUUID(),
    SignatureVersion: '1.0',
    TemplateCode: cfg.template,
    TemplateParam: JSON.stringify({ code }),
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    Version: '2017-05-25'
  };
  const canonical = Object.keys(params).sort()
    .map(k => percentEncode(k) + '=' + percentEncode(params[k])).join('&');
  const stringToSign = 'POST&%2F&' + percentEncode(canonical);
  const signature = crypto.createHmac('sha1', cfg.accessKeySecret + '&').update(stringToSign).digest('base64');
  const body = canonical + '&Signature=' + percentEncode(signature);
  const res = await http('https://dysmsapi.aliyuncs.com/', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body
  });
  const data = await res.json().catch(() => ({}));
  if (data.Code !== 'OK') throw new Error('阿里云短信发送失败：' + (data.Message || data.Code || res.status));
}

async function sendWebhook(cfg, phone, code, content) {
  const res = await http(cfg.url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, code, content })
  });
  if (!res.ok) throw new Error('自定义短信网关返回 ' + res.status);
}

/**
 * Textbelt（https://textbelt.com）：免费 key `textbelt` 每天 1 条，无需注册。
 * 免费 key 对中国大陆号码已关闭，仅适合测试或境外号码；国内请用短信宝/互亿/阿里云。
 */
async function sendTextbelt(cfg, phone, content) {
  const e164 = /^1[3-9]\d{9}$/.test(phone) ? '+86' + phone : (String(phone).startsWith('+') ? phone : '+' + phone);
  const body = new URLSearchParams({
    phone: e164, message: content, key: cfg.key || 'textbelt'
  }).toString();
  const res = await http('https://textbelt.com/text', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body
  });
  const data = await res.json().catch(() => ({}));
  if (data.success) return;
  const err = String(data.error || '');
  if (/disabled for this country/i.test(err)) {
    throw new Error('Textbelt 免费 key 不支持中国大陆号码，请改用短信宝/互亿/阿里云（见 README「接真实短信」）');
  }
  throw new Error('Textbelt 发送失败：' + (err || res.status));
}

/**
 * SMS Gateway for Android（https://docs.sms-gate.app）：把旧安卓手机变成短信网关。
 * 本地模式：POST http://<手机IP>:8080/message（Basic 认证）
 * 云模式：  POST https://api.sms-gate.app/3rdparty/v1/message
 * 完全免费，短信走自己手机卡的套餐。
 */
async function sendAndroid(cfg, phone, content) {
  const e164 = /^1[3-9]\d{9}$/.test(phone) ? '+86' + phone : (String(phone).startsWith('+') ? phone : '+' + phone);
  const base = String(cfg.url).replace(/\/+$/, '');
  const endpoint = /\/message$/.test(base) ? base : base + '/message';
  const res = await http(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Basic ' + Buffer.from(cfg.user + ':' + cfg.password).toString('base64')
    },
    body: JSON.stringify({ textMessage: { text: content }, phoneNumbers: [e164] })
  });
  if (res.ok) return;
  if (res.status === 401) throw new Error('旧手机短信网关认证失败（检查用户名/密码）');
  const text = await res.text().catch(() => '');
  throw new Error('旧手机短信网关返回 ' + res.status + (text ? '：' + text.slice(0, 120) : ''));
}

/** 发送验证码；未配置时抛错（调用方据此退回演示模式） */
async function send(phone, code) {
  const st = status();
  if (st.mode !== 'live') throw new Error('短信通道未配置：' + (st.reason || ''));
  const cfg = loadConfig();
  const content = (cfg.sign ? '【' + cfg.sign + '】' : '') + '您的验证码是' + code + '，5分钟内有效，请勿泄露。';
  if (cfg.provider === 'smsbao') return sendSmsbao(cfg, phone, content);
  if (cfg.provider === 'ihuyi') return sendIhuyi(cfg, phone, content);
  if (cfg.provider === 'aliyun') return sendAliyun(cfg, phone, code);
  if (cfg.provider === 'webhook') return sendWebhook(cfg, phone, code, content);
  if (cfg.provider === 'textbelt') return sendTextbelt(cfg, phone, content);
  if (cfg.provider === 'android') return sendAndroid(cfg, phone, content);
  throw new Error('不支持的短信通道：' + cfg.provider);
}

module.exports = { send, status, loadConfig, configPath };
