@echo off
:: ============================================
:: PRZELOGOWANIE RADSERV NA STANOWISKO 12
:: ============================================

net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] BLAD: Ten skrypt MUSI byc uruchomiony jako Administrator!
    pause
    exit /b 1
)

set LOCATION=36499
set PIN=399975
set POS=12

echo =============================================
echo PRZELOGOWANIE RADSERV NA STANOWISKO %POS%
echo =============================================

echo [*] Zatrzymywanie uslugi RadServ...
net stop "radsrv" >nul 2>&1
timeout /t 3 /nobreak >nul

echo [*] Kasowanie danych rejestracji...
del /Q "C:\rad\generic\registration_data.json" >nul 2>&1

echo [*] Uruchamianie uslugi RadServ...
net start "radsrv" >nul 2>&1
timeout /t 5 /nobreak >nul

echo [*] Zapisywanie PINu...
curl.exe -k -s "https://127.0.0.1:10443/menu/save_pin?pin=%PIN%"

echo.
echo [*] Rejestracja stanowiska %POS%...
curl.exe -k -s "https://127.0.0.1:10443/menu/register?location_id=%LOCATION%&pos_num=%POS%"

echo.
echo [*] Restartowanie RadServ...
curl.exe -k -s "https://127.0.0.1:10443/menu/service/restart"

timeout /t 8 /nobreak >nul

echo.
echo [*] Sprawdzanie diagnostyki...
curl.exe -k -s "https://127.0.0.1:10443/menu/diagnostics" | findstr /C:"MCUID" /C:"EUROPLATFORM"

echo.
echo =============================================
echo GOTOWE! Sprawdz diagnostyke i uruchom:
echo node SEND_VIA_RADSRV_POS12.js
echo =============================================
pause
