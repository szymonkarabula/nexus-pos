@echo off
REM ========================================
REM Nexus Agent - Standalone Launcher
REM Uruchamia agenta jako niezależny proces (niezależnie od Nexusa)
REM ========================================

setlocal enabledelayedexpansion

REM Przejdź do katalogu skryptu
cd /d "%~dp0"

REM Sprawdź czy agent już działa (używając lock file i sprawdzania procesów)
echo [1/3] Sprawdzanie czy agent już działa...

REM Najpierw sprawdź czy proces node.exe z nexus-agent.js już działa
powershell -Command "$proc = Get-Process node -ErrorAction SilentlyContinue | Where-Object { $cmd = (Get-WmiObject Win32_Process -Filter \"ProcessId = $($_.Id)\").CommandLine; $cmd -like '*nexus-agent.js*' }; if ($proc) { Write-Host 'Agent juz dziala (PID: ' $proc.Id ')'; exit 1 } else { exit 0 }" >nul 2>&1
if !errorlevel! equ 1 (
    echo Agent już działa!
    echo Pomijam uruchomienie.
    exit /b 0
)

REM Sprawdź lock file jako backup
set LOCK_FILE=%APPDATA%\nexus-pos\agent.lock
if exist "%LOCK_FILE%" (
    REM Odczytaj PID z lock file
    set /p LOCK_PID=<"%LOCK_FILE%"
    
    REM Sprawdź czy proces o tym PID istnieje
    tasklist /FI "PID eq !LOCK_PID!" 2>nul | find /I "!LOCK_PID!" >nul
    if !errorlevel! equ 0 (
        echo Agent już działa (PID: !LOCK_PID!)
        echo Pomijam uruchomienie.
        exit /b 0
    ) else (
        REM Proces nie istnieje, usuń stary lock file
        echo Stary lock file znaleziony, usuwam...
        del /F /Q "%LOCK_FILE%" 2>nul
    )
)

REM Sprawdź czy node.exe jest dostępny
where node.exe >nul 2>&1
if errorlevel 1 (
    echo [BŁĄD] Node.js nie jest dostępny w PATH!
    echo Sprawdź czy Node.js jest zainstalowany.
    pause
    exit /b 1
)

REM Sprawdź czy plik nexus-agent.js istnieje
if not exist "nexus-agent.js" (
    echo [BŁĄD] Plik nexus-agent.js nie został znaleziony!
    echo Upewnij się, że jesteś w katalogu z aplikacją Nexus POS.
    pause
    exit /b 1
)

REM Uruchom agenta jako niezależny proces w tle
echo [2/3] Uruchamianie agenta jako niezależny proces...
echo [3/3] Agent będzie działał w tle, nawet gdy Nexus POS zostanie zamknięty.

REM Uruchom agenta w ukrytym oknie (w tle)
REM Użyj VBScript do całkowitego ukrycia okna
cd /d %~dp0

REM Utwórz tymczasowy VBScript do ukrycia okna
REM WAŻNE: Używamy wscript.exe (nie cscript) i uruchamiamy node BEZPOŚREDNIO (nie przez cmd /c)
REM Dzięki temu agent działa jako niezależny proces, nie związany z żadną konsolą
set VBS_FILE=%TEMP%\start_agent_hidden.vbs
set CURRENT_DIR=%~dp0

(
echo Set WshShell = CreateObject^("WScript.Shell"^)
echo ' Zmień katalog roboczy na folder z nexus-agent.js
echo WshShell.CurrentDirectory = "%CURRENT_DIR:\=\\%"
echo ' Uruchom node.exe BEZPOŚREDNIO - nie przez cmd /c
echo ' 0 = ukryte okno, False = nie czekaj na zakończenie
echo WshShell.Run "node.exe ""%CURRENT_DIR:\=\\%nexus-agent.js""", 0, False
echo Set WshShell = Nothing
) > "%VBS_FILE%"

REM Uruchom VBScript przez wscript (nie cscript) - całkowicie bezgłośnie
wscript //nologo "%VBS_FILE%"

REM Usuń tymczasowy plik
del "%VBS_FILE%" >nul 2>&1

REM Poczekaj chwilę, aby proces się uruchomił
timeout /t 2 /nobreak >nul

REM Sprawdź czy agent się uruchomił (sprawdź lock file)
timeout /t 1 /nobreak >nul
if exist "%LOCK_FILE%" (
    set /p AGENT_PID=<"%LOCK_FILE%"
    echo.
    echo ========================================
    echo Agent uruchomiony pomyślnie!
    echo PID: !AGENT_PID!
    echo Logi: %APPDATA%\nexus-pos\agent.log
    echo Console log: %APPDATA%\nexus-pos\agent_console.log
    echo ========================================
    echo Agent będzie działał niezależnie od Nexusa.
    echo Aby zatrzymać agenta, użyj: stop-agent.bat
    echo ========================================
) else (
    echo.
    echo [OSTRZEŻENIE] Agent może nie uruchomić się poprawnie.
    echo Sprawdź logi: %APPDATA%\nexus-pos\agent_console.log
)

endlocal
exit /b 0
