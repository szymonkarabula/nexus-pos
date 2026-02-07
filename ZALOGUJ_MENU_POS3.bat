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
set POS=3

echo [HACKER MODE] REJESTRACJA STANOWISKA %POS% PRZEZ MENU...

:: 1. Zapisanie PINu
echo [*] Zapisywanie PINu w pamieci...
curl.exe -k "https://127.0.0.1:10443/menu/save_pin?pin=%PIN%"

:: 2. Rejestracja przez endpoint menu (to zazwyczaj dziala lepiej niz czyste API v2)
echo [*] Rejestracja stanowiska %POS% w lokacji %LOCATION%...
curl.exe -k "https://127.0.0.1:10443/menu/register?location_id=%LOCATION%&pos_num=%POS%"

:: 3. Restartowanie uslugi
echo [*] Restartowanie uslugi...
curl.exe -k "https://127.0.0.1:10443/menu/service/restart"

echo [!] GOTOWE. Czekam 5 sekund na restart i sprawdzam diagnostyke...
timeout /t 5 /nobreak >nul

curl.exe -k "https://127.0.0.1:10443/menu/diagnostics"

pause
