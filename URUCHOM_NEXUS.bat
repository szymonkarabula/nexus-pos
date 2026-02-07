@echo off
chcp 65001 >nul
echo ========================================
echo NEXUS POS - URUCHOMIENIE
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
echo.
echo Uruchamiam NEXUS POS...
echo.

REM Uruchom aplikację
start "" "%NEXUS_EXE%"

echo NEXUS POS zostal uruchomiony.
echo.
timeout /t 3 /nobreak >nul
exit /b 0
