@echo off
:: Skrypt do uruchamiania aplikacji w trybie DEMO z uprawnieniami administratora
:: Autor: Nexus POS
:: Data: 2025

title Nexus POS - Tryb DEMO (Administrator)

echo ========================================
echo   Nexus POS - Tryb DEMO
echo   Uruchamianie z uprawnieniami admina
echo ========================================
echo.

:: Przejdź do katalogu, w którym znajduje się skrypt
cd /d "%~dp0"

:: Sprawdź czy skrypt jest uruchomiony jako administrator
net session >nul 2>&1
if %errorLevel% == 0 (
    :: Jest uruchomiony jako administrator - wykonaj npm start:demo
    echo [OK] Uruchomiono jako administrator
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
) else (
    :: Nie jest uruchomiony jako administrator - uruchom ponownie z uprawnieniami
    echo [INFO] Wymagane sa uprawnienia administratora...
    echo [INFO] Uruchamianie ponownie z uprawnieniami administratora...
    echo.
    
    :: Uruchom ponownie z uprawnieniami administratora - użyj tego samego batch file
    powershell -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

