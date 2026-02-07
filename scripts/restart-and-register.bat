@echo off
chcp 65001 >nul
title RadServ - Restart i Rejestracja

echo ============================================
echo    RADSERV - RESTART I REJESTRACJA
echo ============================================
echo.

:: Sprawdź czy uruchomiono jako administrator
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] Wymagane uprawnienia administratora!
    echo [*] Uruchamiam ponownie jako administrator...
    echo.
    powershell -Command "Start-Process '%~f0' -Verb RunAs"
    exit /b
)

echo [1/5] Zatrzymywanie usługi RadServ...
net stop radsrv 2>nul
if %errorLevel% equ 0 (
    echo      [OK] Usługa zatrzymana
) else (
    echo      [INFO] Usługa nie była uruchomiona
)

echo.
echo [2/5] Czekam 3 sekundy...
timeout /t 3 /nobreak >nul

echo.
echo [3/5] Uruchamianie usługi RadServ...
net start radsrv
if %errorLevel% equ 0 (
    echo      [OK] Usługa uruchomiona
) else (
    echo      [BŁĄD] Nie udało się uruchomić usługi!
    echo      Sprawdź czy RadServ jest zainstalowany.
    pause
    exit /b 1
)

echo.
echo [4/5] Czekam 5 sekund na pełne uruchomienie...
timeout /t 5 /nobreak >nul

echo.
echo [5/5] Otwieram stronę rejestracji...
start "" "https://127.0.0.1:10443/menu/register"

echo.
echo ============================================
echo    GOTOWE!
echo ============================================
echo.
echo Strona rejestracji powinna się otworzyć w przeglądarce.
echo.
echo Dane do rejestracji:
echo   ID Sklepu:    36499
echo   PIN:          399975
echo   Nr stanowiska: 2 (lub inny wolny)
echo.
echo Po rejestracji kliknij "Potwierdź" i poczekaj na restart RadServ.
echo.
pause
