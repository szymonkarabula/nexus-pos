@echo off
echo ================================================
echo ULTRA RESET RADSERV - Czyszczenie wszystkich plikow
echo ================================================

echo.
echo [1/3] Zatrzymanie uslugi RadServ...
net stop "RadServ 3"
timeout /t 3 /nobreak >nul

echo.
echo [2/3] Kasowanie plikow konfiguracyjnych...
del /f /q "C:\rad\generic\*.json" 2>nul
del /f /q "C:\rad\generic\*.dat" 2>nul
del /f /q "C:\rad\generic\*.cfg" 2>nul
del /f /q "C:\rad\rad\*.json" 2>nul
del /f /q "C:\rad\rad\*.dat" 2>nul
del /f /q "C:\rad\*.json" 2>nul

echo Usuwanie folderu C:\rad\rad...
rd /s /q "C:\rad\rad" 2>nul

echo.
echo [3/3] Uruchomienie uslugi RadServ...
net start "RadServ 3"
timeout /t 5 /nobreak >nul

echo.
echo ================================================
echo RESET ZAKONCZONY! RadServ jest czysty.
echo ================================================
pause
