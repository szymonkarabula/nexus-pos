# =====================================================
# SKRYPT REJESTRACJI W EUROPLATFORM (ŚRODOWISKO TESTOWE)
# =====================================================
# Autor: Nexus POS
# Data: 2026-01-09
# 
# WYMAGANIA:
# 1. Uruchom jako Administrator
# 2. RadServ musi być zainstalowany
# =====================================================

Write-Host "========================================" -ForegroundColor Cyan
Write-Host " EuroPlatform Test Registration Script " -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Krok 1: Zmień konfigurację na EP/TEST
Write-Host "`n[1/4] Zmiana konfiguracji na EP/TEST..." -ForegroundColor Yellow
$configPath = "C:\rad\config2.json"

if (Test-Path $configPath) {
    $config = Get-Content $configPath | ConvertFrom-Json
    $config.edge_api.environment = "EP/TEST"
    $config | ConvertTo-Json -Depth 10 | Set-Content $configPath
    Write-Host "  OK: Konfiguracja zmieniona na EP/TEST" -ForegroundColor Green
} else {
    Write-Host "  BŁĄD: Nie znaleziono pliku config2.json" -ForegroundColor Red
    exit 1
}

# Krok 2: Restart RadServ
Write-Host "`n[2/4] Restartowanie usługi RadServ..." -ForegroundColor Yellow
try {
    Restart-Service radsrv -ErrorAction Stop
    Start-Sleep -Seconds 3
    Write-Host "  OK: RadServ zrestartowany" -ForegroundColor Green
} catch {
    Write-Host "  BŁĄD: Nie można zrestartować RadServ. Uruchom skrypt jako Administrator!" -ForegroundColor Red
    exit 1
}

# Krok 3: Sprawdź środowisko
Write-Host "`n[3/4] Sprawdzanie środowiska..." -ForegroundColor Yellow
$diag = curl.exe -k -s "https://rad.mparagon.pl:10443/menu/diagnostics" 2>$null
if ($diag -match "EP/TEST") {
    Write-Host "  OK: Środowisko EP/TEST aktywne" -ForegroundColor Green
} else {
    Write-Host "  UWAGA: Środowisko może nie być EP/TEST" -ForegroundColor Yellow
}

# Krok 4: Rejestracja na serwerze testowym (bez PIN!)
Write-Host "`n[4/4] Rejestracja w EuroPlatform TEST..." -ForegroundColor Yellow

# Rejestracja bezpośrednia na serwerze testowym (bypass RadServ)
$regRequest = @{
    mp_vendor_code = "CCI"
    mpuid = "676773000000000100000001"  
    location_id = "10000"
    source = "rad3"
} | ConvertTo-Json -Compress

$regResponse = curl.exe -k -s -X POST "https://edge-api-test.europlatform.pl/v2/auth/registration" `
    -H "Content-Type: application/json" `
    -d $regRequest 2>$null | ConvertFrom-Json

if ($regResponse.token) {
    Write-Host "  OK: REJESTRACJA UDANA!" -ForegroundColor Green
    Write-Host ""
    Write-Host "  === UZYSKANE DANE ===" -ForegroundColor Cyan
    Write-Host "  Token: $($regResponse.token.Substring(0,50))..." -ForegroundColor White
    Write-Host "  Crypto Key: $($regResponse.crypto_key)" -ForegroundColor White
    Write-Host "  Lokacja: $($regResponse.location_data.fullName)" -ForegroundColor White
    Write-Host "  Adres: $($regResponse.location_data.address.street) $($regResponse.location_data.address.building)" -ForegroundColor White
    Write-Host "  Miasto: $($regResponse.location_data.address.city)" -ForegroundColor White
    
    # Zapisz dane do pliku
    $outputFile = "C:\Users\szymo\Desktop\nexus_pos\europlatform_credentials.json"
    $regResponse | ConvertTo-Json -Depth 10 | Set-Content $outputFile
    Write-Host ""
    Write-Host "  Dane zapisane do: $outputFile" -ForegroundColor Green
} else {
    Write-Host "  BŁĄD: $($regResponse.message)" -ForegroundColor Red
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host " Skrypt zakończony " -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Instrukcje końcowe
Write-Host @"

NASTĘPNE KROKI:
1. Jeśli rejestracja się powiodła, token jest aktywny na serwerze testowym
2. Można używać API EuroPlatform TEST do testów promocji
3. Aby używać produkcji - potrzebny jest kontakt z EuroCash

API Testowe: https://edge-api-test.europlatform.pl
API Produkcyjne: https://edge-api.europlatform.pl (wymaga rejestracji)

"@
