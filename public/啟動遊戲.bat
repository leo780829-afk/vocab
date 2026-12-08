@echo off
cd /d "%~dp0"
if not exist "%~dp0server.ps1" (
  echo [ERROR] server.ps1 not found. Please EXTRACT the whole zip first, then run this file from the extracted folder.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
if errorlevel 1 (
  echo.
  echo [ERROR] The game server stopped with an error. Please take a photo of this window.
  pause
)
