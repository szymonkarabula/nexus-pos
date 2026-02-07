# Skrypt RESETU RADSERVA
# Uruchom jako Administrator!

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "   NEXUS POS - RESET RADSERV (HARD)" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

# 1. Zatrzymaj usługę
Write-Host "[1/5] Zatrzymywanie usługi RADSRV..." -ForegroundColor Yellow
Stop-Service RADSRV -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

# Upewnij się, że procesy padły
Stop-Process -Name "rad_serv" -Force -ErrorAction SilentlyContinue
Stop-Process -Name "rad_gui" -Force -ErrorAction SilentlyContinue

# 2. Wyczyść dane tożsamości
Write-Host "[2/5] Usuwanie plików tożsamości (C:\rad)..." -ForegroundColor Yellow
$RadPath = "C:\rad"

if (Test-Path $RadPath) {
    # Usuń remote_config.json (tożsamość w chmurze)
    if (Test-Path "$RadPath\remote_config.json") {
        Remove-Item "$RadPath\remote_config.json" -Force
        Write-Host "   - Usunięto remote_config.json" -ForegroundColor Green
    }
    
    # Usuń folder generic (dane lokalne)
    if (Test-Path "$RadPath\generic") {
        Remove-Item "$RadPath\generic" -Recurse -Force
        Write-Host "   - Usunięto folder generic" -ForegroundColor Green
    }
    
    # Opcjonalnie: Usuń logi żeby było czysto
    # Remove-Item "$RadPath\*.log" -Force -ErrorAction SilentlyContinue
} else {
    Write-Host "   ! Brak folderu C:\rad (dziwne)" -ForegroundColor Red
}

# 3. Uruchom usługę
Write-Host "[3/5] Uruchamianie usługi RADSRV..." -ForegroundColor Yellow
Start-Service RADSRV
Write-Host "   Czekam 15 sekund na start RadServa..."
Start-Sleep -Seconds 15

# 4. Sprawdź status (Pętla)
Write-Host "[4/5] Weryfikacja resetu (oczekiwanie na MCUID 000...)" -ForegroundColor Yellow

$MaxRetries = 10
$RetryCount = 0
$ResetSuccess = $false

while ($RetryCount -lt $MaxRetries) {
    $RetryCount++
    try {
        # Pobierz diagnostykę (ignoruj błędy SSL)
        $url = "https://127.0.0.1:10443/menu/diagnostics"
        $req = [System.Net.HttpWebRequest]::Create($url)
        $req.ServerCertificateValidationCallback = {$true}
        $resp = $req.GetResponse()
        $reader = New-Object System.IO.StreamReader($resp.GetResponseStream())
        $content = $reader.ReadToEnd()
        $reader.Close()
        $resp.Close()

        # Sprawdź MCUID
        if ($content -match "000000000000000000000000") {
            Write-Host "   ✅ SUKCES! MCUID zresetowane do zera." -ForegroundColor Green
            $ResetSuccess = $true
            break
        } elseif ($content -match "MCUID") {
            # Znajdź obecne MCUID żeby pokazać userowi
            $content -match "MCUID[\s\S]*?<p>(\d{24})" | Out-Null
            $currentMcuid = $Matches[1]
            Write-Host "   ⏳ Jeszcze nie zresetowane. Obecne MCUID: $currentMcuid" -ForegroundColor Yellow
        } else {
            Write-Host "   ⏳ RadServ odpowiada, ale nie widzę MCUID." -ForegroundColor Yellow
        }
    } catch {
        Write-Host "   ⏳ RadServ jeszcze nie odpowiada..." -ForegroundColor DarkGray
    }
    
    Start-Sleep -Seconds 3
}

if (-not $ResetSuccess) {
    Write-Host "❌ NIE UDAŁO SIĘ ZRESETOWAĆ RADSERVA." -ForegroundColor Red
    Write-Host "   Spróbuj ręcznie usunąć C:\rad\remote_config.json i zrestartować usługę."
    exit 1
}

# 5. Uruchom rejestrację
Write-Host "[5/5] Uruchamianie skryptu rejestracji (POS 79)..." -ForegroundColor Yellow
Write-Host "   ----------------------------------------"
node manual_register.js
Write-Host "   ----------------------------------------"

Write-Host "GOTOWE." -ForegroundColor Cyan