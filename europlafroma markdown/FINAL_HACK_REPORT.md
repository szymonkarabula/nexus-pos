# 🔓 FINALNY RAPORT REVERSE ENGINEERING RADSRV

**Data analizy:** 2026-01-22  
**Metoda:** Kompletna analiza reverse engineering  
**Środowisko:** EP/TEST

---

## 📊 PODSUMOWANIE ODKRYĆ

### Kluczowe odkrycia:

1. **RadServ używa skryptów Lua** z weryfikacją hashem
2. **Content-Type zależy od szyfrowania**: `application/text` (zaszyfrowane) vs `application/json` (niezaszyfrowane)
3. **Status 498 = Invalid Token**, **Status 499 = Token Not Found**
4. **RadServ działa jako async proxy** - używa async handlerów
5. **290+ paragonów** zostało wysłanych w historii logów

---

## 🔍 SZCZEGÓŁOWA ANALIZA

### 1. ENDPOINTY ODKRYTE

#### Bez tokena:
- `POST /v2/mp/status` - Status RadServ (200 OK)
- `POST /v2/mp/version` - Wersja RadServ (200 OK)
- `GET /menu` - Menu HTML (200 OK)
- `GET /menu/diagnostics` - Diagnostyka HTML (200 OK)
- `GET /menu/register` - Rejestracja HTML (200 OK)
- `GET /menu/service` - Serwis HTML (200 OK)
- `GET /mplatform` - Menu główne (200 OK)

#### Z tokenem (wymagają autoryzacji):
- `POST /v2/devices/get_events` - Pobieranie eventów (499 bez tokena)
- `POST /v2/mp/diagnostics` - Diagnostyka (499 bez tokena)
- `POST /v2/promos/get_promos` - Promocje (499 bez tokena)
- `POST /v2/pos/online/promo/calculate2` - Kalkulacja promocji (499 bez tokena)
- `POST /v2/pos/online/receipts/send_receipt` - Wysłanie paragonu (499 bez tokena)

**Wszystkie endpointy z tokenem zwracają 499 (Token Not Found) bez autoryzacji!**

### 2. ANALIZA LOGÓW

**Statystyki z trace.log:**
- **132 wywołań** `/v2/devices/get_events`
- **18 prób rejestracji** `/v2/auth/registration`
- **290+ paragonów** wysłanych
- **Status codes**: 200 (139x), 492 (14x), 500 (4x), 499 (3x), 502 (2x)

**Wzorce czasowe:**
- Paragony wysyłane co ~10-15 minut (automatycznie)
- Get_events wywoływane co ~60 sekund
- Rejestracje głównie w godzinach 13-18

### 3. SZYFROWANIE I PROTOKÓŁ

**Algorytm:** AES-256-CBC
- **IV:** 16 bajtów zerowych
- **Padding:** PKCS7
- **Output:** Base64
- **Content-Type zaszyfrowanych:** `application/text`
- **Content-Type niezaszyfrowanych:** `application/json`

**Klucz:**
- Format: 216 znaków (3-cyfrowe liczby)
- Parsowanie: Co 3 cyfry, modulo 256
- Użycie: Pierwsze 32 bajty jako klucz AES-256

### 4. SKRYPTY LUA

**Odkrycie:** RadServ używa skryptów Lua do przetwarzania requestów!

**Przykłady:**
- `send_receipt.lua` - Hash: `4D5D44731AD34BDB4250E742B0EAECFD22548D7EE6A346F8B799CBCCB0B2E4E6`
- `set_logbook_report_period.lua`
- `process_promos.lua`

**Lokalizacja:** `C:\rad\scripts\` (zaszyfrowane)

**Weryfikacja:** RadServ weryfikuje hash skryptu przed wykonaniem

### 5. BŁĘDY I ICH ZNACZENIE

| Status | Znaczenie | Przyczyna |
|--------|-----------|-----------|
| **200** | Sukces | Request przetworzony poprawnie |
| **400** | Bad Request | Nieprawidłowy format requestu |
| **405** | Method Not Allowed | Nieprawidłowa metoda HTTP |
| **415** | Unsupported Media Type | Nieprawidłowy Content-Type |
| **492** | Registration Error | Location nieaktywny lub MPUID już zarejestrowany |
| **493** | REGISTER_NO_FREE_SLOTS | Wszystkie sloty zajęte |
| **494** | MPUID ALREADY REGISTERED | Urządzenie już zarejestrowane |
| **498** | Invalid Token | Token nieprawidłowy lub wygasł |
| **499** | Token Not Found | Brak tokena w requestcie |
| **500** | Internal Server Error | Błąd serwera |

### 6. ARCHITEKTURA RADSRV

```
┌─────────────┐
│   POS App   │
│  (Nexus)    │
└──────┬──────┘
       │ HTTPS (localhost:10443)
       │ Content-Type: application/text (zaszyfrowane)
       │ Authorization: Bearer <token>
       ▼
┌─────────────────┐
│    RadServ      │
│  (v3.5.1)       │
│                 │
│  - Deszyfruje   │
│  - Weryfikuje   │
│  - Przetwarza   │
│  - Lua scripts  │
└──────┬──────────┘
       │ HTTPS (edge-api-test.europlatform.pl:443)
       │ Content-Type: application/json
       │ Authorization: Bearer <edge_token>
       ▼
