# 关闭家长端隧道（本地服务不关）
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$pidFile = Join-Path $root '_tunnel.pid'
if (Test-Path $pidFile) {
  $tid = [int](Get-Content $pidFile -Raw).Trim()
  Stop-Process -Id $tid -Force -ErrorAction SilentlyContinue
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}
Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force
Get-CimInstance Win32_Process -Filter "Name = 'ssh.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like '*localhost.run*' -or $_.CommandLine -like '*pinggy*' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Write-Host '已关闭隧道'
