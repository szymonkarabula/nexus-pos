@echo off
chcp 65001 >nul
title EuroPlatform Proxy Server

echo.
echo ╔════════════════════════════════════════════════════════════╗
echo ║        URUCHAMIANIE EUROPLATFORM PROXY SERVER              ║
echo ╚════════════════════════════════════════════════════════════╝
echo.

cd /d "%~dp0.."

:: Sprawdź czy Node.js jest zainstalowany
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [BŁĄD] Node.js nie jest zainstalowany!
    echo Zainstaluj Node.js ze strony https://nodejs.org/
    pause
    exit /b 1
)

echo [INFO] Uruchamiam proxy server...
echo [INFO] Port: 10444
echo [INFO] Aby zatrzymać, naciśnij Ctrl+C
echo.

node europlatform-proxy.js

if %errorlevel% neq 0 (
    echo.
    echo [BŁĄD] Proxy zakończył się z błędem!
    pause
)
