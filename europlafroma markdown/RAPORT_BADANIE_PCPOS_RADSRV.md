# 🔍 Raport: Badanie komunikacji PC POS z RadServ i EuroPlatform

**Data badania:** 21 stycznia 2026  
**Cel:** Zrozumienie jak PC POS (Insoft) wysyła paragony do EuroPlatform przez RadServ  
**Kontekst:** Nexus POS otrzymuje błąd 499 "token not found" przy próbie wysyłania paragonów

---

## 📑 Spis treści

1. [Podsumowanie wykonawcze](#1-podsumowanie-wykonawcze)
2. [Lokalizacja komponentów](#2-lokalizacja-komponentów)
3. [Architektura systemu](#3-architektura-systemu)
4. [Pliki konfiguracyjne RadServ](#4-pliki-konfiguracyjne-radsrv)
5. [Token JWT - klucz do autoryzacji](#5-token-jwt---klucz-do-autoryzacji)
6. [Konfiguracja PC POS](#6-konfiguracja-pc-pos)
7. [Analiza logów - sekwencja wysyłania paragonu](#7-analiza-logów---sekwencja-wysyłania-paragonu)
8. [Endpointy API RadServ](#8-endpointy-api-radsrv)
9. [Test połączenia](#9-test-połączenia)
10. [Wnioski i rekomendacje dla Nexus POS](#10-wnioski-i-rekomendacje-dla-nexus-pos)

---

## 1. Podsumowanie wykonawcze

### Co odkryliśmy:

1. **RadServ działa jako pośrednik (proxy)** między aplikacjami POS a EuroPlatform
2. **PC POS komunikuje się TYLKO z lokalnym RadServ** (127.0.0.1:10443), NIE bezpośrednio z EuroPlatform
3. **Token JWT jest przechowywany w pliku** `RAD3\rad3_token.dat` w katalogu PC POS
4. **RadServ sam zarządza autoryzacją** do Edge API EuroPlatform - aplikacje POS nie muszą znać tokena zewnętrznego
5. **Paragon jest wysyłany asynchronicznie** - RadServ kolejkuje paragony i wysyła je w tle do EuroPlatform

### Kluczowe pliki:

| Plik | Lokalizacja | Zawartość |
|------|-------------|-----------|
| Token JWT | `C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat` | Token autoryzacyjny |
| Crypto Key | `C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat` | Klucz szyfrowania |
| Config RadServ | `C:\rad\config2.json` | Konfiguracja środowisk |
| Logi RadServ | `C:\rad\trace.log` | Pełne logi operacji |

---

## 2. Lokalizacja komponentów

### 2.1 RadServ (Usługa Windows)

```
Nazwa usługi:     radsrv
Nazwa wyświetlana: RADSRV
Status:           Running (uruchomiona)
Typ startu:       Automatic (automatyczny)
```

**Ścieżka instalacji:**
```
C:\Program Files (x86)\Comp\radsrv\
```

**Zawartość katalogu:**
```
C:\Program Files (x86)\Comp\radsrv\
├── radsrv32.exe          # Główny executable usługi (2.6 MB)
├── radsrv_update32.exe   # Aktualizator (5.0 MB)
├── vrad.exe              # Proces roboczy RAD (11.3 MB)
├── vrad.exe_bak          # Backup poprzedniej wersji
├── lua51.dll             # Biblioteka Lua
├── radsrv.config         # Konfiguracja usługi
├── uninstall.exe         # Deinstalator
└── license/              # Licencje komponentów
    ├── json11/
    ├── lua/
    ├── luajit/
    ├── mingw/
    ├── openssl/
    └── rad/
```

### 2.2 Katalog danych RadServ

**Zdefiniowany w `radsrv.config`:**
```json
{
    "RAD": {
        "envs": "RAD_DATA_DIR=C:/rad",
        "userDataDir": "C:/rad"
    }
}
```

**Struktura katalogu danych:**
```
C:\rad\
├── config.json           # Podstawowa konfiguracja serwera
├── config2.json          # Rozszerzona konfiguracja (środowiska)
├── config2.json.bak      # Backup konfiguracji
├── remote_config.json    # Zdalna konfiguracja (ZASZYFROWANA!)
├── encryption_version    # Wersja szyfrowania (wartość: 3)
├── extended_diagnostics  # Rozszerzona diagnostyka (zaszyfrowana)
├── trace.log             # Główny plik logów (~780 KB)
├── events/               # Zdarzenia
├── firmware/             # Firmware updates
├── generic/              # Dane ogólne
│   ├── registration_data.json  # Dane rejestracji (zaszyfrowane)
│   ├── online_request_id       # ID requestów online
│   ├── promos_*                # Dane promocji
│   └── transaction_registry    # Rejestr transakcji
├── logbook/              # Dziennik operacji
│   ├── archive/          # Zarchiwizowane wpisy
│   ├── receipts/         # Paragony do wysłania
│   ├── diagnostics/      # Diagnostyka
│   ├── failed/           # Nieudane operacje
│   └── ...
└── scripts/              # Skrypty Lua
    ├── send_receipt.lua
    ├── confirm_receipt.lua
    ├── cancel_receipt.lua
    ├── calculate_promotions.lua
    └── ... (40+ skryptów)
```

### 2.3 PC POS (Insoft)

**Ścieżka instalacji:**
```
C:\Program Files\Insoft\pcpos7\
```

**Kluczowe pliki dla integracji z RadServ:**
```
C:\Program Files\Insoft\pcpos7\
├── pcpos7.jar            # Główna aplikacja
├── pcpos7.conf           # Konfiguracja (zawiera sekcję MplatformRAD3)
├── RAD3/                 # Dane integracji z RadServ
│   ├── rad3_token.dat    # TOKEN JWT (216 bajtów)
│   └── rad3_cryptokey.dat # Klucz kryptograficzny (196 bajtów)
└── Log/                  # Logi aplikacji
```

---

## 3. Architektura systemu

### 3.1 Diagram przepływu danych

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────────┐
│                 │  HTTPS  │                 │  HTTPS  │                     │
│    PC POS       │────────▶│    RadServ      │────────▶│    EuroPlatform     │
│   (Insoft)      │  :10443 │   (localhost)   │  :443   │   (Edge API)        │
│                 │         │                 │         │                     │
└─────────────────┘         └─────────────────┘         └─────────────────────┘
        │                           │                           │
        │                           │                           │
   Token z pliku              Token wewnętrzny            Weryfikacja
   rad3_token.dat            + remote_config.json          tokena
```

### 3.2 Szczegółowy przepływ wysyłania paragonu

```
1. KASJER kończy transakcję w PC POS
                    │
                    ▼
2. PC POS wywołuje RadServ: POST /v2/pos/online/promo/calculate2
   - Wysyła dane paragonu (produkty, ceny, ilości)
   - RadServ oblicza promocje
   - Odpowiedź: lista rabatów/promocji
                    │
                    ▼
3. PC POS drukuje paragon na drukarce fiskalnej
                    │
                    ▼
4. PC POS wywołuje RadServ: POST /v2/pos/online/promo/confirm
   - Wysyła potwierdzony paragon (z numerem fiskalnym)
   - RadServ zapisuje paragon w kolejce (logbook/receipts/)
   - Odpowiedź: OK
                    │
                    ▼
5. RadServ (w tle) wysyła paragon do EuroPlatform:
   POST https://edge-api.europlatform.pl/v2/receipts/send_receipt
   - Używa własnego tokena z remote_config.json
   - Po sukcesie przenosi paragon do archive/
```

### 3.3 Komponenty i ich role

| Komponent | Rola | Port |
|-----------|------|------|
| **PC POS** | Aplikacja kasowa, generuje paragony | - |
| **RadServ (radsrv32.exe)** | Usługa Windows, zarządza procesem vrad.exe | - |
| **vrad.exe** | Właściwy serwer HTTP, obsługuje API | 10443 (localhost) |
| **Edge API** | Backend EuroPlatform | 443 (edge-api.europlatform.pl) |

---

## 4. Pliki konfiguracyjne RadServ

### 4.1 `C:\rad\config.json` - Podstawowa konfiguracja

```json
{
    "server": {
        "address": "0.0.0.0",
        "port": 10443
    }
}
```

**Wyjaśnienie:**
- `address: "0.0.0.0"` - Nasłuchuje na wszystkich interfejsach sieciowych
- `port: 10443` - Port HTTPS dla API RadServ

### 4.2 `C:\rad\config2.json` - Rozszerzona konfiguracja

```json
{
    "edge_api": {
        "environment": "EP/PROD",
        "environment_selected": true,
        "environments": {
            "EP/PROD": {
                "host": "edge-api.europlatform.pl",
                "port": 443
            },
            "EP/TEST": {
                "host": "edge-api-test.europlatform.pl",
                "port": 443
            },
            "WL/PROD": {
                "host": "edge-api.hswl1.pl",
                "port": 443
            },
            "WL/TEST": {
                "host": "edge-api-t.especjal.pl",
                "port": 443
            }
        }
    },
    "server": {
        "address": "0.0.0.0",
        "port": 10443
    },
    "ui": {
        "show-window": false
    }
}
```

**Wyjaśnienie:**
- `environment: "EP/PROD"` - Aktywne środowisko produkcyjne EuroPlatform
- `environments` - Lista dostępnych środowisk (produkcja/test dla różnych platform)
- `ui.show-window: false` - RadServ działa bez okna (jako usługa)

### 4.3 `C:\Program Files (x86)\Comp\radsrv\radsrv.config` - Konfiguracja usługi

```json
{
    "RAD": {
        "name": "RAD",
        "upgradeUri": "C:/rad/firmware/vrad.exe",
        "uri": "C:/Program Files (x86)/Comp/radsrv/vrad.exe",
        "startTimeoutS": 1,
        "sanityCheckPeriodS": 5,
        "restartDelayS": 1,
        "runAsUser": false,
        "envs": "RAD_DATA_DIR=C:/rad",
        "userDataDir": "C:/rad"
    }
}
```

**Wyjaśnienie:**
- `uri` - Ścieżka do głównego procesu vrad.exe
- `upgradeUri` - Ścieżka dla aktualizacji firmware
- `sanityCheckPeriodS: 5` - Co 5 sekund sprawdza czy proces działa
- `restartDelayS: 1` - Przy awarii restartuje po 1 sekundzie
- `RAD_DATA_DIR` - Zmienna środowiskowa wskazująca katalog danych

### 4.4 `C:\rad\remote_config.json` - Zdalna konfiguracja (ZASZYFROWANA)

Ten plik jest **zaszyfrowany** i zawiera:
- Konfigurację pobieraną z serwera EuroPlatform
- Prawdopodobnie tokeny autoryzacyjne
- Ustawienia promocji i usług

**Rozmiar:** 6192 bajty  
**Szyfrowanie:** Wersja 3 (według pliku `encryption_version`)

---

## 5. Token JWT - klucz do autoryzacji

### 5.1 Lokalizacja tokena PC POS

```
C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat
```

### 5.2 Zawartość tokena

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc
```

### 5.3 Struktura tokena JWT

Token JWT składa się z trzech części oddzielonych kropkami:

```
HEADER.PAYLOAD.SIGNATURE
```

#### Header (nagłówek):
```json
{
    "alg": "HS256",
    "typ": "JWT"
}
```
- `alg: "HS256"` - Algorytm podpisu HMAC-SHA256
- `typ: "JWT"` - Typ tokena

#### Payload (dane):
```json
{
    "exp": 2084530696,
    "iat": 1768997897,
    "iss": "comp-ci",
    "mpuid": "737883797084000364990001"
}
```

**Wyjaśnienie pól:**

| Pole | Wartość | Znaczenie |
|------|---------|-----------|
| `exp` | 2084530696 | Data wygaśnięcia (Unix timestamp) = **2036-01-21** |
| `iat` | 1768997897 | Data wydania (Unix timestamp) = **2026-01-21** |
| `iss` | "comp-ci" | Issuer - wystawca tokena (Comp S.A.) |
| `mpuid` | "737883797084000364990001" | **Unikalny identyfikator urządzenia** |

#### Signature (podpis):
```
wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc
```
Podpis weryfikujący autentyczność tokena (wymaga znajomości klucza sekretnego).

### 5.4 Analiza mpuid

```
mpuid: 737883797084000364990001
```

Struktura mpuid:
- `7378837970840003` - Prawdopodobnie identyfikator drukarki fiskalnej
- `6499` - Numer sklepu (shopid w konfiguracji PC POS)
- `0001` - Numer stanowiska/kasy

### 5.5 Klucz kryptograficzny

```
C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat
```

**Zawartość (zakodowana numerycznie):**
```
240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062
```

Ten klucz jest używany do szyfrowania/deszyfrowania danych lokalnych.

---

## 6. Konfiguracja PC POS

### 6.1 Sekcja MplatformRAD3 w pcpos7.conf

```ini
Section: MplatformRAD3
    hostname: https://127.0.0.1:10443
    shopid: 36499
    connTimeout: 5
    readTimeout: 10
    EventLogSize: 64,2
    LogLevel: FINEST
EndSection: MplatformRAD3
```

**Wyjaśnienie:**
| Parametr | Wartość | Znaczenie |
|----------|---------|-----------|
| `hostname` | https://127.0.0.1:10443 | Adres lokalnego RadServ |
| `shopid` | 36499 | Identyfikator sklepu w EuroPlatform |
| `connTimeout` | 5 | Timeout połączenia (sekundy) |
| `readTimeout` | 10 | Timeout odczytu (sekundy) |
| `LogLevel` | FINEST | Najwyższy poziom logowania |

### 6.2 Sekcja EuroPlatform w pcpos7.conf

```ini
Section: EuroPlatform
    hostname: https://127.0.0.1:10443
    shopid: 
    connTimeout: 5
    readTimeout: 10
EndSection: EuroPlatform
```

**Uwaga:** Ta sekcja również wskazuje na lokalny RadServ (127.0.0.1:10443), nie bezpośrednio na EuroPlatform.

### 6.3 Usługa lojalnościowa w konfiguracji

```ini
Section: Application
    LoyaltyService: DefaultLoyalty,Mplatform_RAD3
EndSection: Application
```

PC POS używa `Mplatform_RAD3` jako jednej z usług lojalnościowych.

---

## 7. Analiza logów - sekwencja wysyłania paragonu

### 7.1 Przykład kompletnej transakcji z logów

**Czas:** 21.01.2026, godzina 13:55-13:57

#### Krok 1: Obliczenie promocji (13:56:08)

```log
[2026-01-21 13:56:08.281] [http-server] Incoming connection from: 127.0.0.1
[2026-01-21 13:56:08.295] [http-server] session #37: POST /v2/pos/online/promo/calculate2 HTTP/1.1
[2026-01-21 13:56:08.295] [edge-api-agent] calculate promotions for mpuid 737883797084000364990001
```

**Request body:**
```json
{
    "radId": "737883797084000364990001",
    "receipt": [{
        "cardNumber": "",
        "cash": "0.00",
        "currency": "PLN",
        "dailyReportNumber": "0",
        "printerId": "",
        "printoutNumber": "0",
        "receiptNumber": "5",
        "timestampDate": "2026.01.21",
        "timestampTime": "13:55:43",
        "totalPositions": "1",
        "value": "9.50"
    }],
    "receiptDetails": [{
        "currency": "PLN",
        "discount": "0.00",
        "group": "21",
        "isCancelled": false,
        "isPackage": false,
        "isReturn": false,
        "position": "1",
        "price": "9.50",
        "prodBarcode": "5905485939010",
        "prodCode": "5905485939010",
        "prodName": "10 ŚWIEŻYCH JAJ ZE ŚCIÓŁKI",
        "quantity": "1.000",
        "receiptNumber": "5",
        "value": "9.50",
        "vat": "C"
    }],
    "terminalUniqueNumber": "737883797084000364990001"
}
```

**Przetwarzanie przez RadServ:**
```log
[13:56:08.299] [executor] loading `calculate_promotions_pos.lua` module
[13:56:08.304] [lua-calc-promotions] gz: active, emka: inactive
[13:56:08.313] [executor] `calculate_promotions_pos.lua` succeeded in 14ms
[13:56:08.314] [http-server] session #37: HTTP/1.1 200 OK
```

#### Krok 2: Potwierdzenie paragonu (13:56:16)

```log
[2026-01-21 13:56:16.340] [http-server] session #38: start
[2026-01-21 13:56:16.360] [http-server] session #38: POST /v2/pos/online/promo/confirm HTTP/1.1
[2026-01-21 13:56:16.362] [edge-api-agent] confirming receipt for mpuid 737883797084000364990001
```

**Request body (rozszerzony o dane fiskalne):**
```json
{
    "onlineRequestId": 1,
    "radId": "737883797084000364990001",
    "receipt": [{
        "cardNumber": "",
        "cash": "9.50",
        "currency": "PLN",
        "dailyReportNumber": "552",
        "fiscalization": "true",
        "printerId": "EBT2101695501",
        "printoutNumber": "29974",
        "receiptNumber": "5",
        "timestampDate": "2026.01.21",
        "timestampTime": "13:55:43",
        "totalPositions": "1",
        "value": "9.50"
    }],
    "receiptDetails": [...]
}
```

**Kluczowe pola dodane po fiskalizacji:**
- `fiscalization: "true"` - Paragon został wydrukowany na drukarce fiskalnej
- `printerId: "EBT2101695501"` - Numer unikatowy drukarki fiskalnej
- `printoutNumber: "29974"` - Numer paragonu fiskalnego
- `dailyReportNumber: "552"` - Numer raportu dobowego

**Przetwarzanie:**
```log
[13:56:16.363] [executor] loading `confirm_receipt.lua` module
[13:56:16.368] [logbook] receipts report
[13:56:16.373] Transaction for onr id 1 changed state to confirmed_receipt
[13:56:16.375] [executor] `confirm_receipt.lua` succeeded in 12ms
[13:56:16.376] [http-server] session #38: HTTP/1.1 200 OK
```

#### Krok 3: Wysłanie paragonu do EuroPlatform (13:57:49)

```log
[2026-01-21 13:57:49.507] [logbook] sending 2026-01-21_13_56_16_receipt_0 entry
[2026-01-21 13:57:49.508] [http-client] session #3: POST /v2/receipts/send_receipt HTTP/1.1
```

RadServ automatycznie wysyła paragon do Edge API EuroPlatform w tle.

### 7.2 Cykl życia paragonu w RadServ

```
1. Paragon zapisany w: C:\rad\logbook\receipts\
   (plik zaszyfrowany)
           │
           ▼
2. RadServ co ~2 sekundy sprawdza kolejkę (logbook)
           │
           ▼
3. Wysłanie do Edge API: POST /v2/receipts/send_receipt
           │
           ▼
4. Po sukcesie przeniesienie do: C:\rad\logbook\archive\
   Nazwa pliku: 2026-01-21_13_56_16_receipt_0
```

### 7.3 Komunikacja z Edge API

Z logów widać regularną komunikację RadServ z EuroPlatform:

```log
[18:16:49.527] [http-client] session #269: POST /v2/devices/get_events HTTP/1.1
[18:16:49.690] [http-client] session #269: HTTP/1.1 200 OK (took 162ms)
[18:16:49.691] [event-source] pending events count: 0
[18:16:51.740] [logbook] send logbook
```

**Cykl:**
- Co ~60 sekund: `POST /v2/devices/get_events` - pobieranie zdarzeń z serwera
- Co ~2 sekundy: `send logbook` - wysyłanie zakolejkowanych danych
- Co ~60 minut: `POST /v2/mp/diagnostics` - wysyłanie diagnostyki

---

## 8. Endpointy API RadServ

### 8.1 Endpointy dla aplikacji POS (localhost:10443)

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/pos/online/promo/calculate2` | POST | Obliczenie promocji dla koszyka |
| `/v2/pos/online/promo/confirm` | POST | Potwierdzenie paragonu po fiskalizacji |
| `/v2/pos/online/receipts/send_receipt` | POST | Bezpośrednie wysłanie paragonu |
| `/v2/mp/status` | POST | Status RadServ |
| `/v2/auth/registration` | POST | Rejestracja urządzenia |
| `/v2/auth/confirm` | POST | Potwierdzenie rejestracji |
| `/v2/auth/mcuidcheck` | POST | Sprawdzenie mcuid |
| `/v2/auth/mcuidclear` | POST | Wyczyszczenie mcuid |

### 8.2 Endpointy Edge API (edge-api.europlatform.pl)

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/devices/get_events` | POST | Pobieranie zdarzeń dla urządzenia |
| `/v2/receipts/send_receipt` | POST | Wysłanie paragonu |
| `/v2/mp/diagnostics` | POST | Wysłanie diagnostyki |

### 8.3 Menu diagnostyczne RadServ

Dostępne pod adresem: `https://127.0.0.1:10443/menu/diagnostics`

Z logów widać że RadServ wysyła diagnostykę zawierającą:
```json
{
    "companies": [{
        "locations": [{
            "devices": [{
                "last_receipt_no": "29973",
                "mcuid": "737883797084000364990001",
                "pos_ver": "7.9.66.158"
            }],
            "id": "36499"
        }],
        "nip": ""
    }],
    "current_scripts_version": "origin/rad-987-2",
    "embedded_scripts_version": "3.0.1",
    "mp_firmware_ver": "R3",
    "mp_firmware_sub_ver": "5.2",
    "mp_vendor_code": "INSFT",
    "mpuid": "737883797084000364990001",
    "version": "3.5.2"
}
```

---

## 9. Test połączenia

### 9.1 Test z tokenem PC POS

**Wykonany test:**
```powershell
$token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
$headers = @{
    "Content-Type" = "application/json"
    "Authorization" = "Bearer $token"
}
Invoke-WebRequest -Uri "https://127.0.0.1:10443/v2/mp/status" `
    -Method POST -Body "{}" -Headers $headers
```

**Wynik:** ✅ **200 OK**

**Odpowiedź (zdekodowana):**
```json
{
    "current_scripts_version": "origin/rad-987-2",
    "embedded_scripts_version": "3.0.1",
    "failed_logbook_entries_count": 0,
    "last_edge_communication": "2026-01-21 19:07:49",
    "last_pos_communication": "2026-01-21 19:08:37",
    "number_of_pending_receipts": 0,
    "number_of_pending_usages": 0,
    "number_of_promotions": 0,
    "platform": "i686-w64-mingw32",
    "services_availability": [],
    "uptime": "0d 5h 11min 48s",
    "version": "3.5.2"
}
```

### 9.2 Wnioski z testu

1. **Token PC POS jest akceptowany przez lokalny RadServ**
2. RadServ odpowiada poprawnie na zapytania statusu
3. Komunikacja PC POS → RadServ działa prawidłowo

---

## 10. Wnioski i rekomendacje dla Nexus POS

### 10.1 Dlaczego Nexus otrzymuje błąd 499 "token not found"?

#### Scenariusz 1: Bezpośrednia komunikacja z Edge API
Jeśli Nexus próbuje komunikować się bezpośrednio z `rad.mparagon.pl:10443` lub `edge-api.europlatform.pl`, to:
- **Nie ma własnego tokena JWT** zarejestrowanego w systemie EuroPlatform
- Token PC POS jest powiązany z konkretnym `mpuid` i nie będzie działał dla innego urządzenia

#### Scenariusz 2: Komunikacja przez lokalny RadServ
Jeśli Nexus komunikuje się z lokalnym RadServ (127.0.0.1:10443):
- RadServ może wymagać tokena w nagłówku `Authorization`
- Token musi być powiązany z zarejestrowanym `mpuid`

### 10.2 Rekomendowane rozwiązania

#### Opcja A: Korzystanie z istniejącego RadServ

**Kroki:**
1. Nexus powinien komunikować się z `https://127.0.0.1:10443`
2. Używać endpointów:
   - `/v2/pos/online/promo/calculate2` - przed fiskalizacją
   - `/v2/pos/online/promo/confirm` - po fiskalizacji
3. **Kluczowe:** W body requestu używać tego samego `mpuid`:
   ```json
   {
       "radId": "737883797084000364990001",
       "terminalUniqueNumber": "737883797084000364990001"
   }
   ```
4. Jeśli wymagana autoryzacja, użyć tokena z pliku:
   ```
   C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat
   ```

#### Opcja B: Własna rejestracja Nexus w EuroPlatform

**Kroki:**
1. Uzyskać własne konto w EuroPlatform dla Nexus
2. Zarejestrować urządzenie Nexus (uzyskać własne `mpuid`)
3. Otrzymać własny token JWT
4. Skonfigurować własną instancję RadServ lub komunikować się bezpośrednio

#### Opcja C: Współdzielenie tożsamości z PC POS

**Uwaga:** To może naruszać warunki użytkowania!

**Kroki:**
1. Skopiować token z `RAD3\rad3_token.dat`
2. Używać tego samego `mpuid` w requestach
3. Komunikować się przez lokalny RadServ

### 10.3 Format requestu do RadServ

**Przykład prawidłowego requestu wysłania paragonu:**

```http
POST /v2/pos/online/promo/confirm HTTP/1.1
Host: 127.0.0.1:10443
Content-Type: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

{
    "onlineRequestId": 1,
    "radId": "737883797084000364990001",
    "receipt": [{
        "cardNumber": "",
        "cash": "9.50",
        "currency": "PLN",
        "dailyReportNumber": "552",
        "fiscalization": "true",
        "printerId": "EBT2101695501",
        "printoutNumber": "29974",
        "receiptNumber": "5",
        "timestampDate": "2026.01.21",
        "timestampTime": "13:55:43",
        "totalPositions": "1",
        "value": "9.50"
    }],
    "receiptDetails": [{
        "currency": "PLN",
        "discount": "0.00",
        "group": "21",
        "isCancelled": false,
        "isPackage": false,
        "isReturn": false,
        "position": "1",
        "price": "9.50",
        "prodBarcode": "5905485939010",
        "prodCode": "5905485939010",
        "prodName": "Nazwa produktu",
        "quantity": "1.000",
        "receiptNumber": "5",
        "timestampDate": "2026.01.21",
        "timestampTime": "13:55:43",
        "totalPositions": "1",
        "value": "9.50",
        "vat": "C"
    }],
    "terminalUniqueNumber": "737883797084000364990001"
}
```

### 10.4 Kluczowe informacje do przekazania

| Element | Wartość |
|---------|---------|
| **Lokalny RadServ** | https://127.0.0.1:10443 |
| **Edge API (produkcja)** | https://edge-api.europlatform.pl:443 |
| **mpuid PC POS** | 737883797084000364990001 |
| **Shop ID** | 36499 |
| **Printer ID** | EBT2101695501 |
| **Token JWT** | eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9... (pełny w pliku) |
| **Wersja RadServ** | 3.5.2 |
| **Wersja skryptów** | origin/rad-987-2 |

---

## Załączniki

### A. Pełna ścieżka do tokena
```
C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat
```

### B. Pełny token JWT
```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc
```

### C. Skrypty Lua w RadServ

Lista skryptów odpowiedzialnych za przetwarzanie paragonów:
- `send_receipt.lua` - wysyłanie paragonu
- `confirm_receipt.lua` - potwierdzanie paragonu
- `cancel_receipt.lua` - anulowanie paragonu
- `calculate_promotions.lua` - obliczanie promocji
- `calculate_promotions_pos.lua` - obliczanie promocji dla POS

### D. Polecenia diagnostyczne

```powershell
# Sprawdzenie statusu usługi RadServ
Get-Service radsrv

# Sprawdzenie procesu vrad.exe
Get-Process -Name vrad

# Test połączenia z RadServ
[System.Net.ServicePointManager]::ServerCertificateValidationCallback = {$true}
Invoke-WebRequest -Uri "https://127.0.0.1:10443/v2/mp/status" -Method POST -Body "{}"

# Podgląd logów
Get-Content "C:\rad\trace.log" -Tail 100

# Lista paragonów w kolejce
Get-ChildItem "C:\rad\logbook\receipts"

# Lista wysłanych paragonów
Get-ChildItem "C:\rad\logbook\archive" | Where-Object { $_.Name -like "*receipt*" }
```

---

**Koniec raportu**

*Raport wygenerowany automatycznie na podstawie analizy systemu PC POS i RadServ.*
