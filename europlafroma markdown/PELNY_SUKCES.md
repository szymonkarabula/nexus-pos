# 🎉 PEŁNY SUKCES - Wysyłanie paragonów do EuroPlatform

**Data:** 2026-01-23 20:25

## Działający przepływ:

### 1. Rejestracja bezpośrednio w chmurze
```
POST https://edge-api.europlatform.pl/v2/auth/registration
Content-Type: application/json

{
    "mp_vendor_code": "INSFT",
    "mpuid": "737883797084000364990002",
    "location_id": "36499",
    "source": "rad3",
    "pin": "399975"
}

→ 201 Created
→ Zwraca: token, crypto_key
```

### 2. Potwierdzenie rejestracji
```
PATCH https://edge-api.europlatform.pl/v2/auth/confirm
Authorization: Bearer TOKEN
Content-Type: application/text

Body: zaszyfrowany JSON (AES-256-CBC, Zero IV)

→ 200 OK
```

### 3. Wysyłanie diagnostyki
```
POST https://edge-api.europlatform.pl/v2/mp/diagnostics
Authorization: Bearer TOKEN
Content-Type: application/text

Body: zaszyfrowany JSON z mp_vendor_code: "INSFT"

→ 200 OK
```

### 4. Wysyłanie paragonów
```
POST https://edge-api.europlatform.pl/receipts/send_receipt
Authorization: Bearer TOKEN
Content-Type: application/text

Body: zaszyfrowany JSON z receiptDetails + receipt

→ 200 OK
```

## Kluczowe poprawki:

1. **Format MPUID:** 24 znaki, nie 25!
   - Prefix INSFT: `737883797084000` (15 znaków)
   - Location ID: `36499` (5 znaków)  
   - POS Number: `0002` (4 znaki)
   - **Razem: 24 znaki**

2. **Rejestracja bezpośrednia:** Nie przez RadServ, tylko bezpośrednio do Edge API.

3. **Potwierdzenie (PATCH /confirm):** Wymagane po rejestracji!

4. **Szyfrowanie:** AES-256-CBC, Zero IV, klucz z rejestracji.

## Dane stanowiska:
- **MPUID:** 737883797084000364990002
- **Vendor:** INSFT
- **Token:** eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...
- **Crypto Key:** 654D812E0414A7BCA112...

## Skrypt:
`scripts/full-register-confirm-send.js`
