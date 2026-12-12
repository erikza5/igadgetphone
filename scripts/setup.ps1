param(
    [switch]$SkipDatabase,
    [switch]$CreateAdmin
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $ProjectRoot 'backend'
$Frontend = Join-Path $ProjectRoot 'frontend'
$BackendEnv = Join-Path $Backend '.env'
$FrontendEnv = Join-Path $Frontend '.env'

function Require-Command([string]$Name, [string]$InstallHint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "$Name belum tersedia. $InstallHint"
    }
}

function New-Secret([int]$Bytes = 32) {
    $Buffer = New-Object byte[] $Bytes
    $Generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $Generator.GetBytes($Buffer)
    $Generator.Dispose()
    return [Convert]::ToBase64String($Buffer).TrimEnd('=').Replace('+','A').Replace('/','B')
}

function Set-EnvValue([string]$Path, [string]$Key, [string]$Value) {
    $Lines = @(Get-Content -LiteralPath $Path)
    $Pattern = '^' + [regex]::Escape($Key) + '=' 
    $Found = $false
    for ($i = 0; $i -lt $Lines.Count; $i++) {
        if ($Lines[$i] -match $Pattern) {
            $Lines[$i] = "$Key=$Value"
            $Found = $true
        }
    }
    if (-not $Found) { $Lines += "$Key=$Value" }
    [System.IO.File]::WriteAllLines($Path, [string[]]$Lines, (New-Object System.Text.UTF8Encoding($false)))
}

$PythonExe = (Get-Command 'python' -ErrorAction SilentlyContinue).Source
if (-not $PythonExe -or $PythonExe -match '\\WindowsApps\\') {
    $PythonExe = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python3*\python.exe') -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $PythonExe) { throw 'Python belum tersedia. Pasang Python 3.12 atau lebih baru.' }

$NodeDirectory = 'C:\Program Files\nodejs'
if (Test-Path (Join-Path $NodeDirectory 'npm.cmd')) {
    if (($env:Path -split ';') -notcontains $NodeDirectory) { $env:Path = "$NodeDirectory;$env:Path" }
}
if (-not (Get-Command 'npm.cmd' -ErrorAction SilentlyContinue)) { throw 'npm belum tersedia. Pasang Node.js LTS.' }

if (-not (Test-Path -LiteralPath $BackendEnv)) {
    Copy-Item (Join-Path $Backend '.env.example') $BackendEnv
    Set-EnvValue $BackendEnv 'DJANGO_SECRET_KEY' (New-Secret 48)
    Set-EnvValue $BackendEnv 'POSTGRES_PASSWORD' (New-Secret 24)
    Set-EnvValue $BackendEnv 'REDIS_URL' ''
}
if (-not (Test-Path -LiteralPath $FrontendEnv)) {
    Copy-Item (Join-Path $Frontend '.env.example') $FrontendEnv
}

$VenvPython = Join-Path $Backend '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $VenvPython)) {
    & $PythonExe -m venv (Join-Path $Backend '.venv')
    if ($LASTEXITCODE -ne 0) { throw 'Gagal membuat virtual environment Python.' }
}
& $VenvPython -m pip install -r (Join-Path $Backend 'requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'Gagal memasang dependency backend.' }

Push-Location $Frontend
try {
    npm.cmd install
    if ($LASTEXITCODE -ne 0) { throw 'Gagal memasang dependency frontend.' }
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Build frontend gagal.' }
} finally { Pop-Location }

if (-not $SkipDatabase) {
    $Psql = Get-Command 'psql' -ErrorAction SilentlyContinue
    if (-not $Psql) {
        $Psql = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
            Sort-Object FullName -Descending | Select-Object -First 1
    }
    if (-not $Psql) { throw 'PostgreSQL belum terpasang atau psql.exe tidak ditemukan.' }
    $PsqlExe = if ($Psql.Source) { $Psql.Source } else { $Psql.FullName }

    # WinGet's unattended EDB installer uses `postgres` as its default superuser password.
    $env:PGPASSWORD = 'postgres'

    $AppPassword = (Get-Content $BackendEnv | Where-Object { $_ -match '^POSTGRES_PASSWORD=' } | Select-Object -First 1) -replace '^POSTGRES_PASSWORD=', ''
    $Sql = "DO `$`$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'igadget') THEN CREATE ROLE igadget LOGIN PASSWORD '$AppPassword'; ELSE ALTER ROLE igadget WITH LOGIN PASSWORD '$AppPassword'; END IF; END `$`$;"
    & $PsqlExe -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -c $Sql
    if ($LASTEXITCODE -ne 0) { throw 'Gagal menyiapkan role PostgreSQL.' }
    $DbExists = & $PsqlExe -h 127.0.0.1 -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='igadget'"
    if ($LASTEXITCODE -ne 0) { throw 'Gagal memeriksa database PostgreSQL.' }
    if (@($DbExists) -notcontains '1') {
        & $PsqlExe -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE igadget OWNER igadget;'
        if ($LASTEXITCODE -ne 0) { throw 'Gagal membuat database igadget.' }
    }
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}

Push-Location $Backend
try {
    if (-not $SkipDatabase) {
        & $VenvPython manage.py makemigrations accounts catalog bookings
        if ($LASTEXITCODE -ne 0) { throw 'Pembuatan migrasi Django gagal.' }
        & $VenvPython manage.py migrate
        if ($LASTEXITCODE -ne 0) { throw 'Migrasi Django gagal.' }
    }
    if ($CreateAdmin) {
        & $VenvPython manage.py create_admin
        if ($LASTEXITCODE -ne 0) { throw 'Pembuatan admin gagal.' }
    }
} finally { Pop-Location }

if ($SkipDatabase) {
    Write-Host 'Dependency dan frontend siap; database/migrasi masih belum disiapkan. Jalankan .\scripts\setup.ps1 setelah PostgreSQL tersedia.' -ForegroundColor Yellow
} else {
    Write-Host 'Setup selesai. Jalankan .\scripts\start-local.ps1 untuk memulai Django dan frontend.' -ForegroundColor Green
}
