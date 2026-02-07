@echo off
:: Sprawdzenie uprawnień administratora
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo.
    echo ============================================
    echo    BLAD: Uruchom jako ADMINISTRATOR!
    echo ============================================
    echo.
    pause
    exit /b 1
)

echo.
echo ================================================
echo       WYZEROWANIE MCUID RADSERV
echo ================================================
echo.

echo [1/4] Zatrzymanie uslugi RadServ...
net stop RadServ /y 2>nul
timeout /t 3 /nobreak >nul

echo.
echo [2/4] Kasowanie plikow konfiguracyjnych...
del /f /q "C:\rad\generic\*.json" 2>nul
del /f /q "C:\rad\generic\*.dat" 2>nul
del /f /q "C:\rad\generic\*.cfg" 2>nul
del /f /q "C:\rad\rad\*.json" 2>nul
del /f /q "C:\rad\rad\*.dat" 2>nul
rd /s /q "C:\rad\rad" 2>nul

echo Pliki skasowane.

echo.
echo [3/4] Uruchomienie uslugi RadServ...
net start RadServ
timeout /t 10 /nobreak >nul

echo.
echo [4/4] Sprawdzanie MCUID...
echo.
curl.exe -k -s "https://127.0.0.1:10443/menu/diagnostics" | findstr /C:"MCUID" /C:"<p>0" /C:"<p>6"

echo.
echo ================================================
echo SPRAWDZ MCUID - powinno byc same ZERA!
echo https://127.0.0.1:10443/menu/diagnostics
echo ================================================
pause
