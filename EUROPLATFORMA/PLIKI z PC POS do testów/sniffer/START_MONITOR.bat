@echo off
chcp 65001 > nul
title Edge API Monitor - Real-time Log Analysis

echo.
echo ╔═══════════════════════════════════════════════════════════════╗
echo ║                                                               ║
echo ║   🔍 EDGE API MONITOR                                         ║
echo ║   Monitoruje komunikację RadServ ↔ EuroPlatform              ║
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

cd /d "%~dp0"
python edge_api_sniffer.py

pause
