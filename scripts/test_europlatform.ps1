# ============================================================
# SKRYPT TESTOWY: EuroPlatform / RadServ
# ============================================================
# Testuje wszystkie endpointy i funkcjonalności
# Uruchom: .\test_europlatform.ps1
# ============================================================

param(
    [switch]$Verbose,
    [switch]$TestAll,
    [string]$Endpoint
)

$host.UI.RawUI.WindowTitle = "EuroPlatform Test Suite"

# Konfiguracja
$RADSRV_URL = "https://rad.mparagon.pl:10443"
$EDGE_API_TEST = "https://edge-api-test.europlatform.pl"
$EDGE_API_PROD = "https://edge-api.europlatform.pl"

# Token testowy (może nie działać z RadServ ale działa z Edge API)
$TEST_TOKEN = "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ2ZW5kb3JfY29kZSI6IkNDSSIsImlzcyI6ImNvbXAtY2kiLCJtcHVpZCI6IjY3Njc3MzAwMDAwMDAwMDEwMDAwMDEwMCIsImV4cCI6MjA4MzUxMjY1NSwiaWF0IjoxNzY3OTc5ODU1fQ.1JMVSt8Z2avj3B-ppvZPiprZYxAl_z_nWnBobzVmcEU"

# Kolory
function Write-Success { param($msg) Write-Host "[OK] $msg" -ForegroundColor Green }
function Write-Error { param($msg) Write-Host "[FAIL] $msg" -ForegroundColor Red }
function Write-Info { param($msg) Write-Host "[INFO] $msg" -ForegroundColor Cyan }
function Write-Warning { param($msg) Write-Host "[WARN] $msg" -ForegroundColor Yellow }
function Write-Header { param($msg) Write-Host "`n========== $msg ==========" -ForegroundColor Magenta }

# ============================================================
# TEST 1: Podstawowe połączenie z RadServ
# ============================================================
function Test-RadSrvConnection {
    Write-Header "TEST: Połączenie z RadServ"
    
    try {
        $version = curl.exe -k -s --connect-timeout 5 -X POST "$RADSRV_URL/v2/mp/version" -H "Content-Type: application/json" -d "{}"
        if ($version -match "version") {
            $v = ($version | ConvertFrom-Json).version
            Write-Success "RadServ v$v - połączony"
            return $true
        } else {
            Write-Error "RadServ nie odpowiada"
            return $false
        }
    } catch {
        Write-Error "Nie można połączyć z RadServ: $_"
        return $false
    }
}

# ============================================================
# TEST 2: Status RadServ
# ============================================================
function Test-RadSrvStatus {
    Write-Header "TEST: Status RadServ"
    
    $status = curl.exe -k -s -X POST "$RADSRV_URL/v2/mp/status" -H "Content-Type: application/json" -d "{}" | ConvertFrom-Json
    
    Write-Info "Wersja: $($status.version)"
    Write-Info "Wersja skryptów: $($status.current_scripts_version)"
    Write-Info "Czas pracy: $($status.uptime)"
    Write-Info "Liczba promocji: $($status.number_of_promotions)"
    Write-Info "Oczekujące paragony: $($status.number_of_pending_receipts)"
    Write-Info "Ostatnia komunikacja Edge: $($status.last_edge_communication)"
    Write-Info "Ostatnia komunikacja POS: $($status.last_pos_communication)"
    
    return $status
}

# ============================================================
# TEST 3: Diagnostyka
# ============================================================
function Test-RadSrvDiagnostics {
    Write-Header "TEST: Diagnostyka RadServ"
    
    $diag = curl.exe -k -s "$RADSRV_URL/menu/diagnostics"
    
    # Wyciągnij MCUID
    if ($diag -match "67677\d+") {
        $mcuid = $matches[0]
        Write-Success "MCUID: $mcuid"
    } elseif ($diag -match "null|000000") {
        Write-Warning "MCUID: null (niezarejestrowany)"
    }
    
    # Środowisko
    if ($diag -match "EP/TEST") {
        Write-Info "Środowisko: EP/TEST"
    } elseif ($diag -match "EP/PROD") {
        Write-Info "Środowisko: EP/PROD"
    }
    
    return $diag
}

