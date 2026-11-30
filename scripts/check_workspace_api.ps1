param(
  [Parameter(Mandatory = $true)]
  [string]$ApiHost
)

$base = $ApiHost.TrimEnd('/')
Write-Host "Checking SakhiSarthi API: $base" -ForegroundColor Cyan

try {
  $health = Invoke-RestMethod -Uri "$base/health" -Method Get -TimeoutSec 20
  if ($health.status -ne 'ok') { throw "Health endpoint did not return status=ok." }
  Write-Host "Health: OK ($($health.environment))" -ForegroundColor Green

  foreach ($role in @('leader', 'member', 'buyer', 'federation')) {
    $session = Invoke-RestMethod -Uri "$base/api/v1/demo/session?role=$role" -Method Get -TimeoutSec 20
    if (-not $session.id -or -not $session.role) { throw "Role '$role' returned an incomplete session." }
    Write-Host ("{0}: OK ({1})" -f $role, $session.role) -ForegroundColor Green
  }

  Write-Host "All four role session endpoints are reachable." -ForegroundColor Green
} catch {
  Write-Error "Workspace API check failed: $($_.Exception.Message)"
  Write-Host "Check DEMO_MODE, ENVIRONMENT, SEED_DEMO, CORS and the FastAPI deployment." -ForegroundColor Yellow
  exit 1
}
