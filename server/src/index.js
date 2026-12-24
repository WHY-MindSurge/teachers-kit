'use strict';
/** 教师工作台 · 本地服务入口 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { get, initDb } = require('./db');
const { json, error } = require('./http');

const PORT = Number(process.env.PORT || 8899);
const ROOT = path.resolve(__dirname, '..', '..');
const DIST = path.resolve(process.env.TK_WEB_DIR || path.join(ROOT, 'app', 'dist'));

const routes = [];
function route(method, pattern, handler) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:[^/]+/g, m => { keys.push(m.slice(1)); return '([^/]+)'; }) + '/?$');
  routes.push({ method: method.toUpperCase(), re, keys, handler });
}
function matchRoute(method, pathname) {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.re.exec(pathname);
    if (m) {
      const params = {};
      r.keys.forEach((k, i) => params[k] = decodeURIComponent(m[i + 1]));
      return { handler: r.handler, params };
    }
  }
  return null;
}

function auth(req) {
  const h = req.headers['authorization'] || '';
  const token = h.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const row = get('SELECT user_id FROM tokens WHERE token = ?', token);
  if (!row) return null;
  return get('SELECT id, account, name, email, school, avatar, phone, role, created_at FROM users WHERE id = ?', row.user_id);
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.csv': 'text/csv; charset=utf-8'
};

function serveStatic(req, res, pathname) {
  const base = DIST;
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^[/\\]+/, '');
  let file = path.resolve(base, rel);
  if (file !== base && !file.startsWith(base + path.sep)) return error(res, 'forbidden', 403);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    const idx = path.join(DIST, 'index.html');
    if (fs.existsSync(idx)) return send(res, 200, 'text/html; charset=utf-8', fs.readFileSync(idx));
    return error(res, '前端未构建，请先在 app/ 目录执行 npm run build', 404);
  }
  send(res, 200, MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', fs.readFileSync(file));
}
function send(res, status, type, body) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(new Error('请求体不是合法 JSON')); }
    });
    req.on('error', reject);
  });
}

// 注册业务路由
require('./api/auth')(route);
require('./api/classes')(route);
require('./api/students')(route);
require('./api/works')(route);
require('./api/behavior')(route);
require('./api/integral')(route);
require('./api/stats')(route);
require('./api/misc')(route);
require('./api/parent')(route);
require('./api/sync')(route);
require('./api/messages')(route);
require('./api/admin')(route);

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const pathname = u.pathname;
  try {
    if (pathname.startsWith('/api/')) {
      const m = matchRoute(req.method, pathname);
      if (!m) return error(res, '接口不存在', 404);
      const ctx = { req, res, query: u.searchParams, params: m.params, user: null, body: {} };
      if (req.method !== 'GET' && req.method !== 'HEAD') ctx.body = await readJson(req);
const needAuth = !(/^\/api\/auth\/(login|register|register-teacher|send-code|login-code|login-invite|sms-status|qr-create|qr-poll)$/.test(pathname) || pathname === '/api/system/addresses' || /^\/api\/(health|sync\/ops)$/.test(pathname));
      if (needAuth) {
        ctx.user = auth(req);
        if (!ctx.user) return error(res, '登录已过期，请重新登录', 401);
      }
      const out = await m.handler(ctx);
      if (out !== undefined) json(res, out);
      return;
    }
    return serveStatic(req, res, pathname);
  } catch (e) {
    console.error('[api]', pathname, e);
    return error(res, e.message || '服务器异常', 500);
  }
});

initDb().then(startServer).catch((e) => {
  console.error('[db] 初始化失败', e);
  process.exit(1);
});

function startServer() {
  require('./seed')();

  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.log(`\n  端口 ${PORT} 已被占用。`);
      console.log(`  如果服务本来就在运行，直接打开 http://127.0.0.1:${PORT} 即可；`);
      console.log(`  否则先关掉占用端口的程序，或用 PORT=8900 node server/src/index.js 换端口启动。\n`);
      process.exit(0);
    }
    throw e;
  });

  server.listen(PORT, process.env.TK_HOST || '127.0.0.1', () => {
    console.log(`\n  教师工作台已启动 → http://127.0.0.1:${PORT}\n`);
    try { require('./sync').start({ port: PORT }); } catch (e) { console.error('[sync] 启动失败', e.message); }
  });
}

module.exports = { server, get port() { return server.address()?.port || PORT; } };
