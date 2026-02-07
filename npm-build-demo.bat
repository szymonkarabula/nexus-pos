@echo off
:: Skrypt do budowania aplikacji w trybie DEMO
:: Autor: Nexus POS
:: Data: 2025

title Nexus POS - Build DEMO

echo ========================================
echo   Nexus POS - Build DEMO
echo ========================================
echo.

:: Przejdź do katalogu, w którym znajduje się skrypt
cd /d "%~dp0"

echo [INFO] Rozpoczynam budowanie aplikacji w trybie DEMO...
echo [INFO] Katalog roboczy: %CD%
echo.

:: Uruchom npm run build:demo
call npm run build:demo

:: Jeśli wystąpił błąd, zatrzymaj okno
if %errorLevel% neq 0 (
    echo.
    echo [BLAD] Wystapil blad podczas budowania aplikacji!
    pause
) else (
    echo.
    echo [SUKCES] Build DEMO zakonczony pomyslnie!
    echo [INFO] Pliki znajduja sie w folderze: release
    pause
)






