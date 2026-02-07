@echo off
:: Sprawdzenie uprawnień administratora
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] BLAD: Ten skrypt MUSI byc uruchomiony jako Administrator!
    echo [!] Kliknij prawym przyciskiem myszy i wybierz "Uruchom jako administrator".
    pause
    exit /b 1
)

echo [HACKER MODE] TOTALNE CZYSZCZENIE RADSERV...

:: 1. Zatrzymanie procesów i usługi
echo [*] Zatrzymywanie procesow...
taskkill /F /IM radsrv32.exe /T 2>nul
taskkill /F /IM vrad.exe /T 2>nul
net stop radsrv /y 2>nul

:: 2. Usuwanie WSZYSTKICH plików tożsamości i konfiguracji
echo [*] Usuwanie danych konfiguracyjnych...

:: Główny folder C:\rad
del /F /S /Q "C:\rad\*.json" 2>nul
del /F /S /Q "C:\rad\*.bak" 2>nul
del /F /S /Q "C:\rad\*.backup" 2>nul
del /F /S /Q "C:\rad\encryption_version" 2>nul
del /F /S /Q "C:\rad\extended_diagnostics" 2>nul

:: Podfolder C:\rad\rad (jeśli istnieje)
if exist "C:\rad\rad" (
    rmdir /S /Q "C:\rad\rad" 2>nul
)

:: Czyszczenie folderów generic (to tu siedzi Marta Karabuła!)
echo [*] Czyszczenie folderu generic...
if exist "C:\rad\generic" (
    del /F /Q "C:\rad\generic\*" 2>nul
)

:: Czyszczenie logbooków i eventów
echo [*] Czyszczenie logbooka i eventow...
if exist "C:\rad\logbook" (
    del /F /S /Q "C:\rad\logbook\*" 2>nul
)
if exist "C:\rad\events" (
    del /F /S /Q "C:\rad\events\*" 2>nul
)

:: 3. Uruchomienie czystej usługi
echo [*] Uruchamianie czystej usługi...
net start radsrv

echo [!] GOTOWE. Diagnostyka powinna byc teraz pusta (same zera).
echo [!] Sprawdz: https://rad.mparagon.pl:10443/menu/diagnostics
pause
