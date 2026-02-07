# EuroPlatform - Kompletne Podsumowanie: RadServ, Tokeny i Integracja

**Data utworzenia:** 2026-01-21  
**Wersja:** 2.0  
**Status:** ✅ Kompletne podsumowanie ustaleń

---

## 📋 Spis treści

1. [Wprowadzenie](#1-wprowadzenie)
2. [Architektura systemu](#2-architektura-systemu)
3. [RadServ (RADSRV) - co to jest](#3-radserv-radsrv---co-to-jest)
4. [Tokeny - skąd się biorą i po co są](#4-tokeny---skąd-się-biorą-i-po-co-są)
5. [Proces rejestracji](#5-proces-rejestracji)
6. [Lokalizacja plików i konfiguracja](#6-lokalizacja-plików-i-konfiguracja)
7. [Komunikacja POS ↔ RadServ ↔ EuroPlatform](#7-komunikacja-pos--radserv--europlatform)
8. [Różne typy tokenów](#8-różne-typy-tokenów)
9. [Reset i ponowna rejestracja](#9-reset-i-ponowna-rejestracja)
10. [Implementacja w Nexus POS](#10-implementacja-w-nexus-pos)
11. [Praktyczne wskazówki](#11-praktyczne-wskazówki)

---

## 1. Wprowadzenie

**EuroPlatform** to platforma EuroCash do zarządzania promocjami, raportami, rozliczeniami i integracją systemów POS. 

**RAD3** to tryb pracy integracji POS ↔ EuroPlatform, w którym:
- W momencie finalizacji paragonu cały paragon jest wysyłany online do EuroPlatform
- Serwer EuroPlatform przelicza promocje/rabaty
- Odsyła z powrotem "zmodyfikowany" paragon, który dopiero wtedy jest drukowany/fiskalizowany

**RadServ (RADSRV)** to lokalna usługa Windows, która pośredniczy w komunikacji systemu kasowego z serwerami EuroPlatform.

---

## 2. Architektura systemu

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────────┐
│                 │  HTTPS  │                 │  HTTPS  │                     │
│    Nexus POS    │────────▶│    RadServ      │────────▶│    EuroPlatform     │
│   (lokalnie)    │  :10443 │   (localhost)   │  :443   │   (Edge API)        │
│                 │         │                 │         │                     │
└─────────────────┘         └─────────────────┘         └─────────────────────┘
        │                           │                           │
        │                           │                           │
   Token lokalny              Token Edge API            Weryfikacja
   (rad3_token.dat)          (remote_config.json)       tokena
```

### Komponenty:

| Komponent | Rola | Port | Lokalizacja |
|-----------|------|------|-------------|
| **Nexus POS** | Aplikacja kasowa, generuje paragony | - | Electron app |
| **RadServ (radsrv32.exe)** | Usługa Windows, zarządza procesem vrad.exe | - | `C:\Program Files (x86)\Comp\radsrv\` |
| **vrad.exe** | Właściwy serwer HTTP, obsługuje API | 10443 (localhost) | `C:\Program Files (x86)\Comp\radsrv\` |
| **Edge API** | Backend EuroPlatform | 443 | `edge-api.europlatform.pl` |

---

## 3. RadServ (RADSRV) - co to jest

### 3.1 Definicja

**RadServ** to lokalna usługa Windows, która:
- Działa jako **pośrednik (proxy)** między aplikacjami POS a EuroPlatform
- Nasłuchuje na porcie **10443** (HTTPS, localhost)
- Zarządza autoryzacją do Edge API EuroPlatform
- Kolejkuje i wysyła paragony w tle do EuroPlatform
- Przetwarza promocje i rabaty w czasie rzeczywistym

### 3.2 Status usługi

```powershell
# Sprawdzenie statusu
Get-Service radsrv

# Nazwa usługi:     radsrv
# Nazwa wyświetlana: RADSRV
# Status:           Running (uruchomiona)
# Typ startu:       Automatic (automatyczny)
```

### 3.3 Katalog danych

**Domyślna lokalizacja:** `C:\rad\`

**Struktura katalogu:**
```
C:\rad\
├── config.json           # Podstawowa konfiguracja serwera
├── config2.json          # Rozszerzona konfiguracja (środowiska)
├── remote_config.json    # Zdalna konfiguracja (ZASZYFROWANA!)
├── encryption_version    # Wersja szyfrowania (wartość: 3)
├── trace.log             # Główny plik logów
├── events/               # Zdarzenia
├── firmware/             # Firmware updates
├── generic/              # Dane ogólne
│   ├── registration_data.json  # Dane rejestracji (zaszyfrowane)
│   └── ...
├── logbook/              # Dziennik operacji
│   ├── archive/          # Zarchiwizowane wpisy
│   ├── receipts/         # Paragony do wysłania
│   └── ...
└── scripts/              # Skrypty Lua (zaszyfrowane)
```

---

## 4. Tokeny - skąd się biorą i po co są

### 4.1 Kluczowe odkrycie

**⚠️ TOKENY NIE SĄ GENEROWANE LOKALNIE!**

Tokeny RAD3 są **wydawane przez serwer EuroPlatform** podczas rejestracji stanowiska POS.

### 4.2 Proces uzyskania tokena

```
F11 Rejestruj 
  → żądanie rejestracji do EuroPlatform 
  → odpowiedź z serwera 
  → token + klucz szyfrowania 
  → zapis lokalny 
  → dalsze wywołania już "na tokenie"
```

### 4.3 Co zawiera token

Token JWT składa się z trzech części:

**Header:**
```json
{
    "alg": "HS256",
    "typ": "JWT"
}
```

**Payload:**
```json
{
    "exp": 2084530696,                    // Ważny do: ~2036 rok
    "iat": 1768997897,                    // Wygenerowany: data rejestracji
    "iss": "comp-ci",                     // Issuer: Comp (producent RadServ)
    "mpuid": "737883797084000364990001"   // ID urządzenia
}
```

**Signature:**
```
Podpis weryfikujący autentyczność tokena
```

### 4.4 Struktura MPUID

```
mpuid: 737883797084000364990001
│          │    │
│          │    └── 0001 - numer stanowiska
│          └── 36499 - location_id (numer sklepu)
└── 7378837970840003 - numer drukarki fiskalnej
```

---

## 5. Proces rejestracji

### 5.1 Krok po kroku

**Krok 1: Inicjacja rejestracji**
```
PC POS / Nexus → RadServ: POST /v2/auth/registration
Body: {
    "mp_vendor_code": "INSFT" (lub "CCI", "NEXUS"),
    "mpuid": "737883797084000364990001",
    "location_id": "36499",
    "source": "rad3",
    "pin": "399975" (opcjonalny)
}
```

**Krok 2: Przekazanie do Edge API**
```
RadServ → EuroPlatform: POST /v2/auth/registration
```

**Krok 3: Odpowiedź z tokenem**
```
EuroPlatform → RadServ: 201 Created
{
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "crypto_key": "..."
}
```

**Krok 4: Potwierdzenie**
```
PC POS / Nexus → RadServ: PATCH /v2/auth/confirm
RadServ → EuroPlatform: PATCH /v2/auth/confirm
```

**Krok 5: Restart RadServ**
```
RadServ restartuje się i ładuje nowe dane rejestracji
(z tokenem w remote_config.json)
```

### 5.2 Parametry rejestracji

| Parametr | Opis | Przykład |
|----------|------|----------|
| `mp_vendor_code` | Kod producenta POS | `"INSFT"` (Insoft), `"CCI"`, `"NEXUS"` |
| `mpuid` | Unikalny identyfikator urządzenia | `"737883797084000364990001"` |
| `location_id` | Numer sklepu | `"36499"` |
| `source` | Źródło rejestracji | `"rad3"` |
| `pin` | PIN rejestracyjny (opcjonalny) | `"399975"` |

### 5.3 Wymagania

- **Numer POS musi być unikalny** - dla danego stanowiska serwer przydziela token i klucz szyfrowania
- Rejestracja odbywa się w konfiguracji RAD3 przyciskiem **"F11 Rejestruj"** po wpisaniu:
  - ID sklepu
  - Nr POS
  - Daty umowy
  - PIN (jeśli wymagany)

---

## 6. Lokalizacja plików i konfiguracja

### 6.1 Pliki RadServ

| Plik | Lokalizacja | Zawartość | Status |
|------|-------------|-----------|--------|
| **Token JWT (PC POS)** | `C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat` | Token autoryzacyjny | Czytelny |
| **Crypto Key (PC POS)** | `C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat` | Klucz szyfrowania | Czytelny |
| **Remote Config** | `C:\rad\remote_config.json` | Token Edge API | **ZASZYFROWANY** |
| **Registration Data** | `C:\rad\generic\registration_data.json` | Dane rejestracji | **ZASZYFROWANY** |
| **Config** | `C:\rad\config.json` | Konfiguracja serwera | Czytelny |
| **Config2** | `C:\rad\config2.json` | Konfiguracja środowisk | Czytelny |
| **Trace Log** | `C:\rad\trace.log` | Pełne logi operacji | Czytelny |

### 6.2 Konfiguracja RadServ

**`C:\rad\config.json`:**
```json
{
    "server": {
        "address": "0.0.0.0",
        "port": 10443
    }
}
```

**`C:\rad\config2.json`:**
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

### 6.3 Logi komunikacji

**W Small Business:**
- `C:\SB4\LOGS\KASA00\dd-mm-rrrr_HTTP.LOG` - logi komunikacji HTTP

**W RadServ:**
- `C:\rad\trace.log` - pełne logi operacji RadServ

**W Nexus POS:**
- Logi w konsoli deweloperskiej Electron

---

## 7. Komunikacja POS ↔ RadServ ↔ EuroPlatform

### 7.1 Endpointy RadServ (lokalne, localhost:10443)

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/auth/registration` | POST | Inicjuje rejestrację urządzenia |
| `/v2/auth/confirm` | PATCH | Potwierdza rejestrację |
| `/v2/auth/mcuidcheck` | POST | Sprawdza mcuid |
| `/v2/auth/mcuidclear` | POST | Czyści mcuid |
| `/v2/pos/online/promo/calculate2` | POST | Kalkulacja promocji (przed fiskalizacją) |
| `/v2/pos/online/promo/confirm` | POST | Potwierdzenie paragonu (po fiskalizacji) |
| `/v2/pos/online/promo/cancel` | POST | Anulowanie promocji |
| `/v2/pos/online/receipts/send_receipt` | POST | Wysyłka paragonu (alternatywny) |
| `/v2/mp/status` | POST | Status RadServ |
| `/v2/mp/diagnostics` | POST | Wysyłka diagnostyki |
| `/v2/devices/get_events` | POST | Pobieranie wydarzeń |
| `/menu` | GET | Główne menu GUI |
| `/menu/diagnostics` | GET | Diagnostyka GUI |
| `/menu/register` | GET | Rejestracja GUI |

### 7.2 Endpointy Edge API (zewnętrzne, edge-api.europlatform.pl:443)

| Środowisko | Host | Port |
|------------|------|------|
| EP/PROD | `edge-api.europlatform.pl` | 443 |
| EP/TEST | `edge-api-test.europlatform.pl` | 443 |
| WL/PROD | `edge-api.hswl1.pl` | 443 |
| WL/TEST | `edge-api-t.especjal.pl` | 443 |

### 7.3 Sekwencja wysyłania paragonu

```
1. KASJER kończy transakcję w Nexus POS
                    │
                    ▼
2. Nexus POS wywołuje RadServ: POST /v2/pos/online/promo/calculate2
   - Wysyła dane paragonu (produkty, ceny, ilości)
   - RadServ oblicza promocje
   - Odpowiedź: lista rabatów/promocji
                    │
                    ▼
3. Nexus POS drukuje paragon na drukarce fiskalnej
                    │
                    ▼
4. Nexus POS wywołuje RadServ: POST /v2/pos/online/promo/confirm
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

### 7.4 Format requestu do RadServ

**Przykład: POST /v2/pos/online/promo/confirm**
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
        "value": "9.50",
        "vat": "C"
    }],
    "terminalUniqueNumber": "737883797084000364990001"
}
```

**Nagłówki:**
```
Content-Type: application/json
Authorization: Bearer <token_z_rad3_token.dat>
```

---

## 8. Różne typy tokenów

### 8.1 Token POS/RAD3 (radsrv)

- **Przeznaczenie:** Komunikacja aplikacji POS z lokalnym RadServ
- **Lokalizacja:** `C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat` (PC POS)
- **Wydawany:** Przy rejestracji stanowiska (F11 Rejestruj)
- **Używany:** Do autoryzacji requestów do RadServ (localhost:10443)
- **Issuer:** `"comp-ci"` (Comp - producent RadServ)

### 8.2 Token Edge API (RadServ)

- **Przeznaczenie:** Komunikacja RadServ z EuroPlatform Edge API
- **Lokalizacja:** `C:\rad\remote_config.json` (ZASZYFROWANY)
- **Wydawany:** Przez EuroPlatform podczas rejestracji
- **Używany:** Przez RadServ do komunikacji z `edge-api.europlatform.pl`
- **Nie jest dostępny bezpośrednio dla aplikacji POS**

### 8.3 Token ShopApi (zaplecze)

- **Przeznaczenie:** Integracja z Systemem Zapleczowym (ShopApi)
- **Wydawany:** Po rejestracji na PIN z panelu EuroPlatform
- **Używany:** Do synchronizacji/promocji/cen omnibus/itp.
- **To inny tor komunikacji niż RAD3**

### 8.4 Tokeny sesyjne panel.europlatform.pl

- **Przeznaczenie:** Logowanie do panelu webowego
- **Typ:** Cookies / Local Storage
- **Dotyczą:** Użytkownika panelu, a nie POS

---

## 9. Reset i ponowna rejestracja

### 9.1 Reset ustawień RAD

**Operacje serwisowe obejmują:**
- **Reset ustawień RAD** → przywraca domyślne ustawienia i **kasuje dane rejestracji**

**Co się dzieje po resecie:**
- Urządzenie **traci lokalne dane rejestracyjne**
- Token jest unieważniony
- Przy kolejnym "F11 Rejestruj" dostanie **nowy token** z serwera

### 9.2 Jak zresetować RadServ

**Metoda 1: Przez menu RadServ**
```
https://127.0.0.1:10443/menu/service/clear_rad
```

**Metoda 2: Przez API**
```
POST /v2/auth/mcuidclear
```

**Metoda 3: Ręczne usunięcie plików**
```
1. Zatrzymaj usługę RadServ
2. Usuń pliki:
   - C:\rad\remote_config.json
   - C:\rad\generic\registration_data.json
3. Uruchom ponownie RadServ
4. Wykonaj nową rejestrację
```

**Metoda 4: Pełna reinstalacja**
```
1. Zatrzymaj usługę RadServ
2. Odinstaluj RadServ
3. Usuń katalog C:\rad\
4. Zainstaluj RadServ od nowa
5. Wykonaj rejestrację
```

### 9.3 Uwagi

- **RadServ może cache'ować dane w pamięci** - po usunięciu plików może być wymagany restart z uprawnieniami administratora
- **MCUID może pozostać taki sam** - nawet po usunięciu plików, jeśli RadServ ma zapisane dane w innych lokalizacjach
- **Pełny reset wymaga restartu usługi** z uprawnieniami administratora

---

## 10. Implementacja w Nexus POS

### 10.1 Pliki implementacji

| Plik | Opis |
|------|------|
| `js/radsrv-client.js` | Klient komunikacji z RadServ API |
| `js/europlatform-simple.js` | Logika UI i zarządzania połączeniem |
| `js/europlatform-promotions.js` | Synchronizacja promocji |
| `js/loyalty-cards.js` | Obsługa kart lojalnościowych |
| `Nexus-Pos.html` | Interfejs użytkownika |

### 10.2 Konfiguracja w Nexus POS

**Ustawienia przechowywane w:**
```javascript
AppState.settings.europlatform = {
    enabled: true,              // Zawsze aktywna
    locationId: "36499",        // ID sklepu
    posNumber: "2",             // Numer stanowiska
    pin: "399975",              // PIN rejestracyjny
    pcposToken: "...",          // Token z PC POS (opcjonalnie)
    sendFiscalReceipts: true,   // Wysyłaj paragony fiskalne
    sendNonfiscalReceipts: true // Wysyłaj paragony niefiskalne
}
```

### 10.3 Proces logowania w Nexus POS

1. **Użytkownik wprowadza dane:**
   - Location ID
   - POS Number
   - PIN
   - PC POS Token (opcjonalnie)

2. **Nexus wykonuje rejestrację:**
   ```javascript
   RadSrvClient.registerStore({
       locationId: "36499",
       posNumber: "2",
       pin: "399975",
       mpVendorCode: "NEXUS" // lub "CCI"
   })
   ```

3. **RadServ przekazuje do EuroPlatform:**
   - POST `/v2/auth/registration`
   - Otrzymuje token i crypto_key

4. **Nexus potwierdza rejestrację:**
   ```javascript
   RadSrvClient.confirmRegistration()
   ```

5. **RadServ restartuje się** i ładuje nowy token

6. **Nexus sprawdza status:**
   ```javascript
   RadSrvClient.getFullDiagnostics()
   ```

### 10.4 Wysyłanie paragonów

**Przed fiskalizacją:**
```javascript
RadSrvClient.calculatePromotions({
    receipt: [...],
    receiptDetails: [...],
    terminalUniqueNumber: mpuid
})
```

**Po fiskalizacji:**
```javascript
RadSrvClient.confirmReceipt({
    onlineRequestId: 1,
    radId: mpuid,
    receipt: [...],
    receiptDetails: [...],
    terminalUniqueNumber: mpuid
})
```

### 10.5 Automatyczne funkcje

- **Automatyczne pobieranie promocji:** Co 2 godziny
- **Automatyczne połączenie:** Przy starcie aplikacji (jeśli dane są zapisane)
- **Automatyczne wysyłanie paragonów:** Jeśli włączone w ustawieniach

---

## 11. Praktyczne wskazówki

### 11.1 Diagnostyka

**Sprawdzenie statusu RadServ:**
```powershell
# Status usługi
Get-Service radsrv

# Status przez API
Invoke-WebRequest -Uri "https://127.0.0.1:10443/v2/mp/status" `
    -Method POST -Body "{}" `
    -SkipCertificateCheck
```

**Sprawdzenie diagnostyki:**
```
https://127.0.0.1:10443/menu/diagnostics
```

**Podgląd logów:**
```powershell
Get-Content "C:\rad\trace.log" -Tail 100
```

### 11.2 Testowanie połączenia

**Test z tokenem:**
```javascript
const token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...";
const response = await fetch("https://127.0.0.1:10443/v2/mp/status", {
    method: "POST",
    headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
    },
    body: JSON.stringify({})
});
```

### 11.3 Typowe problemy

**Problem: "499 token not found"**
- **Przyczyna:** Token nie jest zarejestrowany w RadServ lub jest nieprawidłowy
- **Rozwiązanie:** Wykonaj rejestrację przez menu RadServ lub API

**Problem: "498 invalid token"**
- **Przyczyna:** Token jest nieprawidłowy lub wygasł
- **Rozwiązanie:** Wykonaj ponowną rejestrację

**Problem: "493 REGISTER_NO_FREE_SLOTS"**
- **Przyczyna:** Wszystkie stanowiska dla danego Location ID są zajęte
- **Rozwiązanie:** Użyj innego numeru stanowiska lub skontaktuj się z EuroCash

**Problem: "MPUID ALREADY REGISTERED" (494)**
- **Przyczyna:** Stanowisko jest już zarejestrowane
- **Rozwiązanie:** Użyj istniejącego stanowiska lub zresetuj rejestrację

**Problem: RadServ nie restartuje się po rejestracji**
- **Przyczyna:** Brak uprawnień administratora
- **Rozwiązanie:** Uruchom RadServ z uprawnieniami administratora

### 11.4 Najlepsze praktyki

1. **Zawsze używaj lokalnego RadServ** (`127.0.0.1:10443`), nie bezpośrednio Edge API
2. **Zapisz token po rejestracji** - nie generuj go lokalnie
3. **Używaj unikalnych numerów stanowisk** - każdy POS musi mieć swój numer
4. **Sprawdzaj logi** - `C:\rad\trace.log` zawiera szczegółowe informacje
5. **Testuj w środowisku testowym** - przed wdrożeniem na produkcję
6. **Zachowaj kopie zapasowe** - `remote_config.json` i `registration_data.json`

---

## 12. Podsumowanie kluczowych faktów

### ✅ Co wiemy na pewno:

1. **Tokeny są wydawane przez serwer EuroPlatform** podczas rejestracji, nie generowane lokalnie
2. **RadServ działa jako pośrednik** między POS a EuroPlatform
3. **Każde stanowisko musi mieć unikalny numer** - serwer przydziela token i klucz szyfrowania
4. **Rejestracja odbywa się przez "F11 Rejestruj"** lub API endpoint `/v2/auth/registration`
5. **Po rejestracji RadServ musi się zrestartować** aby załadować nowy token
6. **Token jest powiązany z MPUID** - każde urządzenie ma unikalny token
7. **Istnieją różne typy tokenów** - POS/RAD3, Edge API, ShopApi, sesyjne panelu

### ⚠️ Czego nie robić:

1. **Nie generuj tokenów lokalnie** - muszą być wydane przez serwer
2. **Nie kopiuj tokenów między urządzeniami** - każdy POS ma swój token
3. **Nie modyfikuj zaszyfrowanych plików** - `remote_config.json`, `registration_data.json`
4. **Nie używaj bezpośrednio Edge API** - zawsze przez lokalny RadServ

### 🎯 Co dalej:

1. **Zaimplementuj pełną rejestrację w Nexus POS** - przez API RadServ
2. **Dodaj automatyczne zarządzanie tokenami** - zapisywanie i ładowanie po restarcie
3. **Zaimplementuj reset rejestracji** - przez menu lub API
4. **Dodaj szczegółowe logowanie** - dla debugowania problemów
5. **Zaimplementuj obsługę błędów** - z czytelnymi komunikatami dla użytkownika

---

## 13. Przydatne linki i dokumentacja

- **EuroPlatform:** https://europlatform.pl/
- **Instrukcja instalacji RADSRV:** https://instalacja.europlatform.pl/download/rad3/EP_RADSRV_Instrukcja_instalacji.pdf
- **ShopApi w Small Business:** https://symplex.eu/download/ShopApi%20w%20Small%20Business.pdf

---

**Koniec dokumentu**

*Dokument wygenerowany na podstawie analizy systemu PC POS, RadServ i integracji z EuroPlatform. Ostatnia aktualizacja: 2026-01-21*
