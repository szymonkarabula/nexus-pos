@echo off
chcp 65001 >nul
title Restart EuroPlatform Proxy

echo.
echo ╔═══════════════════════════════════════════════════╗
echo ║     RESTART EUROPLATFORM PROXY                    ║
echo ╚═══════════════════════════════════════════════════╝
echo.

cd /d "%~dp0.."

:: Znajdź proces używający portu 10444
echo [INFO] Szukam procesu na porcie 10444...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :10444 ^| findstr LISTENING') do (
    echo [INFO] Zatrzymuję proces PID: %%a
    taskkill /F /PID %%a >nul 2>&1
)

:: Zatrzymaj wszystkie node.exe (na wszelki wypadek)
echo [INFO] Zatrzymuję wszystkie procesy node.exe...
taskkill /F /IM node.exe >nul 2>&1

:: Poczekaj
timeout /t 2 >nul

:: Uruchom proxy
echo [INFO] Uruchamiam proxy...
start /B /MIN node europlatform-proxy.js

:: Poczekaj na uruchomienie
timeout /t 2 >nul

:: Sprawdź status
echo [INFO] Sprawdzam status...
curl -s http://localhost:10444/proxy/status >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Proxy uruchomione pomyślnie!
    echo [INFO] Port: 10444
    curl -s http://localhost:10444/proxy/status
) else (
    echo [BŁĄD] Proxy nie odpowiada
)

echo.
echo Okno zamknie się za 3 sekundy...
timeout /t 3 >nul
