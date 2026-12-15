@echo off
title Taller Katmandu - Servidor Web
cd /d "%~dp0"

echo ========================================================
echo    Taller Katmandu - Sistema de Gestion de Carpinteria
echo ========================================================
echo.
echo Abriendo aplicacion web en tu navegador...
echo (Puedes minimizar esta ventana mientras uses el programa)
echo.

start http://localhost:3001
node server/index.js
