@echo off
chcp 65001 >nul
title Menu Testów Szuflady Kasowej
cd /d "%~dp0"
:menu
cls
echo ═══════════════════════════════════════════════════════
echo          MENU TESTÓW SZUFŁADY KASOWEJ
echo ═══════════════════════════════════════════════════════
echo.
echo Wybierz test do uruchomienia:
echo.
echo   1. Lista dostępnych portów COM
echo      (Sprawdź, jakie porty COM są dostępne w systemie)
echo.
echo   2. Test szuflady przez port COM (bezpośrednie podłączenie)
echo      (Test otwierania szuflady podłączonej bezpośrednio do portu COM)
echo.
echo   3. Test szuflady przez drukarkę fiskalną
echo      (Test otwierania szuflady przez drukarkę fiskalną Novitus)
echo.
echo   4. Test szuflady przez złącze RJ11
echo      (Test dla szuflady podłączonej przez złącze RJ11 na komputerze POS)
echo.
echo   5. Identyfikacja sprzętu POS
echo      (Sprawdź model płyty głównej i dostępne urządzenia)
echo.
echo   0. Wyjście
echo.
echo ═══════════════════════════════════════════════════════
set /p choice="Wybierz opcję (0-5): "

if "%choice%"=="1" (
    call "1-list-com-ports.bat"
    goto menu
)

if "%choice%"=="2" (
    call "2-test-drawer-direct-com.bat"
    goto menu
)

if "%choice%"=="3" (
    call "3-test-drawer-simple.bat"
    goto menu
)

if "%choice%"=="4" (
    call "4-test-rj11-drawer.bat"
    goto menu
)

if "%choice%"=="5" (
    call "5-check-pos-hardware.bat"
    goto menu
)

if "%choice%"=="0" (
    exit
)

echo.
echo Nieprawidłowy wybór! Naciśnij dowolny klawisz...
pause >nul
goto menu


