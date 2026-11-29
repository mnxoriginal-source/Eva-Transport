# EVA Transport - one-time setup on a new Windows PC (run through 1-setup-once.cmd).
# 1. installs missing tools with winget  2. finds SQL Server  3. restores the presentation database from the .bak
# 4. creates the login signing key (user-secrets)  5. installs the web app libraries.
# Safe to run again: every step skips what is already done. It never touches other databases.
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
if (-not (Has "sqlcmd")) { Fail "sqlcmd is still missing. Close this window and run 1-setup-once.cmd again (a restart of the PC may be needed)." }
Ok "dotnet, node, sqlcmd, cloudflared"

Step "2/5  SQL Server"
$server = $null
foreach ($s in "localhost", "localhost\SQLEXPRESS", "(localdb)\MSSQLLocalDB") {
  sqlcmd -S $s -E -C -l 5 -b -Q "SELECT 1" *> $null
  if ($LASTEXITCODE -eq 0) { $server = $s; break }
}
if (-not $server) { Fail "SQL Server is not running. Restart the PC (after installing SQL Server) and run this again." }
Set-Content -Path (Join-Path $PSScriptRoot "sql-server.txt") -Value $server -Encoding ascii
Ok "SQL Server found: $server"

Step "3/5  Presentation database ($db)"
$exists = (sqlcmd -S $server -E -C -h -1 -W -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM sys.databases WHERE name = '$db'").Trim()
if ($exists -eq "1") { Ok "already there - not changed" }
else {
  $bak = Get-ChildItem -Path $root, (Join-Path $root "database") -Filter "Eva_Transport_API_Demo*.bak" -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $bak) { Fail "No Eva_Transport_API_Demo...bak file found. Put it in the project folder (next to START_HERE.md) and run this again." }
  # SQL Server reads the file with its own account, so copy it to a folder everyone can read.
  $shared = Join-Path $env:PUBLIC "Eva_Transport_API_Demo.bak"
  Copy-Item $bak.FullName $shared -Force
  $dataDir = (sqlcmd -S $server -E -C -h -1 -W -Q "SET NOCOUNT ON; SELECT CAST(SERVERPROPERTY('InstanceDefaultDataPath') AS nvarchar(400))").Trim()
  sqlcmd -S $server -E -C -b -Q "RESTORE DATABASE [$db] FROM DISK = N'$shared' WITH MOVE 'Eva_Transport_API_Demo' TO N'$dataDir$db.mdf', MOVE 'Eva_Transport_API_Demo_log' TO N'$dataDir${db}_log.ldf'"
  if ($LASTEXITCODE -ne 0) { Fail "Restoring the database failed (see the message above)." }
  Remove-Item $shared -ErrorAction SilentlyContinue
  Ok "restored from $($bak.Name)"
}

Step "4/5  Login signing key"
Push-Location $api
$hasKey = (dotnet user-secrets list 2>$null) -match "^Jwt:SigningKey"
if ($hasKey) { Ok "already set" }
else {
  $bytes = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  dotnet user-secrets set "Jwt:SigningKey" ([Convert]::ToBase64String($bytes)) | Out-Null
  Ok "created (stored only on this PC)"
}
Pop-Location

Step "5/5  Web app libraries"
if (Test-Path (Join-Path $web "node_modules")) { Ok "already installed" }
else {
  Push-Location $web; npm install; $code = $LASTEXITCODE; Pop-Location
  if ($code -ne 0) { Fail "npm install failed (check the internet connection and run this again)." }
  Ok "installed"
}

Write-Host ""
Write-Host "Setup finished. Now double-click 2-start-demo.cmd" -ForegroundColor Green
Read-Host "Press Enter to close"
