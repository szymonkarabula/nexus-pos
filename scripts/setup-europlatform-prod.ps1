# =====================================================
# KONFIGURACJA EUROPLATFORM - PRZEJŚCIE NA PRODUKCJĘ
# =====================================================
# WYMAGANIA: Uruchom jako Administrator!
# =====================================================

param(
    [Parameter(Mandatory=$true)]
    [int]$LocationId,
    
    [Parameter(Mandatory=$true)]
    [string]$Pin,
    
    [Parameter(Mandatory=$false)]
    [int]$PosNum = 2
)

Write-Host "╔════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║     EUROPLATFORM - KONFIGURACJA PRODUKCYJNA                ║" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan

Write-Host "`nParametry:" -ForegroundColor Yellow
Write-Host "   Location ID: $LocationId"
Write-Host "   PIN: ******"
Write-Host "   Nr stanowiska: $PosNum"

$configPath = "C:\rad\config2.json"

# Krok 1: Sprawdź czy RadServ jest zainstalowany
Write-Host "`n[1/6] Sprawdzanie instalacji RadServ..." -ForegroundColor Yellow
if (-not (Test-Path $configPath)) {
    Write-Host "   ❌ RadServ nie jest zainstalowany (brak $configPath)" -ForegroundColor Red
    exit 1
}

$radService = Get-Service -Name "radsrv" -ErrorAction SilentlyContinue
if (-not $radService) {
    Write-Host "   ❌ Usługa RadServ nie znaleziona" -ForegroundColor Red
    exit 1
}
Write-Host "   ✅ RadServ zainstalowany" -ForegroundColor Green

# Krok 2: Sprawdź aktualne środowisko
Write-Host "`n[2/6] Sprawdzanie aktualnego środowiska..." -ForegroundColor Yellow
$config = Get-Content $configPath -Raw | ConvertFrom-Json
$currentEnv = $config.edge_api.environment
Write-Host "   Aktualne środowisko: $currentEnv"

# Krok 3: Zmień na EP/PROD
Write-Host "`n[3/6] Zmiana środowiska na EP/PROD..." -ForegroundColor Yellow
if ($currentEnv -ne "EP/PROD") {
    $config.edge_api.environment = "EP/PROD"
    $config | ConvertTo-Json -Depth 10 | Set-Content $configPath -Encoding UTF8
    Write-Host "   ✅ Środowisko zmienione na EP/PROD" -ForegroundColor Green
    
    # Restart RadServ
    Write-Host "`n[4/6] Restartowanie RadServ..." -ForegroundColor Yellow
    try {
        Restart-Service radsrv -ErrorAction Stop
        Write-Host "   Czekam na ponowne uruchomienie..."
        Start-Sleep -Seconds 5
        
        # Sprawdź czy działa
        $response = curl.exe -k -s "https://rad.mparagon.pl:10443/v2/mp/version" -X POST -H "Content-Type: application/json" -d "{}" 2>$null
        if ($response -match "version") {
            Write-Host "   ✅ RadServ uruchomiony" -ForegroundColor Green
        } else {
            Write-Host "   ⚠️ RadServ może nie odpowiadać jeszcze" -ForegroundColor Yellow
            Start-Sleep -Seconds 3
        }
    } catch {
        Write-Host "   ❌ Błąd restartu: $_" -ForegroundColor Red
        Write-Host "   Uruchom ręcznie: Restart-Service radsrv" -ForegroundColor Yellow
        exit 1
    }
} else {
    Write-Host "   ✅ Środowisko już na EP/PROD" -ForegroundColor Green
    Write-Host "`n[4/6] Restart nie wymagany" -ForegroundColor Yellow
}

# Krok 5: Zapisz PIN i zarejestruj
Write-Host "`n[5/6] Rejestracja sklepu..." -ForegroundColor Yellow
Write-Host "   Zapisywanie PIN..."
$pinResponse = curl.exe -k -s "https://rad.mparagon.pl:10443/menu/save_pin?pin=$Pin" 2>$null
Start-Sleep -Seconds 1

