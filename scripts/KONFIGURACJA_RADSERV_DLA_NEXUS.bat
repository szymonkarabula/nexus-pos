@echo off
chcp 65001 >nul
setlocal

echo.
echo ╔═══════════════════════════════════════════════════════════╗
echo ║  KONFIGURACJA RADSRV DLA POŁĄCZEŃ ZEWNĘTRZNYCH           ║
echo ║  (Uruchom na serwerze z PC POS jako Administrator)       ║
echo ╚═══════════════════════════════════════════════════════════╝
echo.

:: Sprawdź uprawnienia administratora
NET SESSION >NUL 2>&1
IF %ERRORLEVEL% NEQ 0 (
    echo ❌ Ten skrypt wymaga uprawnień Administratora!
    echo.
    echo Kliknij prawym przyciskiem i wybierz "Uruchom jako administrator"
    pause
    exit /b 1
)

echo ✓ Uruchomiono jako Administrator
echo.

:: Krok 1: Otwórz port w firewall
echo [1/3] Otwieranie portu 10443 w Windows Firewall...
netsh advfirewall firewall delete rule name="RadServ-Nexus" >nul 2>&1
netsh advfirewall firewall add rule name="RadServ-Nexus" dir=in action=allow protocol=tcp localport=10443
if %ERRORLEVEL% EQU 0 (
    echo ✓ Port 10443 otwarty w firewall
) else (
    echo ❌ Błąd otwierania portu
)
echo.

:: Krok 2: Sprawdź config2.json
echo [2/3] Sprawdzanie konfiguracji RadServ...
set CONFIG_FILE=C:\rad\config2.json

if exist "%CONFIG_FILE%" (
    echo ✓ Plik config2.json istnieje
    echo.
    echo WAŻNE: Upewnij się że w pliku %CONFIG_FILE%
    echo        pole "address" ma wartość "0.0.0.0"
    echo.
    echo Przykład prawidłowej konfiguracji:
    echo {
    echo     "server": {
    echo         "address": "0.0.0.0",
    echo         "port": 10443
    echo     }
    echo }
    echo.
) else (
    echo ❌ Nie znaleziono pliku config2.json w C:\rad\
)

:: Krok 3: Restart RadServ
echo [3/3] Restartowanie usługi RadServ...
net stop radsrv >nul 2>&1
timeout /t 2 /nobreak >nul
net start radsrv
if %ERRORLEVEL% EQU 0 (
    echo ✓ RadServ uruchomiony
) else (
    echo ❌ Błąd uruchamiania RadServ
)
echo.

:: Pokaż IP serwera
echo ═══════════════════════════════════════════════════════════
echo ADRESY IP TEGO SERWERA:
echo ═══════════════════════════════════════════════════════════
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
    echo   %%a
)
echo.
echo Użyj jednego z powyższych adresów IP w Nexus POS.
echo URL RadServ: https://[IP]:10443
echo.

echo ═══════════════════════════════════════════════════════════
echo KONFIGURACJA ZAKOŃCZONA!
echo ═══════════════════════════════════════════════════════════
echo.
echo Teraz w Nexus POS uruchom:
echo   node scripts/test-europlatform-proxy.js [IP_TEGO_SERWERA]
echo.
pause
