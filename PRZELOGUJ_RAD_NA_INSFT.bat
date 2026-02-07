@echo off
:: ============================================
:: PRZELOGOWANIE RADSERV NA STANOWISKO INSFT
:: ============================================
:: Ten skrypt:
:: 1. Wyzeruje RadServ (usunie registration_data.json)
:: 2. Zarejestruje na nowe stanowisko (np. 42)
:: 3. Zrestartuje RadServ

net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] BLAD: Ten skrypt MUSI byc uruchomiony jako Administrator!
    pause
    exit /b 1
)

set LOCATION=36499
set PIN=399975
set POS=42

echo =============================================
echo PRZELOGOWANIE RADSERV NA STANOWISKO %POS%
echo =============================================

echo [*] Zatrzymywanie uslugi RadServ 3...
net stop "radsrv" >nul 2>&1
timeout /t 3 /nobreak >nul

echo [*] Kasowanie danych rejestracji...
del /Q "C:\rad\generic\registration_data.json" >nul 2>&1
del /Q "C:\rad\config2.json.bak" >nul 2>&1

echo [*] Uruchamianie uslugi RadServ 3...
net start "radsrv" >nul 2>&1
timeout /t 5 /nobreak >nul

echo [*] Zapisywanie PINu...
curl.exe -k -s "https://127.0.0.1:10443/menu/save_pin?pin=%PIN%"

echo.
echo [*] Rejestracja stanowiska %POS%...
curl.exe -k -s "https://127.0.0.1:10443/menu/register?location_id=%LOCATION%&pos_num=%POS%"

echo.
echo [*] Restartowanie RadServ dla zatwierdzenia zmian...
curl.exe -k -s "https://127.0.0.1:10443/menu/service/restart"

timeout /t 8 /nobreak >nul

echo.
echo [*] Sprawdzanie diagnostyki...
curl.exe -k -s "https://127.0.0.1:10443/menu/diagnostics" | findstr /C:"MCUID" /C:"Vendor" /C:"niedostepne"

echo.
echo =============================================
echo GOTOWE! Sprawdz https://rad.mparagon.pl:10443/menu/diagnostics
echo =============================================
pause
