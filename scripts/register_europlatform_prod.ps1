# =====================================================
# SKRYPT REJESTRACJI W EUROPLATFORM (ŚRODOWISKO PRODUKCYJNE)
# =====================================================
# Sklep: Marta Karabuła DELIKATESY
# Adres: ul. Trojanowska 1, 96-500 Sochaczew
# ID Lokalizacji: 36499
# PIN: 399975
# Stanowisko: 2
# =====================================================

Write-Host "========================================" -ForegroundColor Cyan
Write-Host " EuroPlatform PROD Registration Script " -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Sklep: Marta Karabula DELIKATESY" -ForegroundColor White
Write-Host "  Adres: ul. Trojanowska 1, 96-500 Sochaczew" -ForegroundColor White
Write-Host "  ID Lokalizacji: 36499" -ForegroundColor Yellow
Write-Host "  Stanowisko: 2" -ForegroundColor Yellow
Write-Host ""

# Dane rejestracyjne
$LOCATION_ID = 36499
$PIN = "399975"
$POS_NUM = 2

# Krok 1: Sprawdź czy RadServ jest zainstalowany
Write-Host "[1/5] Sprawdzanie RadServ..." -ForegroundColor Yellow
$radsrvService = Get-Service -Name "radsrv" -ErrorAction SilentlyContinue
if (-not $radsrvService) {
    Write-Host "  BŁĄD: Usługa RadServ nie jest zainstalowana!" -ForegroundColor Red
    Write-Host "  Pobierz RadServ z: https://instalacja.europlatform.pl/rad3" -ForegroundColor Yellow
    exit 1
}
Write-Host "  OK: RadServ znaleziony (Status: $($radsrvService.Status))" -ForegroundColor Green

# Krok 2: Zmień konfigurację na EP/PROD
Write-Host "`n[2/5] Ustawianie środowiska EP/PROD..." -ForegroundColor Yellow
$configPath = "C:\rad\config2.json"

if (Test-Path $configPath) {
    $config = Get-Content $configPath -Raw | ConvertFrom-Json
    $config.edge_api.environment = "EP/PROD"
    $config | ConvertTo-Json -Depth 10 | Set-Content $configPath -Encoding UTF8
    Write-Host "  OK: Środowisko ustawione na EP/PROD" -ForegroundColor Green
} else {
    Write-Host "  UWAGA: Plik config2.json nie istnieje - RadServ użyje domyślnego środowiska" -ForegroundColor Yellow
}

# Krok 3: Restart RadServ
Write-Host "`n[3/5] Restartowanie usługi RadServ..." -ForegroundColor Yellow
try {
    if ($radsrvService.Status -ne "Running") {
        Start-Service radsrv -ErrorAction Stop
    } else {
        Restart-Service radsrv -ErrorAction Stop
    }
    Start-Sleep -Seconds 5
    Write-Host "  OK: RadServ uruchomiony" -ForegroundColor Green
} catch {
    Write-Host "  BŁĄD: Nie można uruchomić RadServ. Uruchom skrypt jako Administrator!" -ForegroundColor Red
    Write-Host "  Szczegóły: $_" -ForegroundColor Red
    exit 1
}

