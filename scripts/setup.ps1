param([switch]$SkipBuild)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $ProjectRoot 'backend'
$Frontend = Join-Path $ProjectRoot 'frontend'
$BackendEnv = Join-Path $Backend '.env'
$FrontendEnv = Join-Path $Frontend '.env'

$NodeCommand = Get-Command node -ErrorAction SilentlyContinue
$NpmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $NodeCommand -and (Test-Path 'C:\Program Files\nodejs\node.exe')) { $NodeCommand = Get-Item 'C:\Program Files\nodejs\node.exe' }
if (-not $NpmCommand -and (Test-Path 'C:\Program Files\nodejs\npm.cmd')) { $NpmCommand = Get-Item 'C:\Program Files\nodejs\npm.cmd' }
if (-not $NodeCommand -or -not $NpmCommand) { throw 'Node.js dan npm belum tersedia. Pasang Node.js LTS versi 22 atau lebih baru.' }

$NodeExe = if ($NodeCommand.Source) { $NodeCommand.Source } else { $NodeCommand.FullName }
$NpmExe = if ($NpmCommand.Source) { $NpmCommand.Source } else { $NpmCommand.FullName }
$env:Path = (Split-Path -Parent $NodeExe) + ';' + $env:Path
$NodeVersion = & $NodeExe --version
if ($NodeVersion -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 22) { throw "Backend memerlukan Node.js 22+. Versi terdeteksi: $NodeVersion" }

if (-not (Test-Path -LiteralPath $BackendEnv)) { Copy-Item -LiteralPath (Join-Path $Backend '.env.example') -Destination $BackendEnv }
$Text = Get-Content -LiteralPath $BackendEnv -Raw
$Additions = [Collections.Generic.List[string]]::new()
if ($Text -notmatch '(?m)^\s*DATABASE_URL\s*=') {
    $Additions.Add('DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require')
    Write-Warning 'DATABASE_URL ditambahkan sebagai contoh. Ganti dengan connection string PostgreSQL Anda (misalnya Prisma Postgres).'
}
if ($Text -notmatch '(?m)^\s*SESSION_SECRET\s*=') {
    $Bytes = New-Object byte[] 48
    $Random = [Security.Cryptography.RandomNumberGenerator]::Create()
    $Random.GetBytes($Bytes)
    $Random.Dispose()
    $Secret = [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+','A').Replace('/','B')
    $Additions.Add("SESSION_SECRET=$Secret")
    Write-Host 'SESSION_SECRET acak ditambahkan ke backend/.env.' -ForegroundColor Green
}
if ($Text -notmatch '(?m)^\s*PORT\s*=') { $Additions.Add('PORT=8000') }
if ($Text -notmatch '(?m)^\s*NODE_ENV\s*=') { $Additions.Add('NODE_ENV=development') }
if ($Text -notmatch '(?m)^\s*CORS_ORIGINS\s*=') { $Additions.Add('CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost,http://127.0.0.1') }
if ($Additions.Count -gt 0) {
    $Text = $Text.TrimEnd() + [Environment]::NewLine + [Environment]::NewLine + '# Node.js backend' + [Environment]::NewLine + ($Additions -join [Environment]::NewLine) + [Environment]::NewLine
    [IO.File]::WriteAllText($BackendEnv, $Text, [Text.UTF8Encoding]::new($false))
}
if (-not (Test-Path -LiteralPath $FrontendEnv)) { Copy-Item -LiteralPath (Join-Path $Frontend '.env.example') -Destination $FrontendEnv }

Push-Location $Backend
try {
    & $NpmExe install
    if ($LASTEXITCODE -ne 0) { throw 'Gagal memasang dependency backend Node.js.' }
} finally { Pop-Location }

Push-Location $Frontend
try {
    & $NpmExe install
    if ($LASTEXITCODE -ne 0) { throw 'Gagal memasang dependency frontend.' }
    if (-not $SkipBuild) {
        & $NpmExe run build
        if ($LASTEXITCODE -ne 0) { throw 'Build frontend gagal.' }
    }
} finally { Pop-Location }

$EnvText = Get-Content -LiteralPath $BackendEnv -Raw
if ($EnvText -match 'DATABASE_URL=postgresql://USER:PASSWORD@') {
    Write-Warning 'Isi DATABASE_URL di backend/.env dengan connection string PostgreSQL sebelum menjalankan backend.'
}
Write-Host 'Setup dependency Node.js selesai. Jalankan .\scripts\start-local.ps1 setelah DATABASE_URL di backend/.env terisi.' -ForegroundColor Green
