@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
if not exist ".agent_tmp" mkdir ".agent_tmp"
set "TEMP=%~dp0.agent_tmp"
set "TMP=%~dp0.agent_tmp"
set "NODE_DISABLE_COMPILE_CACHE=1"
"%~dp0runtime\node.exe" "%~dp0admin.mjs"
if errorlevel 1 echo 服务操作失败，请检查上方信息。
pause
