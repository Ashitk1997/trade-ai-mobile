@echo off
REM Run as Administrator once. Creates C:\tap-build -> this project folder for shorter CMake paths.
set "TARGET=%~dp0.."
for %%I in ("%TARGET%") do set "TARGET=%%~fI"
set "LINK=C:\tap-build"

if exist "%LINK%\" (
  echo %LINK% already exists.
  dir "%LINK%" | findstr /i "SYMLINKD JUNCTION" >nul && goto :ok
  echo ERROR: %LINK% exists and is not a junction. Remove or pick TRADEAI_BUILD_ROOT in .env.
  exit /b 1
)

mklink /J "%LINK%" "%TARGET%"
if errorlevel 1 (
  echo mklink failed — reopen CMD as Administrator.
  exit /b 1
)

:ok
echo Junction ready: %LINK% ^>^> %TARGET%
echo Build with: cd /d %LINK% ^&^& npm run apk:release