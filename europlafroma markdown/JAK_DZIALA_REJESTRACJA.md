# 🔑 JAK DZIAŁA REJESTRACJA I TOKEN W EUROPLATFORM

## Podsumowanie

**🔴 WAŻNE ODKRYCIE: ISTNIEJĄ DWA RÓŻNE TOKENY!**

### Token 1: Token PC POS (`rad3_token.dat`)
- **Issuer:** `comp-ci` (Comp - producent RadServ)
- **Przeznaczenie:** Lokalna komunikacja PC POS → RadServ
- **Zapisywany przez:** GUI RadServ (konfigurator) podczas rejestracji
- **Lokalizacja:** `C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat`

### Token 2: Token RadServ (zaszyfrowany)
- **Przeznaczenie:** Komunikacja RadServ → Edge API EuroPlatform
- **Przechowywany w:** `C:\rad\remote_config.json` (ZASZYFROWANY)
- **Używany automatycznie przez RadServ**

### Dlaczego błąd "Token has invalid signature"?
RadServ weryfikuje token od PC POS używając WEWNĘTRZNEGO klucza (z remote_config.json).
Jeśli Nexus POS próbuje użyć tokena rad3_token.dat bezpośrednio z Edge API - dostanie błąd,
bo Edge API używa INNEGO klucza do weryfikacji!

---

## 📋 Proces rejestracji (z logów 21.01.2026)

### Stan początkowy (09:02)
```
[09:02:44] [W] RAD is not registered, functionality will be limited
[09:02:45] [E] registration data not found
[09:02:45] [E] body: {"message":"Token has invalid signature"}
```
**RadServ nie był zarejestrowany** - nie mógł komunikować się z EuroPlatform.

---

### Rejestracja (13:18:17)

#### Krok 1: Request rejestracji
```
PC POS → RadServ: POST /v2/auth/registration
```

RadServ przekazuje do EuroPlatform:
```
POST https://edge-api.europlatform.pl/v2/auth/registration

Body:
{
    "mp_vendor_code": "INSFT",
    "mpuid": "737883797084000364990001", 
    "location_id": "36499",
    "source": "rad3",
    "pin": null
}
```

#### Krok 2: Odpowiedź z tokenem
```
EuroPlatform → RadServ: 201 Created

(W odpowiedzi EuroPlatform zwraca TOKEN JWT!)
```

Log:
```
[13:18:17.390] registration response (201/Created)
[13:18:17.396] Registration of mpuid 737883797084000364990001 has succeeded
```

#### Krok 3: Potwierdzenie
```
PC POS → RadServ: PATCH /v2/auth/confirm

RadServ → EuroPlatform: PATCH /v2/auth/confirm
```

Log:
```
[13:18:23.323] registration confirmation response (200/OK)
[13:18:23.325] registration data changed, RAD must be restarted
```

#### Krok 4: Restart RadServ
```
[13:18:23.340] shutting down the RAD
[13:18:23.340] Stopping IO service because of: registration data changed
```

RadServ restartuje się i ładuje nowe dane rejestracji (w tym token) z `remote_config.json`.

---

## 🔐 Gdzie są tokeny?

### Token PC POS (dla lokalnej komunikacji):
```
C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat
```

**Zawartość tokena (zdekodowany JWT):**
```json
{
  "exp": 2084530696,        // Ważny do 2036 roku!
  "iat": 1768997897,        // Wygenerowany 21.01.2026 13:18:17
  "iss": "comp-ci",         // Issuer: Comp (producent RadServ)
  "mpuid": "737883797084000364990001"
}
```

**KTO go zapisał?**
- Katalog RAD3 utworzony: 13:18:16
- Pliki zapisane: 13:18:23
- PC POS uruchomiony: 13:19:21 (MINUTĘ PÓŹNIEJ!)
- **WNIOSEK:** Pliki zapisał KONFIGURATOR (GUI RadServ), nie PC POS!

### Token RadServ (dla komunikacji z EuroPlatform):
```
C:\rad\remote_config.json (ZASZYFROWANY!)
C:\rad\generic\registration_data.json (ZASZYFROWANY!)
```

Token jest przechowywany w zaszyfrowanych plikach i używany automatycznie przez RadServ do komunikacji z Edge API.

### Klucz kryptograficzny PC POS:
```
C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat (216 bajtów)
```
Używany do szyfrowania/podpisywania requestów od PC POS do RadServ.

---

## 📊 Diagram procesu

```
┌─────────────┐      ┌─────────────┐      ┌─────────────────────┐
│   PC POS    │      │   RadServ   │      │    EuroPlatform     │
│   (Insoft)  │      │  (lokalny)  │      │   (Edge API)        │
└──────┬──────┘      └──────┬──────┘      └──────────┬──────────┘
       │                    │                        │
       │ 1. POST /v2/auth/registration              │
       │ (mpuid, location_id, vendor_code)          │
       │───────────────────>│                        │
       │                    │                        │
       │                    │ 2. POST /v2/auth/registration
       │                    │ (te same dane)         │
       │                    │───────────────────────>│
       │                    │                        │
       │                    │     3. 201 Created     │
       │                    │     (+ TOKEN JWT!)     │
       │                    │<───────────────────────│
       │                    │                        │
       │  4. 201 Created    │                        │
       │<───────────────────│                        │
       │                    │                        │
       │ 5. PATCH /v2/auth/confirm                  │
       │───────────────────>│                        │
       │                    │                        │
       │                    │ 6. PATCH /v2/auth/confirm
       │                    │───────────────────────>│
       │                    │                        │
       │                    │     7. 200 OK          │
       │                    │<───────────────────────│
       │                    │                        │
       │  8. 200 OK         │                        │
       │<───────────────────│                        │
       │                    │                        │
       │                    │ 9. RESTART (ładuje token)
       │                    │        ↓               │
       │                    │ Teraz może komunikować │
       │                    │ się z EuroPlatform     │
       │                    │ używając tokena!       │
       │                    │                        │
```

