@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "scripts\deploy-cloudflare-pages.ps1"
if errorlevel 1 (
  echo.
  echo 发布未完成。请按上方提示检查 Cloudflare 账户 ID、Pages-only API Token 和网络。
  pause
  exit /b 1
)
pause
