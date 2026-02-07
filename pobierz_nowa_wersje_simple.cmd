@echo off
setlocal enabledelayedexpansion
REM ==========================================
REM PROSTY SKRYPT DO POBRANIA I ZAINSTALOWANIA
REM NAJNOWSZEJ WERSJI NEXUS POS
REM ==========================================

echo ==========================================
echo Pobieranie najnowszej wersji NEXUS POS
echo ==========================================
echo.

REM URL serwera aktualizacji
set UPDATE_URL=https://pobieranie-88ff1.web.app/updates/
set TEMP_DIR=%TEMP%\nexus-pos-update

REM Utwórz folder tymczasowy
if not exist "%TEMP_DIR%" mkdir "%TEMP_DIR%"
cd /d "%TEMP_DIR%"

echo [1/3] Pobieranie informacji o najnowszej wersji...
echo.

REM Pobierz latest.yml i wyciągnij nazwę pliku
echo Pobieranie latest.yml...
powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; $response = Invoke-WebRequest -Uri '%UPDATE_URL%latest.yml' -UseBasicParsing; $content = $response.Content; if ($content -match 'path:\s*([^\r\n]+)') { $fileName = $matches[1].Trim(); Write-Output $fileName }" > installer_name.txt

set /p INSTALLER_FILE=<installer_name.txt
del installer_name.txt 2>nul

REM Usuń tylko spacje z początku i końca, NIE ze środka!
if defined INSTALLER_FILE (
    REM Usuń spacje tylko z początku i końca
    for /f "tokens=*" %%a in ("!INSTALLER_FILE!") do set INSTALLER_FILE=%%a
)

REM Jeśli nie znaleziono w latest.yml, spróbuj versions.json
if "!INSTALLER_FILE!"=="" (
    echo Próba pobrania z versions.json...
    powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; try { $response = Invoke-WebRequest -Uri '%UPDATE_URL%versions.json' -UseBasicParsing; $json = $response.Content | ConvertFrom-Json; if ($json.versions -and $json.versions.Count -gt 0) { $latest = $json.versions[0]; Write-Output $latest.filename } } catch { }" > installer_name.txt
    set /p INSTALLER_FILE=<installer_name.txt
    del installer_name.txt 2>nul
    if defined INSTALLER_FILE (
        set INSTALLER_FILE=!INSTALLER_FILE: =!
    )
)

REM Jeśli nadal nie znaleziono, użyj najnowszego pliku z listy (pobierz wszystkie pliki .exe i znajdź najnowszy)
if "!INSTALLER_FILE!"=="" (
    echo Pobieranie listy plików z serwera...
    powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; $response = Invoke-WebRequest -Uri '%UPDATE_URL%' -UseBasicParsing; $html = $response.Content; $matches = [regex]::Matches($html, 'NEXUS POS Setup (\d+\.\d+\.\d+)\.exe'); if ($matches.Count -gt 0) { $versions = $matches | ForEach-Object { [version]$_.Groups[1].Value } | Sort-Object -Descending; $latestVersion = $versions[0].ToString(); Write-Output \"NEXUS POS Setup $latestVersion.exe\" }" > installer_name.txt
    set /p INSTALLER_FILE=<installer_name.txt
    del installer_name.txt 2>nul
    if defined INSTALLER_FILE (
        set INSTALLER_FILE=!INSTALLER_FILE: =!
    )
)

if "!INSTALLER_FILE!"=="" (
    echo BŁĄD: Nie można określić nazwy pliku instalatora!
    echo.
    echo Spróbuj ręcznie:
    echo 1. Otwórz w przeglądarce: %UPDATE_URL%
    echo 2. Znajdź najnowszy plik "NEXUS POS Setup X.X.X.exe"
    echo 3. Uruchom: "NEXUS POS Setup X.X.X.exe" /S
    pause
    exit /b 1
)

echo Znaleziony instalator: !INSTALLER_FILE!
echo.

echo [2/3] Pobieranie instalatora...
set INSTALLER_URL=%UPDATE_URL%!INSTALLER_FILE!
echo URL: !INSTALLER_URL!
echo.

REM Utwórz skrypt PowerShell tymczasowy, aby uniknąć problemów z cudzysłowami
REM URL encode nazwę pliku dla bezpieczeństwa (obsługa spacji)
powershell -NoProfile -Command "$fileName = '%INSTALLER_FILE%'; $encoded = [System.Web.HttpUtility]::UrlEncode($fileName); Set-Content -Path '%TEMP_DIR%\encoded_name.txt' -Value $encoded" 2>nul
if exist "%TEMP_DIR%\encoded_name.txt" (
    set /p ENCODED_NAME=<"%TEMP_DIR%\encoded_name.txt"
    del "%TEMP_DIR%\encoded_name.txt" 2>nul
) else (
    REM Jeśli URLEncode nie działa, użyj prostego escapowania spacji
    set ENCODED_NAME=!INSTALLER_FILE: =%%20!
)

echo $fileName = '%INSTALLER_FILE%' > "%TEMP_DIR%\download.ps1"
echo $url = '%UPDATE_URL%' + $fileName.Replace(' ', '%%20') >> "%TEMP_DIR%\download.ps1"
echo $outFile = '%TEMP_DIR%\' + $fileName >> "%TEMP_DIR%\download.ps1"
echo [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 >> "%TEMP_DIR%\download.ps1"
echo $ProgressPreference = 'SilentlyContinue' >> "%TEMP_DIR%\download.ps1"
echo Write-Host 'Pobieranie...' >> "%TEMP_DIR%\download.ps1"
echo try { >> "%TEMP_DIR%\download.ps1"
echo     Invoke-WebRequest -Uri $url -OutFile $outFile >> "%TEMP_DIR%\download.ps1"
echo     Write-Host 'Pobrano pomyślnie!' >> "%TEMP_DIR%\download.ps1"
echo } catch { >> "%TEMP_DIR%\download.ps1"
echo     Write-Host ('BŁĄD: ' + $_.Exception.Message) >> "%TEMP_DIR%\download.ps1"
echo     exit 1 >> "%TEMP_DIR%\download.ps1"
echo } >> "%TEMP_DIR%\download.ps1"

powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP_DIR%\download.ps1"
set PS_ERROR=%ERRORLEVEL%
del "%TEMP_DIR%\download.ps1" 2>nul

if %PS_ERROR% NEQ 0 (
    echo BŁĄD: Nie udało się pobrać instalatora!
    pause
    exit /b 1
)

if not exist "%TEMP_DIR%\%INSTALLER_FILE%" (
    echo BŁĄD: Plik instalatora nie został pobrany!
    pause
    exit /b 1
)

echo.
echo [3/3] Uruchamianie instalatora...
echo.

REM Uruchom instalator automatycznie w trybie cichym (bez czekania)
echo Uruchamiam instalator w trybie cichym...
"%TEMP_DIR%\%INSTALLER_FILE%" /S

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ==========================================
    echo INSTALACJA ZAKOŃCZONA POMYŚLNIE!
    echo ==========================================
    echo.
    echo Aplikacja została zainstalowana.
    echo VNC Server powinien uruchomić się automatycznie.
) else (
    echo.
    echo ==========================================
    echo BŁĄD PODCZAS INSTALACJI!
    echo ==========================================
    echo Kod błędu: %ERRORLEVEL%
    echo.
    echo Możesz spróbować uruchomić instalator ręcznie:
    echo "%TEMP_DIR%\%INSTALLER_FILE%"
)

echo.
pause

