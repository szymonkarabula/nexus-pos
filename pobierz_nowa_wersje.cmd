@echo off
REM ==========================================
REM SKRYPT DO POBRANIA I ZAINSTALOWANIA
REM NAJNOWSZEJ WERSJI NEXUS POS Z SERWERA
REM ==========================================

echo ==========================================
echo Pobieranie najnowszej wersji NEXUS POS
echo ==========================================
echo.

REM Sprawdź czy PowerShell jest dostępny
where powershell >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo BŁĄD: PowerShell nie jest dostępny!
    echo Zainstaluj PowerShell aby kontynuować.
    pause
    exit /b 1
)

REM URL serwera aktualizacji
set UPDATE_URL=https://pobieranie-88ff1.web.app/updates/
set LATEST_YML=%UPDATE_URL%latest.yml
set TEMP_DIR=%TEMP%\nexus-pos-update
set INSTALLER_NAME=NEXUS_POS_Setup.exe

echo [1/4] Tworzenie folderu tymczasowego...
if not exist "%TEMP_DIR%" mkdir "%TEMP_DIR%"
cd /d "%TEMP_DIR%"

echo [2/4] Pobieranie informacji o najnowszej wersji...
echo URL: %LATEST_YML%
echo.

REM Pobierz latest.yml i wyciągnij wersję i nazwę pliku
powershell -Command "& {[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; $response = Invoke-WebRequest -Uri '%LATEST_YML%' -UseBasicParsing; $content = $response.Content; $versionMatch = $content -match 'version:\s*([\d.]+)'; $pathMatch = $content -match 'path:\s*(.+\.exe)'; if ($versionMatch -and $pathMatch) { $version = $matches[1]; $path = $matches[2]; Write-Host \"Znaleziona wersja: $version\"; Write-Host \"Plik: $path\"; $env:VERSION = $version; $env:INSTALLER_PATH = $path } else { Write-Host \"BŁĄD: Nie można znaleźć wersji w latest.yml\"; exit 1 }}"

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo BŁĄD: Nie udało się pobrać informacji o wersji!
    pause
    exit /b 1
)

REM Pobierz wersję i ścieżkę z zmiennych środowiskowych
for /f "tokens=*" %%a in ('powershell -Command "$env:VERSION"') do set VERSION=%%a
for /f "tokens=*" %%a in ('powershell -Command "$env:INSTALLER_PATH"') do set INSTALLER_PATH=%%a

if "%VERSION%"=="" (
    echo.
    echo BŁĄD: Nie można określić wersji!
    pause
    exit /b 1
)

echo.
echo Znaleziona wersja: %VERSION%
echo Plik instalatora: %INSTALLER_PATH%
echo.

REM Pobierz pełną nazwę pliku z latest.yml
powershell -Command "& {[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; $response = Invoke-WebRequest -Uri '%LATEST_YML%' -UseBasicParsing; $content = $response.Content; if ($content -match 'path:\s*([^\r\n]+)') { $fileName = $matches[1].Trim(); Write-Host $fileName } elseif ($content -match 'version:\s*([\d.]+)') { $version = $matches[1]; Write-Host \"NEXUS POS Setup $version.exe\" } else { Write-Host \"NEXUS POS Setup.exe\" } }" > installer_name.txt
set /p INSTALLER_FILE=<installer_name.txt
del installer_name.txt

if "%INSTALLER_FILE%"=="" (
    REM Jeśli nie znaleziono w latest.yml, użyj domyślnej nazwy
    if "%VERSION%"=="" (
        set INSTALLER_FILE=NEXUS POS Setup.exe
    ) else (
        set INSTALLER_FILE=NEXUS POS Setup %VERSION%.exe
    )
)

echo Pobierany plik: %INSTALLER_FILE%
echo.

REM URL do instalatora
set INSTALLER_URL=%UPDATE_URL%%INSTALLER_FILE%

echo [3/4] Pobieranie instalatora...
echo URL: %INSTALLER_URL%
echo Lokalizacja: %TEMP_DIR%\%INSTALLER_FILE%
echo.

REM Pobierz instalator używając PowerShell
powershell -Command "& {[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; $ProgressPreference = 'SilentlyContinue'; Write-Host 'Pobieranie...'; Invoke-WebRequest -Uri '%INSTALLER_URL%' -OutFile '%TEMP_DIR%\%INSTALLER_FILE%'; Write-Host 'Pobrano pomyślnie!' }"

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo BŁĄD: Nie udało się pobrać instalatora!
    pause
    exit /b 1
)

if not exist "%TEMP_DIR%\%INSTALLER_FILE%" (
    echo.
    echo BŁĄD: Plik instalatora nie został pobrany!
    pause
    exit /b 1
)

echo.
echo [4/4] Instalowanie NEXUS POS...
echo.

REM Uruchom instalator w trybie cichym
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
    echo.
) else (
    echo.
    echo ==========================================
    echo BŁĄD PODCZAS INSTALACJI!
    echo ==========================================
    echo Kod błędu: %ERRORLEVEL%
    echo.
)

REM Opcjonalnie: usuń plik instalatora po instalacji
echo.
set /p DELETE_INSTALLER="Czy usunąć pobrany instalator? (T/N): "
if /i "%DELETE_INSTALLER%"=="T" (
    del "%TEMP_DIR%\%INSTALLER_FILE%"
    echo Instalator usunięty.
)

echo.
echo Naciśnij dowolny klawisz aby zakończyć...
pause >nul

