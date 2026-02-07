@echo off
chcp 65001 >nul
echo ========================================
echo NEXUS POS - PELNA DIAGNOSTYKA (32-BIT)
echo ========================================
echo.

set REPORT_FILE=%USERPROFILE%\Desktop\NEXUS_DIAGNOSTYKA_RAPORT.txt
echo Generuje raport diagnostyczny...
echo Raport zostanie zapisany na pulpicie: NEXUS_DIAGNOSTYKA_RAPORT.txt
echo.

REM Rozpocznij raport
echo ======================================== > "%REPORT_FILE%"
echo NEXUS POS - RAPORT DIAGNOSTYCZNY 32-BIT >> "%REPORT_FILE%"
echo ======================================== >> "%REPORT_FILE%"
echo Data: %DATE% %TIME% >> "%REPORT_FILE%"
echo. >> "%REPORT_FILE%"

echo [1/8] Informacje o systemie...
echo ======================================== >> "%REPORT_FILE%"
echo 1. INFORMACJE O SYSTEMIE >> "%REPORT_FILE%"
echo ======================================== >> "%REPORT_FILE%"
systeminfo | findstr /C:"OS Name" /C:"OS Version" /C:"System Type" /C:"Total Physical Memory" /C:"Available Physical Memory" >> "%REPORT_FILE%"
echo. >> "%REPORT_FILE%"

echo [2/8] Sprawdzanie architektury...
echo ======================================== >> "%REPORT_FILE%"
echo 2. ARCHITEKTURA SYSTEMU >> "%REPORT_FILE%"
echo ======================================== >> "%REPORT_FILE%"
wmic os get osarchitecture >> "%REPORT_FILE%"
echo. >> "%REPORT_FILE%"

echo [3/8] Lokalizacja NEXUS POS...
echo ======================================== >> "%REPORT_FILE%"
echo 3. LOKALIZACJA NEXUS POS >> "%REPORT_FILE%"
echo ======================================== >> "%REPORT_FILE%"

if exist "%~dp0NEXUS POS.exe" (
    echo [OK] Znaleziono w folderze skryptu: %~dp0 >> "%REPORT_FILE%"
    dir "%~dp0NEXUS POS.exe" >> "%REPORT_FILE%"
) else (
    echo [BRAK] Nie znaleziono w folderze skryptu: %~dp0 >> "%REPORT_FILE%"
)

if exist "%LOCALAPPDATA%\Programs\NEXUS POS\NEXUS POS.exe" (
    echo [OK] Znaleziono w: %LOCALAPPDATA%\Programs\NEXUS POS\ >> "%REPORT_FILE%"
    dir "%LOCALAPPDATA%\Programs\NEXUS POS\NEXUS POS.exe" >> "%REPORT_FILE%"
) else (
    echo [BRAK] Nie znaleziono w: %LOCALAPPDATA%\Programs\NEXUS POS\ >> "%REPORT_FILE%"
)

if exist "%ProgramFiles%\NEXUS POS\NEXUS POS.exe" (
    echo [OK] Znaleziono w: %ProgramFiles%\NEXUS POS\ >> "%REPORT_FILE%"
    dir "%ProgramFiles%\NEXUS POS\NEXUS POS.exe" >> "%REPORT_FILE%"
)

if exist "%ProgramFiles(x86)%\NEXUS POS\NEXUS POS.exe" (
    echo [OK] Znaleziono w: %ProgramFiles(x86)%\NEXUS POS\ >> "%REPORT_FILE%"
    dir "%ProgramFiles(x86)%\NEXUS POS\NEXUS POS.exe" >> "%REPORT_FILE%"
)
echo. >> "%REPORT_FILE%"

echo [4/8] Sprawdzanie Visual C++ Redistributable...
echo ======================================== >> "%REPORT_FILE%"
echo 4. VISUAL C++ REDISTRIBUTABLE >> "%REPORT_FILE%"
echo ======================================== >> "%REPORT_FILE%"

