# ============================================================
# SKRYPT TESTOWY: Promocje EuroPlatform
# ============================================================
# Testuje różne typy promocji: multipack, bundle, percentage, itp.
# ============================================================

$RADSRV_URL = "https://rad.mparagon.pl:10443"
$EDGE_API_TEST = "https://edge-api-test.europlatform.pl"
$TEST_TOKEN = "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ2ZW5kb3JfY29kZSI6IkNDSSIsImlzcyI6ImNvbXAtY2kiLCJtcHVpZCI6IjY3Njc3MzAwMDAwMDAwMDEwMDAwMDEwMCIsImV4cCI6MjA4MzUxMjY1NSwiaWF0IjoxNzY3OTc5ODU1fQ.1JMVSt8Z2avj3B-ppvZPiprZYxAl_z_nWnBobzVmcEU"

Write-Host @"

╔════════════════════════════════════════════════════════════╗
║         TEST PROMOCJI EUROPLATFORM                         ║
║         Symulacja różnych typów promocji                   ║
╚════════════════════════════════════════════════════════════╝

"@ -ForegroundColor Cyan

# ============================================================
# DEFINICJE TYPÓW PROMOCJI
# ============================================================
$promotionTypes = @(
    @{
        name = "MULTIPACK (Wielosztuka)"
        description = "Kup 3 piwa w cenie 15 zł"
        example = @{
            type = "multipack"
            ean = "5901234567890"
            quantity_threshold = 3
            fixed_price = 15.00
            regular_price = 5.99
        }
        testCart = @(
            @{ean = "5901234567890"; quantity = 3; price = 5.99; name = "Piwo Lech"}
        )
        expectedDiscount = "2.97" # 3 * 5.99 - 15 = 2.97
    },
    @{
        name = "SECOND_DISCOUNT (Drugi taniej)"
        description = "Drugi produkt -50%"
        example = @{
            type = "second_discount"
            ean = "5901234567891"
            second_item_discount_percent = 50
        }
        testCart = @(
            @{ean = "5901234567891"; quantity = 2; price = 10.00; name = "Wino"}
        )
        expectedDiscount = "5.00" # 50% z 10 zł
    },
    @{
        name = "QUANTITY_DISCOUNT (Rabat ilościowy)"
        description = "Kup 5 szt, -20%"
        example = @{
            type = "quantity_discount"
            ean = "5901234567892"
            quantity_threshold = 5
            discount_percent = 20
        }
        testCart = @(
            @{ean = "5901234567892"; quantity = 5; price = 2.50; name = "Chipsy"}
        )
        expectedDiscount = "2.50" # 20% z 12.50 zł
    },
    @{
        name = "PERCENTAGE (Rabat procentowy)"
        description = "Wszystkie produkty kategorii -15%"
        example = @{
            type = "percentage"
            category = "napoje"
            discount_percent = 15
        }
        testCart = @(
            @{ean = "5901234567893"; quantity = 2; price = 4.00; name = "Coca-Cola"; category = "napoje"}
        )
        expectedDiscount = "1.20" # 15% z 8 zł
    },
    @{
        name = "BUNDLE (Zestaw)"
        description = "Piwo + chipsy = 10 zł"
        example = @{
            type = "bundle"
            products = @("5901234567890", "5901234567892")
            bundle_price = 10.00
        }
        testCart = @(
            @{ean = "5901234567890"; quantity = 1; price = 5.99; name = "Piwo"},
            @{ean = "5901234567892"; quantity = 1; price = 4.50; name = "Chipsy"}
        )
        expectedDiscount = "0.49" # 5.99 + 4.50 - 10 = 0.49
    },
    @{
        name = "MIX_PROMOTION (Mix produktów)"
        description = "Kup 3 różne piwa, najtańsze gratis"
        example = @{
            type = "mix_promotion"
            products = @("5901234567890", "5901234567894", "5901234567895")
            quantity_threshold = 3
            discount_type = "cheapest_free"
        }
        testCart = @(
            @{ean = "5901234567890"; quantity = 1; price = 5.99; name = "Piwo Lech"},
            @{ean = "5901234567894"; quantity = 1; price = 6.99; name = "Piwo Tyskie"},
            @{ean = "5901234567895"; quantity = 1; price = 4.50; name = "Piwo Żywiec"}
        )
        expectedDiscount = "4.50" # najtańsze gratis
    }
)

