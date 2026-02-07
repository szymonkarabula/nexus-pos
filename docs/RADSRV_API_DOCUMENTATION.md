# Dokumentacja API RadServ (EuroPlatform)

## Podsumowanie

RadServ to lokalna usługa Windows (service) która pośredniczy w komunikacji między systemem POS a chmurą EuroPlatform. Działa jako lokalny serwer HTTPS na porcie 10443.

**Wersja:** 3.5.1  
**Środowisko:** EP/PROD (EuroPlatform Production)  
**Host API chmury:** edge-api.europlatform.pl:443

## Architektura

```
┌─────────────┐       HTTPS        ┌──────────────┐        HTTPS        ┌─────────────────┐
│  Nexus POS  │ ─────────────────► │   RadServ    │ ────────────────►  │  EuroPlatform   │
│   (klient)  │    localhost:10443 │  (lokalnie)  │                    │   (chmura)      │
└─────────────┘                    └──────────────┘                    └─────────────────┘
```

## Konfiguracja

### Plik hosts
```
127.0.0.1 rad.mparagon.pl
```

### Konfiguracja RadServ (C:\rad\config.json)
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
    }
}
```

## Endpointy API v2

### Endpointy bez autoryzacji (działają bez rejestracji sklepu)

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/mp/version` | POST | Zwraca wersję RadServ |
| `/v2/mp/status` | POST | Zwraca pełny status i diagnostykę |

### Endpointy wymagające tokena/rejestracji

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/pos/online/promo/calculate` | POST | Obliczanie promocji dla koszyka |
| `/v2/pos/online/promo/calculate2` | POST | Alternatywna wersja kalkulacji |
| `/v2/pos/online/promo/confirm` | POST | Potwierdzenie użycia promocji |
| `/v2/pos/online/promo/cancel` | POST | Anulowanie obliczeń promocji |
| `/v2/pos/online/receipts/send_receipt` | POST | Wysyłanie paragonu do EuroPlatform |
| `/v2/promos/get_promos` | POST | Pobieranie listy promocji |
| `/v2/promos/promos_inactivated` | POST | Lista dezaktywowanych promocji |
| `/v2/data_requests/ean_search` | POST | Wyszukiwanie produktu po EAN |
| `/v2/data_requests/rp_search` | POST | Wyszukiwanie cen regularnych |
| `/v2/online/card` | POST | Sprawdzanie karty lojalnościowej |
| `/v2/mp/loyalty` | POST | Informacje o kartach lojalnościowych |
| `/v2/mp/diagnostics` | POST | Rozszerzona diagnostyka |
| `/v2/devices/get_events` | POST | Pobieranie zdarzeń |
| `/v2/devices/confirm_events` | POST | Potwierdzanie zdarzeń |
| `/v2/devices/result_events` | POST | Wyniki zdarzeń |

### Menu serwisowe (HTML)

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/mplatform` | GET | Menu główne |
| `/menu/promoplus` | GET | Menu promocji |
| `/menu/promoplus/download` | GET | Pobieranie promocji |
| `/menu/promoplus/list` | GET | Lista promocji |
| `/menu/promoplus/remove` | GET | Usuwanie promocji |
| `/menu/diagnostics` | GET | Strona diagnostyki |
| `/menu/service` | GET | Operacje serwisowe |
| `/menu/switch` | GET | Przełączanie środowiska |
| `/menu/license` | GET | Informacje o licencji |

## Przykłady żądań i odpowiedzi

### GET /v2/mp/version

**Request:**
```http
POST /v2/mp/version HTTP/1.1
Host: rad.mparagon.pl:10443
Content-Type: application/json

{}
```

**Response:**
```json
{
    "version": "3.5.1"
}
```

### GET /v2/mp/status

**Request:**
```http
POST /v2/mp/status HTTP/1.1
Host: rad.mparagon.pl:10443
Content-Type: application/json

{}
```

**Response:**
```json
{
    "current_scripts_version": "3.0.1",
    "embedded_scripts_version": "3.0.1",
    "extended": "{...}", 
    "failed_logbook_entries_count": 0,
    "last_edge_communication": "2026-01-09 11:47:00",
    "last_pos_communication": "2026-01-09 11:47:31",
    "number_of_pending_receipts": 0,
    "number_of_pending_usages": 0,
    "number_of_promotions": 0,
    "platform": "i686-w64-mingw32",
    "services_availability": [],
    "uptime": "0d 0h 3min 32s",
    "version": "3.5.1"
}
```