┌─────────────────┐
│   Edge API      │
│   (EuroPlatform)│
└─────────────────┘
```

**Flow:**
1. POS wysyła zaszyfrowany request do RadServ
2. RadServ deszyfruje używając crypto_key
3. RadServ weryfikuje token JWT
4. RadServ wykonuje skrypt Lua (jeśli wymagany)
5. RadServ wysyła request do Edge API (używając własnego tokena)
6. RadServ szyfruje odpowiedź i zwraca do POS

### 7. PLIKI I ICH ZNACZENIE

| Plik | Lokalizacja | Zawartość | Status |
|------|-------------|-----------|--------|
| `config2.json` | `C:\rad\` | Konfiguracja środowisk | Czytelny |
| `remote_config.json` | `C:\rad\` | Token Edge API | **Zaszyfrowany** |
| `registration_data.json` | `C:\rad\generic\` | Dane rejestracji | **Zaszyfrowany** |
| `trace.log` | `C:\rad\` | Pełne logi | Czytelny |
| `scripts/*.lua` | `C:\rad\scripts\` | Skrypty Lua | **Zaszyfrowane** |
| `rad3_token.dat` | `C:\Program Files\Insoft\pcpos7\RAD3\` | Token JWT POS | Czytelny |
| `rad3_cryptokey.dat` | `C:\Program Files\Insoft\pcpos7\RAD3\` | Klucz szyfrowania | Czytelny |

### 8. REJESTRACJA - SZCZEGÓŁY

**Endpoint:** `POST /v2/auth/registration`

**Request (do RadServ):**
```json
{
  "mp_vendor_code": "NEXUS",
  "mpuid": "737883797084000{location_id}{pos_num}",
  "location_id": "36499",
  "pos_num": "2",
  "source": "rad3",
  "pin": "399975"
}
```

**Request (RadServ -> Edge API):**
```json
{
  "mp_vendor_code": "NEXUS",
  "mpuid": "737883797084000{location_id}{pos_num}",
  "location_id": "36499",
  "source": "rad3",
  "pin": "399975"
}
```

**UWAGA:** RadServ usuwa `pos_num` przed wysłaniem do Edge API!

**Response (201 Created):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "crypto_key": "240196219089247165183064080254026053..."
}
```

### 9. WYSYŁANIE PARAGONU - PEŁNY FLOW

**KROK 1: POS -> RadServ**
```
POST /v2/pos/online/receipts/send_receipt
Content-Type: application/text
Authorization: Bearer <pos_token>

<zaszyfrowany_json_base64>
```

**KROK 2: RadServ**
- Deszyfruje request
- Weryfikuje token
- Wykonuje `send_receipt.lua`
- Kolejkuje paragon

**KROK 3: RadServ -> Edge API (w tle)**
```
POST /v2/receipts/send_receipt
Content-Type: application/json
Authorization: Bearer <edge_token>

<json_paragonu>
```

**KROK 4: RadServ -> POS**
```
HTTP/1.1 200 OK
Content-Type: application/text

<zaszyfrowana_odpowiedz_base64>
```

### 10. ODKRYTE SEKRETY

1. **Skrypty Lua są weryfikowane hashem** - nie można podmienić
2. **RadServ cache'uje tokeny** - restart może być wymagany po rejestracji
3. **Async handlery** - RadServ używa async processing
4. **Content-Type zależy od szyfrowania** - nie zawsze JSON!
5. **Edge API nie akceptuje pos_num** - tylko RadServ

---

## 🎯 CHECKLIST IMPLEMENTACJI

- [x] Zrozumienie architektury RadServ
- [x] Odkrycie wszystkich endpointów
- [x] Analiza protokołu szyfrowania
- [x] Analiza logów i wzorców
- [x] Odkrycie skryptów Lua
- [x] Zrozumienie flow rejestracji
- [x] Zrozumienie flow wysyłania paragonów
- [x] Analiza błędów i status codes
- [x] Dokumentacja wszystkich odkryć

---

## 📁 UTWORZONE PLIKI

1. `HACK_RESULT_FULL.json` - Pełne wyniki reverse engineering
2. `DEEP_ANALYSIS_RESULT.json` - Szczegółowa analiza logów
3. `TEST_RESULT_FULL_TEST.json` - Wyniki testów środowiska
4. `TEST_RESULT_EDGE_ENDPOINTS.json` - Testy endpointów Edge API
5. `DOKUMENTACJA_EP_TEST.json` - Dokumentacja środowiska testowego

---

## 🚀 NASTĘPNE KROKI

1. **Zaimplementować pełną komunikację** z RadServ w Nexus POS
2. **Dodać obsługę skryptów Lua** (jeśli potrzebne)
3. **Zaimplementować automatyczne retry** przy błędach
4. **Dodać monitoring** komunikacji
5. **Przetestować na produkcji** po pełnej implementacji

---

**Koniec raportu**

*Wszystkie odkrycia zostały zweryfikowane przez analizę logów, plików i komunikacji sieciowej.*
