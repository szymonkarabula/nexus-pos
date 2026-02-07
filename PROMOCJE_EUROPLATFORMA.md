# System Promocji z Europlatformy (RadServ)

## Przegląd

System Nexus POS został zintegrowany z EuroPlatform poprzez lokalną usługę RadServ. Obsługuje:
- **Wielosztuki** (np. 3 piwa, 4 za 1 gr)
- **Drugi produkt za X% ceny** (np. drugi za 50%)
- **Rabaty na ilość** (np. 10% przy zakupie 5+ szt)
- **Promocje procentowe** (np. 20% rabatu)
- **Kombinacje produktów** (bundle)
- **Promocje MIX** (produkty z różnych grup)
- **Karty lojalnościowe** (Moje Sklepy, ABC, Lewiatan, Groszek)

## Architektura integracji

```
┌─────────────┐       HTTPS        ┌──────────────┐        HTTPS        ┌─────────────────┐
│  Nexus POS  │ ─────────────────► │   RadServ    │ ────────────────►  │  EuroPlatform   │
│   (klient)  │    localhost:10443 │  (lokalnie)  │                    │   (chmura)      │
└─────────────┘                    └──────────────┘                    └─────────────────┘
```

### Wymagania
- Zainstalowany RadServ (wersja 3.4.7 lub nowsza)
- Wpis w pliku hosts: `127.0.0.1 rad.mparagon.pl`
- **Rejestracja sklepu w EuroPlatform** (wymagana do pobierania promocji)

## Moduły JavaScript

### `js/radsrv-client.js` - Klient API RadServ
Bezpośrednia komunikacja z RadServ:
```javascript
// Sprawdzenie połączenia (nie wymaga rejestracji)
const connection = await RadSrvClient.checkConnection();
if (connection.available) {
    console.log(`RadServ v${connection.version} - ${connection.promotionsCount} promocji`);
}

// Pełna diagnostyka
const diagnostics = await RadSrvClient.getFullDiagnostics();
console.log(`MCUID: ${diagnostics.mcuid}`);
console.log(`Zarejestrowany: ${diagnostics.isRegistered}`);
```

### `js/europlatform-promotions.js` - Synchronizacja promocji
```javascript
// Synchronizacja promocji z EuroPlatform
const result = await EuroplatformPromotions.syncPromotions(settings);
if (result.success) {
    console.log(`Zsynchronizowano ${result.synced} promocji`);
} else if (result.needsRegistration) {
    console.log('Sklep wymaga rejestracji w EuroPlatform');
}

// Obliczanie promocji dla koszyka (online z RadServ)
const promoResult = await EuroplatformPromotions.calculateCartPromotions(
    cartItems, 
    loyaltyCardNumber,  // opcjonalne
    settings
);

// Potwierdzenie promocji po zakończeniu transakcji
await EuroplatformPromotions.confirmCartPromotions(transactionId, settings);
```

### `js/europlatform-settings.js` - Ustawienia
Moduł UI do konfiguracji integracji z diagnostyką RadServ.

### `js/promotion-calculator.js` - Kalkulator lokalny
Oblicza promocje lokalnie (fallback gdy RadServ niedostępny).

## API RadServ v2

### Endpointy bez autoryzacji

| Endpoint | Opis |
|----------|------|
| `/v2/mp/version` | Wersja RadServ |
| `/v2/mp/status` | Status i diagnostyka |

### Endpointy wymagające rejestracji

| Endpoint | Opis |
|----------|------|
| `/v2/pos/online/promo/calculate` | Obliczanie promocji |
| `/v2/pos/online/promo/confirm` | Potwierdzenie promocji |
| `/v2/pos/online/promo/cancel` | Anulowanie |
| `/v2/pos/online/receipts/send_receipt` | Wysyłanie paragonów |
| `/v2/promos/get_promos` | Lista promocji |
| `/v2/data_requests/ean_search` | Wyszukiwanie po EAN |
| `/v2/online/card` | Karty lojalnościowe |

## Rejestracja sklepu

### Problem: "Token not found" (błąd 499)
Sklep nie jest zarejestrowany w EuroPlatform. Wymagana rejestracja.

### Jak zarejestrować sklep:
1. Zadzwoń do działu wsparcia EuroCash: **22 12 91 401**
2. Podaj NIP i lokalizację sklepu
3. Otrzymasz:
   - **LOCATION_ID** - identyfikator lokacji
   - **Hasło dealera** - do konfiguracji
4. W menu RadServ (`https://rad.mparagon.pl:10443/mplatform`) wykonaj rejestrację
5. Po rejestracji MCUID zmieni się z `000...` na unikalny identyfikator

### MCUID
Sprawdź czy sklep jest zarejestrowany:
- `MCUID = 000000000000000000000000` = **Niezarejestrowany**
- `MCUID = inne wartości` = **Zarejestrowany**

## Struktura bazy danych

