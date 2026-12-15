'use strict';
/** SQLite 数据层：建表 + 轻量查询助手（Node 内置 node:sqlite，无需编译依赖） */
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const DATA = process.env.TK_DATA_DIR || path.resolve(__dirname, '..', '..', 'data');
fs.mkdirSync(DATA, { recursive: true });
const DB_FILE = path.join(DATA, 'teachers-kit.db');

const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, account TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
  name TEXT NOT NULL, email TEXT, school TEXT, avatar TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens (
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS qr_logins (
  id TEXT PRIMARY KEY, ticket TEXT UNIQUE NOT NULL, status TEXT DEFAULT 'pending',
  user_id TEXT, token TEXT, used INTEGER DEFAULT 0, created_at TEXT NOT NULL,
  expire_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL,
  grade TEXT, subject TEXT, created_at TEXT NOT NULL, sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS class_teachers (
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL, user_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS student_groups (
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL, name TEXT NOT NULL,
  sort INTEGER DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL, name TEXT NOT NULL,
  code TEXT, py TEXT, group_id TEXT, parent_bound INTEGER DEFAULT 0,
  created_at TEXT NOT NULL, sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS work_kinds (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, pid TEXT DEFAULT 'ROOT',
  name TEXT NOT NULL, sort INTEGER DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS work_subjects (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL,
  sort INTEGER DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tag_groups (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, class_id TEXT,
  name TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY, group_id TEXT NOT NULL, name TEXT NOT NULL,
  is_finish INTEGER DEFAULT 0, score INTEGER, color TEXT, sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS works (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, class_id TEXT NOT NULL,
  kind_id TEXT, subject TEXT, tag_group_id TEXT,
  title TEXT NOT NULL, content TEXT, images TEXT,
  work_date TEXT, is_show INTEGER DEFAULT 1, is_show_image INTEGER DEFAULT 1,
  is_show_score INTEGER DEFAULT 1, is_show_comment INTEGER DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS work_checks (
  id TEXT PRIMARY KEY, work_id TEXT NOT NULL, student_id TEXT NOT NULL,
  tag_id TEXT, score INTEGER, comment TEXT, images TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS behaviors (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 1, type TEXT NOT NULL DEFAULT 'add',
  icon TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS behavior_records (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, class_id TEXT NOT NULL,
  student_id TEXT NOT NULL, behavior_id TEXT, behavior_name TEXT,
  score INTEGER NOT NULL, remark TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS integral_records (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, class_id TEXT NOT NULL,
  student_id TEXT NOT NULL, delta INTEGER NOT NULL, reason TEXT,
  source TEXT NOT NULL DEFAULT 'manual', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS seats (
  class_id TEXT PRIMARY KEY, layout TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS schedules (
  class_id TEXT PRIMARY KEY, layout TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY, title TEXT, content TEXT NOT NULL, pinned INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
CREATE INDEX IF NOT EXISTS idx_works_class ON works(class_id);
CREATE INDEX IF NOT EXISTS idx_checks_work ON work_checks(work_id);
CREATE INDEX IF NOT EXISTS idx_integral_stu ON integral_records(student_id);
`;

db.exec(SCHEMA);

/** 兼容旧库：按列补齐（SQLite 无 ADD COLUMN IF NOT EXISTS） */
function ensureColumn(table, col, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
  if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
ensureColumn('classes', 'invite_code', 'TEXT');
ensureColumn('classes', 'invite_parent_code', 'TEXT');
ensureColumn('behaviors', 'category', "TEXT DEFAULT '学习与课堂'");
db.exec('CREATE INDEX IF NOT EXISTS idx_behavior_class ON behavior_records(class_id);');

/** 手机号 / 角色（家长端） */
ensureColumn('users', 'phone', 'TEXT');
ensureColumn('users', 'role', "TEXT DEFAULT 'teacher'");
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON users(phone) WHERE phone IS NOT NULL AND phone <> '';");
db.exec(`
CREATE TABLE IF NOT EXISTS sms_codes (
  id TEXT PRIMARY KEY, phone TEXT NOT NULL, code TEXT NOT NULL,
  expire_at TEXT NOT NULL, used INTEGER DEFAULT 0, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sms_phone ON sms_codes(phone);
CREATE TABLE IF NOT EXISTS parent_students (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, student_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_parent_student ON parent_students(user_id, student_id);
`);

/** 生成 19 位雪花风格 ID（与原系统风格一致，纯本地） */
function id() {
  const t = BigInt(Date.now() - 1700000000000);
  const r = BigInt(Math.floor(Math.random() * 1000));
  return String(t * 1000n + r);
}
function now() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function all(sql, ...args) { return db.prepare(sql).all(...args); }
function get(sql, ...args) { return db.prepare(sql).get(...args); }
function run(sql, ...args) { return db.prepare(sql).run(...args); }
function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { db, id, now, all, get, run, tx, DB_FILE };
