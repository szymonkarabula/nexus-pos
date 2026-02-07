@echo off
:: Restart usługi RadServ
:: Wymaga uprawnień administratora

echo ========================================
echo    Restart uslugi RadServ
echo ========================================
echo.

:: Sprawdź uprawnienia admina
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [BLAD] Ten skrypt wymaga uprawnien administratora!
    echo.
    echo Kliknij prawym przyciskiem i wybierz "Uruchom jako administrator"
    pause
    exit /b 1
)

echo [INFO] Zatrzymywanie RadServ...
net stop radsrv

echo.
echo [INFO] Czekam 2 sekundy...
timeout /t 2 /nobreak >nul

echo.
echo [INFO] Uruchamianie RadServ...
net start radsrv

if %errorLevel% equ 0 (
    echo.
    echo ========================================
    echo    RadServ zostal zrestartowany!
    echo ========================================
    echo.
    sc query radsrv | findstr STATE
    echo.
    echo Zamykam za 3 sekundy...
    timeout /t 3 /nobreak >nul
    exit /b 0
) else (
    echo.
    echo [BLAD] Nie udalo sie uruchomic RadServ!
    echo.
    pause
    exit /b 1
)
