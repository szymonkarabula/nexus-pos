@echo off
chcp 65001 > nul
title Token Info

echo.
echo ╔═══════════════════════════════════════════════════════════════╗
echo ║                                                               ║
echo ║   🔑 INFORMACJE O TOKENACH                                    ║
echo ║                                                               ║
echo ╚═══════════════════════════════════════════════════════════════╝
echo.

echo ═══════════════════════════════════════════════════════════════
echo 1. TOKEN PC POS (rad3_token.dat)
echo ═══════════════════════════════════════════════════════════════
echo.
echo 📁 Lokalizacja: C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat
echo.

if exist "C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat" (
    echo 📄 Zawartość:
    echo.
    type "C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat"
    echo.
    echo.
    echo 🔍 Dekodowanie payload JWT:
    echo.
    powershell -Command "$token = Get-Content 'C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat' -Raw; $parts = $token.Split('.'); $payload = $parts[1]; while ($payload.Length %% 4 -ne 0) { $payload += '=' }; try { [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($payload)) } catch { 'Błąd dekodowania' }"
) else (
    echo ❌ Plik nie istnieje!
)

echo.
echo.
echo ═══════════════════════════════════════════════════════════════
echo 2. CRYPTO KEY (rad3_cryptokey.dat)
echo ═══════════════════════════════════════════════════════════════
echo.
echo 📁 Lokalizacja: C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat
echo.

if exist "C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat" (
    echo 📄 Zawartość (zakodowana):
    echo.
    type "C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat"
    echo.
) else (
    echo ❌ Plik nie istnieje!
)

echo.
echo.
echo ═══════════════════════════════════════════════════════════════
echo 3. KONFIGURACJA RADSRV
echo ═══════════════════════════════════════════════════════════════
echo.

echo 📁 config.json:
if exist "C:\rad\config.json" (
    type "C:\rad\config.json"
) else (
    echo ❌ Nie znaleziono
)

echo.
echo.
echo 📁 config2.json:
if exist "C:\rad\config2.json" (
    type "C:\rad\config2.json"
) else (
    echo ❌ Nie znaleziono
)

echo.
echo.
echo ═══════════════════════════════════════════════════════════════
echo 4. STATUS USŁUGI RADSRV
echo ═══════════════════════════════════════════════════════════════
echo.
sc query radsrv

echo.
echo.
echo ═══════════════════════════════════════════════════════════════
echo 5. PROCES VRAD.EXE
echo ═══════════════════════════════════════════════════════════════
echo.
tasklist /FI "IMAGENAME eq vrad.exe" 2>nul

echo.
echo.
echo ═══════════════════════════════════════════════════════════════
echo 6. OSTATNIE PARAGONY W KOLEJCE
echo ═══════════════════════════════════════════════════════════════
echo.
echo 📁 Oczekujące (C:\rad\logbook\receipts\):
dir "C:\rad\logbook\receipts\" 2>nul | findstr /V "lock"

echo.
echo 📁 Wysłane (C:\rad\logbook\archive\):
dir "C:\rad\logbook\archive\" 2>nul | findstr "receipt" | more

echo.
echo.
pause
