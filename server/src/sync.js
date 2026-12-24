'use strict';
/**
 * 多设备同步引擎（局域网 + 可手动指定对端）：
 * - 每台设备有一份完整数据库，任何一台都能独立提供服务（互为备份/接管）
 * - 本机增删改由 SQLite trigger 写进 sync_ops；引擎定期从对端拉取新 ops 重放，并把对端 ops 记入本地日志，便于再转给第三台设备
 * - 设备用「同步码」互相识别：UDP 8898 广播指纹，只有同码设备才互相拉取；HTTP 拉取必须带同步码
 */
const dgram = require('node:dgram');
const crypto = require('node:crypto');
const { db, get, all, run } = require('./db');

const TABLES = new Set(['users', 'classes', 'class_teachers', 'student_groups', 'students', 'work_kinds', 'work_subjects',
  'tag_groups', 'tags', 'works', 'work_checks', 'behaviors', 'behavior_records', 'integral_records', 'notes',
  'seats', 'schedules', 'announcements', 'parent_students', 'parent_messages']);
const pkCol = (t) => (t === 'seats' || t === 'schedules') ? 'class_id' : 'id';

const DISCOVERY_PORT = Number(process.env.TK_SYNC_PORT || 8898);
const peers = new Map(); // deviceId -> { deviceId, ip, port, rev, lastSeen }
let selfHttpPort = 8899;
let uid = null;
let timer = null;
let working = false;
let sock = null;
let manual = [];

function deviceId() { return get("SELECT v FROM sync_meta WHERE k = 'device_id'")?.v || ''; }
function syncKey() { return get("SELECT v FROM sync_meta WHERE k = 'sync_key'")?.v || ''; }
function fp(key) { return crypto.createHash('sha1').update('tk-sync$' + (key || '')).digest('hex').slice(0, 12); }
function rev() { return get('SELECT COALESCE(MAX(rev),0) AS r FROM sync_ops').r; }

function peersList() {
  return [...peers.values()].map(p => ({ ...p, online: Date.now() - p.lastSeen < 12000 }));
}

/** 把本机现有全部数据登记为同步记录（第一次设置同步码时调用）；本地 origin_rev 为空，不会重复 */
function snapshot() {
  const dev = deviceId();
  let n = 0;
  for (const t of TABLES) {
    const rows = all(`SELECT * FROM ${t}`);
    for (const r of rows) {
      run('INSERT INTO sync_ops (origin, origin_rev, tbl, row_id, op, data, ts) VALUES (?,NULL,?,?,?,?,?)',
        dev, t, String(r[pkCol(t)]), 'upsert', JSON.stringify(r), Date.now());
      n++;
    }
  }
  return n;
}

/** 清空本机业务数据（加入别人的同步网络时用，清完再从对端拉全量） */
function wipe() {
  db.exec('UPDATE sync_flags SET apply = 1 WHERE id = 1');
  try {
    for (const t of TABLES) db.exec(`DELETE FROM ${t}`);
    db.exec('DELETE FROM sync_ops');
    db.exec('DELETE FROM sync_rows');
  } finally {
    db.exec('UPDATE sync_flags SET apply = 0 WHERE id = 1');
  }
}

