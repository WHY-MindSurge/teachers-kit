# 家长端公网访问：启动本地服务 + 内网穿透隧道
# 用法：右键「使用 PowerShell 运行」，或 .\start-tunnel.ps1 -Method pinggy|cloudflare|ssh
param([ValidateSet('auto','ngrok','pinggy','cloudflare','ssh')]$Method = 'auto')
$ErrorActionPreference = 'Stop'
# Windows 环境变量名大小写不敏感，同时存在大小写两份代理变量时 Start-Process 会报重复键
foreach ($n in @('HTTP_PROXY','HTTPS_PROXY','NO_PROXY','ALL_PROXY')) {
  $lo = $n.ToLower()
  if ((Test-Path "Env:$n") -and (Test-Path "Env:$lo")) { Remove-Item "Env:$lo" -ErrorAction SilentlyContinue }
}
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$tools = Join-Path $root 'tools'
$cf = Join-Path $tools 'cloudflared.exe'
$ngrokExe = Join-Path $tools 'ngrok.exe'
$ngrokCmd = Get-Command ngrok -ErrorAction SilentlyContinue
if (-not (Test-Path $ngrokExe) -and $ngrokCmd) { $ngrokExe = $ngrokCmd.Source }
$ngrokConf = Join-Path $root 'data\tunnel.config.json'
$ngrokZip = Join-Path $tools 'ngrok.zip'
$log = Join-Path $root '_tunnel.log'
$urlFile = Join-Path $root '_tunnel-url.txt'
$pidFile = Join-Path $root '_tunnel.pid'
$port = 8899

New-Item -ItemType Directory -Force $tools | Out-Null
$env:TK_HOST = '0.0.0.0'

function Test-Ngrok {
  if (-not (Test-Path $ngrokExe)) { return $false }
  try { & $ngrokExe config check *> $null; return ($LASTEXITCODE -eq 0) } catch { return $false }
}

function Get-NgrokDomain {
  if (-not (Test-Path $ngrokConf)) { return '' }
  try {
    $j = Get-Content $ngrokConf -Raw | ConvertFrom-Json
    return [string]$j.domain
  } catch { return '' }
}

function Install-Ngrok {
  Write-Host '正在下载 ngrok（约 25MB，只需一次）...'
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest 'https://bin.equinox.io/c/bNyj1mQVY4c/ngrok-v3-stable-windows-amd64.zip' -OutFile $ngrokZip -UseBasicParsing
  Expand-Archive -Path $ngrokZip -DestinationPath $tools -Force
  Remove-Item $ngrokZip -Force -ErrorAction SilentlyContinue
  if (-not (Test-Path $ngrokExe)) { throw 'ngrok 解压失败' }
}

function Test-Cloudflared {
  if (-not (Test-Path $cf)) { return $false }
  try { return ((Get-Item $cf).Length -gt 50000000) } catch { return $false }
}

# 1) 本地服务没在跑就先启动
$alive = $false
try { $null = Invoke-WebRequest "http://127.0.0.1:$port/" -UseBasicParsing -TimeoutSec 2; $alive = $true } catch { }
if (-not $alive) {
  Write-Host '启动本地服务 ...'
  Start-Process -FilePath 'node' -ArgumentList '--no-warnings','server/src/index.js' -WorkingDirectory $root -WindowStyle Hidden
  Start-Sleep -Seconds 2
}

# 2) 选隧道方式（auto：有 cloudflared 就用它，否则用 pinggy，都是免费）
if ($Method -eq 'auto') {
  if (Test-Ngrok) { $Method = 'ngrok' }
  elseif (Test-Cloudflared) { $Method = 'cloudflare' }
  elseif (Get-Command ssh -ErrorAction SilentlyContinue) { $Method = 'pinggy' }
  else { $Method = 'cloudflare' }
}
if (($Method -eq 'pinggy' -or $Method -eq 'ssh') -and -not (Get-Command ssh -ErrorAction SilentlyContinue)) {
  Write-Host '没有 ssh 命令（Windows 可选功能「OpenSSH 客户端」），改用 cloudflared'
  $Method = 'cloudflare'
}

Get-Process ngrok -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 800
foreach ($f in @($log, "$log.err", $urlFile)) { if (Test-Path $f) { Remove-Item $f -Force -ErrorAction SilentlyContinue } }

