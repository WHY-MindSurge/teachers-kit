# 作业统计大师 · 本地版（teachers'-kit）

[![Release](https://img.shields.io/github/v/release/WHY-MindSurge/teachers-kit?color=165dff)](https://github.com/WHY-MindSurge/teachers-kit/releases/latest)

把「作业统计大师」网页端的核心能力**本地化重建**：不依赖云端、数据全部在自己电脑上、源码可自由修改。

- 前端：Vue 3 + Vite + TypeScript + Element Plus + ECharts（`app/`）
- 后端：Node.js + 内置 SQLite（`server/`），零第三方依赖
- 数据：`data/teachers-kit.db`（一个文件就是全部数据，复制即备份）
- 桌面端：Electron 外壳 + 托盘常驻，Windows 安装版 / 便携版（`desktop/`）

## 在线访问（内网穿透）

老师电脑开着隧道时，手机/平板在任何网络下都能直接打开：

- 老师端（邀请码激活、扫码登录、短信）：<https://lent-stays-knapsack.ngrok-free.dev>
- 家长端（直接发给家长）：<https://lent-stays-knapsack.ngrok-free.dev/#/parent>
- 手机扫码地址自动使用这个公网地址，登录页二维码直接可扫

免费版 ngrok 首次打开会出现一次提示页，点「Visit Site」即可（安卓 App 已内置该地址并自动跳过提示页）。

## 下载

Windows 安装包见 [Releases](https://github.com/WHY-MindSurge/teachers-kit/releases/latest)：

- `teachers-kit-setup-1.4.0.exe`（label「安装版（推荐）」）：安装到电脑，带桌面快捷方式与卸载项
- `teachers-kit-portable-1.4.0.exe`（label「便携版（双击即用）」）：双击即用，不写注册表
- `teachers-kit-android-1.4.0.apk`（label「安卓版」）：安装打开即用；**手机自带完整服务**（内嵌 Node 运行时），开启 App 即启动本机服务器，与电脑/其他手机自动同步

**1.4.0 更新**：安卓端改为内嵌 Node 服务（nodejs-mobile + sql.js 回退），**开启 App 即在这台手机上启动完整服务器**，不再依赖电脑和公网地址：本机/局域网其他设备可通过 <http://手机IP:8899> 访问，多台安装本应用的设备在「我的 → 多设备同步」填同一个同步码即自动双向同步，任何一台都能顶替提供服务；服务后台常驻（通知栏可见，开机自启并引导加入电池优化白名单）；电脑/公网地址作为兜底自动探测。登录页新增「教师注册」入口。

**1.3.0 更新**：行为（加减分）页面按原站三栏布局重做（日期统计 + 操作记录、学生卡片、四分类行为库与添加明细/导入/删除）；App 图标与网页版「师」字 Logo 统一；注册入口关闭，只能通过「家长激活」注册；安卓 App 默认内置公网地址并自动跳过 ngrok 提示页。

演示账号 `demo` / `123456`。数据存放于 `%APPDATA%\作业统计大师\data\teachers-kit.db`，卸载不删数据。

登录页默认「邀请码登录」（老师用 demo / 123456 或自己的账号密码；家长首次用老师发的邀请码激活并自设密码），也支持**扫码确认登录**和**手机验证码**（老师 / 家长两种身份，各账号数据完全隔离）。

![登录](docs/screenshots/login.png)

| 工作台 | 行为分 | 学生码 |
| --- | --- | --- |
| ![工作台](docs/screenshots/workspace.png) | ![行为分](docs/screenshots/behavior.png) | ![学生码](docs/screenshots/stucode.png) |

| 家长端（手机） | 分析中心 |
| --- | --- |
| ![家长端](docs/screenshots/parent.png) | ![分析中心](docs/screenshots/report.png) |

## 快速开始

```powershell
# 1) 安装前端依赖（只需一次）
cd app
npm install

# 2) 构建前端
npm run build

# 3) 启动（在项目根目录）
cd ..
node --no-warnings server/src/index.js
```

打开 <http://127.0.0.1:8899>，用演示账号 `demo` / `123456` 登录（登录页「邀请码登录」下方点「已有账号？用手机号 / 账号 + 密码登录」；首次使用请用老师给的家长邀请码激活）。

一键启动（构建 + 启动）：`.\start.ps1`

## 扫码确认登录（免短信、免微信、零费用）

1. 电脑打开程序 → 登录页默认显示**二维码**（3 分钟有效、一次性）；
2. 手机用「作业统计大师」APP 或浏览器扫一扫 → 点「确认登录」；
3. 电脑 2 秒内自动进入工作台，全程不输密码。

适合公共电脑：密码从不在电脑上输入；二维码用过即废，过期自动刷新。

家长第一次使用不需要收短信：老师在班级里把「家长邀请码」和孩子的「学生码」发到群里，家长在登录页默认的「邀请码登录」里填 邀请码 + 学生码 + 手机号 + 自设密码 激活一次即可；**每个邀请码只能用一次**，激活后自动失效，下一位家长请老师点「重置邀请码」。之后家长用手机号 + 密码登录即可，手机保持登录、电脑扫码也方便。

### 安卓端

在 Releases 下载 `teachers-kit-android-1.4.0.apk`，安装后**打开即用**：
- 首次打开会在手机上启动内嵌服务（首次约 5-15 秒），**开启应用即启动服务**，后台常驻；开机自启（可在系统设置里允许自启动以提升存活率）
- 同一 WiFi 的电脑/其他手机可打开 `http://这台手机的IP:8899` 直接使用
- 多设备同步：每台安装本应用的设备进入「我的 → 多设备同步」输入同一个 8 位同步码，数据自动双向同步；任一设备在线即可顶替提供服务
- 电脑/公网地址（<https://lent-stays-knapsack.ngrok-free.dev>）作为兜底：手机服务没起来且公共地址可达时自动连接


- 老师和手机在同一 WiFi 想走局域网：右上角菜单「服务器地址」改成 `http://192.168.x.x:8899`
- 换 tunnel / 换电脑：同样在菜单里改地址，App 会记住

APK 现为「自带服务器」的完整版：内嵌 Node 服务 + 全部网页与数据库（sql.js 回退，兼容 Android 7.0+，仅 arm64）。右上角菜单可随时手动指定服务器地址（填 `http://本机IP:8899` 即用本机服务）。

## 手机验证码登录

登录页「手机验证码」页签，可选**老师**或**家长**身份：

- 每个手机号只对应一个角色；不同老师的班级、学生、作业数据完全隔离，互不可见。
- 同一手机号 60 秒内只能获取一次，每天最多 10 次。

### 接真实短信（推荐「短信宝」）

1. 打开 <https://www.smsbao.com> 注册账号（个人可注册），充少量费用，在后台设置**短信签名**
2. 复制 `data/sms.config.example.json` 为 `data/sms.config.json`，填入自己的账号：

```json
{
  "provider": "smsbao",
  "user": "短信宝用户名",
  "password": "短信宝密码",
  "sign": "作业统计大师"
}
```

3. 重启程序，登录页会出现「短信通道：短信宝 · 验证码将发送到手机」，此时点「获取验证码」就是**真发短信**了。

其他通道同样写在 `data/sms.config.json`（或环境变量 `TK_SMS_*`）：

| provider | 需要字段 | 说明 |
| --- | --- | --- |
| `ihuyi` | account, password | 互亿无线，注册送 10 条测试短信，国内可达 |
| `smsbao` | user, password, sign | 短信宝，按条计费（最低充值），最稳定 |
| `aliyun` | accessKeyId, accessKeySecret, sign, template | 阿里云短信，sign 为签名名称、template 为模板 CODE |
| `webhook` | url | 你自己的短信网关，服务端会 POST `{"phone","code","content"}` |
| `textbelt` | key（默认 `textbelt`） | 免费、免注册，每天 1 条；**免费 key 已对中国大陆号码关闭**，只能测境外号码 |
| `android` | url, user, password | **完全免费**：旧安卓手机当短信网关（见下），短信走自己手机卡 |

> 说明：中国大陆短信受实名与签名报备限制，没有「免费 + 免注册 + 能发国内手机」的通道；
> 免费额度来自各平台的新用户试用（互亿无线 10 条、阿里云/腾讯云试用额度）。
> 想真正零成本发家长手机，用下面的「旧安卓手机当短信网关」。

#### 完全免费方案：旧安卓手机当短信网关

1. 找一台闲置安卓手机（5.0 以上、能收短信的手机卡，老 SIM 卡也能用），安装开源 App
   [SMS Gateway for Android](https://docs.sms-gate.app/)（GitHub / F-Droid / Google Play 均可下载）。
2. 手机和电脑连同一个 Wi-Fi；打开 App 的 **Local Server** 卡片 → 启动服务，记下手机 IP、端口 `8080`，以及 Basic 认证的用户名/密码。
3. 在 `data/sms.config.json` 里写：

```json
{
  "provider": "android",
  "url": "http://192.168.1.50:8080",
  "user": "App 里显示的 Basic 用户名",
  "password": "App 里显示的 Basic 密码"
}
```

4. 重启程序，登录页显示「旧手机短信网关 · 验证码将发送到手机」即为真发；每条短信只花手机卡套餐的钱（多数套餐含免费短信）。
   ⚠️ 本地模式要求电脑和手机在同一局域网；把系统托管到云服务器后，需要让手机能被电脑访问（例如在内网穿透里给 8080 端口加一条隧道，把 `url` 换成隧道地址）。

配置不全时会自动退回演示模式（验证码显示在页面上），不会报错。

## 家长端（手机远程查看）

1. 老师端打开「班级」→「邀请家长」，复制**家长邀请码**（6 位，一次性）和孩子的**学生码**发给家长。
2. 家长手机打开家长端地址 → 登录页默认「邀请码登录」→ 填 邀请码 + 学生码 + 手机号 + 设置密码 →「激活并登录」（邀请码随即失效，下一位家长请老师重置）。
3. 激活后家长以后用手机号 + 密码登录；家长能看到：总积分与班级排名、每一次加减分明细、作业与评语（只显示老师勾选「家长可见」的内容）。

**局域网访问**：`http://<电脑局域网IP>:8899/#/parent`（启动时设置 `TK_HOST=0.0.0.0`，并放行防火墙 8899）。

**公网访问（内网穿透，不需要公网 IP / 备案）**：

```powershell
.\start-tunnel.ps1     # 自动选择隧道方式，打印家长端地址
.\stop-tunnel.ps1      # 不用时关掉隧道
```

- 默认走 **pinggy**（免注册、免下载，单次连接约 60 分钟后过期），打印形如
  `https://xxxx.run.pinggy-free.link/#/parent` 的地址，发给家长即可在任何地方打开。
- 想要更持久的地址可以装 cloudflared：`.\start-tunnel.ps1 -Method cloudflare`
  （首次自动下载约 55MB，得到 `https://xxxx.trycloudflare.com`）。
- 用桌面版时请先打开桌面程序（它会占用 8899 端口），再运行隧道脚本即可。
- 免费隧道地址每次重启都会变，重新运行脚本会给出新地址。

## 开发模式

```powershell
# 终端 A：后端
node --no-warnings server/src/index.js

# 终端 B：前端热更新（自动代理 /api 到 8899）
cd app
npm run dev
```

前端开发地址 <http://127.0.0.1:5173>。

## 已实现功能

| 模块 | 能力 |
| --- | --- |
| 账号 | 邀请码激活（强制设密码、邀请码一次性）/ 账号或手机号密码登录 / 扫码确认登录 / 手机验证码登录，本地令牌，按用户隔离数据；公开注册入口已关闭 |
| 家长端 | 手机打开即用：邀请码 + 学生码 + 手机号 + 密码激活后，查看积分明细、排名、作业与评语（只读） |
| 首页 | 更新公告、问候与统计、9 项快捷导航、最新作业、快捷笔记、积分变动 |
| 班级 | 建班、改名、删除、年级学科、邀请老师/家长（6 位邀请码）、加入班级、导入学生、升/降序 |
| 学生 | 增删改、批量粘贴导入、学号/姓名搜索、分组、批量分组/删除、积分流水 |
| 作业 | 发布/编辑/删除、分类、科目、状态组、家长可见项、完成率、批量删除、CSV 导出 |
| 作业详情 | 逐人登记状态/分数/评语、批量套用状态、分数自动计入积分 |
| 课堂 | 学生卡片、随机点名、批量加减分、班级积分总览 |
| 行为 | 四分类 67 条预设、自定义行为、加减分、语音播报、排行榜、撤销、导出、日期筛选 |
| 分析中心 | 分类/科目/状态组/时间筛选、看上月、近三个月、趋势图、分布图、排行、CSV 导出 |
| 学生码 | 贴纸码 / 试卷码 / 草稿码，真实二维码，整班或指定学生，A4 打印 |
| 我的 | 资料、密码、主题（浅色/深色）、数据位置说明 |
| 教程 | 54 篇内置使用说明，可搜索 |

## 目录结构

```
app/                前端源码（Vue3）
  src/views/        各页面
  src/api/          接口封装
  src/layouts/      主框架（侧边栏/顶栏）
  dist/             构建产物（后端直接托管）
server/
  src/index.js      服务入口（静态托管 + /api 路由）
  src/db.js         SQLite 建表与查询助手
  src/sms.js        短信发送（webhook 模式）
  src/api/*.js      各业务模块接口（含 parent.js 家长端）
app/
  src/views/Parent.vue   家长端（移动端页面）
start-tunnel.ps1    内网穿透（cloudflared 快速隧道）
stop-tunnel.ps1     关闭隧道
desktop/            桌面版外壳（Electron）
  main.js           主进程：本地服务 + 托盘 + 单实例
  prep.js           打包前同步 server / 前端产物
  tools/            启动器、安装程序、卸载程序源码与图标工具
  build/icon.ico    应用图标
  release/          应用目录与打包中间产物
发布/               可直接发给老师使用的安装包
data/               数据库文件
_recon/             逆向过程产物（源站截图、接口样本），仅作参考
```

## 桌面版（安装包）

`发布/` 里有两个 120 MB 左右的 exe，功能完全相同：

- `作业统计大师-安装版-1.1.14.exe`：选择安装位置（默认当前用户目录）、可选桌面快捷方式、
  注册卸载信息，装完可从桌面/开始菜单启动，卸载走「设置 → 应用」或安装目录的 `uninstall.exe`。
- `作业统计大师-便携版-1.1.14.exe`：双击即用，首次运行解压到
  `%LOCALAPPDATA%\TeachersKit`，不写注册表。

两者都**不联网**，数据统一放在 `%APPDATA%\作业统计大师\data\teachers-kit.db`，
卸载不会删除数据，重装后接着用。窗口关闭后程序驻留托盘（双击图标唤回，右键可退出）。

### 重新打包

```powershell
cd desktop
node prep.js                                   # 同步 server 与前端 dist
# 应用目录 = electron 运行时 + resources/{app,web,icon.ico} + 启动器 exe
# 1) 修改代码后重新生成 payload.zip，再编译安装包：
#    csc /target:winexe /win32icon:build\icon.ico ... /resource:release\payload.zip,payload.zip ...
```

## 与原站的关系

原站「作业统计大师」是 Vben Admin 打包的压缩产物，无法直接改功能；本项目按它的
页面结构与业务逻辑**重新实现**，因此：

- 不再请求原站接口，断网可用
- 代码是可读、可改的源码
- 未包含：微信小程序端、会员充值、第三方工具体系（按需再加）

## 改造建议

- 加拼音首字母搜索：在 `server/src/pinyin.js` 接入汉字转拼音字典即可
- 加 Excel 导入导出：后端装 `xlsx`，前端上传文件后走 `/api/students/batch`
- 安卓端：把 `dist` 或本地服务地址套进 Capacitor / WebView 即可复用同一套页面

## 多设备同步（电脑 / 手机互相接管）

任何一台装了本应用的设备都能独立运行完整服务；开启同步后，它们的数据库会自动保持一致，
一台关机或退出程序，另一台直接接管，数据不丢。

1. 在「我的 → 多设备同步」点「开启同步（本机生成同步码）」，得到 8 位同步码；
2. 其他设备在「用同步码加入」里输入同一个码（会清空该设备本地演示数据，再从对端拉全量）；
3. 之后同一 Wi-Fi 下会自动发现并双向同步（局域网 UDP 8898 发现 + HTTP 拉取增量）。

- 同一账号在多台设备都可登录；手机端不运行服务端，只做客户端，会自动探测并连接同网段
  正在运行的电脑（依次尝试上次地址、默认 http://192.168.3.36:8899、手动设置的地址）。
- 局域网访问被系统防火墙拦截时，用管理员身份执行一次（把路径换成实际 node.exe）：

  ```powershell
  netsh advfirewall firewall add rule name="TeachersKit" dir=in action=allow program="C:\Program Files\nodejs\node.exe" enable=yes
  ```

- 同步为「整行最后写入者胜」，适合教师个人/小团队多设备使用；三台以上设备会自动把
  收到的改动转给其他设备。冲突极少，出现时保留时间更晚的那次修改。

## 备份与迁移

```powershell
Copy-Item "$env:APPDATA\作业统计大师\data\teachers-kit.db" "D:\backup\teachers-kit-$(Get-Date -Format yyyyMMdd).db"
```