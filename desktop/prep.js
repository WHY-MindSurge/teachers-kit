'use strict';
/** 打包前准备：把可运行的服务端与前端产物复制进 desktop/，供 electron-builder 打包 */
const fs = require('node:fs');
const path = require('node:path');

const here = __dirname;
const root = path.resolve(here, '..');

function copyDir(src, dest, skip = []) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skip.includes(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d, skip);
    else fs.copyFileSync(s, d);
  }
}

copyDir(path.join(root, 'server'), path.join(here, 'server'), ['node_modules']);
const dist = path.join(root, 'app', 'dist');
if (!fs.existsSync(dist)) {
  console.error('缺少 app/dist，请先在 app/ 目录构建前端：node node_modules/vite/bin/vite.js build');
  process.exit(1);
}
copyDir(dist, path.join(here, 'web'));
console.log('prep ok: server/ + web/ 已就位');
