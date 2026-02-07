@echo off
chcp 65001 > nul
title POS Traffic Sniffer - Proxy Mode

echo.
echo ╔═══════════════════════════════════════════════════════════════╗
echo ║                                                               ║
echo ║   🔍 POS TRAFFIC SNIFFER - PROXY MODE                         ║
echo ║                                                               ║
echo ╚═══════════════════════════════════════════════════════════════╝
echo.

REM Sprawdź czy Python jest zainstalowany
python --version > nul 2>&1
if errorlevel 1 (
    echo ❌ Python nie jest zainstalowany!
    echo.
    echo Pobierz Python ze strony: https://www.python.org/downloads/
    echo Podczas instalacji zaznacz "Add Python to PATH"
    echo.
    pause
    exit /b 1
)

echo ✅ Python znaleziony
echo.

REM Sprawdź zależności
echo 📦 Sprawdzanie zależności...
pip show cryptography > nul 2>&1
if errorlevel 1 (
    echo    Instalowanie cryptography...
    pip install cryptography
)
echo ✅ Zależności OK
echo.

REM Uruchom proxy
echo 🚀 Uruchamiam proxy sniffer...
echo.
echo ═══════════════════════════════════════════════════════════════
echo WAŻNE: Po uruchomieniu zmień w pcpos7.conf:
echo.
echo    Section: MplatformRAD3
echo        hostname: https://127.0.0.1:10444    ^<-- zmień port z 10443 na 10444
echo.
echo    Section: EuroPlatform
echo        hostname: https://127.0.0.1:10444    ^<-- zmień port z 10443 na 10444
echo.
echo ═══════════════════════════════════════════════════════════════
echo.

cd /d "%~dp0"
python proxy_sniffer.py

pause
