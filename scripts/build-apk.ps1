# Unlimited local APK — Windows wrapper
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

if (-not $env:ANDROID_HOME) {
  Write-Host "Set ANDROID_HOME to your Android SDK (Android Studio -> SDK path)." -ForegroundColor Yellow
}

$variant = if ($args.Count -gt 0) { $args[0] } else { "debug" }
node "scripts/build-apk.mjs" $variant