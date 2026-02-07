@echo off
chcp 65001 > nul
title Enable Proxy Mode

echo.
echo ╔═══════════════════════════════════════════════════════════════╗
echo ║                                                               ║
echo ║   🔧 WŁĄCZ TRYB PROXY                                         ║
echo ║   Zmienia port w pcpos7.conf z 10443 na 10444                 ║
echo ║                                                               ║
echo ╚═══════════════════════════════════════════════════════════════╝
echo.

set CONFIG_FILE=C:\Program Files\Insoft\pcpos7\pcpos7.conf
set BACKUP_FILE=C:\Program Files\Insoft\pcpos7\pcpos7.conf.proxy_backup

echo 📁 Plik konfiguracji: %CONFIG_FILE%
echo.

REM Sprawdź czy plik istnieje
if not exist "%CONFIG_FILE%" (
    echo ❌ Plik konfiguracji nie istnieje!
    pause
    exit /b 1
)

REM Utwórz backup
echo 💾 Tworzę backup: %BACKUP_FILE%
copy "%CONFIG_FILE%" "%BACKUP_FILE%" > nul
echo ✅ Backup utworzony
echo.

REM Zmień port
echo 🔧 Zmieniam port 10443 → 10444...
powershell -Command "(Get-Content '%CONFIG_FILE%') -replace 'https://127.0.0.1:10443', 'https://127.0.0.1:10444' | Set-Content '%CONFIG_FILE%'"

echo.
echo ✅ Konfiguracja zmieniona!
echo.
echo ═══════════════════════════════════════════════════════════════
echo NASTĘPNE KROKI:
echo.
echo 1. Uruchom START_PROXY.bat (w osobnym oknie)
echo 2. Uruchom PC POS
echo 3. Wykonaj transakcję
echo 4. Sprawdź logi w katalogu 'logs/'
echo 5. Po zakończeniu uruchom DISABLE_PROXY.bat
echo ═══════════════════════════════════════════════════════════════
echo.

pause
