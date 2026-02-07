@echo off
chcp 65001 >nul
echo ========================================
echo   Restart Nexus Agent
echo ========================================
echo.

:: Znajdź i zatrzymaj agenta
set LOCK_FILE=%APPDATA%\nexus-pos\agent.lock
if exist "%LOCK_FILE%" (
    set /p AGENT_PID=<"%LOCK_FILE%"
    echo Zatrzymuję agenta (PID: %AGENT_PID%)...
    taskkill /PID %AGENT_PID% /F >nul 2>&1
    del "%LOCK_FILE%" >nul 2>&1
    timeout /t 2 /nobreak >nul
) else (
    echo Agent nie był uruchomiony.
)

:: Uruchom agenta
echo Uruchamiam agenta...
cd /d "%~dp0"
start /B node nexus-agent.js
timeout /t 3 /nobreak >nul

:: Sprawdź czy się uruchomił
if exist "%LOCK_FILE%" (
    set /p NEW_PID=<"%LOCK_FILE%"
    echo.
    echo ✅ Agent uruchomiony (PID: %NEW_PID%)
) else (
    echo.
    echo ❌ Błąd uruchamiania agenta
)

echo.
echo Naciśnij dowolny klawisz aby zamknąć...
pause >nul
