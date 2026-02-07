@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
title Test Szuflady przez Port COM
cd /d "%~dp0"
echo ============================================================
echo TEST OTWIERANIA SZUFŁADY PRZEZ PORT COM
echo ============================================================
echo.
if "%1"=="" (
    echo Podaj port COM jako argument (np. COM3)
    echo.
    echo Przykład użycia:
    echo   2-test-drawer-direct-com.bat COM3
    echo.
    set /p PORT="Wpisz port COM (lub naciśnij Enter dla COM3): "
    if "!PORT!"=="" set PORT=COM3
) else (
    set PORT=%1
)
echo.
echo Uruchamianie testu dla portu: %PORT%
echo.
node test-drawer-direct-com.js %PORT%
echo.
echo ============================================================
pause

