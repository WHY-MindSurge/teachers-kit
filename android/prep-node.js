'use strict';
/** 把 PC 端 server + 前端 dist 打包进安卓 assets/nodejs-project，供 nodejs-mobile 在手机上运行。 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DEST = path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'nodejs-project');
const SERVER_SRC = path.join(ROOT, 'server', 'src');
const DIST = process.env.TK_WEB_DIR || path.join(ROOT, 'app', 'dist');

function copyDir(src, dest) {
  if (!fs.existsSync(src)) throw new Error('缺少目录：' + src);
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    const s = path.join(src, name);
    const d = path.join(dest, name);
    if (fs.statSync(s).isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

fs.rmSync(DEST, { recursive: true, force: true });
fs.mkdirSync(DEST, { recursive: true });
copyDir(SERVER_SRC, path.join(DEST, 'server', 'src'));
copyDir(DIST, path.join(DEST, 'web'));

fs.writeFileSync(path.join(DEST, 'main.js'), `'use strict';
// 安卓端入口：由 libnode 调起，参数：node main.js <数据目录>
const path = require('node:path');
const dir = __dirname;
process.env.TK_DATA_DIR = process.argv[2] || path.join(dir, 'data');
process.env.TK_WEB_DIR = path.join(dir, 'web');
process.env.TK_HOST = process.env.TK_HOST || '0.0.0.0';
process.env.PORT = process.env.PORT || '8899';
require('./server/src/index.js');
`);

fs.writeFileSync(path.join(DEST, 'package.json'), JSON.stringify({
  name: 'teachers-kit-node',
  version: '1.6.1',
  private: true,
  main: 'main.js'
}, null, 2) + '\n');

console.log('[prep-node] assets/nodejs-project 已生成：server + web 已复制');
