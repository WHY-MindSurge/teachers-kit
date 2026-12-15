@echo off
REM Teachers' Kit launcher (ASCII only: cmd mis-parses UTF-8 Chinese in .bat)
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Install Node 18+ from https://nodejs.org
  pause
  exit /b 1
)

if not exist "app\node_modules" (
  echo [1/2] Installing frontend dependencies...
  pushd app
  call npm install --no-audit --no-fund
  popd
)

if not exist "app\dist\index.html" (
  echo [2/2] Building frontend...
  pushd app
  call npm run build
  popd
)

echo.
echo Starting at http://127.0.0.1:8899  (close this window to stop)
echo Parent app (public): run  start-tunnel.ps1  in another window
echo Parent app (LAN):    http://YOUR-IP:8899/#/parent
echo.
node --no-warnings server\src\index.js
pause
