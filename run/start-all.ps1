# EVA Transport - one click: set up whatever is missing, then start the site and its public link (START-EVA.cmd).
$ErrorActionPreference = "Continue"
$host.UI.RawUI.WindowTitle = "EVA Transport - start"
& (Join-Path $PSScriptRoot "setup-once.ps1") -Chained
if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host ""
Write-Host "=== Starting the site ===" -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "start-demo.ps1")
