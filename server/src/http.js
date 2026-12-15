'use strict';
function json(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ code: 0, data }));
}
function error(res, msg, status = 200) {
  const code = status >= 400 ? status : 200;
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ code: 1, msg }));
}
function paging(query, defSize = 20) {
  const page = Math.max(1, Number(query.get('page') || 1));
  const pageSize = Math.min(200, Math.max(1, Number(query.get('pageSize') || defSize)));
  return { page, pageSize, offset: (page - 1) * pageSize };
}
module.exports = { json, error, paging };
