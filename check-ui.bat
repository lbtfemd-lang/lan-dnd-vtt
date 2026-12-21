@echo off
setlocal
title LAN D^&D VTT - UI Check

cd /d "%~dp0"

if /i "%~1"=="--fast" (
  echo [Fast] Checking client TypeScript ^(incremental^)...
  call pnpm --filter @vtt/client typecheck
  exit /b %errorlevel%
)

echo [1/2] Checking client TypeScript and Vite build ^(single pass, incremental^)...
call pnpm --filter @vtt/client build
if errorlevel 1 (
  echo Client check/build failed.
  if /i not "%~1"=="--check" if /i not "%~1"=="--test" pause
  exit /b 1
)

if /i "%~1"=="--check" (
  echo Client UI check passed cleanly.
  exit /b 0
)

if /i "%~1"=="--test" (
  echo [2/2] Running Playwright UI verification...
  node "%~dp0scripts\verify-ui.mjs"
  if errorlevel 1 exit /b 1
  exit /b 0
)

echo [2/2] Checking if Vite HMR dev server is running on port 5173...
powershell -NoProfile -Command "exit ([int](-not (Test-NetConnection -ComputerName 127.0.0.1 -Port 5173 -InformationLevel Quiet)))"
if errorlevel 1 (
  echo Dev server is not running yet. Starting dev-lan.bat in a new window...
  start "LAN D&D VTT Dev Mode" cmd /c call "%~dp0dev-lan.bat"
  echo Waiting for Vite on http://localhost:5173 ...
  powershell -NoProfile -Command "for ($i=0; $i -lt 30; $i++) { if (Test-NetConnection -ComputerName 127.0.0.1 -Port 5173 -InformationLevel Quiet) { exit 0 }; Start-Sleep -Milliseconds 500 }; exit 1"
) else (
  echo Vite HMR is already running on http://localhost:5173 - changes are hot-reloaded automatically.
)

start "" "http://localhost:5173/?demo=1"
endlocal
