@echo off
setlocal
set ROOT=%~dp0..
cd /d "%ROOT%\frontend"
if not exist node_modules (
  echo Frontend packages not found. Run scripts\setup_windows.ps1 first.
  pause
  exit /b 1
)
npm run dev
