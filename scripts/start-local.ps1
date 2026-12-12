$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $ProjectRoot 'backend'
$Frontend = Join-Path $ProjectRoot 'frontend'
$NodeCommand = Get-Command node -ErrorAction SilentlyContinue
$NpmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $NodeCommand -and (Test-Path 'C:\Program Files\nodejs\node.exe')) { $NodeCommand = Get-Item 'C:\Program Files\nodejs\node.exe' }
if (-not $NpmCommand -and (Test-Path 'C:\Program Files\nodejs\npm.cmd')) { $NpmCommand = Get-Item 'C:\Program Files\nodejs\npm.cmd' }
if (-not $NodeCommand -or -not $NpmCommand) { throw 'Node.js/npm tidak ditemukan. Jalankan .\scripts\setup.ps1 terlebih dahulu.' }
$NodeExe = if ($NodeCommand.Source) { $NodeCommand.Source } else { $NodeCommand.FullName }
$NpmExe = if ($NpmCommand.Source) { $NpmCommand.Source } else { $NpmCommand.FullName }
if (-not (Test-Path (Join-Path $Backend 'node_modules\express'))) { throw 'Dependency backend belum tersedia. Jalankan .\scripts\setup.ps1 terlebih dahulu.' }
if (-not (Test-Path (Join-Path $Frontend 'node_modules\vite'))) { throw 'Dependency frontend belum tersedia. Jalankan .\scripts\setup.ps1 terlebih dahulu.' }
if (-not (Test-Path (Join-Path $Backend '.env'))) { throw 'backend/.env belum ada. Jalankan .\scripts\setup.ps1 dan isi DATABASE_URL.' }
$BackendEnvText = Get-Content -LiteralPath (Join-Path $Backend '.env') -Raw
if ($BackendEnvText -notmatch '(?m)^\s*DATABASE_URL\s*=\s*postgres(?:ql)?://[^\s#]+@[^\s#]+') {
    throw 'Isi DATABASE_URL di backend/.env dengan connection string PostgreSQL Prisma sebelum menjalankan server.'
}
if ($BackendEnvText -match 'DATABASE_URL\s*=\s*postgres(?:ql)?://USER:PASSWORD@HOST') {
    throw 'Ganti contoh DATABASE_URL di backend/.env dengan connection string PostgreSQL Prisma sebelum menjalankan server.'
}

$BackendListener = Get-NetTCPConnection -State Listen -LocalPort 8000 -ErrorAction SilentlyContinue
$FrontendListener = Get-NetTCPConnection -State Listen -LocalPort 5173 -ErrorAction SilentlyContinue
if ($BackendListener) {
    try {
        $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/v2/health/' -TimeoutSec 3
        if ($health.service -ne 'igadget-api') { throw 'Port 8000 masih digunakan backend lama. Hentikan proses Django/Python lalu jalankan ulang.' }
    } catch { throw 'Port 8000 sudah digunakan. Hentikan server lama (Ctrl+C di terminal Django) sebelum menjalankan backend Node.' }
} else {
    Start-Process -FilePath $NodeExe -ArgumentList @('src/server.js') -WorkingDirectory $Backend -WindowStyle Hidden
}
if (-not $FrontendListener) {
    $ViteCli = Join-Path $Frontend 'node_modules\vite\bin\vite.js'
    Start-Process -FilePath $NodeExe -ArgumentList @($ViteCli,'--host','127.0.0.1') -WorkingDirectory $Frontend -WindowStyle Hidden
}
Write-Host 'Node.js API: http://127.0.0.1:8000  |  React: http://127.0.0.1:5173' -ForegroundColor Green
