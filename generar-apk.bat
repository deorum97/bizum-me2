@echo off
rem Doble clic para generar BizumMe.apk (ver generar-apk.log)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0generar-apk.ps1"
echo.
pause
