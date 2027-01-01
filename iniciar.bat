@echo off
rem Inicia banco + app e abre o navegador. Requer Node e pnpm instalados.
cd /d "%~dp0"
powershell -ExecutionPolicy Bypass -File scripts\banco.ps1
if errorlevel 1 ( echo Falha ao iniciar o banco. & pause & exit /b 1 )
if not exist node_modules ( call pnpm install --ignore-scripts )
if not exist web\dist\index.html ( call pnpm --filter @festas/web run build )
call pnpm --filter @festas/api run db:push
call pnpm --filter @festas/api run db:seed
start "" http://localhost:3100
call pnpm --filter @festas/api run start
