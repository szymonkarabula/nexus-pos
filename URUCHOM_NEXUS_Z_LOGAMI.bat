@echo off
chcp 65001 >nul
echo ========================================
echo NEXUS POS - URUCHOMIENIE Z LOGOWANIEM
echo ========================================
echo.

REM Szukaj NEXUS POS.exe w standardowych lokalizacjach
set NEXUS_EXE=

echo Szukam NEXUS POS...
echo.

REM Lokalizacja 1: Folder bieżący (tam gdzie jest ten skrypt)
if exist "%~dp0NEXUS POS.exe" (
    set "NEXUS_EXE=%~dp0NEXUS POS.exe"
    echo [OK] Znaleziono w folderze skryptu
    goto :FOUND
)

REM Lokalizacja 2: %LOCALAPPDATA%\Programs\NEXUS POS\
if exist "%LOCALAPPDATA%\Programs\NEXUS POS\NEXUS POS.exe" (
    set "NEXUS_EXE=%LOCALAPPDATA%\Programs\NEXUS POS\NEXUS POS.exe"
    echo [OK] Znaleziono: %LOCALAPPDATA%\Programs\NEXUS POS\
    goto :FOUND
)

REM Lokalizacja 3: %ProgramFiles%\NEXUS POS\
if exist "%ProgramFiles%\NEXUS POS\NEXUS POS.exe" (
    set "NEXUS_EXE=%ProgramFiles%\NEXUS POS\NEXUS POS.exe"
    echo [OK] Znaleziono: %ProgramFiles%\NEXUS POS\
    goto :FOUND
)

REM Lokalizacja 4: %ProgramFiles(x86)%\NEXUS POS\
if exist "%ProgramFiles(x86)%\NEXUS POS\NEXUS POS.exe" (
    set "NEXUS_EXE=%ProgramFiles(x86)%\NEXUS POS\NEXUS POS.exe"
    echo [OK] Znaleziono: %ProgramFiles(x86)%\NEXUS POS\
    goto :FOUND
)

REM Nie znaleziono
echo [BLAD] Nie znaleziono NEXUS POS.exe
echo.
echo Sprawdzone lokalizacje:
echo - Folder skryptu: %~dp0
echo - %LOCALAPPDATA%\Programs\NEXUS POS\
echo - %ProgramFiles%\NEXUS POS\
echo - %ProgramFiles(x86)%\NEXUS POS\
echo.
echo Czy NEXUS POS jest zainstalowany?
pause
exit /b 1

:FOUND

REM Utwórz plik logu na pulpicie
set LOG_FILE=%USERPROFILE%\Desktop\NEXUS_LOG_%DATE:~-4%%DATE:~3,2%%DATE:~0,2%_%TIME:~0,2%%TIME:~3,2%%TIME:~6,2%.txt
set LOG_FILE=%LOG_FILE: =0%

echo.
echo ========================================
echo URUCHAMIANIE Z ZAPISEM DO PLIKU
echo ========================================
echo.
echo Sciezka NEXUS: %NEXUS_EXE%
echo Plik logu: %LOG_FILE%
echo.
echo Aplikacja zostanie uruchomiona, a wszystkie komunikaty
echo zostana zapisane do pliku na pulpicie.
echo.
echo Uruchamiam...
echo.

REM Zapisz nagłówek do logu
echo ======================================== > "%LOG_FILE%"
echo NEXUS POS - LOG URUCHOMIENIA >> "%LOG_FILE%"
echo ======================================== >> "%LOG_FILE%"
echo Data: %DATE% %TIME% >> "%LOG_FILE%"
echo Sciezka: %NEXUS_EXE% >> "%LOG_FILE%"
echo System: >> "%LOG_FILE%"
systeminfo | findstr /C:"OS Name" /C:"OS Version" /C:"System Type" >> "%LOG_FILE%"
echo. >> "%LOG_FILE%"
echo ======================================== >> "%LOG_FILE%"
echo OUTPUT APLIKACJI: >> "%LOG_FILE%"
echo ======================================== >> "%LOG_FILE%"
echo. >> "%LOG_FILE%"

REM Uruchom aplikację i zapisz output
start "NEXUS POS" /WAIT "%NEXUS_EXE%" >> "%LOG_FILE%" 2>&1

REM Dodaj podsumowanie
echo. >> "%LOG_FILE%"
echo ======================================== >> "%LOG_FILE%"
echo KONIEC LOGU >> "%LOG_FILE%"
echo Kod wyjscia: %ERRORLEVEL% >> "%LOG_FILE%"
echo ======================================== >> "%LOG_FILE%"

echo.
echo ========================================
echo APLIKACJA ZOSTALA ZAMKNIETA
echo ========================================
echo.
echo Logi zapisane w: %LOG_FILE%
echo.

if %ERRORLEVEL% NEQ 0 (
    echo [BLAD] Aplikacja zakonczyla sie z bledem (kod: %ERRORLEVEL%)
    echo.
    echo Otworzyc plik z logami? (T/N)
    choice /C TN /N
    if errorlevel 2 goto END
    if errorlevel 1 notepad "%LOG_FILE%"
) else (
    echo [OK] Aplikacja zakonczyla sie poprawnie.
    echo.
    echo Otworzyc plik z logami? (T/N)
    choice /C TN /N
    if errorlevel 2 goto END
    if errorlevel 1 notepad "%LOG_FILE%"
)

:END
echo.
