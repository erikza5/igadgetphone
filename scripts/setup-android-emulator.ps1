$ErrorActionPreference = 'Stop'

$sdkRoot = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$sdkTools = Join-Path $sdkRoot 'cmdline-tools\latest'
$tempRoot = Join-Path $env:TEMP 'igadget-android-sdk-setup'
$jdkRoot = Join-Path $env:LOCALAPPDATA 'Android\jdk-17'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
New-Item -ItemType Directory -Force -Path $tempRoot, $sdkRoot | Out-Null

function Write-Step([string]$message) {
    Write-Host "`n==> $message" -ForegroundColor Cyan
}

function Get-Download([string]$uri, [string]$destination) {
    for ($attempt = 1; $attempt -le 3; $attempt++) {
        try {
            Remove-Item -LiteralPath $destination -Force -ErrorAction SilentlyContinue
            Invoke-WebRequest -Uri $uri -OutFile $destination -UseBasicParsing -TimeoutSec 1800
            return
        } catch {
            Remove-Item -LiteralPath $destination -Force -ErrorAction SilentlyContinue
            if ($attempt -eq 3) { throw }
            Write-Host "Unduhan gagal; mencoba lagi ($attempt/3)..." -ForegroundColor Yellow
            Start-Sleep -Seconds (5 * $attempt)
        }
    }
}

$java = Get-Command java.exe -ErrorAction SilentlyContinue
if (-not $java -and -not (Test-Path (Join-Path $jdkRoot 'bin\java.exe'))) {
    Write-Step 'Mengunduh JDK 17 Temurin agar SDK Manager dapat berjalan'
    $jdkArchive = Join-Path $tempRoot 'temurin-jdk17.zip'
    Write-Host 'Menggunakan arsip JDK 17 resmi Microsoft.'
    Get-Download 'https://aka.ms/download-jdk/microsoft-jdk-17-windows-x64.zip' $jdkArchive
    $jdkExtract = Join-Path $tempRoot 'jdk'
    Remove-Item -LiteralPath $jdkExtract -Recurse -Force -ErrorAction SilentlyContinue
    Expand-Archive -LiteralPath $jdkArchive -DestinationPath $jdkExtract -Force
    $jdkFolder = Get-ChildItem -LiteralPath $jdkExtract -Directory | Select-Object -First 1
    if (-not $jdkFolder) { throw 'Arsip JDK tidak berisi folder JDK.' }
    Remove-Item -LiteralPath $jdkRoot -Recurse -Force -ErrorAction SilentlyContinue
    Move-Item -LiteralPath $jdkFolder.FullName -Destination $jdkRoot
}
$env:JAVA_HOME = if (Test-Path (Join-Path $jdkRoot 'bin\java.exe')) { $jdkRoot } else { Split-Path (Split-Path (Get-Command java.exe).Source) }
$env:PATH = (Join-Path $env:JAVA_HOME 'bin') + ';' + $env:PATH

if (-not (Test-Path (Join-Path $sdkTools 'bin\sdkmanager.bat'))) {
    Write-Step 'Mengunduh Android SDK Command-line Tools resmi'
    $archive = Join-Path $tempRoot 'commandlinetools.zip'
    Get-Download 'https://dl.google.com/android/repository/commandlinetools-win_latest.zip' $archive
    $extractRoot = Join-Path $tempRoot 'commandlinetools'
    Remove-Item -LiteralPath $extractRoot -Recurse -Force -ErrorAction SilentlyContinue
    Expand-Archive -LiteralPath $archive -DestinationPath $extractRoot -Force
    New-Item -ItemType Directory -Force -Path (Split-Path $sdkTools) | Out-Null
    Remove-Item -LiteralPath $sdkTools -Recurse -Force -ErrorAction SilentlyContinue
    Move-Item -LiteralPath (Join-Path $extractRoot 'cmdline-tools') -Destination $sdkTools
}

$androidCli = Join-Path $sdkTools 'bin\android.exe'
$sdkManager = Join-Path $sdkTools 'bin\sdkmanager.bat'
$avdManager = Join-Path $sdkTools 'bin\avdmanager.bat'
$packages = @('platform-tools', 'emulator', 'system-images/android-35/google_apis/x86_64')

Write-Step 'Memasang emulator, platform tools, dan system image Android 15'
if (Test-Path $androidCli) {
    & $androidCli "--sdk=$sdkRoot" sdk install @packages
} else {
    Write-Host 'Memakai SDK Manager lama dengan format jalur paket Windows.' -ForegroundColor Yellow
    $legacyPackages = @('platform-tools', 'emulator', 'system-images/android-35/google_apis/x86_64')
    & $sdkManager "--sdk_root=$sdkRoot" @legacyPackages
}
if ($LASTEXITCODE -ne 0) { throw 'Pemasangan paket Android SDK gagal.' }

$env:ANDROID_HOME = $sdkRoot
$env:ANDROID_SDK_ROOT = $sdkRoot
[Environment]::SetEnvironmentVariable('ANDROID_HOME', $sdkRoot, 'User')
[Environment]::SetEnvironmentVariable('ANDROID_SDK_ROOT', $sdkRoot, 'User')
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$pathEntries = @($userPath -split ';' | Where-Object { $_ })
foreach ($entry in @((Join-Path $sdkRoot 'platform-tools'), (Join-Path $sdkRoot 'emulator'), (Join-Path $sdkTools 'bin'))) {
    if ($pathEntries -notcontains $entry) { $pathEntries += $entry }
}
[Environment]::SetEnvironmentVariable('Path', ($pathEntries -join ';'), 'User')

Write-Step 'Membuat perangkat virtual Pixel 7 dengan Android 15'
$avdPath = Join-Path $env:USERPROFILE '.android\avd\Igadget_Pixel_API_35.avd'
if (-not (Test-Path $avdPath)) {
    'no' | & $avdManager "--sdk_root=$sdkRoot" create avd --name 'Igadget_Pixel_API_35' --package 'system-images;android-35;google_apis;x86_64' --device 'pixel_7'
    if ($LASTEXITCODE -ne 0) { throw 'Pembuatan perangkat virtual gagal.' }
}

Write-Host "`nSelesai. SDK: $sdkRoot" -ForegroundColor Green
Write-Host 'Muat ulang VS Code, buka menu Emulator, lalu jalankan Igadget_Pixel_API_35.' -ForegroundColor Green
