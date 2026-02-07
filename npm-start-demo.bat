@echo off
:: Skrypt do uruchamiania aplikacji w trybie DEMO
:: Autor: Nexus POS
:: Data: 2025

title Nexus POS - Tryb DEMO

echo ========================================
echo   Nexus POS - Tryb DEMO
echo ========================================
echo.

:: Przejdź do katalogu, w którym znajduje się skrypt
cd /d "%~dp0"

echo [INFO] Uruchamianie aplikacji w trybie DEMO...
echo [INFO] Katalog roboczy: %CD%
echo.

:: Uruchom npm start:demo
call npm run start:demo

:: Jeśli wystąpił błąd, zatrzymaj okno
if %errorLevel% neq 0 (
    echo.
    echo [BLAD] Wystapil blad podczas uruchamiania aplikacji!
    pause
)






