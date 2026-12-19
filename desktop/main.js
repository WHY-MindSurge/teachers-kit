'use strict';
/**
 * 作业统计大师 · 桌面外壳
 * - 内嵌本地服务（node:sqlite，数据存放于用户目录）
 * - 系统托盘常驻，关闭窗口只隐藏，不退出
 * - 单实例运行，再次打开会唤回已有窗口
 */
const { app, BrowserWindow, Tray, Menu, nativeImage, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');

app.setAppUserModelId('com.mengxin.worktotal');
// 固定用户数据目录，避免不同安装位置产生多份数据
app.setPath('userData', path.join(app.getPath('appData'), '作业统计大师'));

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let win = null;
let tray = null;
let server = null;
let quitting = false;
let port = 0;

// 打包后资源在 resources/{web,icon.ico}；直接用文件存在与否判断，避免 isPackaged 在某些启动方式下为 false
const iconPath = () => {
  const packed = path.join(process.resourcesPath, 'icon.ico');
  return fs.existsSync(packed) ? packed : path.join(__dirname, 'build', 'icon.ico');
};

const webDir = () => {
  const packed = path.join(process.resourcesPath, 'web');
  if (fs.existsSync(path.join(packed, 'index.html'))) return packed;
  return path.join(__dirname, '..', 'app', 'dist');
};

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

// 优先用固定端口 8899，方便内网穿透把家长端地址固定到同一端口
function pickPort() {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => freePort().then(resolve));
    s.listen(8899, '127.0.0.1', () => {
      s.close(() => resolve(8899));
    });
  });
}

async function startServer() {
  port = await pickPort();
  process.env.PORT = String(port);
  process.env.TK_DATA_DIR = path.join(app.getPath('userData'), 'data');
  process.env.TK_WEB_DIR = webDir();
  // 监听所有网卡：同一 Wi-Fi 下的手机 / 平板可直接用 http://电脑IP:8899 访问，无需内网穿透
  process.env.TK_HOST = '0.0.0.0';
  server = require('./server/src/index.js');
  await new Promise((resolve) => {
    if (server.server.listening) return resolve();
    server.server.once('listening', resolve);
    setTimeout(resolve, 4000);
  });
  return `http://127.0.0.1:${port}`;
}

function createWindow(url) {
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f4f7fb',
    title: '作业统计大师',
    icon: iconPath(),
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });

  win.loadURL(url);
  win.once('ready-to-show', () => win.show());

  // 保持窗口标题为应用名，不被页面 title 覆盖
  win.on('page-title-updated', (e) => e.preventDefault());
  win.setTitle('作业统计大师');

  // 关闭窗口 → 收到托盘继续后台运行
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
  });

  // 外部链接用系统浏览器打开
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    shell.openExternal(target);
    return { action: 'deny' };
  });
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createTray() {
  const image = nativeImage.createFromPath(iconPath());
  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : image);
  tray.setToolTip('作业统计大师 · 后台运行中');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开主界面', click: showWindow },
    { type: 'separator' },
    { label: '在浏览器中打开', click: () => shell.openExternal(`http://127.0.0.1:${port}`) },
    { type: 'separator' },
    { label: '退出', click: () => { quitting = true; app.quit(); } }
  ]));
  tray.on('double-click', showWindow);
  tray.on('click', showWindow);
}

app.on('second-instance', () => showWindow());

app.whenReady().then(async () => {
  const url = await startServer();
  createWindow(url);
  createTray();
});

app.on('window-all-closed', (e) => {
  // 有托盘常驻，不随窗口关闭退出
  e.preventDefault?.();
});

app.on('before-quit', () => { quitting = true; });
app.on('will-quit', () => {
  try { server?.server?.close(); } catch (e) { /* ignore */ }
});
