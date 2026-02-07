# EuroPlatform Promotions Schema

## Odkryta dokumentacja API promocji

**Data:** 2026-01-09  
**Środowisko testowe:** edge-api-test.europlatform.pl  
**Środowisko produkcyjne:** edge-api.europlatform.pl

---

## Integracja z Nexus POS

### Pliki modułu
- `js/radsrv-client.js` - Klient API RadServ z obsługą rejestracji i środowisk
- `js/europlatform-settings.js` - UI ustawień z rejestracją sklepu
- `js/europlatform-promotions.js` - Synchronizacja i obliczanie promocji
- `css/europlatform.css` - Style dla panelu diagnostyki

### Funkcje RadSrvClient
```javascript
// Rejestracja sklepu
await RadSrvClient.registerStore(10002, 1, null);  // location, pos_num, pin

// Zmiana środowiska
await RadSrvClient.switchEnvironment('EP/TEST');

// Pobieranie promocji
await RadSrvClient.downloadPromotions();

// Sprawdzenie lokalizacji testowych
const testLocs = RadSrvClient.getTestLocations();
```

---

## 1. Rejestracja (działa!)

### Endpoint: `POST /v2/auth/registration`

**Request:**
```json
{
    "mp_vendor_code": "CCI",
    "mpuid": "676773000000001000200099",
    "location_id": 10002,
    "source": "rad3"
}
```

**Uwaga:** Location 10002 nie wymaga PIN! (Firam 28, Białystok)

**Response (sukces):**
```json
{
    "token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
    "crypto_key": "324D12761C0A88728DBBB005286166A6B60E31424DA5D25F9F9E393CD52E82C4",
    "location_data": {
        "fullName": "Firam 28",
        "shortName": "Firam 28",
        "address": {
            "street": "Fiołkowa",
            "building": "26",
            "city": "Białystok",
            "postalCode": "15-111"
        }
    }
}
```

### Dekodowany Token JWT
```json
{
    "vendor_code": "CCI",
    "iss": "comp-ci",
    "mpuid": "676773000000001000200099",
    "exp": 2083509815,
    "iat": 1767977015
}
```

---

## 2. Endpointy Promocji

### `/promos/get_promos` (v1)

**Schema (z OpenAPI):**
```json
{
    "radId": "string",           // Identyfikator RAD/MCUID
    "action": "string",          // Akcja (np. "get_promos")
    "serviceProvider": "string", // Provider usługi
    "requestName": "string",     // Nazwa żądania
    "promotionsIds": [number]    // Opcjonalna lista ID promocji
}
```

### `/v2/promos/get_promos`
Używa `application/text` jako Content-Type.

---

## 3. Struktura Promocji (z Nexus POS)

### Typy promocji
| Typ | Opis |
|-----|------|
| `multipack` | Wielosztuki (np. 3+1 gratis) |
| `second_discount` | Drugi produkt za X% |
| `quantity_discount` | Rabat od ilości |
| `percentage` | Rabat procentowy |
| `bundle` | Pakiet produktów |
| `mix_promotion` | Promocja MIX |

### Przykładowe konfiguracje

#### Multipack (3+1 za 1gr)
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

#### Second Discount (drugi za 50%)
```json
{
    "type": "second_discount",
    "config": {
        "discount_percent": 50
    }
}
```

#### Quantity Discount (10% przy 5+ szt)
```json
{
    "type": "quantity_discount",
    "config": {
        "min_quantity": 5,
        "discount_percent": 10
    }
}
```

#### MIX Promotion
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

---

## 4. Mapowanie typów EuroPlatform → Nexus

```javascript
const typeMapping = {
    'multipack': 'multipack',
    'MULTIPACK': 'multipack',
    'gratis': 'multipack',
    'GRATIS': 'multipack',
    'second_half': 'second_discount',
    'SECOND_HALF': 'second_discount',
    'percent': 'percentage',
    'PERCENT': 'percentage',
    'quantity': 'quantity_discount',
    'QUANTITY': 'quantity_discount',
    'bundle': 'bundle',
    'BUNDLE': 'bundle',
    'mix': 'mix_promotion',
    'MIX': 'mix_promotion'
};
```

