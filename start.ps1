# 教师工作台 · 一键启动
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "未找到 Node.js，请先安装 Node 18+：https://nodejs.org" -ForegroundColor Red
  exit 1
}

if (-not (Test-Path "app\node_modules")) {
  Write-Host "首次运行，安装前端依赖…" -ForegroundColor Cyan
  Push-Location app; npm install --no-audit --no-fund; Pop-Location
}

if (-not (Test-Path "app\dist\index.html")) {
  Write-Host "构建前端…" -ForegroundColor Cyan
  Push-Location app; npm run build; Pop-Location
}

$env:TK_HOST = '0.0.0.0'
Write-Host "启动服务 → http://127.0.0.1:8899  （同一 Wi-Fi 的手机可用 http://本机IP:8899 访问；Ctrl+C 停止）" -ForegroundColor Green
node --no-warnings server/src/index.js
