@echo off
:: Sprawdzenie uprawnień administratora
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] BLAD: Ten skrypt MUSI byc uruchomiony jako Administrator!
    pause
    exit /b 1
)

set LOCATION=36499
set PIN=399975
set POS=7

echo [HACKER MODE] REJESTRACJA STANOWISKA %POS%...

:: 1. Zapisanie PINu
echo [*] Zapisywanie PINu w pamieci...
curl.exe -k "https://127.0.0.1:10443/menu/save_pin?pin=%PIN%"

:: 2. Rejestracja
echo [*] Rejestracja stanowiska %POS% w lokacji %LOCATION%...
curl.exe -k "https://127.0.0.1:10443/menu/register?location_id=%LOCATION%&pos_num=%POS%"

echo [*] Restartowanie uslugi dla zatwierdzenia zmian...
curl.exe -k "https://127.0.0.1:10443/menu/service/restart"

echo [!] GOTOWE. Sprawdz diagnostyke: https://rad.mparagon.pl:10443/menu/diagnostics
pause
