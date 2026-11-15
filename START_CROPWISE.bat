@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  set "PY=.venv\Scripts\python.exe"
) else (
  set "PY=python"
)
if not exist "web\dist\index.html" (
  echo [INFO] React build is missing. This will open the previous HTML frontend.
  echo [INFO] To activate the new React app, run BUILD_REACT.bat first.
)
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:8000"
%PY% -m uvicorn backend.main:app --reload
pause
