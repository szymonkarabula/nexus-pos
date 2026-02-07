# 🎉 SUKCES! Wysłanie paragonów do EuroPlatform

**Data:** 2026-01-23 20:21

## Co zadziałało:

### 1. Rejestracja BEZPOŚREDNIO w chmurze (Edge API)
- **NIE przez lokalny RadServ!**
- Endpoint: `POST https://edge-api.europlatform.pl/v2/auth/registration`
- Vendor Code: `INSFT`
- MPUID: `7378837970840003364990002`

### 2. Token otrzymany od Edge API
```json
{
  "token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ2ZW5kb3JfY29kZSI6IklOU0ZUIiwi...",
  "crypto_key": "3B59D6FF148F1B63CC4CF883BCAA52B5EF47067F056B3AC833B51A7991FCBD3C",
  "mpuid": "7378837970840003364990002",
  "vendor": "INSFT"
}
```

### 3. Wysyłka paragonów BEZPOŚREDNIO do chmury
- Endpoint: `POST https://edge-api.europlatform.pl/receipts/send_receipt`
- Szyfrowanie: AES-256-CBC, Zero IV
- Authorization: `Bearer TOKEN`
- Content-Type: `application/text` (zaszyfrowany JSON)

**WSZYSTKIE 5 PARAGONÓW → Status 200 (SUKCES)**

## Kluczowe wnioski:

1. **RadServ to proxy** - token od RadServ (`issuer: comp-ci`) jest do użytku lokalnego.
2. **Token chmurowy** - trzeba się zarejestrować BEZPOŚREDNIO w `edge-api.europlatform.pl`.
3. **Vendor INSFT** - rejestracja jako Insoft daje dostęp do tej samej puli co PC POS.
4. **MPUID prefix** - dla INSFT: `7378837970840003` + `LOCATION_ID` + `POS_NUM`.

## Skrypty które zadziałały:

1. `scripts/register-direct-insoft.js` - rejestracja w chmurze
2. `scripts/send-direct-cloud.js` - wysyłka paragonów

## Diagram przepływu:

```
Nexus POS
    │
    │ (Token z Edge API, szyfrowanie AES)
    ▼
edge-api.europlatform.pl
    │
    │ (Paragony widoczne w dashboardzie)
    ▼
panel.europlatform.pl
```

## Uwagi:
- Diagnostyka zwróciła 496 "Token has invalid state" - prawdopodobnie trzeba potwierdzić rejestrację (`PATCH /v2/auth/confirm`).
- Paragony poszły mimo to!
