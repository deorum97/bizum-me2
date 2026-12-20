@echo off
rem Doble clic para subir los cambios y publicar BizumMe.apk como release en GitHub
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0publicar-release.ps1"
echo.
pause
