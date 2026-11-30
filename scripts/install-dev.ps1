<#
.SYNOPSIS
  Builds the dev version and installs it on a phone over Wi-Fi (wireless debugging).

.DESCRIPTION
  The dev build is a separate app ("Lyrics Viewer Dev", dev.lyricsviewer.dev), so it
  installs next to the release app without touching it or its saved library.

  First time only: on the phone open Settings > Developer options > Wireless debugging
  > "Pair device with pairing code", then run this script with -Pair.

.EXAMPLE
  .\scripts\install-dev.ps1 -Pair
  Pairs with the phone (asks for the pairing address and code), then builds and installs.

.EXAMPLE
  .\scripts\install-dev.ps1
  Finds the phone on the network, builds and installs.

.EXAMPLE
  .\scripts\install-dev.ps1 -Device 192.168.1.50:41235 -SkipBuild
  Installs the last build on the phone at that address (shown on the Wireless debugging screen).
#>
param(
    # ip:port from the Wireless debugging screen (not the pairing port). Found automatically if left out.
    [string]$Device,
    # Pair first (needed once per phone/computer, or after revoking authorizations).
    [switch]$Pair,
    # Install the existing APK without rebuilding.
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$package = 'dev.lyricsviewer.dev'
$apk = Join-Path $root 'app\build\outputs\apk\debug\app-debug.apk'

function Write-Step([string]$text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function Stop-WithError([string]$text) { Write-Host "`n$text" -ForegroundColor Red; exit 1 }

# ---------- adb ----------
$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (-not $sdk) { $sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$adb = Join-Path $sdk 'platform-tools\adb.exe'
if (-not (Test-Path $adb)) {
    $cmd = Get-Command adb -ErrorAction SilentlyContinue
    if ($cmd) { $adb = $cmd.Source } else { Stop-WithError "adb not found. Install Android SDK platform-tools or set ANDROID_HOME." }
}

# Serials of connected wireless devices (ip:port or mDNS names), ready for adb commands.
function Get-WirelessDevices {
    $lines = & $adb devices | Select-Object -Skip 1
    foreach ($line in $lines) {
        $parts = $line -split '\s+'
        if ($parts.Count -ge 2 -and $parts[1] -eq 'device' -and ($parts[0] -match ':\d+$' -or $parts[0] -match '_adb-tls-connect')) {
            $parts[0]
        }
    }
}

# ---------- pair (first time) ----------
if ($Pair) {
    Write-Step 'Pairing'
    Write-Host 'On the phone: Wireless debugging > Pair device with pairing code.'
    $pairAddress = Read-Host 'IP address & port shown in that dialog (e.g. 192.168.1.50:37123)'
    $code = Read-Host 'Wi-Fi pairing code'
    & $adb pair $pairAddress $code
    if ($LASTEXITCODE -ne 0) { Stop-WithError 'Pairing failed. Check the address and code (the code changes every time the dialog opens).' }
}

# ---------- connect ----------
Write-Step 'Connecting to the phone'
$serial = $null
if ($Device) {
    $out = (& $adb connect $Device | Out-String).Trim()
    Write-Host $out
    if ($out -notmatch 'connected to') { Stop-WithError "Could not connect to $Device. Is wireless debugging on, and is the phone paired (-Pair)?" }
    $serial = $Device
} else {
    $serial = Get-WirelessDevices | Select-Object -First 1
    if (-not $serial) {
        # Wireless debugging advertises itself on the local network.
        $found = & $adb mdns services | Select-String '_adb-tls-connect\._tcp\s+(\S+:\d+)'
        foreach ($m in $found) {
            $address = $m.Matches[0].Groups[1].Value
            $out = (& $adb connect $address | Out-String).Trim()
            Write-Host $out
            if ($out -match 'connected to') { $serial = $address; break }
        }
    }
    if (-not $serial) {
        Stop-WithError ("No phone found. Make sure the phone and this PC are on the same Wi-Fi and Wireless debugging is on.`n" +
            "First time? Run with -Pair. Or pass the address from the Wireless debugging screen: -Device ip:port")
    }
}
$model = (& $adb -s $serial shell getprop ro.product.model).Trim()
Write-Host "Using $model ($serial)"

# ---------- build ----------
if (-not $SkipBuild) {
    # Gradle needs JDK 17+; Android Studio's bundled one works.
    $javaOk = $false
    if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) { $javaOk = $true }
    if (-not $javaOk) {
        $jbr = 'C:\Program Files\Android\Android Studio\jbr'
        if (Test-Path $jbr) { $env:JAVA_HOME = $jbr }
    }

    Write-Step 'Building the web UI'
    Push-Location (Join-Path $root 'web')
    try {
        if (-not (Test-Path 'node_modules')) { npm install; if ($LASTEXITCODE -ne 0) { Stop-WithError 'npm install failed.' } }
        npm run build
        if ($LASTEXITCODE -ne 0) { Stop-WithError 'Web build failed.' }
    } finally { Pop-Location }

    Write-Step 'Building the dev APK'
    Push-Location $root
    try {
        & .\gradlew.bat assembleDebug -q
        if ($LASTEXITCODE -ne 0) { Stop-WithError 'Gradle build failed.' }
    } finally { Pop-Location }
}
if (-not (Test-Path $apk)) { Stop-WithError "No APK at $apk. Run without -SkipBuild." }

# ---------- install + open ----------
Write-Step "Installing on $model"
& $adb -s $serial install -r $apk
if ($LASTEXITCODE -ne 0) { Stop-WithError 'Install failed. The phone may need to confirm the install on screen.' }

& $adb -s $serial shell am start -n "$package/dev.lyricsviewer.MainActivity" | Out-Null
Write-Host "`nDone: Lyrics Viewer Dev is open on $model." -ForegroundColor Green
Write-Host 'First time: tap "Open settings" and allow notification access for "Lyrics Viewer Dev".'
