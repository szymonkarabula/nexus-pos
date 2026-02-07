@echo off
chcp 65001 >nul
title Lista Portów COM
cd /d "%~dp0"
echo ============================================================
echo LISTA DOSTĘPNYCH PORTÓW COM
echo ============================================================
echo.
node list-com-ports.js
echo.
echo ============================================================
pause


