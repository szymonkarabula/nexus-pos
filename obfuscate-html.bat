@echo off
echo ================================================
echo Obfuskacja pliku Nexus-Pos.html
echo ================================================
echo.

REM Sprawdź czy Node.js jest zainstalowany
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo BLAD: Node.js nie jest zainstalowany lub nie znajduje sie w PATH
    echo Zainstaluj Node.js lub dodaj go do PATH
    pause
    exit /b 1
)

REM Sprawdź czy plik istnieje
if not exist "Nexus-Pos.html" (
    echo BLAD: Plik Nexus-Pos.html nie istnieje
    echo Upewnij sie, ze jestes w katalogu glownym projektu
    pause
    exit /b 1
)

REM Uruchom obfuskację z większym limitem pamięci (8GB)
echo Uruchamianie obfuskacji z limitem pamieci 8GB...
node --max-old-space-size=8192 obfuscate-html-only.js

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ================================================
    echo Obfuskacja zakonczona pomyslnie!
    echo ================================================
    echo Kopia zapasowa zostala zapisana jako: Nexus-Pos.html.backup
    echo.
) else (
    echo.
    echo ================================================
    echo Obfuskacja nie powiodla sie!
    echo ================================================
    echo Plik zostal przywrocony z kopii zapasowej (jesli istniala)
    echo.
)

pause






