@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22 or newer from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:8787 in your browser. Keep this window open while baking.
set "PORT="
node build.mjs
if errorlevel 1 (
  pause
  exit /b 1
)
node start.mjs
pause