reg query "HKLM\SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x86" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [OK] Visual C++ 2015-2022 x86 zainstalowany >> "%REPORT_FILE%"
    reg query "HKLM\SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x86" >> "%REPORT_FILE%"
) else (
    echo [BRAK] Visual C++ 2015-2022 x86 NIE zainstalowany >> "%REPORT_FILE%"
    echo UWAGA: To moze byc przyczyna problemow! >> "%REPORT_FILE%"
    echo Pobierz z: https://aka.ms/vs/17/release/vc_redist.x86.exe >> "%REPORT_FILE%"
)
echo. >> "%REPORT_FILE%"

echo [5/8] Sprawdzanie .NET Framework...
echo ======================================== >> "%REPORT_FILE%"
echo 5. .NET FRAMEWORK >> "%REPORT_FILE%"
echo ======================================== >> "%REPORT_FILE%"
reg query "HKLM\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" /v Version 2>nul >> "%REPORT_FILE%"
echo. >> "%REPORT_FILE%"

echo [6/8] Sprawdzanie eventów aplikacji...
echo ======================================== >> "%REPORT_FILE%"
echo 6. OSTATNIE BLEDY APLIKACJI (Event Log) >> "%REPORT_FILE%"
echo ======================================== >> "%REPORT_FILE%"
wevtutil qe Application /c:5 /rd:true /f:text /q:"*[System[Provider[@Name='Application Error']]]" >> "%REPORT_FILE%"
echo. >> "%REPORT_FILE%"

echo [7/8] Sprawdzanie logow NEXUS POS...
echo ======================================== >> "%REPORT_FILE%"
echo 7. LOGI NEXUS POS >> "%REPORT_FILE%"
echo ======================================== >> "%REPORT_FILE%"

if exist "%APPDATA%\NEXUS POS\logs\" (
    echo Logi znalezione w: %APPDATA%\NEXUS POS\logs\ >> "%REPORT_FILE%"
    dir "%APPDATA%\NEXUS POS\logs\" >> "%REPORT_FILE%"
    echo. >> "%REPORT_FILE%"
    echo Ostatnie 50 linii z najnowszego logu: >> "%REPORT_FILE%"
    for /f "delims=" %%i in ('dir /b /o-d "%APPDATA%\NEXUS POS\logs\*.log" 2^>nul') do (
        powershell -Command "Get-Content '%APPDATA%\NEXUS POS\logs\%%i' -Tail 50 -ErrorAction SilentlyContinue" >> "%REPORT_FILE%"
        goto :LOGS_DONE
    )
    :LOGS_DONE
) else (
    echo Brak logow w: %APPDATA%\NEXUS POS\logs\ >> "%REPORT_FILE%"
)
echo. >> "%REPORT_FILE%"

echo [8/8] Lista zainstalowanych programow...
echo ======================================== >> "%REPORT_FILE%"
echo 8. ZAINSTALOWANE PROGRAMY (wybrane) >> "%REPORT_FILE%"
echo ======================================== >> "%REPORT_FILE%"
wmic product where "name like '%%Visual%%' or name like '%%NET%%' or name like '%%Node%%'" get name,version >> "%REPORT_FILE%"
echo. >> "%REPORT_FILE%"

echo ======================================== >> "%REPORT_FILE%"
echo KONIEC RAPORTU >> "%REPORT_FILE%"
echo ======================================== >> "%REPORT_FILE%"

echo.
echo ========================================
echo RAPORT WYGENEROWANY!
echo ========================================
echo.
echo Lokalizacja: %REPORT_FILE%
echo.
echo Otworzyc raport? (T/N)
choice /C TN /N
if errorlevel 2 goto END
if errorlevel 1 notepad "%REPORT_FILE%"

:END
echo.
echo Wyslij ten raport do supportu, aby pomoc w diagnozie problemu.
echo.
pause
