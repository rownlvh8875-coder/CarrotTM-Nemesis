# Google Android SDK stable packages and the signed Carrot TM 2.19-aa.1 test APK.
[CmdletBinding()]
param(
    [string] $InstallDir,
    [switch] $PrepareOnly
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

if (-not $PrepareOnly -and [Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
    throw 'Run the DHU in Windows PowerShell on the PC with the Galaxy connected over USB.'
}
if (-not $InstallDir) {
    if (-not $env:LOCALAPPDATA) {
        throw 'Specify -InstallDir when LOCALAPPDATA is unavailable.'
    }
    $InstallDir = Join-Path $env:LOCALAPPDATA 'CarrotTM-DHU'
}
$InstallDir = [System.IO.Path]::GetFullPath($InstallDir)
New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null

function Get-VerifiedDownload([string] $Url, [string] $Name, [string] $ExpectedHash) {
    $path = Join-Path $InstallDir $Name
    if ((Test-Path -LiteralPath $path -PathType Leaf) -and
        (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -eq $ExpectedHash) {
        return $path
    }

    $temporary = "$path.$([Guid]::NewGuid().ToString('N')).download"
    try {
        Write-Host "Downloading $Name"
        Invoke-WebRequest -Uri $Url -OutFile $temporary -UseBasicParsing
        if ((Get-FileHash -LiteralPath $temporary -Algorithm SHA256).Hash -ne $ExpectedHash) {
            throw "SHA-256 mismatch for $Name."
        }
        Move-Item -LiteralPath $temporary -Destination $path -Force
        return $path
    } finally {
        if (Test-Path -LiteralPath $temporary) {
            Remove-Item -LiteralPath $temporary -Force
        }
    }
}

function Expand-SdkPackage([string] $Archive, [string] $Folder, [string[]] $RequiredFiles) {
    $destination = Join-Path $InstallDir $Folder
    $missing = @($RequiredFiles | Where-Object {
        -not (Test-Path -LiteralPath (Join-Path $destination $_) -PathType Leaf)
    })
    if ($missing.Count -gt 0) {
        Expand-Archive -LiteralPath $Archive -DestinationPath $destination -Force
        foreach ($file in $RequiredFiles) {
            if (-not (Test-Path -LiteralPath (Join-Path $destination $file) -PathType Leaf)) {
                throw "Missing $file after extracting $Archive."
            }
        }
    }
    return $destination
}

$googleRepository = 'https://dl.google.com/android/repository'
$adbZip = 'platform-tools_r37.0.3-win.zip'
$adbHash = '89d108360a3bf2924d3bea837239edaccc22fd6ff5befd3787c4348a9fe4f09d'
$adbArchive = Get-VerifiedDownload "$googleRepository/$adbZip" $adbZip $adbHash
$dhuZip = 'desktop-head-unit-windows-x64_r02.0.zip'
$dhuHash = 'c15cfceb74c27d0283d136853c6a69f2173d74f2b2cdbd0cc7754353d39df982'
$dhuArchive = Get-VerifiedDownload "$googleRepository/$dhuZip" $dhuZip $dhuHash

$apkName = 'carrot-vision3d-v2.19-aa.1-santafe-tm.apk'
$publication = 'https://raw.githubusercontent.com/rownlvh8875-coder/CarrotTM-Nemesis/c8f28360ec94378079eafa3e9a1c1a6ebe2ef8e2/phone-tests/b82b924'
$apk = Get-VerifiedDownload "$publication/$apkName" $apkName '7effdcdaa671c8624ce07ada6f65620adf81aa89e3bd9ddf425f92d04bc9a577'

$adbFolder = Expand-SdkPackage $adbArchive 'adb-37.0.3' @(
    'platform-tools/adb.exe', 'platform-tools/AdbWinApi.dll', 'platform-tools/AdbWinUsbApi.dll'
)
$dhuFolder = Expand-SdkPackage $dhuArchive 'dhu-2.0' @(
    'desktop-head-unit.exe', 'libusb-1.0.dll', 'config/default_720p.ini'
)
$adb = Join-Path $adbFolder 'platform-tools/adb.exe'
$dhu = Join-Path $dhuFolder 'desktop-head-unit.exe'
Write-Host "Verified tools and APK are ready in $InstallDir."
if ($PrepareOnly) { return }

& $adb start-server
if ($LASTEXITCODE -ne 0) { throw 'ADB failed to start.' }
& $adb devices -l
if ($LASTEXITCODE -ne 0) { throw 'ADB failed to list devices.' }
$serial = (& $adb -d get-serialno | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or -not $serial -or $serial -eq 'unknown') {
    throw 'Connect one physical Galaxy over USB, unlock it, and allow USB debugging on the phone.'
}
if ((& $adb -s $serial get-state | Out-String).Trim() -ne 'device') {
    throw 'Unlock the connected phone and allow USB debugging.'
}
$model = (& $adb -s $serial shell getprop ro.product.model | Out-String).Trim()
Write-Host "USB phone: $model"
$auto = (& $adb -s $serial shell pm path com.google.android.projection.gearhead | Out-String)
if ($LASTEXITCODE -ne 0 -or $auto -notmatch '(?m)^package:') {
    throw 'Android Auto is unavailable on the connected phone.'
}

$package = 'com.carrotvision3d.stm'
$current = (& $adb -s $serial shell dumpsys package $package | Out-String)
if ($LASTEXITCODE -ne 0) { throw 'Could not check the installed Carrot TM version.' }
if ($current -match '(?m)^\s*versionCode=(\d+)\b' -and [long]$Matches[1] -gt 22) {
    throw 'The phone already has a newer Carrot TM version. The prototype cannot update it.'
}
Write-Host 'Installing Carrot TM 2.19-aa.1 with existing app data retained.'
& $adb -s $serial install -r $apk
if ($LASTEXITCODE -ne 0) { throw 'APK update failed. See the ADB error above.' }

$installed = (& $adb -s $serial shell dumpsys package $package | Out-String)
if ($LASTEXITCODE -ne 0 -or $installed -notmatch '(?m)^\s*versionCode=22\b' -or
    $installed -notmatch '(?m)^\s*versionName=2\.19-aa\.1\s*$') {
    throw 'Could not verify Carrot TM 2.19-aa.1 on the phone.'
}

# Reserve an unused host port so an existing ADB forward is left intact.
$port = (& $adb -s $serial forward tcp:0 tcp:5277 | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or $port -notmatch '^\d+$') {
    throw 'Could not forward a local port to the Android Auto head unit server.'
}
Push-Location -LiteralPath $dhuFolder
try {
    Write-Host 'Starting DHU. Open Carrot TM in the Android Auto launcher.'
    & $dhu -c config/default_720p.ini "--adb=127.0.0.1:$port"
    if ($LASTEXITCODE -ne 0) {
        throw 'DHU closed with an error. Check whether the phone shows the head unit server notification.'
    }
} finally {
    Pop-Location
    & $adb -s $serial forward --remove "tcp:$port"
}
