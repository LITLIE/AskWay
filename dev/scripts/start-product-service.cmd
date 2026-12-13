@echo off
chcp 65001 >nul
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-product-service.ps1" -Action Start
if errorlevel 1 echo 服务未启动，请查看上方说明。
pause