Write-Host "   Wykonywanie rejestracji..."
$regUrl = "https://rad.mparagon.pl:10443/menu/register?location_id=$LocationId&pos_num=$PosNum"
$regResponse = curl.exe -k -s $regUrl 2>$null

if ($regResponse -match "prawidłowo|sukces|Rejestracja przeprowadzona") {
    Write-Host "   ✅ REJESTRACJA POMYŚLNA!" -ForegroundColor Green
} elseif ($regResponse -match "485") {
    Write-Host "   ❌ Błąd 485: Nieprawidłowy PIN" -ForegroundColor Red
    Write-Host "   Sprawdź PIN otrzymany od EuroCash" -ForegroundColor Yellow
    exit 1
} elseif ($regResponse -match "492") {
    Write-Host "   ❌ Błąd 492: Lokacja nieaktywna" -ForegroundColor Red
    exit 1
} elseif ($regResponse -match "494") {
    Write-Host "   ⚠️ Błąd 494: Stanowisko $PosNum już zarejestrowane" -ForegroundColor Yellow
    Write-Host "   Spróbuj innego numeru stanowiska (np. -PosNum 3)" -ForegroundColor Yellow
    # Kontynuuj, bo może chcemy użyć istniejącej rejestracji
} else {
    $plainResponse = $regResponse -replace '<[^>]+>', ' ' -replace '\s+', ' '
    Write-Host "   ⚠️ Odpowiedź: $($plainResponse.Substring(0, [Math]::Min(200, $plainResponse.Length)))" -ForegroundColor Yellow
}

# Krok 6: Pobierz promocje
Write-Host "`n[6/6] Pobieranie promocji..." -ForegroundColor Yellow
$downloadResponse = curl.exe -k -s "https://rad.mparagon.pl:10443/menu/promoplus/download" 2>$null
Start-Sleep -Seconds 3

# Pokaż stan końcowy
Write-Host "`n═══════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "                   STAN PO KONFIGURACJI                      " -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor Cyan

$diagResponse = curl.exe -k -s "https://rad.mparagon.pl:10443/menu/diagnostics" 2>$null

# MCUID
if ($diagResponse -match '<p>([0-9a-fA-F]{20,})<') {
    $mcuid = $Matches[1]
    Write-Host "`n   MCUID: $mcuid" -ForegroundColor White
} else {
    Write-Host "`n   MCUID: brak" -ForegroundColor Yellow
}

# Środowisko
if ($diagResponse -match 'Środowisko:\s*(EP/[A-Z]+)') {
    $env = $Matches[1]
    Write-Host "   Środowisko: $env" -ForegroundColor White
}

# Dane detalisty
if ($diagResponse -match '<p><b>([^<]+)</b></p>\s*<p>([^<]+)<br>([^<]+)</p>') {
    $companyName = $Matches[1]
    $street = $Matches[2]
    $cityPostal = $Matches[3]
    Write-Host "   Firma: $companyName" -ForegroundColor White
    Write-Host "   Adres: $street, $cityPostal" -ForegroundColor White
}

# Status promocji
$statusResponse = curl.exe -k -s "https://rad.mparagon.pl:10443/v2/mp/status" -X POST -H "Content-Type: application/json" -d "{}" 2>$null
if ($statusResponse -match '"number_of_promotions":\s*(\d+)') {
    $promos = $Matches[1]
    Write-Host "   Promocje: $promos" -ForegroundColor White
}

Write-Host "`n═══════════════════════════════════════════════════════════" -ForegroundColor Cyan

Write-Host "`n📋 NASTĘPNE KROKI:" -ForegroundColor Green
Write-Host "   1. Uruchom Nexus POS"
Write-Host "   2. Przejdź do Ustawienia -> EuroPlatform"
Write-Host "   3. Wpisz Location ID: $LocationId"
Write-Host "   4. Wpisz PIN: (ten sam co powyżej)"
Write-Host "   5. Włącz integrację"
Write-Host ""
