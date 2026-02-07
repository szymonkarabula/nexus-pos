# 🔍 KOMPLETNA ANALIZA: PC POS ↔ RadServ ↔ EuroPlatform

**Data analizy:** 21 stycznia 2026  
**Cel:** Zrozumieć jak PC POS wysyła paragony do EuroPlatform i skąd bierze token  
**Motywacja:** Nexus POS otrzymuje błąd "499 token not found" przy wysyłaniu paragonów

---

## 📁 LOKALIZACJE KLUCZOWYCH PLIKÓW

### PC POS (Insoft)
| Plik | Ścieżka | Opis |
|------|---------|------|
| Konfiguracja | `C:\Program Files\Insoft\pcpos7\pcpos7.conf` | Główna konfiguracja PC POS |
| Token JWT | `C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat` | Token do komunikacji z RadServ |
| Klucz krypto | `C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat` | Klucz do szyfrowania requestów |
| Log RAD3 | `C:\Program Files\Insoft\pcpos7\Log\MPLRad3_0.log` | Logi integracji z RadServ |
| Log główny | `C:\Program Files\Insoft\pcpos7\Log\pos_log_0.log` | Główne logi PC POS |

### RadServ (Comp)
| Plik | Ścieżka | Opis |
|------|---------|------|
| Executable | `C:\Program Files (x86)\Comp\radsrv\radsrv32.exe` | Plik wykonywalny usługi |
| Katalog danych | `C:\rad\` | Główny katalog danych RadServ |
| Konfiguracja serwera | `C:\rad\config.json` | Adres i port nasłuchiwania |
| Konfiguracja Edge API | `C:\rad\config2.json` | Środowisko Edge API |
| Remote config | `C:\rad\remote_config.json` | **ZASZYFROWANY** - token Edge API |
| Dane rejestracji | `C:\rad\generic\registration_data.json` | **ZASZYFROWANY** - dane rejestracji |
| Trace log | `C:\rad\trace.log` | Szczegółowe logi komunikacji |
| Skrypty Lua | `C:\rad\scripts\*.lua` | **ZASZYFROWANE** - logika biznesowa |

---

## 🔧 KONFIGURACJA

### PC POS (`pcpos7.conf`)
```ini
Section: MplatformRAD3
    hostname: https://127.0.0.1:10444    # ⚠️ PORT NIEZGODNY!
    shopid: 36499
    connTimeout: 5
    readTimeout: 10
    EventLogSize: 64,2
    LogLevel: FINEST
EndSection: MplatformRAD3

Section: EuroPlatform
    hostname: https://127.0.0.1:10444    # ⚠️ PORT NIEZGODNY!
    shopid: 
    connTimeout: 5
    readTimeout: 10
