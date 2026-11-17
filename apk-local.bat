@echo off
title TradeAI Pro - Local APK
cd /d "%~dp0"

echo.
echo  ========================================
echo   TradeAI Pro - LOCAL APK (unlimited)
echo  ========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install from https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo [1/4] npm install...
  call npm install
  if errorlevel 1 pause & exit /b 1
) else (
  echo [1/4] node_modules OK
)

echo [2/4] Check Android SDK + Java...
call node scripts\check-android-env.mjs
if errorlevel 1 pause & exit /b 1

echo [3/4] Building APK (this may take several minutes first time)...
call node scripts\build-apk.mjs debug
if errorlevel 1 (
  echo.
  echo Build failed. See messages above.
  pause
  exit /b 1
)

if not exist "dist\" mkdir dist
echo [4/4] Opening dist folder...
start "" explorer "%~dp0dist"

echo.
echo  Done. Copy the newest TradeAI-Pro-debug-*.apk to your phone.
echo  trade-ai-api must run on your PC: npm run start:dev
echo.
pause