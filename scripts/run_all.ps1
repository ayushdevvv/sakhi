$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $Root ".venv\Scripts\python.exe"))) { throw "Run scripts\setup_windows.ps1 first." }
if (-not (Test-Path (Join-Path $Root "frontend\node_modules"))) { throw "Run scripts\setup_windows.ps1 first." }
Start-Process -FilePath "cmd.exe" -ArgumentList "/k", "`"$Root\scripts\run_backend.bat`"" -WorkingDirectory $Root
Start-Process -FilePath "cmd.exe" -ArgumentList "/k", "`"$Root\scripts\run_frontend.bat`"" -WorkingDirectory $Root
Start-Sleep -Seconds 2
Write-Host "SakhiSarthi services launched." -ForegroundColor Green
Write-Host "Web: http://localhost:5173"
Write-Host "API: http://127.0.0.1:8000"
Write-Host "API docs: http://127.0.0.1:8000/docs (development only)"