# ============================================================
# FUNKCJA: Testuj promocję
# ============================================================
function Test-Promotion {
    param($promo)
    
    Write-Host "`n═══════════════════════════════════════════════════════════" -ForegroundColor DarkCyan
    Write-Host "  $($promo.name)" -ForegroundColor Yellow
    Write-Host "  $($promo.description)" -ForegroundColor Gray
    Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor DarkCyan
    
    # Pokaż przykład konfiguracji
    Write-Host "`n📋 Konfiguracja promocji:" -ForegroundColor White
    $promo.example | ConvertTo-Json -Depth 3 | Write-Host -ForegroundColor DarkGray
    
    # Pokaż koszyk testowy
    Write-Host "`n🛒 Koszyk testowy:" -ForegroundColor White
    foreach ($item in $promo.testCart) {
        $total = [math]::Round($item.price * $item.quantity, 2)
        Write-Host "   • $($item.name) x$($item.quantity) @ $($item.price) zł = $total zł" -ForegroundColor Gray
    }
    
    $cartTotal = ($promo.testCart | ForEach-Object { $_.price * $_.quantity } | Measure-Object -Sum).Sum
    Write-Host "   ─────────────────────────────" -ForegroundColor DarkGray
    Write-Host "   Razem: $cartTotal zł" -ForegroundColor White
    
    # Testuj endpoint /v2/pos/online/promo/calculate
    Write-Host "`n🔄 Testowanie RadServ /calculate..." -ForegroundColor Cyan
    
    $body = @{
        items = $promo.testCart | ForEach-Object {
            @{
                ean = $_.ean
                quantity = $_.quantity
                price = $_.price
                name = $_.name
            }
        }
    } | ConvertTo-Json -Compress -Depth 5
    
    try {
        $response = curl.exe -k -s -w "`n[HTTP:%{http_code}]" -X POST "$RADSRV_URL/v2/pos/online/promo/calculate" `
            -H "Content-Type: application/json" `
            -H "Authorization: Bearer $TEST_TOKEN" `
            -d $body
        
        if ($response -match "\[HTTP:200\]") {
            Write-Host "   ✅ RadServ odpowiedział 200 OK" -ForegroundColor Green
            $respBody = $response -replace "\n\[HTTP:\d+\]", ""
            try {
                $result = $respBody | ConvertFrom-Json
                Write-Host "   📊 Wynik:" -ForegroundColor White
                Write-Host "      - Rabat: $($result.total_discount) zł" -ForegroundColor Green
                Write-Host "      - Promocje: $($result.promotions.Count)" -ForegroundColor Gray
            } catch {
                Write-Host "   Odpowiedź: $respBody" -ForegroundColor Gray
            }
        } elseif ($response -match "\[HTTP:499\]") {
            Write-Host "   ⚠️ RadServ: 499 - Token nie znaleziony (wymaga rejestracji)" -ForegroundColor Yellow
        } elseif ($response -match "\[HTTP:498\]") {
            Write-Host "   ⚠️ RadServ: 498 - Token nieprawidłowy" -ForegroundColor Yellow
        } else {
            Write-Host "   ❌ RadServ: nieoczekiwana odpowiedź" -ForegroundColor Red
            Write-Host "   $response" -ForegroundColor DarkGray
        }
    } catch {
        Write-Host "   ❌ Błąd: $_" -ForegroundColor Red
    }
    
    Write-Host "`n   💰 Oczekiwany rabat: $($promo.expectedDiscount) zł" -ForegroundColor Magenta
}

# ============================================================
# FUNKCJA: Sprawdź dostępne promocje
# ============================================================
function Get-AvailablePromotions {
    Write-Host "`n═══════════════════════════════════════════════════════════" -ForegroundColor DarkCyan
    Write-Host "  POBIERANIE LISTY PROMOCJI" -ForegroundColor Yellow
    Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor DarkCyan
    
    # Przez RadServ
    Write-Host "`n🔄 Pobieranie przez RadServ..." -ForegroundColor Cyan
    
    $response = curl.exe -k -s -w "`n[HTTP:%{http_code}]" -X POST "$RADSRV_URL/v2/promos/get_promos" `
        -H "Content-Type: application/json" `
        -H "Authorization: Bearer $TEST_TOKEN" `
        -d "{}"
    
    if ($response -match "\[HTTP:200\]") {
        Write-Host "   ✅ Sukces" -ForegroundColor Green
        $respBody = $response -replace "\n\[HTTP:\d+\]", ""
        try {
            $promos = $respBody | ConvertFrom-Json
            Write-Host "   Liczba promocji: $($promos.promotions.Count)" -ForegroundColor White
            
            if ($promos.promotions.Count -gt 0) {
                Write-Host "`n   Promocje:" -ForegroundColor White
                foreach ($p in $promos.promotions | Select-Object -First 5) {
                    Write-Host "     • [$($p.type)] $($p.name)" -ForegroundColor Gray
                }
            } else {
                Write-Host "   ℹ️ Brak promocji w środowisku testowym" -ForegroundColor Yellow
            }
        } catch {
            Write-Host "   Odpowiedź: $respBody" -ForegroundColor DarkGray
        }
    } else {
        Write-Host "   ⚠️ Błąd pobierania promocji" -ForegroundColor Yellow
        Write-Host "   $response" -ForegroundColor DarkGray
    }
    
    # Przez Edge API bezpośrednio
    Write-Host "`n🔄 Pobieranie przez Edge API (bezpośrednio)..." -ForegroundColor Cyan
    
    $response = curl.exe -k -s -w "`n[HTTP:%{http_code}]" -X GET "$EDGE_API_TEST/v2/promos/get_promos" `
        -H "Authorization: Bearer $TEST_TOKEN"
    
    if ($response -match "\[HTTP:200\]") {
        Write-Host "   ✅ Sukces" -ForegroundColor Green
        $respBody = $response -replace "\n\[HTTP:\d+\]", ""
        Write-Host "   Odpowiedź: $($respBody.Substring(0, [Math]::Min(200, $respBody.Length)))..." -ForegroundColor DarkGray
    } else {
        Write-Host "   Odpowiedź: $response" -ForegroundColor DarkGray
    }
}

# ============================================================
# FUNKCJA: Test karty lojalnościowej
# ============================================================
function Test-LoyaltyCard {
    param($cardNumber)
    
    Write-Host "`n═══════════════════════════════════════════════════════════" -ForegroundColor DarkCyan
    Write-Host "  TEST KARTY LOJALNOŚCIOWEJ: $cardNumber" -ForegroundColor Yellow
    Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor DarkCyan
    
    $body = @{ card_number = $cardNumber } | ConvertTo-Json -Compress
    
    $response = curl.exe -k -s -w "`n[HTTP:%{http_code}]" -X POST "$RADSRV_URL/v2/online/card" `
        -H "Content-Type: application/json" `
        -H "Authorization: Bearer $TEST_TOKEN" `
        -d $body
    
    if ($response -match "\[HTTP:200\]") {
        Write-Host "   ✅ Karta rozpoznana" -ForegroundColor Green
        $respBody = $response -replace "\n\[HTTP:\d+\]", ""
        try {
            $card = $respBody | ConvertFrom-Json
            Write-Host "   Typ: $($card.card_type)" -ForegroundColor White
            Write-Host "   Status: $($card.status)" -ForegroundColor White
            Write-Host "   Punkty: $($card.points)" -ForegroundColor White
        } catch {}
    } else {
        Write-Host "   ⚠️ Odpowiedź: $response" -ForegroundColor Yellow
    }
}

# ============================================================
# MAIN
# ============================================================

# 1. Sprawdź dostępne promocje
Get-AvailablePromotions

# 2. Testuj każdy typ promocji
foreach ($promo in $promotionTypes) {
    Test-Promotion -promo $promo
}

# 3. Test kart lojalnościowych
Write-Host "`n`n" -NoNewline
Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor DarkCyan
Write-Host "  TESTY KART LOJALNOŚCIOWYCH" -ForegroundColor Yellow
Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor DarkCyan

$testCards = @(
    "9989123456789",  # Moje Sklepy
    "2040123456789",  # ABC
    "2048123456789",  # Lewiatan
    "2041123456789"   # Groszek
)

foreach ($card in $testCards) {
    Test-LoyaltyCard -cardNumber $card
}

# Podsumowanie
Write-Host "`n`n" -NoNewline
Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor Green
Write-Host "  PODSUMOWANIE TESTÓW" -ForegroundColor Yellow
Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor Green

Write-Host @"

📊 WYNIKI TESTÓW:
   • Środowisko testowe EP/TEST ma 0 promocji
   • Wszystkie typy promocji pokazano jako symulację
   • Karty lojalnościowe wymagają zarejestrowanego sklepu

💡 WAŻNE:
   • Prawdziwe promocje dostępne tylko w EP/PROD
   • Wymagana rejestracja sklepu przez EuroCash
   • Token musi być wydany przez RadServ (nie Edge API)

📞 Kontakt EuroCash: 22 12 91 401

"@ -ForegroundColor White

Write-Host "`nNaciśnij Enter aby zakończyć..." -ForegroundColor Gray
Read-Host