EndSection: EuroPlatform
```

### RadServ (`config.json`)
```json
{
    "server": {
        "address": "0.0.0.0",
        "port": 10443                    // ← RadServ słucha na 10443!
    }
}
```

### RadServ (`config2.json`)
```json
{
    "edge_api": {
        "environment": "EP/PROD",
        "environment_selected": true,
        "environments": {
            "EP/PROD": {"host": "edge-api.europlatform.pl", "port": 443},
            "EP/TEST": {"host": "edge-api-test.europlatform.pl", "port": 443},
            "WL/PROD": {"host": "edge-api.hswl1.pl", "port": 443},
            "WL/TEST": {"host": "edge-api-t.especjal.pl", "port": 443}
        }
    },
    "server": {"address": "0.0.0.0", "port": 10443},
    "ui": {"show-window": false}
}
```

---

## ⚠️ ZNALEZIONY PROBLEM: NIEZGODNOŚĆ PORTÓW

| Komponent | Konfigurowany port | Faktyczny port |
|-----------|-------------------|----------------|
| PC POS → RadServ | **10444** | - |
| RadServ nasłuchuje | - | **10443** |

**Błąd w logach PC POS:**
```
Connect to 127.0.0.1:10444 [/127.0.0.1] failed: Connection refused: connect
```

---

## 🔐 KLUCZOWE ODKRYCIE: DWA RÓŻNE TOKENY!

### Token 1: Token PC POS (`rad3_token.dat`)

**Lokalizacja:** `C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat`

**Surowa zawartość:**
```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc
```

**Zdekodowany payload JWT:**
```json
{
    "exp": 2084530696,                    // Ważny do: ~2036 rok
    "iat": 1768997897,                    // Wygenerowany: 21.01.2026 13:18:17
    "iss": "comp-ci",                     // Issuer: Comp (producent RadServ)
    "mpuid": "737883797084000364990001"   // ID urządzenia
}
```

**Kluczowe wnioski:**
- **Issuer = "comp-ci"** - token NIE pochodzi od EuroPlatform!
- Token jest generowany przez RadServ (lub GUI konfiguratora)
- Używany TYLKO do lokalnej komunikacji PC POS → RadServ

### Token 2: Token RadServ (dla Edge API)

**Lokalizacja:** `C:\rad\remote_config.json` (ZASZYFROWANY)

- Przechowywany w zaszyfrowanym pliku
- Używany przez RadServ do komunikacji z Edge API
- Nieczytelny bez klucza deszyfrującego

### Klucz kryptograficzny (`rad3_cryptokey.dat`)

**Lokalizacja:** `C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat`

- **Rozmiar:** 216 bajtów
- **Przeznaczenie:** Szyfrowanie/podpisywanie requestów od PC POS do RadServ

---

## 📊 ARCHITEKTURA KOMUNIKACJI

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                              PC POS (Insoft)                                  │
│                                                                              │
│   ┌─────────────────────────┐    ┌─────────────────────────────────────┐    │
│   │  rad3_token.dat         │    │  rad3_cryptokey.dat                  │    │
│   │  JWT (iss=comp-ci)      │    │  (klucz do szyfrowania requestów)   │    │
│   │  196 bajtów             │    │  216 bajtów                         │    │
│   └─────────────────────────┘    └─────────────────────────────────────┘    │
│                                                                              │
│   Request wysyłany do RadServ:                                               │
│   - JSON z danymi (paragon, promocje, diagnostyka)                          │
│   - Zaszyfrowany/podpisany payload (używając cryptokey)                     │
│                                                                              │
│   Przykład z logów:                                                          │
│   POST /v2/devices/get_events                                                │
│   {"radId": "737883797084000364990001"}                                      │
│   j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj  ← szyfrowany│
└────────────────────────────────────────┬─────────────────────────────────────┘
                                         │ HTTPS (port 10443)
                                         ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                         RadServ (127.0.0.1:10443)                             │
│                                                                              │
│   ┌───────────────────────────┐    ┌─────────────────────────────────────┐  │
│   │  remote_config.json       │    │  registration_data.json              │  │
│   │  (ZASZYFROWANY)           │    │  (ZASZYFROWANY)                      │  │
│   │  - klucz weryfikacji      │    │  - mpuid                             │  │
│   │    tokena comp-ci         │    │  - location_id                       │  │
│   │  - token Edge API         │    │  - dane rejestracji                  │  │
│   └───────────────────────────┘    └─────────────────────────────────────┘  │
│                                                                              │
│   Proces przetwarzania requestu:                                             │
│   1. Odbiera request od PC POS                                               │
│   2. Weryfikuje token JWT (comp-ci) - używając wewnętrznego klucza          │
│   3. Deszyfruje payload                                                      │
│   4. Dodaje WŁASNY token Edge API do nagłówka Authorization                 │
│   5. Przekazuje request do EuroPlatform                                      │
│   6. Zwraca odpowiedź do PC POS                                              │
│                                                                              │
│   Zarejestrowane endpointy (z trace.log):                                    │
│   - /v2/auth/registration        - rejestracja urządzenia                   │
│   - /v2/auth/confirm             - potwierdzenie rejestracji                │
│   - /v2/auth/mcuidcheck          - sprawdzenie mcuid                        │
│   - /v2/auth/mcuidclear          - wyczyszczenie mcuid                      │
│   - /v2/pos/online/promo/calculate2  - kalkulacja promocji                  │
│   - /v2/pos/online/promo/confirm     - potwierdzenie promocji               │
│   - /v2/pos/online/receipts/send_receipt - wysyłka paragonu                 │
│   - /v2/devices/get_events       - pobieranie wydarzeń                      │
│   - /v2/mp/diagnostics           - diagnostyka                              │
│   - /menu/*                      - GUI konfiguratora                        │
└────────────────────────────────────────┬─────────────────────────────────────┘
                                         │ HTTPS (port 443)
                                         ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                    EuroPlatform Edge API (edge-api.europlatform.pl)           │
│                                                                              │
│   - Weryfikuje token RadServ (INNY klucz niż comp-ci!)                       │
│   - Przetwarza żądania (paragony, promocje, diagnostyka)                     │
│   - Zwraca odpowiedzi                                                        │
│                                                                              │
│   Błąd gdy token jest nieprawidłowy:                                         │
│   {"message":"Token has invalid signature"}                                  │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 📋 PROCES REJESTRACJI (z logów 21.01.2026)

### Chronologia wydarzeń

| Czas | Wydarzenie | Źródło |
|------|------------|--------|
| 09:02:44 | RadServ startuje - nie zarejestrowany | trace.log |
| 09:02:45 | Błąd: "Token has invalid signature" | trace.log |
| 13:18:16 | Utworzono katalog `RAD3` | System plików |
| 13:18:17 | POST /v2/auth/registration | trace.log |
| 13:18:17 | Odpowiedź 201 Created | trace.log |
| 13:18:23 | PATCH /v2/auth/confirm | trace.log |
| 13:18:23 | Odpowiedź 200 OK | trace.log |
| 13:18:23 | RadServ restartuje się | trace.log |
| 13:18:23 | Zapisano rad3_token.dat i rad3_cryptokey.dat | System plików |
| 13:18:28 | RadServ startuje ponownie - zarejestrowany | trace.log |
| 13:19:21 | PC POS uruchamia się | MPLRad3_0.log |

### Szczegóły rejestracji (z trace.log)

**Krok 1: Inicjacja rejestracji (13:18:17)**
```
[13:18:16.959] [http-server] Incoming connection from: 127.0.0.1
[13:18:17.211] [http-server] POST /v2/auth/registration HTTP/1.1
[13:18:17.211] [edge-api-reg] process registration request
[13:18:17.212] [edge-api-agent] register PosID { 
    mp_vendor_code: INSFT, 
    mpuid: 737883797084000364990001, 
    location_id: 36499, 
    source: rad3, 
    pin: null 
}
```

**Krok 2: Przekazanie do Edge API**
```
[13:18:17.212] [http-client] POST /v2/auth/registration HTTP/1.1
[13:18:17.389] [http-client] HTTP/1.1 201 Created (took 177ms)
[13:18:17.390] [edge-api-agent] registration response (201/Created)
[13:18:17.396] [edge-api-agent] Registration of mpuid 737883797084000364990001 has succeeded
```

**Krok 3: Potwierdzenie (13:18:23)**
```
[13:18:23.118] [http-server] PATCH /v2/auth/confirm HTTP/1.1
[13:18:23.119] [edge-api-agent] confirm PosID { 
    mp_vendor_code: INSFT, 
    mpuid: 737883797084000364990001, 
    location_id: 36499, 
    source: rad3, 
    pin: null 
}
[13:18:23.323] [http-client] HTTP/1.1 200 OK (took 202ms)
[13:18:23.325] registration data changed, RAD must be restarted
```

**Krok 4: Restart RadServ**
```
[13:18:23.326] post event: shutdown()({"force":true,"reason":"registration data changed"})
[13:18:23.340] shutting down the RAD
[13:18:23.340] Stopping IO service because of: registration data changed
```

### Kto wykonał rejestrację?

**NIE PC POS!** PC POS uruchomił się MINUTĘ PÓŹNIEJ (13:19:21).

Rejestracja została wykonana przez:
- **GUI RadServ** (przeglądarka na `https://127.0.0.1:10443/menu/register`)
- lub **konfigurator/instalator** PC POS

