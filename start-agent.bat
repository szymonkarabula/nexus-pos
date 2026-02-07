@echo off
:: Nexus Agent - Uruchamianie w tle
:: Ten skrypt uruchamia agenta przez Electron (bez Node.js)
:: Fallback: Python jeśli Electron nie zadziała

cd /d "%~dp0"

:: Sprawdź czy agent już działa
set LOCK_FILE=%APPDATA%\nexus-pos\agent.lock
if exist "%LOCK_FILE%" (
    set /p AGENT_PID=<"%LOCK_FILE%"
    tasklist /FI "PID eq %AGENT_PID%" 2>nul | find /i "NEXUS POS.exe" >nul
    if not errorlevel 1 (
        :: Agent już działa - wyjdź
        exit /b 0
    )
    tasklist /FI "PID eq %AGENT_PID%" 2>nul | find /i "python.exe" >nul
    if not errorlevel 1 (
        :: Agent już działa (Python) - wyjdź
        exit /b 0
    )
    :: Stary lock file - usuń
    del "%LOCK_FILE%" >nul 2>&1
)

:: === KROK 1: Próbuj uruchomić przez Electron ===
set ELECTRON_EXE=
if exist "..\..\NEXUS POS.exe" (
    set ELECTRON_EXE=..\..\NEXUS POS.exe
) else if exist "..\NEXUS POS.exe" (
    set ELECTRON_EXE=..\NEXUS POS.exe
) else if exist "NEXUS POS.exe" (
    set ELECTRON_EXE=NEXUS POS.exe
) else (
    if exist "%LOCALAPPDATA%\Programs\NEXUS POS\NEXUS POS.exe" (
        set ELECTRON_EXE=%LOCALAPPDATA%\Programs\NEXUS POS\NEXUS POS.exe
    ) else if exist "%LOCALAPPDATA%\Programs\nexus-pos\NEXUS POS.exe" (
        set ELECTRON_EXE=%LOCALAPPDATA%\Programs\nexus-pos\NEXUS POS.exe
    ) else if exist "C:\Program Files\NEXUS POS\NEXUS POS.exe" (
        set ELECTRON_EXE=C:\Program Files\NEXUS POS\NEXUS POS.exe
    )
)

if not "%ELECTRON_EXE%"=="" (
    echo [Agent] 🚀 Próba uruchomienia przez Electron...
    set AGENT_SCRIPT=%~dp0nexus-agent.js
    start /B /MIN cmd /c "set ELECTRON_RUN_AS_NODE=1 && \"%ELECTRON_EXE%\" \"%AGENT_SCRIPT%\""
    
    :: Czekaj 3 sekundy i sprawdź czy agent się uruchomił
    timeout /t 3 /nobreak >nul
    if exist "%LOCK_FILE%" (
        echo [Agent] ✅ Agent uruchomiony przez Electron
        exit /b 0
    )
    echo [Agent] ⚠️ Electron nie uruchomił agenta - próba fallback do Pythona...
)

:: === KROK 2: Fallback do Pythona ===
echo [Agent] 🐍 Sprawdzanie Pythona...

:: Sprawdź czy Python jest zainstalowany
python --version >nul 2>&1
if %errorlevel% equ 0 (
    echo [Agent] ✅ Python znaleziony
    set PYTHON_CMD=python
    goto :run_python
)

py --version >nul 2>&1
if %errorlevel% equ 0 (
    echo [Agent] ✅ Python znaleziony (launcher)
    set PYTHON_CMD=py
    goto :run_python
)

:: === KROK 3: Pobierz i zainstaluj Python embeddable (portable) ===
echo [Agent] ⚠️ Python nie jest zainstalowany - pobieranie Python embeddable...

set PYTHON_DIR=%~dp0python-portable
set PYTHON_EXE=%PYTHON_DIR%\python.exe

if exist "%PYTHON_EXE%" (
    echo [Agent] ✅ Python embeddable już istnieje
    set PYTHON_CMD=%PYTHON_EXE%
    goto :run_python
)

:: Utwórz katalog dla Pythona
if not exist "%PYTHON_DIR%" mkdir "%PYTHON_DIR%"

:: Pobierz Python embeddable (Windows x64)
echo [Agent] 📥 Pobieranie Python embeddable...
powershell -Command "& {[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip' -OutFile '%PYTHON_DIR%\python.zip'}"

if not exist "%PYTHON_DIR%\python.zip" (
    echo [Agent] ❌ Nie udało się pobrać Pythona
    exit /b 1
)

:: Rozpakuj Pythona
echo [Agent] 📦 Rozpakowywanie Pythona...
powershell -Command "Expand-Archive -Path '%PYTHON_DIR%\python.zip' -DestinationPath '%PYTHON_DIR%' -Force"
del "%PYTHON_DIR%\python.zip" >nul 2>&1

:: Zainstaluj pip
if not exist "%PYTHON_DIR%\python.exe" (
    echo [Agent] ❌ Nie udało się rozpakować Pythona
    exit /b 1
)

echo [Agent] 📦 Instalowanie pip...
"%PYTHON_EXE%" -m ensurepip --default-pip >nul 2>&1

:: Zainstaluj firebase-admin
echo [Agent] 📦 Instalowanie firebase-admin...
"%PYTHON_EXE%" -m pip install firebase-admin --quiet --disable-pip-version-check

set PYTHON_CMD=%PYTHON_EXE%

:run_python
:: Uruchom agenta w Pythonie
echo [Agent] 🐍 Uruchamianie agenta w Pythonie...
set AGENT_PYTHON_SCRIPT=%~dp0nexus-agent.py
start /B /MIN "%PYTHON_CMD%" "%AGENT_PYTHON_SCRIPT%"

exit /b 0
