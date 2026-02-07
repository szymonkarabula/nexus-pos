@echo off
chcp 65001 >nul
echo ========================================
echo BUDOWANIE INSTALATORA X32 - PO RESTARCIE
echo ========================================
echo.
echo Ten skrypt zbuduje poprawny instalator x32 z modułami ia32.
echo.
echo WAŻNE: Uruchom ten skrypt PO RESTARCIE komputera!
echo.
pause

echo.
echo [1/4] Czyszczenie starych plików build...
rmdir /S /Q "node_modules\@serialport\bindings-cpp\build" 2>nul
rmdir /S /Q "node_modules\better-sqlite3\build" 2>nul
rmdir /S /Q "node_modules\robotjs\build" 2>nul
rmdir /S /Q "node_modules\usb\build" 2>nul
echo Gotowe.

echo.
echo [2/4] Czyszczenie cache node-gyp...
rmdir /S /Q "%USERPROFILE%\.electron-gyp" 2>nul
rmdir /S /Q "%USERPROFILE%\.node-gyp" 2>nul
echo Gotowe.

echo.
echo [3/4] Przebudowywanie modułów dla ia32...
echo To może potrwać 2-5 minut...
call npm run rebuild:x32
if errorlevel 1 (
    echo.
    echo ========================================
    echo BŁĄD: Nie udało się przebudować modułów!
    echo ========================================
    echo.
    echo Możliwe przyczyny:
    echo - Brak Visual Studio Build Tools
    echo - Brak Python
    echo - Pliki ciągle zablokowane (restart się nie powiódł?)
    echo.
    pause
    exit /b 1
)

echo.
echo [4/4] Budowanie instalatora x32...
echo To może potrwać 5-10 minut...
call npm run build:32
if errorlevel 1 (
    echo.
    echo ========================================
    echo BŁĄD: Nie udało się zbudować instalatora!
    echo ========================================
    echo.
    pause
    exit /b 1
)

echo.
echo ========================================
echo ✓✓✓ SUKCES! ✓✓✓
echo ========================================
echo.
echo Instalator x32 został zbudowany!
echo Lokalizacja: release\NEXUS POS SETUP 6.1.XXX-32bit.exe
echo.
echo Możesz teraz zainstalować go na systemie x32.
echo.
pause
