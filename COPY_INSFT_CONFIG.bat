@echo off
:: Sprawdzenie uprawnień administratora
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] BLAD: Ten skrypt MUSI byc uruchomiony jako Administrator!
    pause
    exit /b 1
)

echo ================================================
echo KOPIOWANIE KONFIGURACJI INSFT DO RADSERV
echo ================================================

echo.
echo [1/3] Zatrzymanie uslugi RadServ...
net stop "RadServ 3"
timeout /t 3 /nobreak >nul

echo.
echo [2/3] Kopiowanie plikow konfiguracyjnych INSFT...
:: Backup obecnej konfiguracji
if exist "C:\rad\config2.json" (
    copy /Y "C:\rad\config2.json" "C:\rad\config2.json.backup_cci"
)

:: Kopiuj z Desktop/rad (jeśli ma dobre pliki)
if exist "C:\Users\szymo\Desktop\rad\config2.json" (
    echo Kopiuje config2.json...
    copy /Y "C:\Users\szymo\Desktop\rad\config2.json" "C:\rad\config2.json"
)

echo.
echo [3/3] Uruchomienie uslugi RadServ...
net start "RadServ 3"
timeout /t 5 /nobreak >nul

echo.
echo ================================================
echo GOTOWE! Sprawdz diagnostyke.
echo ================================================
pause
