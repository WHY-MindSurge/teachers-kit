'use strict';
const { all, get } = require('../db');

module.exports = (route) => {
  route('GET', '/api/stats/overview', ({ user }) => {
    const classCount = get('SELECT COUNT(*) AS n FROM classes WHERE owner_id = ?', user.id).n;
    const studentCount = get(`SELECT COUNT(*) AS n FROM students s JOIN classes c ON c.id = s.class_id WHERE c.owner_id = ?`, user.id).n;
    const workCount = get('SELECT COUNT(*) AS n FROM works WHERE owner_id = ?', user.id).n;
    const recentWorks = all(`SELECT w.*, c.name AS class_name FROM works w LEFT JOIN classes c ON c.id = w.class_id
      WHERE w.owner_id = ? ORDER BY w.created_at DESC LIMIT 5`, user.id);
    const pending = get(`SELECT COUNT(*) AS n FROM work_checks c JOIN works w ON w.id = c.work_id WHERE w.owner_id = ?`, user.id).n;
    const integral = get('SELECT COALESCE(SUM(delta),0) AS n FROM integral_records WHERE owner_id = ?', user.id).n;
    const feed = all(`SELECT r.*, s.name AS student_name, c.name AS class_name
      FROM integral_records r LEFT JOIN students s ON s.id = r.student_id LEFT JOIN classes c ON c.id = r.class_id
      WHERE r.owner_id = ? ORDER BY r.created_at DESC LIMIT 10`, user.id);
    const classes = all('SELECT id, name FROM classes WHERE owner_id = ? ORDER BY sort, created_at DESC', user.id);
    return { classCount, studentCount, workCount, pending, integral, recentWorks, feed, classes };
  });

  // 分析中心
  route('GET', '/api/stats/report', ({ user, query }) => {
    const classId = query.get('classId');
    if (!classId) throw new Error('请先选择班级');
    const cls = get('SELECT * FROM classes WHERE id = ? AND owner_id = ?', classId, user.id);
    if (!cls) throw new Error('班级不存在');
    const students = all('SELECT * FROM students WHERE class_id = ? ORDER BY code', classId);
    const cond = ['class_id = ?'];
    const args = [classId];
    if (query.get('subject')) { cond.push('subject = ?'); args.push(query.get('subject')); }
    if (query.get('kindId')) { cond.push('kind_id = ?'); args.push(query.get('kindId')); }
    if (query.get('from')) { cond.push('work_date >= ?'); args.push(query.get('from')); }
    if (query.get('to')) { cond.push('work_date <= ?'); args.push(query.get('to')); }
    const works = all(`SELECT * FROM works WHERE ${cond.join(' AND ')} ORDER BY work_date DESC, created_at DESC`, ...args);
    const checks = all(`SELECT c.* FROM work_checks c JOIN works w ON w.id = c.work_id WHERE w.class_id = ?`, classId);

    // 每份作业的完成情况
    const workStats = works.map(w => {
      const cs = checks.filter(c => c.work_id === w.id);
      const finished = cs.filter(c => c.tag_id).length;
      return {
        id: w.id, title: w.title, date: w.work_date,
        checked: cs.length, finished,
        rate: students.length ? Math.round(finished / students.length * 100) : 0
      };
    });

    // 状态分布
    const tagNames = new Map();
    for (const w of works) {
      if (!w.tag_group_id) continue;
      for (const t of all('SELECT * FROM tags WHERE group_id = ?', w.tag_group_id)) tagNames.set(t.id, t.name);
    }
    const tagMap = new Map();
    for (const c of checks) {
      if (!c.tag_id) continue;
      const name = tagNames.get(c.tag_id) || '其他';
      tagMap.set(name, (tagMap.get(name) || 0) + 1);
    }
    const tagDistribution = [...tagMap.entries()].map(([name, value]) => ({ name, value }));

    // 分数段
    const buckets = [0, 0, 0, 0, 0]; // <60,60-69,70-79,80-89,90-100
    for (const c of checks) {
      if (c.score === null || c.score === undefined || c.score === '') continue;
      const s = Number(c.score);
      if (s < 60) buckets[0]++; else if (s < 70) buckets[1]++; else if (s < 80) buckets[2]++; else if (s < 90) buckets[3]++; else buckets[4]++;
    }
    const scoreSections = ['<60', '60-69', '70-79', '80-89', '90-100'].map((label, i) => ({ label, value: buckets[i] }));

    // 学生排名（积分）
    const ranking = all(`SELECT s.id, s.name, s.code,
        COALESCE((SELECT SUM(delta) FROM integral_records r WHERE r.student_id = s.id), 0) AS total
      FROM students s WHERE s.class_id = ? ORDER BY total DESC`, classId);

    // 行为分布
    const behaviorTop = all(`SELECT behavior_name AS name, COUNT(*) AS value, SUM(score) AS score
      FROM behavior_records WHERE class_id = ? GROUP BY behavior_name ORDER BY value DESC LIMIT 8`, classId);

    // 趋势：最近 10 次作业的完成率
    const trend = workStats.slice(0, 10).reverse().map(w => ({ date: w.date || '', value: w.rate, title: w.title }));

    return {
      class: cls, studentCount: students.length, workCount: works.length,
      workStats, tagDistribution, scoreSections, ranking, behaviorTop, trend
    };
  });
};
