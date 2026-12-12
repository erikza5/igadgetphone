$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $ProjectRoot 'backend'
$Frontend = Join-Path $ProjectRoot 'frontend'
$Python = Join-Path $Backend '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $Python)) { throw 'Jalankan .\scripts\setup.ps1 terlebih dahulu.' }
$Node = Join-Path $env:ProgramFiles 'nodejs\node.exe'
$Vite = Join-Path $Frontend 'node_modules\vite\bin\vite.js'
if (-not (Test-Path -LiteralPath $Node) -or -not (Test-Path -LiteralPath $Vite)) { throw 'Dependency frontend belum tersedia. Jalankan .\scripts\setup.ps1 terlebih dahulu.' }
$BackendListener = Get-NetTCPConnection -State Listen -LocalPort 8000 -ErrorAction SilentlyContinue
$FrontendListener = Get-NetTCPConnection -State Listen -LocalPort 5173 -ErrorAction SilentlyContinue
if (-not $BackendListener) {
    Start-Process -FilePath $Python -ArgumentList @('manage.py','runserver','127.0.0.1:8000') -WorkingDirectory $Backend -WindowStyle Hidden
}
if (-not $FrontendListener) {
    Start-Process -FilePath $Node -ArgumentList @($Vite,'--host','127.0.0.1') -WorkingDirectory $Frontend -WindowStyle Hidden
}
Write-Host 'Django: http://127.0.0.1:8000  |  React: http://127.0.0.1:5173' -ForegroundColor Green
