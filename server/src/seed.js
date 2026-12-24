'use strict';
/** 首次启动时写入演示数据（已存在则跳过） */
const crypto = require('node:crypto');
const { get, run, id, now } = require('./db');

function hash(pwd) { return crypto.createHash('sha256').update('tk$' + pwd).digest('hex'); }

const NOTICE = `📢 网页版更新公告
一、作业详情页 · 名单展示全新升级
1、学生卡片流式布局，屏幕多宽自动铺多少列；
2、新增「卡片布局设置」，卡片宽度、内边距、间距、字号随意调，自动记住；
3、长姓名自动省略号，悬停查看全名，分数固定右侧；
4、状态栏可折叠，学生名单区域立刻变大。
二、课堂随机抽查 · 大改版
1、「开始抽查」一键直抽，设置即调即存，分组支持多选；
2、卡片四种样式：纸牌 / 蓝卡 / 黑板 / 渐变；
3、语音播报，抽到谁念到谁。
三、分析中心 · 细节优化
1、学生名列宽随长姓名自适应；
2、导出报表不再生成空的拆分区。`;

function ensureDemo() {
  if (get('SELECT id FROM users LIMIT 1')) return;
  const uid = id();
  run('INSERT INTO users (id, account, password, name, school, created_at) VALUES (?,?,?,?,?,?)',
    uid, 'demo', hash('123456'), '演示老师', '示范小学', now());

  const cid = id();
  run('INSERT INTO classes (id, owner_id, name, grade, subject, created_at, invite_code, invite_parent_code) VALUES (?,?,?,?,?,?,?,?)',
    cid, uid, '三年级二班', '三年级', '语文', now(), 'TEACH1', 'PARENT1');

  const g1 = id(), g2 = id();
  run('INSERT INTO student_groups (id, class_id, name, sort, created_at) VALUES (?,?,?,?,?)', g1, cid, '第一组', 0, now());
  run('INSERT INTO student_groups (id, class_id, name, sort, created_at) VALUES (?,?,?,?,?)', g2, cid, '第二组', 1, now());

  const names = ['张小雨', '李思远', '王浩然', '赵一诺', '陈嘉怡', '刘子轩', '周语桐', '吴梓萱', '徐铭泽', '孙可欣'];
  const py = ['zhangxiaoyu', 'lisiyuan', 'wanghaoran', 'zhaoyinuo', 'chenjiayi', 'liuzixuan', 'zhouyutong', 'wuzixuan', 'xumingze', 'sunkexin'];
  names.forEach((n, i) => {
    run('INSERT INTO students (id, class_id, name, code, py, group_id, parent_bound, created_at, sort) VALUES (?,?,?,?,?,?,?,?,?)',
      id(), cid, n, String(i + 1).padStart(2, '0'), py[i], i < 5 ? g1 : g2, i % 3 === 0 ? 1 : 0, now(), i);
  });

  const tg = id();
  run('INSERT INTO tag_groups (id, owner_id, class_id, name, created_at) VALUES (?,?,?,?,?)', tg, uid, cid, '常规作业状态', now());
  ['未交', '已交', '优秀', '需订正'].forEach((t, i) => {
    run('INSERT INTO tags (id, group_id, name, is_finish, sort) VALUES (?,?,?,?,?)',
      id(), tg, t, t === '已交' || t === '优秀' ? 1 : 0, i);
  });

  const kid = id();
  run('INSERT INTO work_kinds (id, owner_id, pid, name, sort, created_at) VALUES (?,?,?,?,?,?)',
    kid, uid, 'ROOT', '常规作业', 0, now());
  const sid = id();
  run('INSERT INTO work_subjects (id, owner_id, name, sort, created_at) VALUES (?,?,?,?,?)', sid, uid, '语文', 0, now());

  const wid = id();
  run(`INSERT INTO works (id, owner_id, class_id, kind_id, subject, tag_group_id, title, content, images,
       work_date, is_show, is_show_image, is_show_score, is_show_comment, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    wid, uid, cid, kid, '语文', tg, '第一单元 生字抄写', '抄写第 1-3 课生字，每字两遍，家长签字。', '',
    now().slice(0, 10), 1, 1, 1, 1, now());

  console.log('  已写入演示数据：账号 demo / 密码 123456');
}

function ensureExtras() {
  if (!get('SELECT id FROM announcements LIMIT 1')) {
    run('INSERT INTO announcements (id, title, content, pinned, created_at) VALUES (?,?,?,?,?)',
      id(), '网页端更新公告', NOTICE, 1, '2026-10-10 09:00:00');
  }
  const uid = get('SELECT id FROM users LIMIT 1')?.id;
  if (uid && !get('SELECT id FROM notes LIMIT 1')) {
    run('INSERT INTO notes (id, owner_id, content, status, created_at) VALUES (?,?,?,?,?)', id(), uid, '准备第二单元生字卡片', 'todo', now());
    run('INSERT INTO notes (id, owner_id, content, status, created_at) VALUES (?,?,?,?,?)', id(), uid, '整理上周作业完成率', 'doing', now());
    run('INSERT INTO notes (id, owner_id, content, status, created_at) VALUES (?,?,?,?,?)', id(), uid, '下载家长会模板', 'done', now());
  }
}

/** 管理员账号：只创建一个；密码可用 TK_ADMIN_PASSWORD 指定，否则首次启动随机生成并写入 data/admin-credentials.txt */
function ensureAdmin() {
  if (get("SELECT id FROM users WHERE role = 'admin' LIMIT 1")) return;
  const fs = require('node:fs');
  const path = require('node:path');
  const account = String(process.env.TK_ADMIN_ACCOUNT || 'admin').trim().toLowerCase();
  // 若该账号已被教师注册，避免冲突，改用 admin_<n>
  let acct = account;
  for (let i = 2; get('SELECT id FROM users WHERE LOWER(account) = ?', acct); i++) acct = account + i;
  const passEnv = process.env.TK_ADMIN_PASSWORD ? String(process.env.TK_ADMIN_PASSWORD) : '';
  const password = passEnv || crypto.randomBytes(6).toString('hex');
  const uid = 'a' + crypto.createHash('sha256').update('tk-admin$' + acct).digest('hex').slice(0, 16);
  run('INSERT INTO users (id, account, password, name, role, created_at) VALUES (?,?,?,?,?,?)',
    uid, acct, hash(password), '管理员', 'admin', now());
  if (!passEnv) {
    try {
      const dir = path.join(__dirname, '..', '..', 'data');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'admin-credentials.txt'),
        `账号：${acct}\r\n密码：${password}\r\n（首次启动随机生成；可用环境变量 TK_ADMIN_PASSWORD 指定）\r\n`, 'utf8');
    } catch (e) { /* ignore */ }
    console.log(`  已创建管理员账号：${acct} / 密码 ${password}（已写入 data/admin-credentials.txt）`);
  } else {
    console.log(`  已创建管理员账号：${acct}（密码来自 TK_ADMIN_PASSWORD）`);
  }
}

module.exports = function seed() {
  ensureDemo();
  ensureExtras();
  ensureAdmin();
};
