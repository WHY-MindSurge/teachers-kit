'use strict';
const { all, get, run, id, now, tx } = require('../db');
const { classAccess, isAdmin } = require('../access');

function decodeWork(w) {
  if (!w) return w;
  return {
    ...w,
    images: w.images ? w.images.split(',').filter(Boolean) : [],
    power: {
      work: !!w.is_show, image: !!w.is_show_image,
      score: !!w.is_show_score, comment: !!w.is_show_comment
    }
  };
}

function tagGroupWithTags(ownerId, tg) {
  const tags = all('SELECT * FROM tags WHERE group_id = ? ORDER BY sort, rowid', tg.id);
  return { ...tg, tags };
}

function groupAccess(user, tg) {
  if (!tg) throw new Error('状态组不存在');
  if (tg.class_id) {
    classAccess(user, tg.class_id);
    return tg;
  }
  if (!isAdmin(user) && tg.owner_id !== user.id) throw new Error('状态组不存在');
  return tg;
}

// 给目标班级找一个可用的状态组：本身可用则直接用；属于别的班级则按同名组/新建复制
function groupForClass(user, tg, classId) {
  if (!tg.class_id || tg.class_id === classId) {
    if (tg.class_id) classAccess(user, tg.class_id);
    return tg;
  }
  classAccess(user, classId);
  const same = all('SELECT * FROM tag_groups WHERE owner_id = ? AND class_id = ? ORDER BY created_at', user.id, classId)
    .find(g => g.name === tg.name);
  if (same) return same;
  const gid = id();
  run('INSERT INTO tag_groups (id, owner_id, class_id, name, created_at) VALUES (?,?,?,?,?)',
    gid, user.id, classId, tg.name, now());
  const tags = all('SELECT * FROM tags WHERE group_id = ? ORDER BY sort, rowid', tg.id);
  for (const t of tags) {
    run('INSERT INTO tags (id, group_id, name, is_finish, score, color, sort) VALUES (?,?,?,?,?,?,?)',
      id(), gid, t.name, t.is_finish, t.score, t.color, t.sort);
  }
  return get('SELECT * FROM tag_groups WHERE id = ?', gid);
}

function groupOfTag(tagId) {
  const t = get('SELECT * FROM tags WHERE id = ?', tagId);
  if (!t) throw new Error('状态不存在');
  const tg = get('SELECT * FROM tag_groups WHERE id = ?', t.group_id);
  if (!tg) throw new Error('状态组不存在');
  return { tag: t, group: tg };
}

