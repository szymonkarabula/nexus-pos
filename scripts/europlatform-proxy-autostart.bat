@echo off
:: Automatyczne uruchamianie EuroPlatform Proxy przy starcie Nexus POS
:: Uruchom ten skrypt przed startem Nexus POS

chcp 65001 >nul

echo.
echo ╔═══════════════════════════════════════════════════╗
echo ║     EUROPLATFORM PROXY - AUTOSTART                ║
echo ╚═══════════════════════════════════════════════════╝

cd /d "%~dp0.."

:: Sprawdź czy proxy już działa
curl -s http://localhost:10444/proxy/status >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Proxy już działa na porcie 10444
    goto :end
)

:: Uruchom proxy w tle
echo [INFO] Uruchamiam proxy...
start /B /MIN node europlatform-proxy.js

:: Poczekaj na uruchomienie
timeout /t 2 >nul

:: Sprawdź status
curl -s http://localhost:10444/proxy/status >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Proxy uruchomione pomyślnie!
    echo [INFO] Port: 10444
) else (
    echo [BŁĄD] Nie udało się uruchomić proxy
)

:end
echo.
timeout /t 3 >nul