# Krok 4: Sprawdź połączenie z RadServ
Write-Host "`n[4/5] Sprawdzanie połączenia z RadServ..." -ForegroundColor Yellow
try {
    # Ignoruj błędy certyfikatu SSL dla localhost
    [System.Net.ServicePointManager]::ServerCertificateValidationCallback = { $true }
    
    $versionResponse = Invoke-RestMethod -Uri "https://rad.mparagon.pl:10443/v2/mp/version" `
        -Method POST `
        -Body "{}" `
        -ContentType "application/json" `
        -TimeoutSec 10 `
        -ErrorAction Stop
    
    Write-Host "  OK: RadServ v$($versionResponse.version) działa!" -ForegroundColor Green
} catch {
    Write-Host "  BŁĄD: RadServ nie odpowiada!" -ForegroundColor Red
    Write-Host "  Sprawdź czy wpis '127.0.0.1 rad.mparagon.pl' jest w pliku hosts" -ForegroundColor Yellow
    Write-Host "  Szczegóły: $_" -ForegroundColor Red
    exit 1
}

# Krok 5: Rejestracja przez RadServ
Write-Host "`n[5/5] Rejestracja w EuroPlatform PRODUKCJA..." -ForegroundColor Yellow
Write-Host "  Location ID: $LOCATION_ID" -ForegroundColor White
Write-Host "  PIN: $PIN" -ForegroundColor White
Write-Host "  Stanowisko: $POS_NUM" -ForegroundColor White

# 5a: Zapisz PIN dealera
Write-Host "  Zapisywanie PIN dealera..." -ForegroundColor Gray
try {
    $pinUrl = "https://rad.mparagon.pl:10443/menu/save_pin?pin=$PIN"
    $pinResponse = Invoke-WebRequest -Uri $pinUrl -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
    Write-Host "  OK: PIN zapisany" -ForegroundColor Green
} catch {
    Write-Host "  UWAGA: Błąd zapisu PIN (może być już zapisany): $_" -ForegroundColor Yellow
}

Start-Sleep -Seconds 1

# 5b: Wykonaj rejestrację
Write-Host "  Wykonywanie rejestracji..." -ForegroundColor Gray
try {
    $regUrl = "https://rad.mparagon.pl:10443/menu/register?location_id=$LOCATION_ID&pos_num=$POS_NUM"
    $regResponse = Invoke-WebRequest -Uri $regUrl -UseBasicParsing -TimeoutSec 30 -ErrorAction Stop
    $regHtml = $regResponse.Content
    
    if ($regHtml -match "prawidłowo" -or $regHtml -match "Rejestracja przeprowadzona" -or $regHtml -match "sukces") {
        Write-Host ""
        Write-Host "  ╔═══════════════════════════════════════════╗" -ForegroundColor Green
        Write-Host "  ║   REJESTRACJA ZAKOŃCZONA POMYŚLNIE!       ║" -ForegroundColor Green
        Write-Host "  ╚═══════════════════════════════════════════╝" -ForegroundColor Green
    } elseif ($regHtml -match "485") {
        Write-Host "  BŁĄD: Nieprawidłowy PIN rejestracyjny (485)" -ForegroundColor Red
        exit 1
    } elseif ($regHtml -match "492") {
        Write-Host "  BŁĄD: Lokalizacja nieaktywna (492)" -ForegroundColor Red
        exit 1
    } elseif ($regHtml -match "494") {
        Write-Host "  UWAGA: MPUID już zarejestrowany (494)" -ForegroundColor Yellow
        Write-Host "  To może oznaczać, że stanowisko 2 jest już zarejestrowane." -ForegroundColor Yellow
        Write-Host "  Spróbuj innego numeru stanowiska lub kontynuuj." -ForegroundColor Yellow
    } else {
        Write-Host "  Odpowiedź RadServ:" -ForegroundColor Gray
        # Wyciągnij tylko tekst bez HTML
        $plainText = $regHtml -replace '<[^>]+>','' -replace '\s+', ' '
        Write-Host "  $($plainText.Substring(0, [Math]::Min(500, $plainText.Length)))..." -ForegroundColor Gray
    }
} catch {
    Write-Host "  BŁĄD rejestracji: $_" -ForegroundColor Red
    exit 1
}

# Poczekaj na przetworzenie
Start-Sleep -Seconds 3

# Pobierz diagnostykę
Write-Host "`nPobieranie diagnostyki..." -ForegroundColor Yellow
try {
    $diagResponse = Invoke-WebRequest -Uri "https://rad.mparagon.pl:10443/menu/diagnostics" -UseBasicParsing -TimeoutSec 10
    $diagHtml = $diagResponse.Content
    
    # Wyciągnij MCUID
    if ($diagHtml -match '<p>([0-9a-fA-F]{24})</p>') {
        $mcuid = $Matches[1]
        Write-Host ""
        Write-Host "  === STATUS PO REJESTRACJI ===" -ForegroundColor Cyan
        Write-Host "  MCUID: $mcuid" -ForegroundColor White
        
        if ($mcuid -ne "000000000000000000000000") {
            Write-Host "  Status: ZAREJESTROWANY" -ForegroundColor Green
            
            # Zapisz dane do pliku
            $credentials = @{
                mcuid = $mcuid
                location_id = $LOCATION_ID
                pos_num = $POS_NUM
                environment = "EP/PROD"
                registered_at = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
                shop_name = "Marta Karabula DELIKATESY"
                address = "ul. Trojanowska 1, 96-500 Sochaczew"
            }
            $credentialsPath = "C:\Users\szymo\Desktop\nexus_pos\europlatform_prod_credentials.json"
            $credentials | ConvertTo-Json -Depth 5 | Set-Content $credentialsPath -Encoding UTF8
            Write-Host "  Dane zapisane do: $credentialsPath" -ForegroundColor Green
        } else {
            Write-Host "  Status: NIEZAREJESTROWANY (MCUID = 000...)" -ForegroundColor Red
        }
    }
    
    # Wyciągnij środowisko
    if ($diagHtml -match "Środowisko:\s*(EP/[A-Z]+)") {
        Write-Host "  Środowisko: $($Matches[1])" -ForegroundColor White
    }
    
} catch {
    Write-Host "  Nie można pobrać diagnostyki: $_" -ForegroundColor Yellow
}

# Pobierz promocje
Write-Host "`nPobieranie promocji..." -ForegroundColor Yellow
try {
    $promoResponse = Invoke-WebRequest -Uri "https://rad.mparagon.pl:10443/menu/promoplus/download" -UseBasicParsing -TimeoutSec 30
    Start-Sleep -Seconds 3
    
    $statusResponse = Invoke-RestMethod -Uri "https://rad.mparagon.pl:10443/v2/mp/status" `
        -Method POST `
        -Body "{}" `
        -ContentType "application/json" `
        -TimeoutSec 10
    
    Write-Host "  Liczba promocji: $($statusResponse.number_of_promotions)" -ForegroundColor Green
} catch {
    Write-Host "  Błąd pobierania promocji: $_" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host " Skrypt zakończony " -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host @"

NASTĘPNE KROKI:
1. Uruchom Nexus POS
2. Przejdź do Ustawienia -> EuroPlatform
3. Włącz integrację z EuroPlatform
4. Promocje powinny być teraz dostępne!

W przypadku problemów:
- Sprawdź logi: C:\rad\trace.log
- Kontakt z EuroCash: 22 12 91 401

"@
