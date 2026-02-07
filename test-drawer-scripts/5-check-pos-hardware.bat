@echo off
chcp 65001 >nul
title Identyfikacja Sprzętu POS
cd /d "%~dp0"
echo ============================================================
echo IDENTYFIKACJA SPRZĘTU POS
echo ============================================================
echo.
echo Ten skrypt pomaga zidentyfikować:
echo   - Model płyty głównej
echo   - Dostępne porty i urządzenia
echo   - Informacje o systemie
echo.
echo ============================================================
echo.
node check-pos-hardware.js
echo.
echo ============================================================
pause


