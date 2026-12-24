'use strict';
const { all, get, run, id, now, tx } = require('../db');
const { classAccess, accessibleClassIds, isAdmin } = require('../access');

/** 预设行为库：与原站四分类保持一致 */
const PRESETS = {
  '学习与课堂': [
    ['未交作业', -2], ['扰乱课堂', -3], ['作业敷衍', -2], ['做小动作', -2], ['上课走神', -2],
    ['忘带学具', -1], ['抄袭作业', -5], ['数字创新', 2], ['作品创新', 3], ['课外阅读', 2],
    ['分享学法', 2], ['笔记工整', 1], ['测验满分', 5], ['成绩进步', 3], ['作业优秀', 2],
    ['答问精彩', 3], ['主动答问', 2]
  ],
  '纪律与礼仪': [
    ['主动问好', 1], ['全程专注', 2], ['课前就绪', 1], ['诚实守信', 3], ['随意插话', -1],
    ['传播谣言', -3], ['嘲笑他人', -3], ['仪容不整', -1], ['顶撞师长', -5], ['说脏话', -3],
    ['说小话', -2], ['迟到早退', -1], ['化解矛盾', 3], ['耐心倾听', 2], ['用语文明', 1]
  ],
  '集体与公物': [
    ['拒绝分工', -2], ['争抢功劳', -2], ['消极活动', -2], ['浪费资源', -1], ['扰乱集体', -3],
    ['乱丢垃圾', -2], ['值日失职', -2], ['破坏公物', -5], ['幕后贡献', 2], ['鼓励同伴', 2],
    ['公平裁判', 2], ['组织活动', 3], ['维护公物', 3], ['捡拾垃圾', 2], ['值日优秀', 2],
    ['主动值日', 2], ['为班争光', 5]
  ],
  '安全与品行': [
    ['主动助人', 2], ['追逐打闹', -3], ['辨别谣言', 3], ['善用网络', 2], ['善意提醒', 1],
    ['柜位整洁', 1], ['有序取餐', 1], ['爱惜粮食', 1], ['谦让互助', 2], ['勇于认错', 2],
    ['危险游戏', -5], ['传播游戏', -3], ['滥用设备', -3], ['物品乱放', -1], ['路队散漫', -1],
    ['浪费食物', -2], ['欺负同学', -5], ['打架斗殴', -10]
  ]
};

const ICONS = { positive: '⭐', negative: '⚠️' };

function ensureDefaults(userId) {
  const existing = new Set(all('SELECT name FROM behaviors WHERE owner_id = ?', userId).map(r => r.name));
  const missing = [];
  for (const [category, items] of Object.entries(PRESETS)) {
    for (const [name, score] of items) {
      if (!existing.has(name)) missing.push([category, name, score]);
    }
  }
  if (!missing.length) return;
  tx(() => {
    for (const [category, name, score] of missing) {
      run('INSERT INTO behaviors (id, owner_id, name, score, type, icon, category, created_at) VALUES (?,?,?,?,?,?,?,?)',
        id(), userId, name, Math.abs(score), score >= 0 ? 'add' : 'sub', ICONS[score >= 0 ? 'positive' : 'negative'], category, now());
    }
  });
}

