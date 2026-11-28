@echo off
setlocal
set ROOT=%~dp0..
call "%ROOT%\.venv\Scripts\activate.bat"
if errorlevel 1 (
  echo Python virtual environment not found. Run scripts\setup_windows.ps1 first.
  pause
  exit /b 1
)
cd /d "%ROOT%\backend"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