---

## 🎯 Kluczowe wnioski

1. **Token generuje EuroPlatform** - nie PC POS, nie RadServ

2. **Token jest powiązany z mpuid** - każde urządzenie ma unikalny token

3. **mpuid składa się z:**
   - Numeru drukarki fiskalnej
   - Numeru sklepu (location_id)
   - Numeru stanowiska

4. **Rejestracja wymaga:**
   - `mp_vendor_code` - kod producenta POS (np. "INSFT" dla Insoft)
   - `mpuid` - unikalny identyfikator urządzenia
   - `location_id` - numer sklepu
   - `source` - źródło rejestracji (np. "rad3")

5. **Po rejestracji token jest zaszyfrowany** w `remote_config.json`

---

## 💡 Co to oznacza dla Nexus POS?

### 🔴 PROBLEM: Nexus POS nie może używać rad3_token.dat bezpośrednio!
Token w rad3_token.dat jest podpisany kluczem "comp-ci", który:
- RadServ zna (z remote_config.json)
- Edge API NIE ZNA (używa innego klucza)

### Opcja 1: Komunikować się przez RadServ (ZALECANE)
```
Nexus POS → RadServ (127.0.0.1:10443) → Edge API
```
- Nexus musi uzyskać własny token od RadServ (przez rejestrację)
- Lub używać istniejącego tokena PC POS (jeśli ma dostęp do plików)

**⚠️ UWAGA:** PC POS jest skonfigurowany na port 10444, RadServ słucha na 10443!

### Opcja 2: Zarejestrować własne urządzenie przez RadServ
Nexus musi wykonać proces rejestracji:
1. `POST /v2/auth/registration` do RadServ (nie bezpośrednio do Edge API!)
2. `PATCH /v2/auth/confirm` 
3. RadServ wygeneruje token dla Nexus i zwróci go w odpowiedzi
4. Zapisać token do pliku

### Opcja 3: Komunikować się bezpośrednio z Edge API
To wymaga:
- Kontaktu z EuroPlatform
- Uzyskania własnego mp_vendor_code
- Własnego procesu rejestracji bez RadServ

### Opcja 4: Użyć plików PC POS
Jeśli Nexus może:
1. Odczytać `rad3_token.dat` i `rad3_cryptokey.dat`
2. Używać ich do komunikacji z RadServ (nie Edge API!)
3. RadServ przekaże żądania do Edge API

**KLUCZOWE:** PC POS NIE komunikuje się bezpośrednio z Edge API. 
Wszystko idzie przez RadServ, który tłumaczy token lokalny na token Edge API.

---

## 📝 Dane rejestracji PC POS

```json
{
    "mp_vendor_code": "INSFT",
    "mpuid": "737883797084000364990001",
    "location_id": "36499",
    "source": "rad3"
}
```

---

## 🔗 Endpointy rejestracji

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/auth/registration` | POST | Inicjuje rejestrację |
| `/v2/auth/confirm` | PATCH | Potwierdza rejestrację |
| `/v2/auth/mcuidcheck` | POST | Sprawdza mcuid |
| `/v2/auth/mcuidclear` | POST | Czyści mcuid |

---

## 🔧 Architektura komunikacji

```
┌──────────────────────────────────────────────────────────────────────────┐
│                           PC POS (lub Nexus)                              │
│                                                                          │
│   ┌─────────────────────┐    ┌─────────────────────────────────────┐    │
│   │  rad3_token.dat     │    │  rad3_cryptokey.dat                  │    │
│   │  (JWT, iss=comp-ci) │    │  (klucz do szyfrowania requestów)   │    │
│   └─────────────────────┘    └─────────────────────────────────────┘    │
│                                                                          │
│   Request: JSON + zaszyfrowany payload (używając cryptokey)              │
└────────────────────────────────────────┬─────────────────────────────────┘
                                         │
                                         ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                          RadServ (127.0.0.1:10443)                        │
│                                                                          │
│   ┌─────────────────────────┐    ┌─────────────────────────────────┐    │
│   │  remote_config.json     │    │  registration_data.json          │    │
│   │  (ZASZYFROWANY)         │    │  (ZASZYFROWANY)                  │    │
│   │  - klucz comp-ci        │    │  - dane rejestracji              │    │
│   │  - token Edge API       │    │  - mpuid                         │    │
│   └─────────────────────────┘    └─────────────────────────────────┘    │
│                                                                          │
│   1. Weryfikuje token POS (używając klucza comp-ci)                      │
│   2. Deszyfruje request                                                  │
│   3. Dodaje własny token Edge API do nagłówka Authorization              │
│   4. Przekazuje do EuroPlatform                                          │
└────────────────────────────────────────┬─────────────────────────────────┘
                                         │
                                         ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                  EuroPlatform Edge API (edge-api.europlatform.pl)         │
│                                                                          │
│   Weryfikuje token RadServ (inny klucz niż comp-ci!)                     │
│   Przetwarza żądanie                                                     │
│   Zwraca odpowiedź                                                       │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## ⚠️ Problemy znalezione podczas analizy

1. **Port niezgodny:** PC POS → 10444, RadServ → 10443
2. **Błąd "Token has invalid signature"** - przed rejestracją RadServ nie miał tokena
3. **Skrypty Lua są zaszyfrowane** - nie można przeanalizować dokładnej logiki

---

*Dokument wygenerowany na podstawie analizy logów RadServ z dnia 21.01.2026*
*Zaktualizowany o nowe odkrycia dotyczące dwóch różnych tokenów*
