@echo off
:: Sprawdzenie uprawnień administratora
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] BLAD: Ten skrypt MUSI byc uruchomiony jako Administrator!
    echo [!] Kliknij prawym przyciskiem myszy i wybierz "Uruchom jako administrator".
    pause
    exit /b 1
)

echo ========================================
echo [HACKER MODE] PELNA REJESTRACJA STANOWISKA
echo ========================================

:: Konfiguracja
set LOCATION=36499
set PIN=399975
set POS=77

echo.
echo [1/6] Zatrzymywanie RadServ...
net stop radsrv /y 2>nul
taskkill /F /IM radsrv32.exe /T 2>nul
taskkill /F /IM vrad.exe /T 2>nul
timeout /t 2 /nobreak >nul

echo [2/6] Czyszczenie plikow tozsamosci...
del /F /Q "C:\rad\generic\*" 2>nul
del /F /Q "C:\rad\*.json" 2>nul
del /F /Q "C:\rad\*.bak" 2>nul
del /F /Q "C:\rad\*.backup" 2>nul
if exist "C:\rad\rad" (
    rmdir /S /Q "C:\rad\rad" 2>nul
)

echo [3/6] Uruchamianie czystej uslugi...
net start radsrv
timeout /t 5 /nobreak >nul

echo [4/6] Sprawdzanie czy wyzerowalismy (MCUID powinno byc 0000...)
curl.exe -k -s "https://127.0.0.1:10443/menu/diagnostics" | findstr "MCUID"

echo.
echo [5/6] Rejestracja stanowiska %POS%...
echo    - Zapisywanie PIN...
curl.exe -k -s "https://127.0.0.1:10443/menu/save_pin?pin=%PIN%" >nul
echo    - Rejestracja...
curl.exe -k "https://127.0.0.1:10443/menu/register?location_id=%LOCATION%&pos_num=%POS%"
echo    - Restart dla zatwierdzenia...
curl.exe -k -s "https://127.0.0.1:10443/menu/service/restart" >nul
timeout /t 10 /nobreak >nul

echo [6/6] Sprawdzanie wyniku rejestracji...
curl.exe -k "https://127.0.0.1:10443/menu/diagnostics"

echo.
echo ========================================
echo [!] GOTOWE! Sprawdz powyzej czy MCUID sie zmienilo.
echo [!] Jesli tak, uruchom SEND_RECEIPT.bat aby wyslac paragon.
echo ========================================
pause
