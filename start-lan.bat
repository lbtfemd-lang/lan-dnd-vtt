@echo off
title LAN D^&D VTT Server (Auto-Reload)

cd /d "%~dp0"

if not exist "apps\server\dist\index.js" (
  echo [1/2] Installing dependencies and building...
  call pnpm install
  call pnpm build
)

echo [2/2] Starting LAN D^&D VTT with auto-reload...
echo - Server restarts automatically whenever apps\server\dist or packages\shared\dist updates.
echo - Tip: use dev-lan.bat when actively editing source files (full HMR).
echo - Note: allow access in Windows Firewall if prompted (Private/LAN networks).
if "%DM_PIN%"=="" set DM_PIN=1234
node --watch --watch-preserve-output apps\server\dist\index.js
pause
