@echo off
chcp 65001 >nul
title LAN D^&D VTT Server

cd /d "%~dp0"

if not exist "apps\server\dist\index.js" (
  echo [1/2] Сборка проекта...
  call pnpm install
  call pnpm build
)

echo [2/2] Запуск LAN D^&D VTT...
echo Подсказка: при первом запуске разрешите доступ в Брандмауэре Windows для локальной сети.
if "%DM_PIN%"=="" set DM_PIN=1234
node apps\server\dist\index.js
pause
