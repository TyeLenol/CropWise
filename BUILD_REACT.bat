@echo off
cd /d "%~dp0web"
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Download Node.js LTS, restart VS Code, and retry.
  pause
  exit /b 1
)
call npm install
if errorlevel 1 (
  echo npm install failed. Check your internet connection.
  pause
  exit /b 1
)
call npm run build
if errorlevel 1 (
  echo React build failed. Inspect the error above.
  pause
  exit /b 1
)
echo React build finished. Double-click START_CROPWISE.bat from the project root.
pause