**Dowód:** 
- Katalog RAD3 utworzony: 13:18:16 (przed rejestracją)
- Pliki zapisane: 13:18:23 (po potwierdzeniu)
- Request przyszedł z 127.0.0.1 (lokalnie)

---

## 📊 DANE REJESTRACYJNE

### Struktura mpuid
```
737883797084000364990001
│          │    │
│          │    └── 0001 - numer stanowiska
│          └── 36499 - location_id (numer sklepu)
└── 7378837970840003 - prawdopodobnie numer drukarki fiskalnej
```

### Parametry rejestracji
```json
{
    "mp_vendor_code": "INSFT",           // Insoft - producent PC POS
    "mpuid": "737883797084000364990001", // Unikalny ID urządzenia
    "location_id": "36499",              // Numer sklepu
    "source": "rad3",                    // Źródło rejestracji
    "pin": null                          // PIN (opcjonalny)
}
```

---

## 🔗 ENDPOINTY API

### Endpointy RadServ (lokalne)

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/auth/registration` | POST | Inicjuje rejestrację urządzenia |
| `/v2/auth/confirm` | PATCH | Potwierdza rejestrację |
| `/v2/auth/mcuidcheck` | POST | Sprawdza mcuid |
| `/v2/auth/mcuidclear` | POST | Czyści mcuid |
| `/v2/pos/online/promo/calculate` | POST | Kalkulacja promocji (v1) |
| `/v2/pos/online/promo/calculate2` | POST | Kalkulacja promocji (v2) |
| `/v2/pos/online/promo/confirm` | POST | Potwierdzenie promocji |
| `/v2/pos/online/promo/cancel` | POST | Anulowanie promocji |
| `/v2/pos/online/receipts/send_receipt` | POST | Wysyłka paragonu |
| `/v2/devices/get_events` | POST | Pobieranie wydarzeń |
| `/v2/mp/diagnostics` | POST | Wysyłka diagnostyki |
| `/v2/mp/status` | POST | Status |
| `/menu` | GET | Główne menu GUI |
| `/menu/diagnostics` | GET | Diagnostyka GUI |
| `/menu/register` | GET | Rejestracja GUI |
| `/menu/service/*` | GET | Serwis GUI |

### Endpointy Edge API (zewnętrzne)

| Środowisko | Host |
|------------|------|
| EP/PROD | `edge-api.europlatform.pl:443` |
| EP/TEST | `edge-api-test.europlatform.pl:443` |
| WL/PROD | `edge-api.hswl1.pl:443` |
| WL/TEST | `edge-api-t.especjal.pl:443` |

---

## 📝 PRZYKŁADY Z LOGÓW

### Wysyłka diagnostyki (z MPLRad3_0.log)
```
POST /v2/mp/diagnostics
{
  "mp_ver": "7.9.66.158",
  "companies": [{
    "nip": "",
    "locations": [{
      "devices": [{
        "mcuid": "737883797084000364990001",
        "pos_ver": "7.9.66.158",
        "last_receipt_no": "29974"
      }],
      "id": "36499"
    }]
  }],
  "mp_firmware_ver": "7.9.66",
  "mpuid": "737883797084000364990001",
  "mp_firmware_sub_ver": "158",
  "time": "1769021198",
  "mp_vendor_code": "INSFT"
}

// Zaszyfrowany payload:
yMSfNJssKR0XtmAFJ9dbYWi7+h9Z6HOf8CEiAFTA6Ng...
```

### Kalkulacja promocji (z MPLRad3_0.log)
```
POST /v2/pos/online/promo/calculate2
{
  "terminalUniqueNumber": "737883797084000364990001",
  "radId": "737883797084000364990001",
  "receiptDetails": [{
    "isReturn": false,
    "totalPositions": "1",
    "quantity": "1.000",
    "timestampDate": "2026.01.21",
    "vat": "C",
    "timestampTime": "19:46:42",
    "prodCode": "1",
    "prodBarcode": "1",
    "price": "6.30",
    "prodName": "CHLEB OKRĄGŁY KROJONY 1KG",
    "currency": "PLN",
    "position": "1",
    "value": "6.30",
    "receiptNumber": "7",
    "group": "16"
  }],
  "receipt": [{
    "totalPositions": "1",
    "dailyReportNumber": "0",
    ...
  }]
}
```

### Błąd przed rejestracją (z trace.log)
```
[09:02:44.934] [W] RAD is not registered, functionality will be limited
[09:02:45.539] [E] body: {"message":"Token has invalid signature"}
```

---

## 💡 WNIOSKI DLA NEXUS POS

### Problem
Nexus POS otrzymuje błąd "499 token not found" prawdopodobnie dlatego, że:
1. Próbuje komunikować się bezpośrednio z Edge API (bez RadServ)
2. Lub używa tokena `rad3_token.dat` który jest ważny tylko dla RadServ

### Rozwiązania

#### Opcja 1: Komunikacja przez RadServ (ZALECANE)
```
Nexus POS → RadServ (127.0.0.1:10443) → Edge API
```

Kroki:
1. Naprawić port w konfiguracji (10443, nie 10444)
2. Wykonać rejestrację przez `/v2/auth/registration`
3. Potwierdzić przez `/v2/auth/confirm`
4. Używać otrzymanego tokena do komunikacji z RadServ

#### Opcja 2: Użyć istniejących plików PC POS
Jeśli Nexus może odczytać pliki PC POS:
1. Skopiować `rad3_token.dat` i `rad3_cryptokey.dat`
2. Używać ich do komunikacji z RadServ (nie Edge API!)
3. RadServ przekaże żądania z własnym tokenem

#### Opcja 3: Własna integracja z Edge API
Wymaga:
1. Kontaktu z EuroPlatform
2. Uzyskania własnego `mp_vendor_code`
3. Własnego procesu rejestracji
4. Własnego tokena Edge API

---

## 🔧 LISTA PLIKÓW ZASZYFROWANYCH

| Plik | Rozmiar | Opis |
|------|---------|------|
| `C:\rad\remote_config.json` | 6192 B | Token Edge API, klucze |
| `C:\rad\generic\registration_data.json` | ? | Dane rejestracji |
| `C:\rad\scripts\*.lua` | różne | Logika biznesowa (48 plików) |

---

## 📊 STATYSTYKI RADSRV

**Wersja:** 3.5.1  
**Wersja skryptów:** 3.0.1  
**System:** Windows 10 Enterprise 64-bit  
**OpenSSL:** 1.1.1q  
**Katalog danych:** C:/rad  

**Opcje buildu:**
- WATCHDOG_TIMEOUT: 30s
- ENCRYPT_DATA: enabled
- REMOVE_CORRUPTED_FILES: enabled
- SCRIPTS_DOWNLOAD: enabled
- DEFAULT_LOG_LEVEL: info

---

## 📁 STRUKTURA KATALOGÓW

```
C:\rad\
├── config.json              # Konfiguracja serwera
├── config2.json             # Konfiguracja Edge API
├── config2.json.bak         # Backup konfiguracji
├── encryption_version       # Wersja szyfrowania
├── remote_config.json       # ZASZYFROWANY - token, klucze
├── trace.log               # Szczegółowe logi
├── events\                 # Zdarzenia
├── extended_diagnostics    # Rozszerzona diagnostyka
├── firmware\               # Firmware
│   └── radsrv32.exe.enc   # Zaszyfrowany executable
├── generic\               # Dane ogólne
│   ├── registration_data.json  # ZASZYFROWANY
│   ├── promos_*           # Promocje
│   └── ...
├── logbook\               # Logi transakcji
│   ├── archive\          # Zarchiwizowane
│   ├── receipts\         # Paragony
│   ├── diagnostics\      # Diagnostyka
│   └── ...
└── scripts\              # ZASZYFROWANE skrypty Lua
    ├── send_receipt.lua
    ├── confirm_receipt.lua
    ├── calculate_promotions_pos.lua
    ├── menu.lua
    └── ... (48 plików)
```

```
C:\Program Files\Insoft\pcpos7\
├── pcpos7.conf           # Konfiguracja PC POS
├── pcpos7.jar            # Główna aplikacja (Java)
├── dbpos.jar             # Baza danych
├── RAD3\                 # Katalog tokena
│   ├── rad3_token.dat    # Token JWT (196 B)
│   └── rad3_cryptokey.dat # Klucz krypto (216 B)
├── Log\                  # Logi
│   ├── MPLRad3_0.log     # Logi RAD3
│   └── pos_log_0.log     # Główne logi
└── java\                 # JRE
    └── jre-x64\
```

---

*Dokument wygenerowany na podstawie analizy z dnia 21.01.2026*
*Autor: Analiza automatyczna*
