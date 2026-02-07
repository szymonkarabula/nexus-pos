@echo off
chcp 65001 >nul
title Test Szuflady przez Złącze RJ11
cd /d "%~dp0"
echo ============================================================
echo TEST SZUFŁADY PRZEZ ZŁĄCZE RJ11
echo ============================================================
echo.
echo Ten test sprawdza:
echo   - Dostępne porty COM (może być konwerter RJ11 -^> COM)
echo   - Urządzenia w systemie
echo   - Wsparcie GPIO
echo   - Testuje otwieranie przez porty COM
echo.
echo ============================================================
echo.
node test-rj11-drawer.js
echo.
echo ============================================================
pause


