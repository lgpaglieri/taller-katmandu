@echo off
title Detener Servidor Taller Katmandu
echo =======================================================
echo   Deteniendo servidor web de Taller Katmandu...
echo =======================================================

for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3001') do (
    taskkill /f /pid %%a >nul 2>&1
)

echo.
echo [OK] El servidor ha sido detenido correctamente.
