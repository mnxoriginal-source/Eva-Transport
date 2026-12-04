# EVA Transport - setup on a Windows PC (run through START-EVA.cmd, which then starts the site).
# 1. installs missing tools with winget  2. finds SQL Server  3. creates the login signing key (user-secrets)
# 4. installs the web app libraries  5. creates the presentation database: restored from a .bak file when one is in the
#    project folder, otherwise built from scratch (migrations + Backend/scripts/seed-demo-data.mjs).
# Safe to run every time: each step skips what is already done. It never touches other databases.
# -Chained: called by start-all.ps1 (no "Press Enter" at the end).
param([switch]$Chained)
# "Continue": in Windows PowerShell 5.1 a native tool writing to stderr would otherwise stop the script.
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$api = Join-Path $root "Backend\Eva_Transport_API"
$web = Join-Path $root "Frontend\eva-fleet-navigator-main"
$db = "Eva_Transport_API_Demo"

function Step($t) { Write-Host ""; Write-Host "=== $t ===" -ForegroundColor Cyan }
function Ok($t) { Write-Host "  OK  $t" -ForegroundColor Green }
function Fail($t) { Write-Host "  !!  $t" -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }
function Refresh-Path { $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User") }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Find-Cloudflared {
  if (Has "cloudflared") { return (Get-Command cloudflared).Source }
  foreach ($p in "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe", "$env:ProgramFiles\cloudflared\cloudflared.exe") { if (Test-Path $p) { return $p } }
  return $null
}

Step "1/5  Tools"
Refresh-Path
if (-not (Has "winget")) { Fail "winget (App Installer) is missing. Install 'App Installer' from the Microsoft Store, then run this again." }
$need = @()
if (-not ((Has "dotnet") -and ((dotnet --list-sdks) -match "^11\."))) { $need += @{ id = "Microsoft.DotNet.SDK.11"; name = ".NET SDK 11" } }
if (-not (Has "node")) { $need += @{ id = "OpenJS.NodeJS.LTS"; name = "Node.js" } }
if (-not (Get-Service -Name "MSSQL*" -ErrorAction SilentlyContinue)) { $need += @{ id = "Microsoft.SQLServer.2022.Developer"; name = "SQL Server 2022 Developer" } }
if (-not (Has "sqlcmd")) { $need += @{ id = "Microsoft.Sqlcmd"; name = "sqlcmd" } }
if (-not (Find-Cloudflared)) { $need += @{ id = "Cloudflare.cloudflared"; name = "Cloudflare tunnel" } }
foreach ($n in $need) {
  Write-Host "  Installing $($n.name) ... (accept any Windows prompt)"
  winget install --id $n.id -e --accept-source-agreements --accept-package-agreements
  Refresh-Path
}
if (-not (Has "dotnet")) { Fail ".NET SDK is still missing. Install it from https://dotnet.microsoft.com/download/dotnet/11.0 then run this again." }
if (-not (Has "node")) { Fail "Node.js is still missing. Install it from https://nodejs.org then run this again." }
if (-not (Has "sqlcmd")) { Fail "sqlcmd is still missing. Restart the PC and run START-EVA.cmd again." }
Ok "dotnet, node, sqlcmd, cloudflared"

Step "2/5  SQL Server"
$server = $null
# EVA_SQL_SERVER: optional, for a SQL Server with another name (e.g. "MYPC\SQL2022").
$candidates = @($env:EVA_SQL_SERVER, "localhost", "localhost\SQLEXPRESS", "(localdb)\MSSQLLocalDB") | Where-Object { $_ }
foreach ($s in $candidates) {
  sqlcmd -S $s -E -C -l 5 -b -Q "SELECT 1" *> $null
  if ($LASTEXITCODE -eq 0) { $server = $s; break }
}
if (-not $server) { Fail "SQL Server is not running. Restart the PC (after installing SQL Server) and run START-EVA.cmd again." }
Set-Content -Path (Join-Path $PSScriptRoot "sql-server.txt") -Value $server -Encoding ascii
Ok "SQL Server found: $server"

Step "3/5  Login signing key"
Push-Location $api
$hasKey = (dotnet user-secrets list 2>$null) -match "^Jwt:SigningKey"
if ($hasKey) { Ok "already set" }
else {
  $bytes = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  dotnet user-secrets set "Jwt:SigningKey" ([Convert]::ToBase64String($bytes)) | Out-Null
  Ok "created (stored only on this PC)"
}
Pop-Location

