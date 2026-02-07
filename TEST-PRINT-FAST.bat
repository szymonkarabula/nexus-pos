@echo off
chcp 65001 > nul
echo.
echo ================================================================================
echo ULTRA-SZYBKI TEST DRUKOWANIA PARAGONU NIEFISKALNEGO
echo ================================================================================
echo.

set PRINTER_NAME=%1
if "%PRINTER_NAME%"=="" (
    set /p PRINTER_NAME="Podaj nazwe drukarki (np. XP-80C): "
)

echo.
echo Uruchamiam test dla drukarki: %PRINTER_NAME%
echo.

node test-print-fast.js "%PRINTER_NAME%"

echo.
pause