---

## 5. Pola promocji z EuroPlatform

| Pole EuroPlatform | Pole Nexus | Opis |
|-------------------|------------|------|
| `id`, `promo_id` | `europlatform_id` | ID promocji |
| `name`, `title`, `description` | `name` | Nazwa |
| `type`, `promotion_type` | `type` | Typ promocji |
| `start_date`, `valid_from`, `date_from` | `start_date` | Data rozpoczęcia |
| `end_date`, `valid_to`, `date_to` | `end_date` | Data zakończenia |
| `is_active`, `status` | `is_active` | Czy aktywna |
| `priority`, `priority_order` | `priority` | Priorytet |
| `products`, `eans`, `product_eans` | `product_eans` | Lista EAN |
| `discount_percent`, `discount`, `discount_value` | config.discount_percent | Wartość rabatu |

---

## 6. Obliczanie promocji (RadServ)

### Request do `/v2/pos/online/promo/calculate`
```json
{
    "items": [
        {
            "ean": "5900000000001",
            "quantity": 3,
            "price": 5.99,
            "name": "Piwo"
        }
    ],
    "loyalty_card": "9989123456789"  // opcjonalne
}
```

### Oczekiwana odpowiedź
```json
{
    "promotions": [
        {
            "promotion_id": "12345",
            "name": "3+1 gratis",
            "discount": 5.99,
            "items_affected": [0]
        }
    ],
    "total_discount": 5.99,
    "transaction_id": "txn_abc123"
}
```

---

## 7. Karty lojalnościowe

| Prefix | Sieć |
|--------|------|
| `9989` | Moje Sklepy |
| `2040` | ABC |
| `2048` | Lewiatan |
| `2041` | Groszek |

---

## 8. Kody błędów

| Kod | Opis |
|-----|------|
| 485 | Nieprawidłowy PIN |
| 492 | Nieaktywna lokacja |
| 493 | Brak możliwości rejestracji |
| 494 | MPUID już zarejestrowany |
| 495 | MPUID zablokowany |
| 496 | Nieprawidłowy stan tokena |
| 497 | Token wygasł |
| 498 | Błąd walidacji tokena |
| 499 | Brak tokena |

---

## 9. Lokalne pliki RadServ

| Plik | Opis |
|------|------|
| `C:\rad\config2.json` | Konfiguracja środowiska |
| `C:\rad\generic\registration_data.json` | Dane rejestracji (zaszyfrowane) |
| `C:\rad\generic\promos_*` | Dane promocji (zaszyfrowane) |
| `C:\rad\trace.log` | Logi |

---

## 10. Zarejestrowane testowe lokacje

| Location ID | PIN | Status |
|-------------|-----|--------|
| 10000 | 654321 | Aktywna (zarejestrowana) |
| 10002 | bez PIN | Aktywna (testowa) |
| 10003-10100 | różne | Aktywne (nieznane PIN) |
| 20000+ | - | Nieaktywne |

---

## 11. Tokeny testowe

### MPUID: 676773000000001000200099
```
Token: eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ2ZW5kb3JfY29kZSI6IkNDSSIsImlzcyI6ImNvbXAtY2kiLCJtcHVpZCI6IjY3Njc3MzAwMDAwMDAwMTAwMDIwMDA5OSIsImV4cCI6MjA4MzUwOTgxNSwiaWF0IjoxNzY3OTc3MDE1fQ.3HjFR2ciRWYYGXHnREsyKU-BbkxiB_pUm-bGHU5MYRU

Crypto Key: 324D12761C0A88728DBBB005286166A6B60E31424DA5D25F9F9E393CD52E82C4
```

---

*Wygenerowano przez reverse engineering EuroPlatform API*