module.exports = (route) => {
  route('GET', '/api/behaviors', ({ user, query }) => {
    ensureDefaults(user.id);
    const cat = query.get('category');
    const rows = cat
      ? all('SELECT * FROM behaviors WHERE owner_id = ? AND category = ? ORDER BY created_at', user.id, cat)
      : all('SELECT * FROM behaviors WHERE owner_id = ? ORDER BY created_at', user.id);
    return rows;
  });

  route('GET', '/api/behaviors/categories', ({ user }) => {
    ensureDefaults(user.id);
    return all('SELECT category AS name, COUNT(*) AS count FROM behaviors WHERE owner_id = ? GROUP BY category ORDER BY MIN(created_at)', user.id);
  });

  route('POST', '/api/behaviors', ({ user, body }) => {
    const name = String(body.name || '').trim();
    if (!name) throw new Error('行为名称不能为空');
    const score = Math.abs(Number(body.score || 1));
    const bid = id();
    run('INSERT INTO behaviors (id, owner_id, name, score, type, icon, category, created_at) VALUES (?,?,?,?,?,?,?,?)',
      bid, user.id, name, score, body.type === 'sub' ? 'sub' : 'add', body.icon || '⭐',
      String(body.category || '学习与课堂'), now());
    return get('SELECT * FROM behaviors WHERE id = ?', bid);
  });

  route('PUT', '/api/behaviors/:id', ({ user, params, body }) => {
    const b = get('SELECT * FROM behaviors WHERE id = ? AND owner_id = ?', params.id, user.id);
    if (!b) throw new Error('行为不存在');
    run('UPDATE behaviors SET name = ?, score = ?, type = ?, icon = ?, category = ? WHERE id = ?',
      String(body.name ?? b.name).trim(), Math.abs(Number(body.score ?? b.score)),
      body.type === 'sub' ? 'sub' : (body.type === 'add' ? 'add' : b.type), body.icon || b.icon,
      String(body.category ?? b.category ?? '学习与课堂'), b.id);
    return get('SELECT * FROM behaviors WHERE id = ?', b.id);
  });

  route('DELETE', '/api/behaviors/:id', ({ user, params }) => {
    run('DELETE FROM behaviors WHERE id = ? AND owner_id = ?', params.id, user.id);
    return true;
  });

  route('POST', '/api/behaviors/bulk', ({ user, body }) => {
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) throw new Error('没有可导入的行为');
    const category = String(body.category || '学习与课堂');
    let n = 0;
    tx(() => {
      for (const it of items.slice(0, 300)) {
        const name = String(it.name || '').trim();
        if (!name) continue;
        const score = Math.abs(Number(it.score || 1)) || 1;
        const type = it.type === 'sub' ? 'sub' : (it.type === 'redeem' ? 'redeem' : 'add');
        run('INSERT INTO behaviors (id, owner_id, name, score, type, icon, category, created_at) VALUES (?,?,?,?,?,?,?,?)',
          id(), user.id, name, score, type, type === 'sub' ? '⚠️' : '⭐', category, now());
        n++;
      }
    });
    return { imported: n };
  });

  /** 清空某班级/时间范围内的行为流水（不含作业分） */
  route('POST', '/api/behaviors/clear', ({ user, body }) => {
    const classId = String(body.classId || '');
    classAccess(user, classId);
    const from = body.from ? body.from + ' 00:00:00' : '0000-00-00 00:00:00';
    const to = body.to ? body.to + ' 23:59:59' : '9999-12-31 23:59:59';
    tx(() => {
      run('DELETE FROM behavior_records WHERE class_id = ? AND created_at BETWEEN ? AND ?',
        classId, from, to);
      run("DELETE FROM integral_records WHERE class_id = ? AND source = 'behavior' AND created_at BETWEEN ? AND ?",
        classId, from, to);
    });
    return true;
  });

  // 给一批学生记一次行为
  route('POST', '/api/behaviors/apply', ({ user, body }) => {
    const classId = String(body.classId || '');
    classAccess(user, classId);
    const behavior = get('SELECT * FROM behaviors WHERE id = ?', body.behaviorId);
    if (!behavior) throw new Error('行为项不存在');
    if (!isAdmin(user) && behavior.owner_id !== user.id) throw new Error('行为项不存在');
    const ids = Array.isArray(body.studentIds) ? body.studentIds : [];
    if (!ids.length) throw new Error('请选择学生');
    const delta = (behavior.type === 'sub' || behavior.type === 'redeem') ? -behavior.score : behavior.score;
    let applied = 0;
    tx(() => {
      for (const sid of ids) {
        const stu = get('SELECT id FROM students WHERE id = ? AND class_id = ?', sid, classId);
        if (!stu) continue;
        run(`INSERT INTO behavior_records (id, owner_id, class_id, student_id, behavior_id, behavior_name, score, remark, created_at)
             VALUES (?,?,?,?,?,?,?,?,?)`,
          id(), user.id, classId, sid, behavior.id, behavior.name, delta, body.remark || '', now());
        run(`INSERT INTO integral_records (id, owner_id, class_id, student_id, delta, reason, source, created_at)
             VALUES (?,?,?,?,?,?,?,?)`,
          id(), user.id, classId, sid, delta, behavior.name, 'behavior', now());
        applied++;
      }
    });
    return { applied, delta };
  });

  route('GET', '/api/behaviors/records', ({ user, query }) => {
    const cond = [], args = [];
    if (query.get('classId')) {
      classAccess(user, query.get('classId'));
      cond.push('r.class_id = ?'); args.push(query.get('classId'));
    } else {
      const ids = accessibleClassIds(user);
      if (!ids.length) return [];
      cond.push(`r.class_id IN (${ids.map(() => '?').join(',')})`); args.push(...ids);
    }
    if (query.get('studentId')) {
      const stu = get('SELECT class_id FROM students WHERE id = ?', query.get('studentId'));
      if (!stu) throw new Error('学生不存在');
      classAccess(user, stu.class_id);
      cond.push('r.student_id = ?'); args.push(query.get('studentId'));
    }
    if (query.get('category')) { cond.push('b.category = ?'); args.push(query.get('category')); }
    if (query.get('from')) { cond.push('r.created_at >= ?'); args.push(query.get('from') + ' 00:00:00'); }
    if (query.get('to')) { cond.push('r.created_at <= ?'); args.push(query.get('to') + ' 23:59:59'); }
    return all(`SELECT r.*, s.name AS student_name, s.code AS student_code, b.category
      FROM behavior_records r
      LEFT JOIN students s ON s.id = r.student_id
      LEFT JOIN behaviors b ON b.id = r.behavior_id
      WHERE ${cond.join(' AND ')} ORDER BY r.created_at DESC LIMIT 500`, ...args);
  });

  route('DELETE', '/api/behaviors/records/:id', ({ user, params }) => {
    const r = get('SELECT * FROM behavior_records WHERE id = ?', params.id);
    if (!r) throw new Error('记录不存在');
    classAccess(user, r.class_id);
    tx(() => {
      run('DELETE FROM behavior_records WHERE id = ?', r.id);
      run(`DELETE FROM integral_records WHERE student_id = ? AND source = 'behavior' AND reason = ? AND created_at = ?`,
        r.student_id, r.behavior_name, r.created_at);
    });
    return true;
  });

  // 行为排行
  route('GET', '/api/behaviors/rank', ({ user, query }) => {
    const classId = query.get('classId');
    classAccess(user, classId);
    const from = query.get('from'), to = query.get('to');
    const cond = ['r.class_id = ?'];
    const args = [classId];
    if (from) { cond.push('r.created_at >= ?'); args.push(from + ' 00:00:00'); }
    if (to) { cond.push('r.created_at <= ?'); args.push(to + ' 23:59:59'); }
    return all(`SELECT s.id AS student_id, s.name, s.code, SUM(r.score) AS total, COUNT(r.id) AS times
      FROM behavior_records r JOIN students s ON s.id = r.student_id
      WHERE ${cond.join(' AND ')}
      GROUP BY r.student_id ORDER BY total DESC`, ...args);
  });

  // 行为汇总（表扬 / 待改进 / 兑换）
  route('GET', '/api/behaviors/summary', ({ user, query }) => {
    const classId = query.get('classId');
    classAccess(user, classId);
    const rows = all(`SELECT SUM(CASE WHEN score > 0 THEN score ELSE 0 END) AS praise,
        SUM(CASE WHEN score < 0 THEN -score ELSE 0 END) AS improve, COUNT(*) AS total
      FROM behavior_records WHERE class_id = ?`, classId);
    return rows[0];
  });
};