module.exports = (route) => {
  /* ---------------- 作业分类（个人） ---------------- */
  route('GET', '/api/work-kinds', ({ user }) => {
    const rows = all('SELECT * FROM work_kinds WHERE owner_id = ? ORDER BY sort, created_at', user.id);
    return rows.map(r => ({ ...r, children: rows.filter(x => x.pid === r.id) })).filter(r => r.pid === 'ROOT');
  });

  route('POST', '/api/work-kinds', ({ user, body }) => {
    const name = String(body.name || '').trim();
    if (!name) throw new Error('分类名称不能为空');
    const kid = id();
    run('INSERT INTO work_kinds (id, owner_id, pid, name, sort, created_at) VALUES (?,?,?,?,?,?)',
      kid, user.id, body.pid || 'ROOT', name, Number(body.sort || 0), now());
    return get('SELECT * FROM work_kinds WHERE id = ?', kid);
  });

  route('PUT', '/api/work-kinds/:id', ({ body, params, user }) => {
    const row = get('SELECT * FROM work_kinds WHERE id = ? AND owner_id = ?', params.id, user.id);
    if (!row) throw new Error('分类不存在');
    run('UPDATE work_kinds SET name = ?, sort = ? WHERE id = ?', String(body.name ?? row.name).trim(), Number(body.sort ?? row.sort), row.id);
    return get('SELECT * FROM work_kinds WHERE id = ?', row.id);
  });

  route('DELETE', '/api/work-kinds/:id', ({ params, user }) => {
    run('DELETE FROM work_kinds WHERE id = ? AND owner_id = ?', params.id, user.id);
    return true;
  });

  /* ---------------- 作业科目（个人） ---------------- */
  route('GET', '/api/work-subjects', ({ user }) => all('SELECT * FROM work_subjects WHERE owner_id = ? ORDER BY sort, created_at', user.id));

  route('POST', '/api/work-subjects', ({ user, body }) => {
    const name = String(body.name || '').trim();
    if (!name) throw new Error('科目名称不能为空');
    if (get('SELECT id FROM work_subjects WHERE owner_id = ? AND name = ?', user.id, name)) throw new Error('科目已存在');
    const sid = id();
    run('INSERT INTO work_subjects (id, owner_id, name, sort, created_at) VALUES (?,?,?,?,?)',
      sid, user.id, name, Number(body.sort || 0), now());
    return get('SELECT * FROM work_subjects WHERE id = ?', sid);
  });

  route('DELETE', '/api/work-subjects/:id', ({ params, user }) => {
    run('DELETE FROM work_subjects WHERE id = ? AND owner_id = ?', params.id, user.id);
    return true;
  });

  /* ---------------- 状态组 ---------------- */
  route('GET', '/api/tag-groups', ({ user, query }) => {
    const classId = query.get('classId');
    let rows;
    if (classId) {
      classAccess(user, classId);
      rows = all(`SELECT * FROM tag_groups WHERE (owner_id = ? AND (class_id IS NULL OR class_id = ?))
        OR class_id = ? ORDER BY created_at`, user.id, classId, classId);
    } else {
      rows = all('SELECT * FROM tag_groups WHERE owner_id = ? ORDER BY created_at', user.id);
    }
    const seen = new Set();
    return rows.filter(r => { if (seen.has(r.id)) return false; seen.add(r.id); return true; })
      .map(tg => tagGroupWithTags(user.id, tg));
  });

  route('POST', '/api/tag-groups', ({ user, body }) => {
    const name = String(body.name || '').trim();
    if (!name) throw new Error('状态组名称不能为空');
    if (body.classId) classAccess(user, body.classId);
    const gid = id();
    tx(() => {
      run('INSERT INTO tag_groups (id, owner_id, class_id, name, created_at) VALUES (?,?,?,?,?)',
        gid, user.id, body.classId || null, name, now());
      const tags = Array.isArray(body.tags) && body.tags.length ? body.tags : ['未交', '已交'];
      tags.forEach((t, i) => {
        const tagName = typeof t === 'string' ? t : t.name;
        run('INSERT INTO tags (id, group_id, name, is_finish, score, color, sort) VALUES (?,?,?,?,?,?,?)',
          id(), gid, tagName, typeof t === 'object' && t.isFinish ? 1 : (tagName === '已交' ? 1 : 0),
          typeof t === 'object' ? (t.score ?? null) : null, typeof t === 'object' ? (t.color || null) : null, i);
      });
    });
    return tagGroupWithTags(user.id, get('SELECT * FROM tag_groups WHERE id = ?', gid));
  });

  route('PUT', '/api/tag-groups/:id', ({ user, params, body }) => {
    const tg = groupAccess(user, get('SELECT * FROM tag_groups WHERE id = ?', params.id));
    run('UPDATE tag_groups SET name = ? WHERE id = ?', String(body.name ?? tg.name).trim(), tg.id);
    return tagGroupWithTags(user.id, get('SELECT * FROM tag_groups WHERE id = ?', tg.id));
  });

  route('DELETE', '/api/tag-groups/:id', ({ params, user }) => {
    const tg = groupAccess(user, get('SELECT * FROM tag_groups WHERE id = ?', params.id));
    tx(() => {
      run('DELETE FROM tags WHERE group_id = ?', tg.id);
      run('DELETE FROM tag_groups WHERE id = ?', tg.id);
    });
    return true;
  });

  route('POST', '/api/tag-groups/:id/tags', ({ params, body, user }) => {
    const tg = groupAccess(user, get('SELECT * FROM tag_groups WHERE id = ?', params.id));
    const name = String(body.name || '').trim();
    if (!name) throw new Error('状态名称不能为空');
    const tid = id();
    run('INSERT INTO tags (id, group_id, name, is_finish, score, color, sort) VALUES (?,?,?,?,?,?,?)',
      tid, tg.id, name, body.isFinish ? 1 : 0, body.score ?? null, body.color || null, Number(body.sort || 0));
    return get('SELECT * FROM tags WHERE id = ?', tid);
  });

  route('PUT', '/api/tags/:id', ({ user, params, body }) => {
    const { tag, group } = groupOfTag(params.id);
    groupAccess(user, group);
    run('UPDATE tags SET name = ?, is_finish = ?, score = ?, color = ?, sort = ? WHERE id = ?',
      String(body.name ?? tag.name).trim(), body.isFinish !== undefined ? (body.isFinish ? 1 : 0) : tag.is_finish,
      body.score !== undefined ? body.score : tag.score, body.color || tag.color, Number(body.sort ?? tag.sort), tag.id);
    return get('SELECT * FROM tags WHERE id = ?', tag.id);
  });

  route('DELETE', '/api/tags/:id', ({ user, params }) => {
    const { tag, group } = groupOfTag(params.id);
    groupAccess(user, group);
    run('DELETE FROM tags WHERE id = ?', tag.id);
    return true;
  });

  /* ---------------- 作业（班级共享，协作老师都可管理） ---------------- */
  route('GET', '/api/works', ({ user, query }) => {
    const classId = query.get('classId');
    if (!classId) throw new Error('请先选择班级');
    classAccess(user, classId);
    const kw = (query.get('keyword') || '').trim();
    const kindId = query.get('kindId') || '';
    const cond = ['w.class_id = ?'];
    const args = [classId];
    if (kw) { cond.push('w.title LIKE ?'); args.push(`%${kw}%`); }
    if (kindId) { cond.push('w.kind_id = ?'); args.push(kindId); }
    const rows = all(`SELECT w.*, u.name AS creator_name, c.name AS class_name, k.name AS kind_name
      FROM works w LEFT JOIN users u ON u.id = w.owner_id
      LEFT JOIN classes c ON c.id = w.class_id
      LEFT JOIN work_kinds k ON k.id = w.kind_id
      WHERE ${cond.join(' AND ')} ORDER BY w.work_date DESC, w.created_at DESC`, ...args);
    return rows.map(w => {
      const stats = all('SELECT tag_id, COUNT(*) AS n FROM work_checks WHERE work_id = ? GROUP BY tag_id', w.id);
      const stuTotal = get('SELECT COUNT(*) AS n FROM students WHERE class_id = ?', w.class_id).n;
      const doneTotal = get(`SELECT COUNT(*) AS n FROM work_checks wc JOIN tags t ON t.id = wc.tag_id
        WHERE wc.work_id = ? AND t.is_finish = 1`, w.id).n;
      return {
        ...decodeWork(w), stats, studentTotal: stuTotal, doneTotal,
        finished: stuTotal > 0 && doneTotal >= stuTotal
      };
    });
  });

  route('POST', '/api/works', ({ user, body }) => {
    const classIds = Array.isArray(body.classIds)
      ? [...new Set(body.classIds.map(String).filter(Boolean))]
      : [String(body.classId || '')].filter(Boolean);
    if (!classIds.length) throw new Error('未选择任何班级');
    for (const cid of classIds) classAccess(user, cid);
    const title = String(body.title || '').trim();
    if (!title) throw new Error('作业标题不能为空');
    if (!body.tagGroupId) throw new Error('状态组不能为空');
    const tg = get('SELECT * FROM tag_groups WHERE id = ?', body.tagGroupId);
    if (!tg) throw new Error('状态组不存在');
    const ids = [];
    tx(() => {
      for (const classId of classIds) {
        const g = groupForClass(user, tg, classId);
        const wid = id();
        run(`INSERT INTO works (id, owner_id, class_id, kind_id, subject, tag_group_id, title, content, images,
            work_date, is_show, is_show_image, is_show_score, is_show_comment, created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          wid, user.id, classId, body.kindId || null, body.subject || '', g.id,
          title, body.content || '', (body.images || []).join(','),
          body.workDate || now().slice(0, 10),
          body.power && body.power.work === false ? 0 : 1,
          body.power && body.power.image === false ? 0 : 1,
          body.power && body.power.score === false ? 0 : 1,
          body.power && body.power.comment === false ? 0 : 1, now());
        ids.push(wid);
      }
    });
    const first = decodeWork(get('SELECT * FROM works WHERE id = ?', ids[0]));
    return ids.length === 1 ? first : { created: ids.length, items: ids.map(x => decodeWork(get('SELECT * FROM works WHERE id = ?', x))) };
  });

  route('GET', '/api/works/:id', ({ user, params }) => {
    const w = get('SELECT * FROM works WHERE id = ?', params.id);
    if (!w) throw new Error('作业不存在');
    classAccess(user, w.class_id);
    const tg = w.tag_group_id ? get('SELECT * FROM tag_groups WHERE id = ?', w.tag_group_id) : null;
    const tags = tg ? all('SELECT * FROM tags WHERE group_id = ? ORDER BY sort, rowid', tg.id) : [];
    const students = all('SELECT * FROM students WHERE class_id = ? ORDER BY sort, code', w.class_id);
    const checks = all('SELECT * FROM work_checks WHERE work_id = ?', w.id);
    const map = new Map(checks.map(c => [c.student_id, c]));
    const rows = students.map(s => ({ student: s, check: map.get(s.id) || null }));
    return { work: decodeWork(w), tags, rows, class: get('SELECT * FROM classes WHERE id = ?', w.class_id) };
  });

  route('PUT', '/api/works/:id', ({ user, params, body }) => {
    const w = get('SELECT * FROM works WHERE id = ?', params.id);
    if (!w) throw new Error('作业不存在');
    classAccess(user, w.class_id);
    const newClassId = body.classId ? String(body.classId) : w.class_id;
    if (newClassId !== w.class_id) classAccess(user, newClassId);
    let groupId = body.tagGroupId ?? w.tag_group_id;
    if (body.tagGroupId) {
      const tg = get('SELECT * FROM tag_groups WHERE id = ?', body.tagGroupId);
      if (!tg) throw new Error('状态组不存在');
      groupId = groupForClass(user, tg, newClassId).id;
    }
    const moved = newClassId !== w.class_id;
    tx(() => {
      run(`UPDATE works SET title = ?, content = ?, kind_id = ?, subject = ?, tag_group_id = ?, class_id = ?,
          images = ?, work_date = ?, is_show = ?, is_show_image = ?, is_show_score = ?, is_show_comment = ?
          WHERE id = ?`,
        String(body.title ?? w.title).trim(), body.content ?? w.content, body.kindId ?? w.kind_id,
        body.subject ?? w.subject, groupId, newClassId,
        Array.isArray(body.images) ? body.images.join(',') : w.images,
        body.workDate ?? w.work_date,
        body.power ? (body.power.work ? 1 : 0) : w.is_show,
        body.power ? (body.power.image ? 1 : 0) : w.is_show_image,
        body.power ? (body.power.score ? 1 : 0) : w.is_show_score,
        body.power ? (body.power.comment ? 1 : 0) : w.is_show_comment,
        w.id);
      if (moved) run('DELETE FROM work_checks WHERE work_id = ?', w.id);
    });
    return decodeWork(get('SELECT * FROM works WHERE id = ?', w.id));
  });

  route('DELETE', '/api/works/:id', ({ user, params }) => {
    const w = get('SELECT * FROM works WHERE id = ?', params.id);
    if (!w) throw new Error('作业不存在');
    classAccess(user, w.class_id);
    tx(() => {
      run('DELETE FROM work_checks WHERE work_id = ?', w.id);
      run('DELETE FROM works WHERE id = ?', w.id);
    });
    return true;
  });

  route('POST', '/api/works/delete-batch', ({ user, body }) => {
    const ids = Array.isArray(body.ids) ? body.ids : [];
    if (!ids.length) throw new Error('请勾选作业');
    let deleted = 0;
    tx(() => {
      for (const wid of ids) {
        const w = get('SELECT * FROM works WHERE id = ?', wid);
        if (!w) continue;
        try { classAccess(user, w.class_id); } catch (e) { continue; }
        run('DELETE FROM work_checks WHERE work_id = ?', w.id);
        run('DELETE FROM works WHERE id = ?', w.id);
        deleted++;
      }
    });
    return { deleted };
  });

  // 批量批改（只更新勾选的）
  route('PUT', '/api/works/:id/checks', ({ user, params, body }) => {
    const w = get('SELECT * FROM works WHERE id = ?', params.id);
    if (!w) throw new Error('作业不存在');
    classAccess(user, w.class_id);
    const items = Array.isArray(body.items) ? body.items : [];
    tx(() => {
      for (const it of items) {
        const stu = get('SELECT id FROM students WHERE id = ? AND class_id = ?', it.studentId, w.class_id);
        if (!stu) continue;
        const exist = get('SELECT * FROM work_checks WHERE work_id = ? AND student_id = ?', w.id, it.studentId);
        if (exist) {
          run('UPDATE work_checks SET tag_id = ?, score = ?, comment = ?, updated_at = ? WHERE id = ?',
            it.tagId ?? exist.tag_id, it.score !== undefined ? it.score : exist.score,
            it.comment !== undefined ? it.comment : exist.comment, now(), exist.id);
        } else {
          run('INSERT INTO work_checks (id, work_id, student_id, tag_id, score, comment, updated_at) VALUES (?,?,?,?,?,?,?)',
            id(), w.id, it.studentId, it.tagId ?? null, it.score ?? null, it.comment ?? null, now());
        }
      }
    });
    // 分数计入积分流水（按作业去重：先删掉该作业此学生的旧流水）
    const workScoreOn = !!w.is_show_score;
    if (workScoreOn) {
      for (const it of items) {
        run(`DELETE FROM integral_records WHERE student_id = ? AND source = 'work' AND reason = ?`, it.studentId, w.title);
        if (it.score !== undefined && it.score !== null && it.score !== '') {
          run('INSERT INTO integral_records (id, owner_id, class_id, student_id, delta, reason, source, created_at) VALUES (?,?,?,?,?,?,?,?)',
            id(), user.id, w.class_id, it.studentId, Number(it.score), w.title, 'work', now());
        }
      }
    }
    return true;
  });

  // 导出 CSV（Excel 可直接打开）
  route('GET', '/api/works/:id/export', ({ user, params, res }) => {
    const w = get('SELECT * FROM works WHERE id = ?', params.id);
    if (!w) throw new Error('作业不存在');
    classAccess(user, w.class_id);
    const students = all('SELECT * FROM students WHERE class_id = ? ORDER BY code', w.class_id);
    const tags = w.tag_group_id ? all('SELECT * FROM tags WHERE group_id = ? ORDER BY sort', w.tag_group_id) : [];
    const checks = all('SELECT * FROM work_checks WHERE work_id = ?', w.id);
    const cmap = new Map(checks.map(c => [c.student_id, c]));
    const tmap = new Map(tags.map(t => [t.id, t.name]));
    const lines = [['学号', '姓名', '状态', '分数', '评语'].join(',')];
    for (const s of students) {
      const c = cmap.get(s.id) || {};
      lines.push([s.code || '', s.name, tmap.get(c.tag_id) || '', c.score ?? '', (c.comment || '').replace(/[",\n]/g, ' ')].join(','));
    }
    const buf = Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(w.title + '.csv')}`
    });
    res.end(buf);
    return undefined;
  });
};
