@echo off
title LAN D^&D VTT Server

cd /d "%~dp0"

if not exist "apps\server\dist\index.js" (
  echo [1/2] Installing dependencies and building...
  call pnpm install
  call pnpm build
)

echo [2/2] Starting LAN D^&D VTT...
echo Note: Allow access in Windows Firewall if prompted (Private/LAN networks).
if "%DM_PIN%"=="" set DM_PIN=1234
node apps\server\dist\index.js
pause
