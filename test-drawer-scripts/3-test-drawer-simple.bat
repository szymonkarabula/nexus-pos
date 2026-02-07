@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
title Test Szuflady przez Drukarkę Fiskalną
cd /d "%~dp0"
echo ============================================================
echo TEST OTWIERANIA SZUFŁADY PRZEZ DRUKARKĘ FISKALNĄ
echo ============================================================
echo.
if "%1"=="" (
    echo Podaj port COM drukarki fiskalnej jako argument (np. COM3)
    echo.
    echo Przykład użycia:
    echo   3-test-drawer-simple.bat COM3
    echo.
    set /p PORT="Wpisz port COM (lub naciśnij Enter dla COM4): "
    if "!PORT!"=="" set PORT=COM4
) else (
    set PORT=%1
)
echo.
echo UWAGA: Zamknij główną aplikację POS jeśli jest otwarta!
echo.
echo Uruchamianie testu dla portu: %PORT%
echo.
node test-drawer-simple.js %PORT%
echo.
echo ============================================================
pause