function setKey(key, { wipeLocal = false } = {}) {
  const k = String(key || '').trim().toUpperCase();
  if (k.length < 4) throw new Error('同步码至少 4 位');
  const had = syncKey();
  if (wipeLocal) wipe();
  run("INSERT INTO sync_meta (k, v) VALUES ('sync_key', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k);
  if (!wipeLocal && !had) snapshot();
  peers.clear();
  return { key: k, fp: fp(k) };
}
function newKey() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

function applyOps(ops) {
  const dev = deviceId();
  let applied = 0;
  db.exec('UPDATE sync_flags SET apply = 1 WHERE id = 1');
  try {
    for (const op of ops) {
      if (!op || op.origin === dev || !TABLES.has(op.tbl)) continue;
      if (get('SELECT 1 x FROM sync_ops WHERE origin = ? AND origin_rev = ?', op.origin, op.rev)) continue;
      const pk = pkCol(op.tbl);
      const existing = get('SELECT ts FROM sync_rows WHERE tbl = ? AND row_id = ?', op.tbl, String(op.row_id));
      const newer = op.ts >= (existing?.ts || 0);
      if (newer) {
        try {
          if (op.op === 'delete') {
            run(`DELETE FROM ${op.tbl} WHERE ${pk} = ?`, op.row_id);
          } else {
            const data = JSON.parse(op.data || '{}');
            const cols = db.prepare(`PRAGMA table_info(${op.tbl})`).all().map(c => c.name);
            const keys = Object.keys(data).filter(k => cols.includes(k));
            if (keys.length) {
              run(`INSERT OR REPLACE INTO ${op.tbl} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
                ...keys.map(k => data[k]));
            }
          }
          run('INSERT INTO sync_rows (tbl, row_id, ts) VALUES (?,?,?) ON CONFLICT(tbl,row_id) DO UPDATE SET ts = excluded.ts',
            op.tbl, String(op.row_id), op.ts);
          applied++;
        } catch (e) {
          console.error('[sync] 应用失败', op.tbl, op.row_id, e.message);
        }
      }
      run('INSERT INTO sync_ops (origin, origin_rev, tbl, row_id, op, data, ts) VALUES (?,?,?,?,?,?,?)',
        op.origin, op.rev, op.tbl, op.row_id, op.op, op.data, op.ts);
    }
  } finally {
    db.exec('UPDATE sync_flags SET apply = 0 WHERE id = 1');
  }
  return applied;
}

async function pull(host, port, key) {
  const cur = Number(get('SELECT v FROM sync_meta WHERE k = ?', 'cursor:' + host + ':' + port)?.v || 0);
  const r = await fetch(`http://${host}:${port}/api/sync/ops?since=${cur}&limit=500`, {
    headers: { 'x-tk-sync': key },
    signal: AbortSignal.timeout(4000)
  });
  if (!r.ok) return 0;
  const j = await r.json();
  if (j.code !== 0) return 0;
  const ops = j.data?.ops || [];
  if (ops.length) {
    try {
      applyOps(ops);
      const next = Math.max(cur, ...ops.map(o => o.rev));
      run("INSERT INTO sync_meta (k, v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", 'cursor:' + host + ':' + port, String(next));
    } catch (e) {
      console.error('[sync] 拉取应用失败', host, port, e.message);
      throw e;
    }
  }
  return ops.length;
}

async function tick() {
  if (working) return;
  const key = syncKey();
  if (!key) return;
  working = true;
  try {
    // 自动发现到的对端（同指纹）与手动对端一起拉取
    const targets = [];
    for (const p of peersList()) if (p.online) targets.push([p.ip, p.port]);
    for (const [h, p] of manual) targets.push([h, p]);
    for (const [h, p] of targets) {
      try { await pull(h, p, key); } catch (e) { console.error('[sync] 拉取失败', h, p, e.message); /* 对端暂时不可用，下轮再试 */ }
    }
  } finally {
    working = false;
  }
}

function announce() {
  if (!sock) return;
  const key = syncKey();
  const msg = Buffer.from(JSON.stringify({
    tk: 1, device: deviceId(), port: selfHttpPort, rev: rev(), fp: fp(key)
  }));
  for (const dst of ['127.0.0.1', '255.255.255.255']) {
    try { sock.send(msg, DISCOVERY_PORT, dst); } catch (e) { /* 忽略 */ }
  }
}

function start({ port = 8899 } = {}) {
  selfHttpPort = port;
  if (timer) return;
  uid = deviceId();

  manual = String(process.env.TK_SYNC_PEERS || '').split(';').map(s => s.trim()).filter(Boolean)
    .map(s => { const [h, p] = s.split(':'); return [h, Number(p || 8899)]; });

  try {
    sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    sock.on('error', (e) => console.error('[sync] UDP', e.message));
    sock.on('message', (buf, rinfo) => {
      let m = null;
      try { m = JSON.parse(buf.toString('utf8')); } catch { return; }
      if (!m || m.tk !== 1 || !m.device || m.device === uid) return;
      const key = syncKey();
      if (!key || m.fp !== fp(key)) return;
      peers.set(m.device, { deviceId: m.device, ip: rinfo.address, port: m.port, rev: m.rev, lastSeen: Date.now() });
    });
    sock.bind(DISCOVERY_PORT, () => {
      try { sock.setBroadcast(true); } catch (e) { /* 忽略 */ }
      announce();
    });
  } catch (e) {
    console.error('[sync] 发现服务启动失败', e.message);
  }

  timer = setInterval(() => { announce(); tick(); }, 2500);
  timer.unref?.();
  console.log(`  多设备同步：${syncKey() ? '已开启（指纹 ' + fp(syncKey()) + '）' : '未设置同步码'}${manual.length ? ' · 手动对端 ' + manual.length + ' 个' : ''}`);
}

function stop() {
  if (timer) { clearInterval(timer); timer = null; }
  if (sock) { try { sock.close(); } catch {} sock = null; }
}

module.exports = { start, stop, tick, setKey, newKey, syncKey, fp, rev, snapshot, wipe, applyOps, peersList, deviceId };