Step "4/5  Web app libraries"
if (Test-Path (Join-Path $web "node_modules")) { Ok "already installed" }
else {
  Push-Location $web; npm install; $code = $LASTEXITCODE; Pop-Location
  if ($code -ne 0) { Fail "npm install failed (check the internet connection and run this again)." }
  Ok "installed"
}

Step "5/5  Presentation database ($db)"
$exists = (sqlcmd -S $server -E -C -h -1 -W -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM sys.databases WHERE name = '$db'").Trim()
$bak = Get-ChildItem -Path $root, (Join-Path $root "database") -Filter "Eva_Transport_API_Demo*.bak" -ErrorAction SilentlyContinue | Select-Object -First 1
if ($exists -eq "1") { Ok "already there - not changed" }
elseif ($bak) {
  # SQL Server reads the file with its own account, so copy it to a folder everyone can read.
  $shared = Join-Path $env:PUBLIC "Eva_Transport_API_Demo.bak"
  Copy-Item $bak.FullName $shared -Force
  $dataDir = (sqlcmd -S $server -E -C -h -1 -W -Q "SET NOCOUNT ON; SELECT CAST(SERVERPROPERTY('InstanceDefaultDataPath') AS nvarchar(400))").Trim()
  sqlcmd -S $server -E -C -b -Q "RESTORE DATABASE [$db] FROM DISK = N'$shared' WITH MOVE 'Eva_Transport_API_Demo' TO N'$dataDir$db.mdf', MOVE 'Eva_Transport_API_Demo_log' TO N'$dataDir${db}_log.ldf'"
  if ($LASTEXITCODE -ne 0) { Fail "Restoring the database failed (see the message above)." }
  Remove-Item $shared -ErrorAction SilentlyContinue
  Ok "restored from $($bak.Name)"
}
else {
  # No backup file (e.g. downloaded from GitHub): the API creates the empty database, then the seed script fills it
  # with the fictional presentation data and the demo logins. Runs on its own port so nothing else is disturbed.
  Write-Host "  Building it from scratch (first time only, takes a few minutes) ..."
  $port = 5019
  $bytes = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $token = [Convert]::ToBase64String($bytes)
  $log = Join-Path $env:TEMP "eva-db-setup.log"
  $env:ASPNETCORE_ENVIRONMENT = "Development"
  $env:ASPNETCORE_URLS = "http://localhost:$port"
  $env:ConnectionStrings__DefaultConnection = "Data Source=$server;Database=$db;Integrated Security=True;Encrypt=True;Trust Server Certificate=True"
  $env:Database__ApplyMigrationsOnStartup = "true"
  $env:Bootstrap__SetupToken = $token
  $proc = Start-Process dotnet -ArgumentList "run", "--no-launch-profile" -WorkingDirectory $api -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError "$log.err" -PassThru
  $ready = $false
  for ($i = 0; $i -lt 300 -and -not $proc.HasExited; $i++) {
    try { if ((Invoke-WebRequest "http://localhost:$port/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) { $ready = $true; break } } catch {}
    Start-Sleep -Seconds 2
  }
  foreach ($v in "ASPNETCORE_URLS", "ConnectionStrings__DefaultConnection", "Database__ApplyMigrationsOnStartup", "Bootstrap__SetupToken") { Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
  $code = 1
  if ($ready) {
    $env:EVA_API = "http://localhost:$port"; $env:EVA_SETUP_TOKEN = $token
    node (Join-Path $root "Backend\scripts\seed-demo-data.mjs"); $code = $LASTEXITCODE
    Remove-Item Env:EVA_SETUP_TOKEN -ErrorAction SilentlyContinue
  }
  if (-not $proc.HasExited) { taskkill /PID $proc.Id /T /F *> $null }
  if (-not $ready) { Fail "The API did not start. Details: $log and $log.err" }
  if ($code -ne 0) {
    # leave no half-filled database behind, so the next run starts clean
    sqlcmd -S $server -E -C -Q "IF DB_ID('$db') IS NOT NULL BEGIN ALTER DATABASE [$db] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$db]; END" *> $null
    Fail "Filling the database failed (see the message above). Run START-EVA.cmd again."
  }
  Ok "created with the presentation data"
}

Write-Host ""
Write-Host "Setup finished." -ForegroundColor Green
if (-not $Chained) { Read-Host "Press Enter to close" }
exit 0
