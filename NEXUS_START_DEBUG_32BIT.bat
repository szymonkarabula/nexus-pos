@echo off
chcp 65001 >nul
echo ========================================
echo NEXUS POS - DEBUG START (32-BIT)
echo ========================================
echo.

REM Znajdź instalację NEXUS POS
set NEXUS_PATH=

REM Najpierw sprawdź folder skryptu
if exist "%~dp0NEXUS POS.exe" (
    set "NEXUS_PATH=%~dp0NEXUS POS.exe"
    echo [OK] Znaleziono NEXUS POS w folderze skryptu
)

if exist "%LOCALAPPDATA%\Programs\NEXUS POS\NEXUS POS.exe" (
    set "NEXUS_PATH=%LOCALAPPDATA%\Programs\NEXUS POS\NEXUS POS.exe"
    echo [OK] Znaleziono NEXUS POS w: %LOCALAPPDATA%\Programs\NEXUS POS\
)

if exist "%ProgramFiles%\NEXUS POS\NEXUS POS.exe" (
    set "NEXUS_PATH=%ProgramFiles%\NEXUS POS\NEXUS POS.exe"
    echo [OK] Znaleziono NEXUS POS w: %ProgramFiles%\NEXUS POS\
)

if exist "%ProgramFiles(x86)%\NEXUS POS\NEXUS POS.exe" (
    set "NEXUS_PATH=%ProgramFiles(x86)%\NEXUS POS\NEXUS POS.exe"
    echo [OK] Znaleziono NEXUS POS w: %ProgramFiles(x86)%\NEXUS POS\
)

if "%NEXUS_PATH%"=="" (
    echo [BLAD] Nie znaleziono NEXUS POS!
    echo.
    echo Sprawdz czy aplikacja jest zainstalowana.
    pause
    exit /b 1
)

echo.
echo ========================================
echo INFORMACJE O SYSTEMIE
echo ========================================
systeminfo | findstr /C:"OS Name" /C:"OS Version" /C:"System Type"
echo.

echo ========================================
echo SPRAWDZANIE ZALEZNOSCI
echo ========================================

REM Sprawdź Visual C++ Redistributable
echo Sprawdzanie Visual C++ Redistributable...
reg query "HKLM\SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x86" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [OK] Visual C++ 2015-2022 Redistributable x86 zainstalowany
) else (
    echo [UWAGA] Brak Visual C++ 2015-2022 Redistributable x86
    echo.
    echo To moze byc przyczyna problemow!
    echo Pobierz z: https://aka.ms/vs/17/release/vc_redist.x86.exe
    echo.
)

echo.
echo ========================================
echo URUCHAMIANIE NEXUS POS Z DEBUGOWANIEM
echo ========================================
echo.
echo Sciezka: %NEXUS_PATH%
echo.
echo Uruchamiam aplikacje...
echo Logi beda zapisane w: %TEMP%\nexus_debug.log
echo.

REM Utwórz plik logu
set LOG_FILE=%TEMP%\nexus_debug.log
echo NEXUS POS DEBUG LOG > "%LOG_FILE%"
echo Data: %DATE% %TIME% >> "%LOG_FILE%"
echo Sciezka: %NEXUS_PATH% >> "%LOG_FILE%"
echo. >> "%LOG_FILE%"

REM Uruchom aplikację i przechwyt błędy
echo Probuje uruchomic aplikacje... >> "%LOG_FILE%"
"%NEXUS_PATH%" 2>> "%LOG_FILE%"

if %ERRORLEVEL% NEQ 0 (
    echo. >> "%LOG_FILE%"
    echo [BLAD] Kod bledu: %ERRORLEVEL% >> "%LOG_FILE%"
    echo.
    echo ========================================
    echo WYSTAPIL BLAD!
    echo ========================================
    echo.
    echo Kod bledu: %ERRORLEVEL%
    echo.
    echo Logi zapisane w: %LOG_FILE%
    echo.
    echo Otwierac plik z logami? (T/N)
    choice /C TN /N
    if errorlevel 2 goto END
    if errorlevel 1 notepad "%LOG_FILE%"
) else (
    echo [OK] Aplikacja uruchomiona >> "%LOG_FILE%"
)

:END
echo.
echo Nacisnij dowolny klawisz aby zakonczyc...
pause >nul
