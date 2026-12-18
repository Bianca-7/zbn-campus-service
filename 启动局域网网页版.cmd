@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title 掌上校园 - 局域网网页

echo ========================================
echo   掌上校园 - 局域网网页
echo ========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js。请先安装 Node.js 22.13+ LTS。
  echo 安装后重新双击本启动文件。
  pause
  exit /b 1
)

node.exe -e "const v=process.versions.node.split('.').map(Number); if(v[0]<22 || (v[0]===22 && v[1]<13)) process.exit(1)"
if errorlevel 1 (
  echo 本应用的构建与局域网网页服务需要 Node.js 22.13+ LTS。
  echo 请升级 Node.js 后重新启动。
  pause
  exit /b 1
)

if not exist "node_modules\vite\bin\vite.js" (
  echo 首次运行：正在安装项目依赖……
  call npm.cmd ci
  if errorlevel 1 goto :failed
)

echo 正在准备网页……
call npm.cmd run build
if errorlevel 1 goto :failed

echo.
echo 正在启动网页服务。请保持此终端窗口打开。
echo.
call npm.cmd run serve:lan
if errorlevel 1 goto :failed
exit /b 0

:failed
echo.
echo 网页启动失败。请检查提示、网络连接或 TCP 4173 端口占用。
pause
exit /b 1
