@echo off
chcp 65001 >nul
echo ================================================================================
echo TEST ULTRA-SZYBKIEJ SZUFLADY - NEXUS POS
echo ================================================================================
echo.

REM Sprawdź czy podano nazwę drukarki
if "%~1"=="" (
    echo ❌ BŁĄD: Nie podano nazwy drukarki!
    echo.
    echo Użycie:
    echo   TEST-DRAWER-ULTRA-FAST.bat "Nazwa Drukarki"
    echo.
    echo Przykład:
    echo   TEST-DRAWER-ULTRA-FAST.bat "XP-80C"
    echo   TEST-DRAWER-ULTRA-FAST.bat "POS-80"
    echo.
    pause
    exit /b 1
)

echo 📍 Nazwa drukarki: %~1
echo.
echo 🚀 Uruchamiam test...
echo.

REM Uruchom test
node test-drawer-new-fast.js "%~1"

echo.
echo ================================================================================
echo.
pause