$proc = $null
if ($Method -eq 'ngrok') {
  if (-not (Test-Path $ngrokExe)) { Install-Ngrok }
  if (-not (Test-Ngrok)) {
    Write-Host 'ngrok 还没配置 authtoken：先运行一次（把 TOKEN 换成自己的）：'
    Write-Host "  ngrok config add-authtoken TOKEN"
    exit 1
  }
  $domain = Get-NgrokDomain
  $ngrokArgs = @('http', $port)
  if ($domain) {
    Write-Host "使用 ngrok 固定域名 $domain ..."
    $ngrokArgs += "--domain=$domain"
  } else {
    Write-Host 'ngrok 没有固定域名，本次使用临时地址（重启后会变）。'
    Write-Host '想要固定：dashboard.ngrok.com → Domains → Create Domain，然后写入 data\tunnel.config.json：'
    Write-Host '  { "domain": "xxxx.ngrok-free.app" }'
  }
  $ngrokArgs += '--log=stdout'
  $proc = Start-Process $ngrokExe -PassThru -WindowStyle Hidden `
    -ArgumentList $ngrokArgs `
    -RedirectStandardOutput $log -RedirectStandardError "$log.err"
} elseif ($Method -eq 'pinggy') {
  Write-Host '使用 pinggy 隧道（免费，无需注册下载；单次连接约 60 分钟后过期）...'
  $proc = Start-Process ssh -PassThru -WindowStyle Hidden `
    -ArgumentList '-p','443','-o','StrictHostKeyChecking=no','-o','ServerAliveInterval=20','-o','ExitOnForwardFailure=yes',"-R0:localhost:$port",'qr@a.pinggy.io' `
    -RedirectStandardOutput $log -RedirectStandardError "$log.err"
} elseif ($Method -eq 'ssh') {
  Write-Host '使用 ssh 方式（localhost.run）...'
  $proc = Start-Process ssh -PassThru -WindowStyle Hidden `
    -ArgumentList '-o','StrictHostKeyChecking=no','-o','ServerAliveInterval=20','-o','ExitOnForwardFailure=yes','-N',"-R 80:localhost:$port",'nokey@localhost.run' `
    -RedirectStandardOutput $log -RedirectStandardError "$log.err"
} else {
  if (-not (Test-Cloudflared)) {
    if (Test-Path $cf) { Remove-Item $cf -Force }
    Write-Host '第一次使用，正在下载 cloudflared（约 55MB，只需一次）...'
    $ProgressPreference = 'SilentlyContinue'
    try {
      Invoke-WebRequest 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $cf -UseBasicParsing
    } catch {
      Write-Host '下载失败，改用 pinggy 隧道（无需下载）'
      $proc = Start-Process ssh -PassThru -WindowStyle Hidden `
        -ArgumentList '-p','443','-o','StrictHostKeyChecking=no','-o','ServerAliveInterval=20','-o','ExitOnForwardFailure=yes',"-R0:localhost:$port",'qr@a.pinggy.io' `
        -RedirectStandardOutput $log -RedirectStandardError "$log.err"
    }
  }
  if (-not $proc) {
    $proc = Start-Process $cf -PassThru -WindowStyle Hidden `
      -ArgumentList 'tunnel','--url',"http://127.0.0.1:$port",'--no-autoupdate' `
      -RedirectStandardOutput $log -RedirectStandardError "$log.err"
  }
}
if ($proc) { Set-Content -Path $pidFile -Value $proc.Id -Encoding ascii }

# 3) 等隧道地址
$patterns = @(
  'https://[a-z0-9-]+\.trycloudflare\.com',
  'https://[a-z0-9-]+\.run\.pinggy-free\.link',
  'https://[a-z0-9-]+\.free\.pinggy\.net',
  'https://[a-z0-9]+\.lhr\.life',
  'https://[a-z0-9]+\.localhost\.run'
)
$url = $null
if ($Method -eq 'ngrok') {
  for ($i = 0; $i -lt 120; $i++) {
    Start-Sleep -Milliseconds 500
    try {
      $api = Invoke-RestMethod 'http://127.0.0.1:4040/api/tunnels' -TimeoutSec 2
      $pu = ($api.tunnels | Where-Object { $_.public_url -like 'https://*' } | Select-Object -First 1).public_url
      if ($pu) { $url = $pu; break }
    } catch { }
  }
}
for ($i = 0; ($i -lt 120) -and -not $url; $i++) {
  Start-Sleep -Milliseconds 500
  foreach ($f in @($log, "$log.err")) {
    if ($url -or -not (Test-Path $f)) { continue }
    foreach ($p in $patterns) {
      $m = Select-String -Path $f -Pattern $p -AllMatches | Select-Object -First 1
      if ($m -and $m.Matches[0].Value -notmatch 'admin\.localhost\.run') { $url = $m.Matches[0].Value; break }
    }
  }
  if ($url) { break }
}

if (-not $url) {
  Write-Host '隧道没有在 1 分钟内就绪，请看日志：' $log $log.err
  exit 1
}
Set-Content -Path $urlFile -Value $url -Encoding ascii
$pubDir = Join-Path $root 'data'
New-Item -ItemType Directory -Force $pubDir | Out-Null
$pubJson = (@{ url = $url } | ConvertTo-Json -Compress)
[System.IO.File]::WriteAllText((Join-Path $pubDir 'public-url.json'), $pubJson, (New-Object System.Text.UTF8Encoding($false)))

Write-Host ''
Write-Host '家长端地址（发给家长，手机在任何地方都能打开）：' -ForegroundColor Green
Write-Host "  $url/#/parent" -ForegroundColor Cyan
Write-Host ''
Write-Host '老师端还是本机：http://127.0.0.1:8899' -ForegroundColor DarkGray
Write-Host '注意：免费隧道地址每次重启都会变；不用时运行 stop-tunnel.ps1 关闭。' -ForegroundColor DarkGray
