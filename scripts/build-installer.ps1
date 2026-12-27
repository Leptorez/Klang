param(
  [switch]$SkipAssetCheck
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$pkgPath = Join-Path $root 'package.json'
$issPath = Join-Path $root 'installer\klang.iss'
$unpackedDir = Join-Path $root 'release\win-unpacked'
$assetsAmbience = Join-Path $root 'assets\ambience'
$packedAmbience = Join-Path $unpackedDir 'resources\ambience'
$expectedAmbience = @('fireplace.ogg', 'ocean.ogg', 'park.ogg', 'rain.ogg', 'storm.ogg', 'train.ogg', 'CREDITS.md')

# 1. Read version from package.json
$pkg = Get-Content $pkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
$version = [string]$pkg.version
if (-not $version) { throw 'Could not read version from package.json' }

Write-Host "==> Klang Installer Build v$version"

# 2. Verify extraResources (assets/ambience/** + CREDITS.md)
if (-not $SkipAssetCheck) {
  foreach ($f in $expectedAmbience) {
    $src = Join-Path $assetsAmbience $f
    if (-not (Test-Path $src)) { throw "Missing source ambience file: $src" }
    $dst = Join-Path $packedAmbience $f
    if (-not (Test-Path $dst)) { throw "Missing packaged ambience file in win-unpacked: $dst (run npm run dist:dir first)" }
  }
  Write-Host "    Verified ambience assets + CREDITS.md in assets/ and release/win-unpacked/resources/ambience/"
}

# 3. Verify unpacked Electron binary and PE metadata (Task Manager name/icon)
$exePath = Join-Path $unpackedDir 'Klang.exe'
if (-not (Test-Path $exePath)) {
  throw "Missing $exePath. Run 'npm run dist:dir' first."
}
$vi = (Get-Item $exePath).VersionInfo
Write-Host "    PE VersionInfo: ProductName='$($vi.ProductName)' FileDescription='$($vi.FileDescription)' FileVersion='$($vi.FileVersion)'"

# 4. Ensure installer dark-theme artwork exists
$genScript = Join-Path $root 'installer\generate-assets.ps1'
$requiredArt = @('wizard-image.bmp', 'wizard-small.bmp', 'klang.ico')
$missingArt = $requiredArt | Where-Object { -not (Test-Path (Join-Path $root "installer\$_")) }
if ($missingArt.Count -gt 0) {
  Write-Host "    Generating missing installer assets: $($missingArt -join ', ')"
  & powershell -NoProfile -ExecutionPolicy Bypass -File $genScript
  if ($LASTEXITCODE -ne 0) { throw 'Failed to generate installer assets.' }
}

# 5. Detect optional bundled yt-dlp.exe / ffmpeg.exe in resources/bin/
$bundledBinDir = Join-Path $root 'resources\bin'
$hasBundledYtdlp = if (Test-Path (Join-Path $bundledBinDir 'yt-dlp.exe')) { 1 } else { 0 }
$hasBundledFfmpeg = if (Test-Path (Join-Path $bundledBinDir 'ffmpeg.exe')) { 1 } else { 0 }
Write-Host "    Bundled resources/bin: yt-dlp.exe=$($hasBundledYtdlp -eq 1), ffmpeg.exe=$($hasBundledFfmpeg -eq 1)"
if ($hasBundledYtdlp -eq 0 -and $hasBundledFfmpeg -eq 0) {
  Write-Host "    (Optional: place yt-dlp.exe and ffmpeg.exe in resources\bin\ to bundle them; installer still offers non-blocking winget install.)"
}

# 6. Locate Inno Setup Compiler (ISCC.exe)
$iscc = $null
$cmd = Get-Command iscc -ErrorAction SilentlyContinue
if ($cmd) { $iscc = $cmd.Source }
if (-not $iscc) {
  $candidates = @(
    "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
    "$env:ProgramFiles\Inno Setup 6\ISCC.exe",
    "$env:LOCALAPPDATA\Programs\Inno Setup 7\ISCC.exe"
  )
  foreach ($c in $candidates) {
    if (Test-Path $c) { $iscc = $c; break }
  }
}
if (-not $iscc) {
  throw "Inno Setup (ISCC.exe) not found. Install with: winget install --id JRSoftware.InnoSetup --exact"
}
Write-Host "    Using ISCC: $iscc"

# 7. Compile .iss script (klang.iss auto-checks BundledBinDir via FileExists)
& $iscc `
  "/DAppVersion=$version" `
  "/DSourceDir=$unpackedDir" `
  "/DOutputDir=$(Join-Path $root 'release')" `
  "/DBundledBinDir=$bundledBinDir" `
  $issPath
if ($LASTEXITCODE -ne 0) {
  throw "ISCC failed with exit code $LASTEXITCODE"
}

$outExe = Join-Path $root "release\Klang-Setup-$version.exe"
if (-not (Test-Path $outExe)) {
  throw "Expected installer not found: $outExe"
}
$sizeMb = [Math]::Round((Get-Item $outExe).Length / 1MB, 2)
Write-Host "==> Built: $outExe ($sizeMb MB)"