# ============================================================
# TEST 4: Wszystkie endpointy RadServ
# ============================================================
function Test-AllRadSrvEndpoints {
    Write-Header "TEST: Wszystkie endpointy RadServ"
    
    $endpoints = @(
        @{name="version"; url="/v2/mp/version"; method="POST"; body="{}"; auth=$false},
        @{name="status"; url="/v2/mp/status"; method="POST"; body="{}"; auth=$false},
        @{name="calculate"; url="/v2/pos/online/promo/calculate"; method="POST"; body='{"items":[{"ean":"123","quantity":1,"price":5.99}]}'; auth=$true},
        @{name="confirm"; url="/v2/pos/online/promo/confirm"; method="POST"; body='{"transaction_id":"test"}'; auth=$true},
        @{name="cancel"; url="/v2/pos/online/promo/cancel"; method="POST"; body='{"transaction_id":"test"}'; auth=$true},
        @{name="get_promos"; url="/v2/promos/get_promos"; method="POST"; body="{}"; auth=$true},
        @{name="ean_search"; url="/v2/data_requests/ean_search"; method="POST"; body='{"ean":"5901234567890"}'; auth=$true},
        @{name="loyalty_card"; url="/v2/online/card"; method="POST"; body='{"card_number":"9989123456789"}'; auth=$true}
    )
    
    $results = @()
    
    foreach ($ep in $endpoints) {
        $url = "$RADSRV_URL$($ep.url)"
        
        if ($ep.auth) {
            $resp = curl.exe -k -s -w " [%{http_code}]" -X $ep.method $url `
                -H "Content-Type: application/json" `
                -H "Authorization: Bearer $TEST_TOKEN" `
                -d $ep.body
        } else {
            $resp = curl.exe -k -s -w " [%{http_code}]" -X $ep.method $url `
                -H "Content-Type: application/json" `
                -d $ep.body
        }
        
        # Wyciągnij kod HTTP
        if ($resp -match "\[(\d+)\]$") {
            $httpCode = $matches[1]
        } else {
            $httpCode = "???"
        }
        
        $status = switch ($httpCode) {
            "200" { "OK"; Write-Success "$($ep.name): HTTP $httpCode" }
            "499" { "NO_TOKEN"; Write-Warning "$($ep.name): HTTP $httpCode (brak tokena)" }
            "498" { "BAD_TOKEN"; Write-Warning "$($ep.name): HTTP $httpCode (zły token)" }
            "404" { "NOT_FOUND"; Write-Error "$($ep.name): HTTP $httpCode (nie znaleziono)" }
            default { "ERROR"; Write-Error "$($ep.name): HTTP $httpCode" }
        }
        
        $results += @{name=$ep.name; code=$httpCode; status=$status}
    }
    
    return $results
}

# ============================================================
# TEST 5: Menu HTML RadServ
# ============================================================
function Test-RadSrvMenuPages {
    Write-Header "TEST: Strony menu RadServ"
    
    $pages = @(
        "/mplatform",
        "/menu",
        "/menu/diagnostics",
        "/menu/promoplus",
        "/menu/promoplus/list",
        "/menu/promoplus/download",
        "/menu/service",
        "/menu/switch",
        "/menu/register",
        "/menu/license"
    )
    
    foreach ($page in $pages) {
        $resp = curl.exe -k -s -w " [%{http_code}]" "$RADSRV_URL$page"
        if ($resp -match "\[200\]") {
            Write-Success "$page - dostępna"
        } else {
            Write-Warning "$page - niedostępna lub wymaga auth"
        }
    }
}

# ============================================================
# TEST 6: Rejestracja (różne lokalizacje)
# ============================================================
function Test-Registration {
    Write-Header "TEST: Rejestracja (lokalizacje testowe)"
    
    $locations = @(10000, 10001, 10002, 10003, 10004, 10005)
    
    foreach ($loc in $locations) {
        $resp = curl.exe -k -s "$RADSRV_URL/menu/register?location_id=$loc&pos_num=999"
        
        if ($resp -match "prawidłowo|sukces") {
            Write-Success "Location $loc - rejestracja możliwa"
        } elseif ($resp -match "494|ALREADY") {
            Write-Info "Location $loc - MPUID już zarejestrowany"
        } elseif ($resp -match "485") {
            Write-Warning "Location $loc - wymaga PIN"
        } elseif ($resp -match "492") {
            Write-Error "Location $loc - nieaktywna"
        } else {
            Write-Warning "Location $loc - nieznany status"
        }
    }
}

# ============================================================
# TEST 7: Edge API (bezpośrednio)
# ============================================================
function Test-EdgeAPI {
    Write-Header "TEST: Edge API (bezpośrednie połączenie)"
    
    # Test rejestracji z nowym MPUID
    $timestamp = Get-Date -Format "yyyyMMddHHmmss"
    $mpuid = "676773000000000100009$timestamp".Substring(0, 24)
    
    $regBody = @{
        mp_vendor_code = "CCI"
        mpuid = $mpuid
        location_id = 10000
        source = "rad3"
    } | ConvertTo-Json -Compress
    
    Write-Info "Próba rejestracji MPUID: $mpuid"
    
    $regBody | Out-File -FilePath "$env:TEMP\edge_reg.json" -Encoding ascii -NoNewline
    $resp = curl.exe -k -s -X POST "$EDGE_API_TEST/v2/auth/registration" `
        -H "Content-Type: application/json" `
        --data-binary "@$env:TEMP\edge_reg.json"
    
    if ($resp -match '"token"') {
        Write-Success "Rejestracja Edge API - token otrzymany!"
        $token = ($resp | ConvertFrom-Json).token
        Write-Info "Token: $($token.Substring(0, 50))..."
    } elseif ($resp -match "ALREADY") {
        Write-Warning "MPUID już zarejestrowany"
    } else {
        Write-Warning "Odpowiedź: $resp"
    }
}

# ============================================================
# TEST 8: Symulacja koszyka z promocjami
# ============================================================
function Test-CartWithPromotions {
    Write-Header "TEST: Symulacja koszyka"
    
    $testCarts = @(
        @{
            name = "Pojedynczy produkt"
            items = @(@{ean="5901234567890"; quantity=1; price=5.99; name="Piwo"})
        },
        @{
            name = "Wielosztuka (3 szt)"
            items = @(@{ean="5901234567890"; quantity=3; price=5.99; name="Piwo"})
        },
        @{
            name = "Mix produktów"
            items = @(
                @{ean="5901234567890"; quantity=2; price=5.99; name="Piwo"},
                @{ean="5901234567891"; quantity=1; price=12.50; name="Wino"},
                @{ean="5901234567892"; quantity=3; price=2.99; name="Chipsy"}
            )
        }
    )
    
    foreach ($cart in $testCarts) {
        Write-Info "Koszyk: $($cart.name)"
        
        $body = @{items = $cart.items} | ConvertTo-Json -Compress -Depth 5
        
        $resp = curl.exe -k -s -w " [%{http_code}]" -X POST "$RADSRV_URL/v2/pos/online/promo/calculate" `
            -H "Content-Type: application/json" `
            -H "Authorization: Bearer $TEST_TOKEN" `
            -d $body
        
        if ($resp -match "\[200\]") {
            Write-Success "  Calculate: OK"
            # Parsuj odpowiedź
            $respBody = $resp -replace " \[\d+\]$", ""
            if ($respBody) {
                try {
                    $result = $respBody | ConvertFrom-Json
                    Write-Info "  Rabat: $($result.total_discount) zł"
                    Write-Info "  Promocje: $($result.promotions.Count)"
                } catch {}
            }
        } elseif ($resp -match "\[499\]") {
            Write-Warning "  Calculate: wymaga tokena (499)"
        } elseif ($resp -match "\[498\]") {
            Write-Warning "  Calculate: zły token (498)"
        } else {
            Write-Error "  Calculate: błąd"
        }
    }
}

# ============================================================
# TEST 9: Karty lojalnościowe
# ============================================================
function Test-LoyaltyCards {
    Write-Header "TEST: Karty lojalnościowe"
    
    $cards = @(
        @{number="9989123456789"; name="Moje Sklepy"},
        @{number="2040123456789"; name="ABC"},
        @{number="2048123456789"; name="Lewiatan"},
        @{number="2041123456789"; name="Groszek"},
        @{number="1234567890123"; name="Nieznana karta"}
    )
    
    foreach ($card in $cards) {
        $body = @{card_number = $card.number} | ConvertTo-Json -Compress
        
        $resp = curl.exe -k -s -w " [%{http_code}]" -X POST "$RADSRV_URL/v2/online/card" `
            -H "Content-Type: application/json" `
            -H "Authorization: Bearer $TEST_TOKEN" `
            -d $body
        
        Write-Info "$($card.name) ($($card.number)): $resp"
    }
}

# ============================================================
# MAIN
# ============================================================
Write-Host @"

╔════════════════════════════════════════════════════════════╗
║         EUROPLATFORM / RADSRV TEST SUITE                  ║
║         Nexus POS - Testy integracji                      ║
╚════════════════════════════════════════════════════════════╝

"@ -ForegroundColor Cyan

$startTime = Get-Date

# Uruchom testy
$radSrvOk = Test-RadSrvConnection

if ($radSrvOk) {
    Test-RadSrvStatus
    Test-RadSrvDiagnostics
    Test-AllRadSrvEndpoints
    Test-RadSrvMenuPages
    Test-Registration
    Test-CartWithPromotions
    Test-LoyaltyCards
}

Test-EdgeAPI

$endTime = Get-Date
$duration = ($endTime - $startTime).TotalSeconds

Write-Host "`n"
Write-Header "PODSUMOWANIE"
Write-Info "Czas wykonania: $([math]::Round($duration, 2)) sekund"
Write-Info "RadServ URL: $RADSRV_URL"
Write-Info "Edge API: $EDGE_API_TEST"

if (!$radSrvOk) {
    Write-Error "RadServ nie jest dostępny - większość testów pominięta"
}

Write-Host "`nNaciśnij Enter aby zakończyć..." -ForegroundColor Gray
Read-Host
