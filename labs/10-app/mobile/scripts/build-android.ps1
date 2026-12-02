param(
  [ValidateSet('Debug','Release')][string]$Mode = 'Release',
  [string]$BuildRoot = 'D:\AI\e32-build',
  [string]$Architectures = 'arm64-v8a,x86_64'
)
$ErrorActionPreference = 'Stop'
$source = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$base = [IO.Path]::GetFullPath($BuildRoot)
if ($base.Length -gt 35) { throw 'เลือก BuildRoot สั้น เช่น D:\AI\e32-build เพื่อหลีกเลี่ยง Windows MAX_PATH' }
$target = Join-Path $base ([guid]::NewGuid().ToString('N').Substring(0,8))
if (Test-Path -LiteralPath $target) { throw 'Build target มีอยู่แล้ว' }
New-Item -ItemType Directory -Path $target -Force | Out-Null
if (-not (Test-Path (Join-Path $source 'node_modules'))) {
  Push-Location $source
  try { & npm ci; if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' } }
  finally { Pop-Location }
}
# สำเนาสำหรับ native build เท่านั้น ไม่ย้าย/ลบไฟล์ของโปรเจกต์ต้นทาง
$excluded = @('android','ios','.git','.expo','dist','coverage') | ForEach-Object { Join-Path $source $_ }
& robocopy $source $target /E /XD @excluded /NFL /NDL /NJH /NJS /NP
if ($LASTEXITCODE -ge 8) { throw 'คัดลอก build source ไม่สำเร็จ' }
Push-Location $target
try {
  $env:CI = '1'
  $env:NODE_ENV = if ($Mode -eq 'Release') { 'production' } else { 'development' }
  & npx expo prebuild --platform android --no-install
  if ($LASTEXITCODE -ne 0) { throw 'Expo prebuild failed' }
  Push-Location (Join-Path $target 'android')
  try {
    & .\gradlew.bat ":app:assemble$Mode" "-PreactNativeArchitectures=$Architectures" --console=plain
    if ($LASTEXITCODE -ne 0) { throw 'Gradle build failed' }
  } finally { Pop-Location }
  $variant = $Mode.ToLowerInvariant()
  $apk = Join-Path $target "android\app\build\outputs\apk\$variant\app-$variant.apk"
  $outDir = Join-Path $source 'dist\apk'
  New-Item -ItemType Directory -Path $outDir -Force | Out-Null
  Copy-Item -LiteralPath $apk -Destination (Join-Path $outDir "esp32-smart-home-$variant.apk") -Force
  Write-Output "APK: $(Join-Path $outDir "esp32-smart-home-$variant.apk")"
  Write-Output "Native build cache: $target"
} finally { Pop-Location }