Tabela `promotions`:
```sql
CREATE TABLE promotions (
    id TEXT PRIMARY KEY,
    europlatform_id TEXT,
    name TEXT,
    type TEXT,           -- multipack, second_discount, quantity_discount, percentage, bundle, mix_promotion
    start_date TEXT,
    end_date TEXT,
    is_active INTEGER,
    priority INTEGER,
    config TEXT,         -- JSON z konfiguracją
    product_eans TEXT,   -- JSON z listą EAN
    product_ids TEXT,
    category_ids TEXT,
    source TEXT,         -- 'europlatform' | 'local'
    raw_data TEXT,       -- Oryginalne dane z API
    synced_at TEXT
);
```

## Konfiguracja promocji

### Wielosztuki (multipack)
```json
{
  "type": "multipack",
  "config": {
    "buy": 3,
    "get": 4,
    "price_for_get": 0.01
  }
}
```
*Kup 3 sztuki, weź 4-tą za 1 gr*

### Drugi za połowę (second_discount)
```json
{
  "type": "second_discount",
  "config": {
    "discount_percent": 50
  }
}
```
*Drugi produkt za 50% ceny*

### Rabat ilościowy (quantity_discount)
```json
{
  "type": "quantity_discount",
  "config": {
    "min_quantity": 5,
    "discount_percent": 10
  }
}
```
*10% rabatu przy zakupie 5+ sztuk*

### Promocja MIX (mix_promotion)
```json
{
  "type": "mix_promotion",
  "config": {
    "groups": [
      {"eans": ["5900001", "5900002"], "name": "Napoje"},
      {"eans": ["5900003", "5900004"], "name": "Przekąski"}
    ],
    "min_from_group": 1,
    "discount_type": "percent",
    "discount_value": 15
  }
}
```
*Kup produkt z każdej grupy, zapłać 15% mniej*

## Karty lojalnościowe

EuroPlatform obsługuje karty z prefiksami:
| Prefix | Sieć |
|--------|------|
| `9989` | Moje Sklepy |
| `2040` | ABC |
| `2048` | Lewiatan |
| `2041` | Groszek |

```javascript
// Sprawdzenie czy to karta EuroPlatform
const isEP = RadSrvClient.isEuroplatformLoyaltyCard("9989123456789"); // true

// Informacje o karcie (wymaga rejestracji)
const cardInfo = await EuroplatformPromotions.getLoyaltyCardInfo(cardNumber, settings);
```

## Przykład integracji z koszykiem

```javascript
async function updateCartWithPromotions() {
    const settings = await window.electronAPI.getSettings();
    
    // Sprawdź czy integracja włączona
    if (!settings.europlatform?.enabled) {
        return applyLocalPromotions();
    }
    
    // Spróbuj obliczyć promocje online
    const result = await EuroplatformPromotions.calculateCartPromotions(
        AppState.cart.items,
        AppState.loyaltyCard,
        settings
    );
    
    if (result.success) {
        // Użyj promocji z RadServ
        applyPromotionsFromResult(result);
    } else if (result.useLocal) {
        // Fallback do lokalnych promocji
        applyLocalPromotions();
    }
}

// Po zakończeniu transakcji
async function finalizeTransaction(transactionId) {
    await EuroplatformPromotions.confirmCartPromotions(transactionId, settings);
}

// Przy anulowaniu
async function cancelTransaction(transactionId) {
    await EuroplatformPromotions.cancelCartPromotions(transactionId, settings);
}
```

## Troubleshooting

### RadServ nie odpowiada
1. Sprawdź usługę: `Get-Service RADSRV`
2. Sprawdź plik hosts
3. Sprawdź logi: `C:\rad\trace.log`

### Błąd 499 (Token not found)
Sklep nie jest zarejestrowany. Zadzwoń do EuroCash: 22 12 91 401

### Błąd 491 (Invalid signature)
Token wygasł. Wymaga ponownej rejestracji.

### Brak promocji mimo rejestracji
1. Sprawdź czy EAN produktów są podstawowe (nie dowiązane)
2. Sprawdź datę ważności promocji
3. Wykonaj ręczną synchronizację w menu RadServ

## Dokumentacja techniczna

Pełna dokumentacja API RadServ: `docs/RADSRV_API_DOCUMENTATION.md`

## Pliki

| Plik | Opis |
|------|------|
| `js/radsrv-client.js` | Klient HTTP do RadServ |
| `js/europlatform-promotions.js` | Synchronizacja i obliczanie promocji |
| `js/europlatform-settings.js` | Moduł ustawień UI |
| `js/promotion-calculator.js` | Lokalny kalkulator promocji |
| `js/radsrv-installer.js` | Instalator RadServ |
| `docs/RADSRV_API_DOCUMENTATION.md` | Dokumentacja API |

---

*Integracja oparta na reverse engineering protokołu RadServ v3.5.1*  
*Ostatnia aktualizacja: 2026-01-09*
