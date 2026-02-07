@echo off
chcp 65001 >nul
echo ========================================
echo NAPRAWA MODUŁÓW NATYWNYCH DLA X32
echo ========================================
echo.
echo Ten skrypt przebuduje moduły natywne dla architektury ia32 (32-bit).
echo.
echo Wymagania:
echo - Visual Studio Build Tools
echo - Python 3.8-3.11
echo.
pause

echo.
echo [1/3] Sprawdzanie środowiska...
node -v
if errorlevel 1 (
    echo BŁĄD: Node.js nie jest zainstalowany!
    pause
    exit /b 1
)

python --version
if errorlevel 1 (
    echo UWAGA: Python nie jest zainstalowany lub nie jest w PATH
    echo Możesz kontynuować, ale kompilacja modułów może się nie powieść
    pause
)

echo.
echo [2/3] Przebudowywanie modułów natywnych dla ia32...
call npm run rebuild:x32
if errorlevel 1 (
    echo.
    echo ========================================
    echo BŁĄD: Nie udało się przebudować modułów!
    echo ========================================
    echo.
    echo Możliwe przyczyny:
    echo 1. Brak Visual Studio Build Tools
    echo 2. Brak Python
    echo 3. Brak modułu electron-rebuild
    echo.
    echo Rozwiązanie:
    echo - Zainstaluj Visual Studio Build Tools
    echo - Zainstaluj Python 3.8-3.11
    echo - Uruchom: npm install
    echo.
    pause
    exit /b 1
)

echo.
echo [3/3] Weryfikacja...
node -e "console.log('Node arch:', process.arch); console.log('OS arch:', require('os').arch());"

echo.
echo ========================================
echo ✓ MODUŁY PRZEBUDOWANE POMYŚLNIE!
echo ========================================
echo.
echo Możesz teraz zbudować instalator x32:
echo    npm run build:32
echo.
pause
