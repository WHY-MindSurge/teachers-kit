'use strict';
const { all, get } = require('../db');
const { classAccess, accessibleClassIds, isAdmin } = require('../access');

module.exports = (route) => {
  route('GET', '/api/stats/overview', ({ user }) => {
    const ids = accessibleClassIds(user);
    const inIds = (col) => ids.length ? `${col} IN (${ids.map(() => '?').join(',')})` : '0';
    const classCount = ids.length;
    const studentCount = ids.length
      ? get(`SELECT COUNT(*) AS n FROM students WHERE ${inIds('class_id')}`, ...ids).n : 0;
    const workCount = ids.length
      ? get(`SELECT COUNT(*) AS n FROM works WHERE ${inIds('class_id')}`, ...ids).n : 0;
    const recentWorks = ids.length
      ? all(`SELECT w.*, c.name AS class_name, u.name AS creator_name FROM works w
          LEFT JOIN classes c ON c.id = w.class_id LEFT JOIN users u ON u.id = w.owner_id
          WHERE ${inIds('w.class_id')} ORDER BY w.created_at DESC LIMIT 5`, ...ids) : [];
    const pending = ids.length
      ? get(`SELECT COUNT(*) AS n FROM work_checks ck JOIN works w ON w.id = ck.work_id
          WHERE ${inIds('w.class_id')}`, ...ids).n : 0;
    const integral = ids.length
      ? get(`SELECT COALESCE(SUM(delta),0) AS n FROM integral_records WHERE ${inIds('class_id')}`, ...ids).n : 0;
    const feed = ids.length
      ? all(`SELECT r.*, s.name AS student_name, c.name AS class_name
          FROM integral_records r LEFT JOIN students s ON s.id = r.student_id LEFT JOIN classes c ON c.id = r.class_id
          WHERE ${inIds('r.class_id')} ORDER BY r.created_at DESC LIMIT 10`, ...ids) : [];
    const classes = ids.length
      ? all(`SELECT c.id, c.name, c.owner_id, c.sort, c.created_at, c.grade, c.subject,
          (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS studentCount,
          (SELECT COUNT(*) FROM works w WHERE w.class_id = c.id) AS workCount
          FROM classes c WHERE ${inIds('c.id')} ORDER BY c.sort, c.created_at DESC`, ...ids) : [];
    return { classCount, studentCount, workCount, pending, integral, recentWorks, feed, classes };
  });

  // 分析中心
  route('GET', '/api/stats/report', ({ user, query }) => {
    const classId = query.get('classId');
    if (!classId) throw new Error('请先选择班级');
    const { cls } = classAccess(user, classId);
    const students = all('SELECT * FROM students WHERE class_id = ? ORDER BY code', classId);
    const cond = ['class_id = ?'];
    const args = [classId];
    if (query.get('subject')) { cond.push('subject = ?'); args.push(query.get('subject')); }
    if (query.get('kindId')) { cond.push('kind_id = ?'); args.push(query.get('kindId')); }
    if (query.get('from')) { cond.push('work_date >= ?'); args.push(query.get('from')); }
    if (query.get('to')) { cond.push('work_date <= ?'); args.push(query.get('to')); }
    const works = all(`SELECT * FROM works WHERE ${cond.join(' AND ')} ORDER BY work_date DESC, created_at DESC`, ...args);
    const checks = all(`SELECT c.* FROM work_checks c JOIN works w ON w.id = c.work_id WHERE w.class_id = ?`, classId);

    const workStats = works.map(w => {
      const cs = checks.filter(c => c.work_id === w.id);
      const finished = cs.filter(c => c.tag_id).length;
      return {
        id: w.id, title: w.title, date: w.work_date,
        checked: cs.length, finished,
        rate: students.length ? Math.round(finished / students.length * 100) : 0
      };
    });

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

    const buckets = [0, 0, 0, 0, 0];
    for (const c of checks) {
      if (c.score === null || c.score === undefined || c.score === '') continue;
      const s = Number(c.score);
      if (s < 60) buckets[0]++; else if (s < 70) buckets[1]++; else if (s < 80) buckets[2]++; else if (s < 90) buckets[3]++; else buckets[4]++;
    }
    const scoreSections = ['<60', '60-69', '70-79', '80-89', '90-100'].map((label, i) => ({ label, value: buckets[i] }));

    const ranking = all(`SELECT s.id, s.name, s.code,
        COALESCE((SELECT SUM(delta) FROM integral_records r WHERE r.student_id = s.id), 0) AS total
      FROM students s WHERE s.class_id = ? ORDER BY total DESC`, classId);

    const behaviorTop = all(`SELECT behavior_name AS name, COUNT(*) AS value, SUM(score) AS score
      FROM behavior_records WHERE class_id = ? GROUP BY behavior_name ORDER BY value DESC LIMIT 8`, classId);

    const trend = workStats.slice(0, 10).reverse().map(w => ({ date: w.date || '', value: w.rate, title: w.title }));

    return {
      class: cls, studentCount: students.length, workCount: works.length,
      workStats, tagDistribution, scoreSections, ranking, behaviorTop, trend
    };
  });
};
