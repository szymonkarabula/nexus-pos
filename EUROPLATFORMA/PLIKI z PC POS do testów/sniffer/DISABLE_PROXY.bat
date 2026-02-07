@echo off
chcp 65001 > nul
title Disable Proxy Mode

echo.
echo ╔═══════════════════════════════════════════════════════════════╗
echo ║                                                               ║
echo ║   🔧 WYŁĄCZ TRYB PROXY                                        ║
echo ║   Przywraca oryginalny port 10443                             ║
echo ║                                                               ║
echo ╚═══════════════════════════════════════════════════════════════╝
echo.

set CONFIG_FILE=C:\Program Files\Insoft\pcpos7\pcpos7.conf
set BACKUP_FILE=C:\Program Files\Insoft\pcpos7\pcpos7.conf.proxy_backup

echo 📁 Plik konfiguracji: %CONFIG_FILE%
echo.

REM Sprawdź czy backup istnieje
if exist "%BACKUP_FILE%" (
    echo 💾 Przywracam z backupu...
    copy "%BACKUP_FILE%" "%CONFIG_FILE%" > nul
    echo ✅ Konfiguracja przywrócona z backupu
    del "%BACKUP_FILE%"
) else (
    echo ⚠️ Backup nie istnieje, zmieniam port ręcznie...
    powershell -Command "(Get-Content '%CONFIG_FILE%') -replace 'https://127.0.0.1:10444', 'https://127.0.0.1:10443' | Set-Content '%CONFIG_FILE%'"
    echo ✅ Port zmieniony na 10443
)

echo.
echo ═══════════════════════════════════════════════════════════════
echo PC POS będzie teraz łączyć się bezpośrednio z RadServ (10443)
echo ═══════════════════════════════════════════════════════════════
echo.

pause
