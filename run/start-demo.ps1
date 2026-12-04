# EVA Transport - starts the presentation site and a public link (run through START-EVA.cmd).
# Opens three windows: the API (on Eva_Transport_API_Demo), the web app, and the Cloudflare tunnel.
# Closing those windows stops everything.
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$api = Join-Path $root "Backend\Eva_Transport_API"
$web = Join-Path $root "Frontend\eva-fleet-navigator-main"
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")

$serverFile = Join-Path $PSScriptRoot "sql-server.txt"
if (-not (Test-Path $serverFile)) { Write-Host "Run START-EVA.cmd first." -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }
$server = (Get-Content $serverFile -Raw).Trim()
$cf = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cf) { foreach ($p in "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe", "$env:ProgramFiles\cloudflared\cloudflared.exe") { if (Test-Path $p) { $cf = $p } } }

# 1. API on the presentation database (never the real one)
$conn = "Data Source=$server;Database=Eva_Transport_API_Demo;Integrated Security=True;Encrypt=True;Trust Server Certificate=True"
$apiCmd = "`$host.UI.RawUI.WindowTitle='EVA 1 - API (keep open)'; `$env:ASPNETCORE_ENVIRONMENT='Development'; `$env:ASPNETCORE_URLS='http://localhost:5017'; `$env:ConnectionStrings__DefaultConnection='$conn'; `$env:Database__ApplyMigrationsOnStartup='true'; Set-Location '$api'; dotnet run --no-launch-profile"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $apiCmd

# 2. Web app (forwards /api and /hubs to the API)
$webCmd = "`$host.UI.RawUI.WindowTitle='EVA 2 - Web app (keep open)'; Set-Location '$web'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $webCmd

Write-Host "Waiting for the site to start ..." -ForegroundColor Cyan
$ready = $false
for ($i = 0; $i -lt 90; $i++) {
  try { if ((Invoke-WebRequest "http://localhost:5017/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) { $ready = $true; break } } catch {}
  Start-Sleep -Seconds 2
}
if (-not $ready) { Write-Host "The API did not start - look at the window 'EVA 1 - API' for the error." -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }
Write-Host "Site is running on this PC: http://localhost:8080" -ForegroundColor Green

# 3. Public link
if (-not $cf) { Write-Host "cloudflared is missing - run START-EVA.cmd again. The site still works on this PC: http://localhost:8080" -ForegroundColor Yellow; Read-Host "Press Enter to close"; exit 1 }
# a new log file each run, so an older tunnel's link is never picked up
$log = Join-Path $env:TEMP ("eva-tunnel-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".log")
$tunCmd = "`$host.UI.RawUI.WindowTitle='EVA 3 - Public link (keep open)'; & '$cf' tunnel --no-autoupdate --url http://localhost:8080 2>&1 | Tee-Object -FilePath '$log'"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $tunCmd

$url = $null
for ($i = 0; $i -lt 60 -and -not $url; $i++) {
  Start-Sleep -Seconds 1
  if (Test-Path $log) { $m = Select-String -Path $log -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -First 1; if ($m) { $url = $m.Matches[0].Value } }
}
Write-Host ""
if ($url) {
  Write-Host "PUBLIC LINK (send it to anyone):" -ForegroundColor Green
  Write-Host "  $url" -ForegroundColor Yellow
  Set-Clipboard -Value $url
  Write-Host "(copied - paste it with Ctrl+V)"
  Start-Process $url
} else {
  Write-Host "Could not read the link - look in the window 'EVA 3 - Public link' for a line with trycloudflare.com" -ForegroundColor Yellow
}
Write-Host ""
Write-Host "To stop: close the three EVA windows." -ForegroundColor Cyan
Read-Host "Press Enter to close this window (the site keeps running)"
