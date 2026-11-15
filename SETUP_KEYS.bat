@echo off
cd /d "%~dp0"
if not exist ".env" (
  copy /Y ".env.example" ".env" >nul
  echo Created your private .env file.
) else (
  echo Your existing .env file was preserved.
)
echo Add your Khaya subscription key after CROPWISE_KHAYA_SUBSCRIPTION_KEY=
echo You can add Earth Engine credentials in this same file later.
echo IMPORTANT: Never share the file or put it on GitHub.
start "" notepad.exe ".env"
