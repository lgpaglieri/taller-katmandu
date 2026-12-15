@echo off
chcp 65001 >nul
title Taller Katmandú - Gestión de Carpintería
color 06

cd /d "%~dp0"

echo ======================================================================
echo           TALLER KATMANDÚ - GESTIÓN INTEGRAL DE CARPINTERÍA
echo                     Muebles de Diseño y Producción
echo ======================================================================
echo.
echo Verificando componentes e iniciando aplicación...

:: Verificar si existe la carpeta de compilación de la interfaz
if not exist "client\dist\index.html" (
    echo Compilando interfaz web por primera vez...
    cd client
    call npm.cmd run build
    cd ..
)

echo.
echo Abriendo ventana de la aplicación de escritorio...
echo (Podés minimizar esta consola mientras utilices el programa)
echo.

:: 1. Iniciar con Electron local si está disponible
if exist "node_modules\.bin\electron.cmd" (
    call "node_modules\.bin\electron.cmd" .
    if %ERRORLEVEL% EQU 0 goto :fin
)

:: 2. Si Electron no inicia o se prefiere navegador, arrancar servidor y abrir ventana
echo Iniciando servidor backend...
start "Taller Katmandu Servidor" node server/index.js
timeout /t 2 >nul

if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
    start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app=http://127.0.0.1:3001
    goto :fin
)

if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
    start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=http://127.0.0.1:3001
    goto :fin
)

if exist "C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe" (
    start "" "C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe" --app=http://127.0.0.1:3001
    goto :fin
)

start http://127.0.0.1:3001

:fin
