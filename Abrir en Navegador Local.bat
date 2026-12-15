@echo off
chcp 65001 >nul
title Taller Katmandú - Modo Navegador
color 0b

cd /d "%~dp0"

echo ======================================================================
echo           TALLER KATMANDÚ - MODO VENTANA / NAVEGADOR
echo ======================================================================
echo.
echo Iniciando servidor en http://127.0.0.1:3001 ...

:: Iniciar servidor en segundo plano
start "Taller Katmandu Servidor" node server/index.js
timeout /t 2 >nul

:: Abrir en modo aplicación de escritorio independiente con Chrome, Edge o Navegador por defecto
if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
    start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app=http://127.0.0.1:3001
    exit
)

if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
    start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=http://127.0.0.1:3001
    exit
)

if exist "C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe" (
    start "" "C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe" --app=http://127.0.0.1:3001
    exit
)

start http://127.0.0.1:3001
exit