### POST /v2/pos/online/promo/calculate (wymaga tokena)

**Request:**
```http
POST /v2/pos/online/promo/calculate HTTP/1.1
Host: rad.mparagon.pl:10443
Content-Type: application/json
Authorization: Bearer <TOKEN>

{
    "items": [
        {
            "ean": "5900000000001",
            "quantity": 2,
            "price": 5.99,
            "name": "Produkt testowy"
        }
    ],
    "loyalty_card": "9989123456789"
}
```

**Response (sukces):**
```json
{
    "transaction_id": "abc123",
    "promotions": [...],
    "total_discount": 2.50
}
```

**Response (błąd - brak tokena):**
```
HTTP 499 Client Closed Request
```

## Kody błędów

| Kod | Opis |
|-----|------|
| 200 | Sukces |
| 404 | Endpoint nie istnieje |
| 491 | Nieprawidłowy podpis tokena |
| 499 | Token nie znaleziony (wymaga rejestracji) |
| 500 | Błąd wewnętrzny |

## Rejestracja sklepu

Aby używać pełnej funkcjonalności API (promocje, paragony), sklep musi być zarejestrowany w EuroPlatform.

### Wymagane dane do rejestracji:
- NIP sklepu
- Kod lokacji (LOCATION_ID)
- Hasło dealera

### Proces rejestracji:
1. Skontaktuj się z działem wsparcia EuroCash: **22 12 91 401**
2. Podaj NIP i lokalizację sklepu
3. Otrzymasz LOCATION_ID i hasło dealera
4. W menu RadServ (`/mplatform`) wybierz rejestrację
5. Wprowadź otrzymane dane

### MCUID
Po rejestracji RadServ otrzymuje unikalny identyfikator MCUID. Jeśli MCUID = `000000000000000000000000`, sklep nie jest zarejestrowany.

## Karty lojalnościowe

EuroPlatform obsługuje karty lojalnościowe z prefiksami:
- `9989` - Główna karta Moje Sklepy
- `2040` - Karta ABC
- `2048` - Karta Lewiatan
- `2041` - Karta Groszek

## Struktura katalogów RadServ

```
C:\rad\
├── config.json         # Konfiguracja lokalna
├── config2.json        # Konfiguracja rozszerzona
├── trace.log           # Logi bieżące
├── trace.old           # Logi archiwalne
├── events/             # Zdarzenia
├── firmware/           # Pliki aktualizacji
├── generic/            # Dane ogólne
├── logbook/            # Logbook
│   ├── archive/
│   ├── broken/
│   ├── diagnostics/
│   ├── promos/
│   └── receipts/
├── log_archive/        # Archiwum logów
└── scripts/            # Skrypty Lua (zaszyfrowane)
```

## Logi

Logi RadServ znajdują się w `C:\rad\trace.log`. Format:
```
[2026-01-09 11:47:31.993] [I] [20520] [http-server] session #19: POST /v2/mp/version HTTP/1.1
```

Gdzie:
- `[I]` = Info, `[E]` = Error, `[W]` = Warning
- `[20520]` = Thread ID
- `[http-server]` = Moduł

## Troubleshooting

### RadServ nie odpowiada
1. Sprawdź czy usługa działa: `Get-Service RADSRV`
2. Sprawdź plik hosts: `127.0.0.1 rad.mparagon.pl`
3. Sprawdź logi: `C:\rad\trace.log`

### Błąd 499 (Token not found)
Sklep nie jest zarejestrowany. Skontaktuj się z EuroCash.

### Błąd 491 (Invalid signature)
Token wygasł lub jest nieprawidłowy. Wymaga ponownej rejestracji.

## Implementacja w Nexus POS

Pliki modułów:
- `js/radsrv-client.js` - Klient API RadServ
- `js/europlatform-promotions.js` - Synchronizacja promocji
- `js/europlatform-settings.js` - Ustawienia integracji

---

*Dokumentacja stworzona przez reverse engineering protokołu RadServ.*
*Data: 2026-01-09*

