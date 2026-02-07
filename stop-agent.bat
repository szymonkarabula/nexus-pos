@echo off
echo ========================================
echo Zatrzymywanie Nexus Agent...
echo ========================================

REM Utwórz plik sygnalizujący agentowi żeby się zamknął
echo [0/4] Sygnalizowanie agentowi zamkniecia...
echo shutdown > "%APPDATA%\nexus-pos\agent.shutdown"

REM Poczekaj chwilę na graceful shutdown
timeout /t 2 /nobreak >nul

REM Zatrzymaj procesy Node związane z agentem
echo [1/5] Zatrzymywanie procesow agenta...
for /f "tokens=2" %%a in ('tasklist /FI "IMAGENAME eq node.exe" /FO CSV ^| findstr /I "nexus-agent"') do (
    echo Znaleziono proces agenta: %%a
    taskkill /PID %%a /F >nul 2>&1
    if errorlevel 1 (
        echo Nie udalo sie zatrzymac procesu %%a
    ) else (
        echo Zatrzymano proces %%a
    )
)

REM Alternatywnie przez PowerShell (bardziej niezawodne)
echo [2/5] Zatrzymywanie przez PowerShell...
powershell -Command "Get-Process node -ErrorAction SilentlyContinue | Where-Object { $cmd = (Get-WmiObject Win32_Process -Filter \"ProcessId = $($_.Id)\").CommandLine; $cmd -like '*nexus-agent.js*' } | Stop-Process -Force"

REM Usun lock file
echo [3/5] Usuwanie lock file...
if exist "%APPDATA%\nexus-pos\agent.lock" (
    del "%APPDATA%\nexus-pos\agent.lock" >nul 2>&1
    echo Lock file usuniety
) else (
    echo Lock file nie istnieje
)

REM Usun shutdown file
echo [4/5] Usuwanie pliku shutdown...
if exist "%APPDATA%\nexus-pos\agent.shutdown" (
    del "%APPDATA%\nexus-pos\agent.shutdown" >nul 2>&1
)

REM Zatrzymaj też tray helper (Electron)
echo [5/5] Zatrzymywanie tray helper...
powershell -Command "Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $cmd = (Get-WmiObject Win32_Process -Filter \"ProcessId = $($_.Id)\").CommandLine; $cmd -like '*agent-tray.js*' } | Stop-Process -Force"

echo.
echo ========================================
echo Nexus Agent zatrzymany!
echo ========================================
pause
