$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "SakhiSarthi setup (Windows, no Docker)" -ForegroundColor Green

$PythonLauncher = Get-Command py -ErrorAction SilentlyContinue
$PythonCommand = $null
if ($PythonLauncher) {
    foreach ($Version in @("3.12", "3.11")) {
        & py -$Version -c "import sys; print(sys.version)" 2>$null
        if ($LASTEXITCODE -eq 0) { $PythonCommand = "py -$Version"; break }
    }
}
if (-not $PythonCommand) {
    $Python = Get-Command python -ErrorAction SilentlyContinue
    if ($Python) {
        & python -c "import sys; raise SystemExit(0 if sys.version_info[:2] in [(3, 11), (3, 12)] else 1)"
        if ($LASTEXITCODE -eq 0) { $PythonCommand = "python" }
    }
}
if (-not $PythonCommand) { throw "Python 3.11 or 3.12 is required. Install one and retry." }
if (-not (Test-Path ".venv")) {
    if ($PythonCommand -eq "python") { & python -m venv .venv }
    else { $Version = $PythonCommand.Replace("py -", ""); & py -$Version -m venv .venv }
}

$VenvPython = Join-Path $Root ".venv\Scripts\python.exe"
& $VenvPython -m pip install --upgrade pip
& $VenvPython -m pip install -r (Join-Path $Root "backend\requirements.txt")
if ($LASTEXITCODE -ne 0) { throw "Backend dependency installation failed." }

$BackendEnv = Join-Path $Root "backend\.env"
if (-not (Test-Path $BackendEnv)) {
    $Example = Get-Content (Join-Path $Root "backend\.env.example") -Raw
    $Secret = & $VenvPython -c "import secrets; print(secrets.token_urlsafe(48))"
    $Example = $Example -replace "replace-with-a-unique-random-secret-at-least-32-characters", $Secret.Trim()
    Set-Content -Path $BackendEnv -Value $Example -Encoding UTF8
    Write-Host "Created backend/.env with a generated development secret." -ForegroundColor Green
}

$FrontendEnv = Join-Path $Root "frontend\.env"
if (-not (Test-Path $FrontendEnv)) {
    Copy-Item (Join-Path $Root "frontend\.env.example") $FrontendEnv
} else {
    $FrontendConfig = Get-Content $FrontendEnv -Raw
    if ($FrontendConfig -notmatch '(?m)^VITE_WORKSPACE_ENTRY_MODE=') {
        Add-Content -Path $FrontendEnv -Value "`nVITE_WORKSPACE_ENTRY_MODE=direct" -Encoding UTF8
        Write-Host "Enabled direct role entry for local development in frontend/.env." -ForegroundColor Green
    }
}

Set-Location (Join-Path $Root "frontend")
npm install --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw "Frontend dependency installation failed." }

Write-Host "Setup complete. Run .\scripts\run_all.ps1 from the repository root." -ForegroundColor Green
