'use strict';
/**
 * 兼容数据层：当运行环境没有 node:sqlite（Node 18 / 安卓 nodejs-mobile）时，
 * 用 sql.js（内联 wasm，单文件）提供与 DatabaseSync 相同的同步接口：
 *   db.exec(sql) / db.prepare(sql).all()/get()/run() / db.close()
 * 初始化是异步的（createDatabase 返回 Promise）；初始化完成后所有调用都是同步的，
 * 数据文件与 node:sqlite 共用同一个 SQLite 文件，两边可互相读写。
 */
const fs = require('node:fs');

let SQLPromise = null;
function loadSQL() {
  if (!SQLPromise) {
    const init = require('./vendor/sql-wasm-inline.js');
    SQLPromise = init();
  }
  return SQLPromise;
}

const dbs = new Set();
function norm(v) {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'bigint') return Number(v);
  return v;
}

class Statement {
  constructor(conn, sql) { this.conn = conn; this.sql = sql; }
  all(...args) {
    const st = this.conn.raw.prepare(this.sql);
    try {
      if (args.length) st.bind(args.map(norm));
      const out = [];
      while (st.step()) out.push(st.getAsObject());
      return out;
    } finally { st.free(); }
  }
  get(...args) { return this.all(...args)[0]; }
  run(...args) {
    const st = this.conn.raw.prepare(this.sql);
    try {
      if (args.length) st.bind(args.map(norm));
      st.step();
    } finally { st.free(); }
    const changes = this.conn.raw.getRowsModified();
    let last = 0;
    try {
      const r = this.conn.raw.exec('SELECT last_insert_rowid() AS id');
      last = Number(r?.[0]?.values?.[0]?.[0] ?? 0);
    } catch (e) { /* 忽略 */ }
    this.conn.markDirty();
    return { changes, lastInsertRowid: last };
  }
}

class Database {
  constructor(raw, file) {
    this.raw = raw;
    this.file = file;
    this._dirty = false;
    this._timer = null;
    dbs.add(this);
  }
  markDirty() {
    this._dirty = true;
    if (!this._timer) {
      this._timer = setTimeout(() => { this._timer = null; this.flush(); }, 100);
      if (this._timer.unref) this._timer.unref();
    }
  }
  flush() {
    if (!this._dirty || !this.file) return;
    this._dirty = false;
    try {
      const data = this.raw.export();
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, Buffer.from(data));
      fs.renameSync(tmp, this.file);
    } catch (e) { console.error('[db] 保存失败', e.message); }
  }
  exec(sql) {
    this.raw.exec(sql);
    this.markDirty();
  }
  prepare(sql) { return new Statement(this, sql); }
  close() { this.flush(); this.raw.close(); dbs.delete(this); }
}

async function createDatabase(file) {
  const SQL = await loadSQL();
  const bytes = fs.existsSync(file) ? fs.readFileSync(file) : null;
  const raw = bytes && bytes.length ? new SQL.Database(new Uint8Array(bytes)) : new SQL.Database();
  return new Database(raw, file);
}

function flushAll() {
  for (const d of dbs) { try { d.flush(); } catch (e) { /* 忽略 */ } }
}
process.on('exit', flushAll);
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => { flushAll(); process.exit(0); });
}

module.exports = { createDatabase };
