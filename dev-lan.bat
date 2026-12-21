@echo off
title LAN D^&D VTT Dev Mode (Hot Reload)

cd /d "%~dp0"

if not exist "node_modules" (
  echo [1/2] Installing dependencies...
  call pnpm install
)

echo [2/2] Starting dev mode (tsx watch + Vite HMR)...
echo - Server: http://localhost:3000
echo - Client (with instant reload): http://localhost:5173
if "%DM_PIN%"=="" set DM_PIN=1234
call pnpm dev
pause
