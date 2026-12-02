#requires -Version 7.0
param([string]$BuildRoot='D:\AI\hg09\app',[string]$Architectures='arm64-v8a',[switch]$TestsOnly)
$ErrorActionPreference='Stop'
$source=[IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$target=[IO.Path]::GetFullPath($BuildRoot)
if($target.Length -gt 35 -or $target -eq $source) { throw 'เลือก BuildRoot แยกและสั้นไม่เกิน35อักษร' }
$marker=Join-Path $target '.homeguard-build-root'
if((Test-Path -LiteralPath $target) -and -not (Test-Path -LiteralPath $marker)) { throw 'BuildRoot เดิมไม่ใช่ cache ของ HomeGuard' }
New-Item -ItemType Directory -Path $target -Force | Out-Null
Set-Content -LiteralPath $marker -Value $source
if(-not (Test-Path -LiteralPath (Join-Path $source 'node_modules'))) { throw 'รัน npm ci ใน source ก่อน' }
$excluded=@('android','ios','.git','.expo','dist','coverage') | ForEach-Object { Join-Path $source $_ }
& robocopy $source $target /E /XD @excluded /NFL /NDL /NJH /NJS /NP
if($LASTEXITCODE -ge 8) { throw 'คัดลอก build source ไม่ผ่าน' }
Push-Location $target
try {
  $env:CI='1'; $env:NODE_ENV='production'
  & npx expo prebuild --platform android --no-install
  if($LASTEXITCODE -ne 0) { throw 'Expo prebuild failed' }
  Push-Location (Join-Path $target 'android')
  try {
    if($TestsOnly) { & .\gradlew.bat ':homeguard-security:testDebugUnitTest' --console=plain }
    else { & .\gradlew.bat ':homeguard-security:testDebugUnitTest' ':app:assembleRelease' "-PreactNativeArchitectures=$Architectures" --console=plain }
    if($LASTEXITCODE -ne 0) { throw 'Gradle failed' }
  } finally { Pop-Location }
  if(-not $TestsOnly) {
    $out=Join-Path $source 'dist/apk'
    New-Item -ItemType Directory -Path $out -Force | Out-Null
    $apk=Join-Path $target 'android/app/build/outputs/apk/release/app-release.apk'
    $version=(Get-Content -LiteralPath (Join-Path $source 'app.json') -Raw | ConvertFrom-Json).expo.version
    $dest=Join-Path $out "s3-homeguard-$version.apk"
    Copy-Item -LiteralPath $apk -Destination $dest -Force
    Get-FileHash -LiteralPath $dest -Algorithm SHA256
    Write-Output "APK: $dest"
  }
} finally { Pop-Location }
