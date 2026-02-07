@echo off
:: Skrypt do budowania aplikacji w trybie DEMO z uprawnieniami administratora
:: Autor: Nexus POS
:: Data: 2025

title Nexus POS - Build DEMO (Administrator)

echo ========================================
echo   Nexus POS - Build DEMO
echo   Uruchamianie z uprawnieniami admina
echo ========================================
echo.

:: Przejdź do katalogu, w którym znajduje się skrypt
cd /d "%~dp0"

:: Sprawdź czy skrypt jest uruchomiony jako administrator
net session >nul 2>&1
if %errorLevel% == 0 (
    :: Jest uruchomiony jako administrator - wykonaj npm run build:demo
    echo [OK] Uruchomiono jako administrator
    echo [INFO] Rozpoczynam budowanie aplikacji w trybie DEMO...
    echo [INFO] Katalog roboczy: %CD%
    echo.
    
    :: Uruchom npm run build:demo
    npm run build:demo
    
    :: Sprawdź wynik
    if %errorLevel% == 0 (
        echo.
        echo [SUKCES] Build DEMO zakończony pomyślnie!
    ) else (
        echo.
        echo [BLAD] Wystapil blad podczas buildu aplikacji!
    )
    echo.
    pause
) else (
    :: Nie jest uruchomiony jako administrator - uruchom ponownie z uprawnieniami
    echo [INFO] Wymagane sa uprawnienia administratora...
    echo [INFO] Uruchamianie ponownie z uprawnieniami administratora...
    echo.
    
    :: Uruchom ponownie z uprawnieniami administratora (używając pełnej ścieżki)
    powershell -Command "Start-Process cmd -ArgumentList '/k cd /d \"%~dp0\" && npm run build:demo && pause' -Verb RunAs"
)






