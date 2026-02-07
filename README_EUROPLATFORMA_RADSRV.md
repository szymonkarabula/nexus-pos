# 🔌 Integracja Nexus POS z EuroPlatform (RadServ)

## 🎉 AKTUALIZACJA: PEŁNA INTEGRACJA DOSTĘPNA!

**Data aktualizacji:** 31.01.2026  
**Status:** ✅ PRODUKCJA  

### 📖 Nowa Dokumentacja

Integracja z EuroPlatform została w pełni zaimplementowana! Zobacz:

- **[INSTRUKCJA_INTEGRACJI_NEXUS.md](EUROPLATFORMA/INSTRUKCJA_INTEGRACJI_NEXUS.md)** - Pełna instrukcja krok po kroku
- **[CHANGELOG_INTEGRACJI.md](EUROPLATFORMA/CHANGELOG_INTEGRACJI.md)** - Historia zmian i nowe funkcje

### ✨ Nowe Funkcje (v2.0.0)

✅ **Automatyczna instalacja RadServ** podczas instalacji Nexusa  
✅ **Intuicyjny modal rejestracji** z pełną diagnostyką  
✅ **Persystencja sesji** - pozostajesz zalogowany po restarcie  
✅ **Weryfikacja połączenia** przez próbne wysłanie paragonu  
✅ **Wyświetlanie PUID, PIN, ID lokacji, statusu** w modalu  

---

## 📋 Podsumowanie odkryć (Archiwum)

Data analizy: **2026-01-09**  
Wersja RadServ: **3.5.1**  
Wersja skryptów: **3.0.1**

### Co to jest RadServ?

**RadServ** (RAD3) to lokalna usługa Windows stworzona przez EuroCash, która pośredniczy w komunikacji między systemem POS a chmurą EuroPlatform. Działa jako serwer HTTPS na porcie **10443**.

```
┌─────────────┐      HTTPS       ┌──────────────┐       HTTPS       ┌─────────────────┐
│  Nexus POS  │ ───────────────► │   RadServ    │ ────────────────► │  EuroPlatform   │
│             │  localhost:10443 │  (usługa)    │                   │   (chmura)      │
└─────────────┘                  └──────────────┘                   └─────────────────┘
```

---

## 🔧 Konfiguracja

### Wymagania
1. Zainstalowany RadServ (wersja 3.4.7+)
2. Wpis w pliku `C:\Windows\System32\drivers\etc\hosts`:
   ```
   127.0.0.1 rad.mparagon.pl
   ```
3. Uruchomiona usługa Windows `RADSRV`

### Lokalizacja plików RadServ
```
C:\rad\
├── config.json          # Konfiguracja lokalna
├── config2.json         # Konfiguracja rozszerzona  
├── trace.log            # Logi bieżące
├── scripts/             # Skrypty Lua (zaszyfrowane)
└── logbook/             # Dane o paragonach i promocjach
```

### Konfiguracja środowiska (config2.json)
```json
{
    "edge_api": {
        "environment": "EP/PROD",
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

---

## 🌐 Odkryte API RadServ v2

### Endpointy BEZ autoryzacji (działają od razu)

| Endpoint | Metoda | Opis | Przykład odpowiedzi |
|----------|--------|------|---------------------|
| `/v2/mp/version` | POST | Wersja RadServ | `{"version":"3.5.1"}` |
| `/v2/mp/status` | POST | Pełny status | Zobacz poniżej |

#### Przykład odpowiedzi `/v2/mp/status`:
```json
{
    "version": "3.5.1",
    "current_scripts_version": "3.0.1",
    "uptime": "0d 0h 10min 38s",
    "number_of_promotions": 0,
    "number_of_pending_receipts": 0,
    "last_edge_communication": "2026-01-09 11:54:00",
    "last_pos_communication": "2026-01-09 11:54:38"
}
```

### Endpointy WYMAGAJĄCE rejestracji (token)

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/pos/online/promo/calculate` | POST | Obliczanie promocji dla koszyka |
| `/v2/pos/online/promo/calculate2` | POST | Alternatywna kalkulacja |
| `/v2/pos/online/promo/confirm` | POST | Potwierdzenie użycia promocji |
| `/v2/pos/online/promo/cancel` | POST | Anulowanie obliczeń |
| `/v2/pos/online/receipts/send_receipt` | POST | Wysyłanie paragonu |
| `/v2/promos/get_promos` | POST | Pobieranie listy promocji |
| `/v2/promos/promos_inactivated` | POST | Dezaktywowane promocje |
| `/v2/data_requests/ean_search` | POST | Wyszukiwanie po EAN |
| `/v2/data_requests/rp_search` | POST | Ceny regularne |
| `/v2/online/card` | POST | Sprawdzanie karty lojalnościowej |
| `/v2/mp/loyalty` | POST | Info o kartach lojalnościowych |
| `/v2/mp/diagnostics` | POST | Rozszerzona diagnostyka |
| `/v2/devices/get_events` | POST | Pobieranie zdarzeń |
| `/v2/devices/confirm_events` | POST | Potwierdzanie zdarzeń |

### Menu serwisowe (HTML)

| URL | Opis |
|-----|------|
| `https://rad.mparagon.pl:10443/mplatform` | Menu główne |
| `https://rad.mparagon.pl:10443/menu/promoplus` | Promocje |
| `https://rad.mparagon.pl:10443/menu/promoplus/download` | Pobierz promocje |
| `https://rad.mparagon.pl:10443/menu/promoplus/list` | Lista promocji |
| `https://rad.mparagon.pl:10443/menu/diagnostics` | Diagnostyka |
| `https://rad.mparagon.pl:10443/menu/service` | Operacje serwisowe |

---

## 🔐 Kody błędów HTTP

| Kod | Znaczenie | Rozwiązanie |
|-----|-----------|-------------|
| **200** | Sukces | - |
| **404** | Endpoint nie istnieje | Sprawdź ścieżkę |
| **491** | Nieprawidłowy podpis tokena | Ponowna rejestracja |
| **499** | Token nie znaleziony | Sklep niezarejestrowany! |
| **500** | Błąd wewnętrzny | Sprawdź logi |

---

## ⚠️ WAŻNE: Rejestracja sklepu

### Obecny status
```
MCUID: 000000000000000000000000
Status: NIEZAREJESTROWANY
```

Bez rejestracji możesz tylko:
- ✅ Sprawdzać wersję RadServ
- ✅ Sprawdzać status
- ❌ NIE możesz pobierać promocji
- ❌ NIE możesz wysyłać paragonów
- ❌ NIE możesz sprawdzać kart lojalnościowych

### Jak zarejestrować sklep?

1. **Zadzwoń do EuroCash:** 📞 **22 12 91 401**
2. Podaj:
   - NIP sklepu
   - Lokalizacja (adres)
3. Otrzymasz:
   - **LOCATION_ID** - identyfikator lokacji
   - **Hasło dealera** - do konfiguracji
4. Wejdź w menu RadServ: `https://rad.mparagon.pl:10443/mplatform`
5. Wybierz "Operacje serwisowe" → "Rejestracja"
6. Wprowadź otrzymane dane

### Po rejestracji
MCUID zmieni się z `000...` na unikalny identyfikator np. `A1B2C3D4E5F6...`

---

## 💳 Karty lojalnościowe

EuroPlatform obsługuje karty z prefiksami:

| Prefix | Sieć handlowa |
|--------|---------------|
| `9989` | Moje Sklepy |
| `2040` | ABC |
| `2048` | Lewiatan |
| `2041` | Groszek |

---

## 📁 Zaimplementowane moduły w Nexus POS

| Plik | Opis |
|------|------|
| `js/radsrv-client.js` | Klient HTTP do RadServ API v2 |
| `js/europlatform-promotions.js` | Synchronizacja i obliczanie promocji |
| `js/europlatform-settings.js` | Moduł ustawień z diagnostyką |
| `js/promotion-calculator.js` | Lokalny kalkulator promocji (fallback) |
| `test-radsrv.js` | Skrypt testowy |

### Użycie w kodzie

```javascript
// Sprawdzenie połączenia z RadServ
const connection = await RadSrvClient.checkConnection();
if (connection.available) {
    console.log(`RadServ v${connection.version}`);
    console.log(`Promocji: ${connection.promotionsCount}`);
}

// Pełna diagnostyka
const diagnostics = await RadSrvClient.getFullDiagnostics();
console.log(`MCUID: ${diagnostics.mcuid}`);
console.log(`Zarejestrowany: ${diagnostics.isRegistered}`);

// Synchronizacja promocji (wymaga rejestracji)
const result = await EuroplatformPromotions.syncPromotions(settings);

// Obliczanie promocji dla koszyka (wymaga rejestracji)
const promos = await EuroplatformPromotions.calculateCartPromotions(
    cartItems, 
    loyaltyCard,
    settings
);
```

---

## 🧪 Testowanie

Uruchom test integracji:
```bash
cd C:\Users\szymo\Desktop\nexus_pos
node test-radsrv.js
```

Oczekiwany wynik:
```
=== INTEGRACJA NEXUS POS - RADSRV ===

TEST 1: /v2/mp/version
  Status: 200
  Version: 3.5.1
  Wynik: PASS

TEST 2: /v2/mp/status
  Status: 200
  RadServ Version: 3.5.1
  Wynik: PASS

TEST 3: /v2/promos/get_promos (wymaga tokena)
  Status: 499
  Wynik: EXPECTED (sklep niezarejestrowany)
```

---

## 🔍 Troubleshooting

### RadServ nie odpowiada
```powershell
# Sprawdź usługę
Get-Service RADSRV

# Restart usługi
Restart-Service RADSRV

# Sprawdź plik hosts
Get-Content C:\Windows\System32\drivers\etc\hosts | Select-String "rad.mparagon"
```

### Sprawdzanie logów
```powershell
# Ostatnie 50 linii logów
Get-Content C:\rad\trace.log -Tail 50

# Szukaj błędów
Get-Content C:\rad\trace.log | Select-String "ERROR"
```

### Błąd 499 - Token not found
Sklep nie jest zarejestrowany. Zadzwoń do EuroCash: **22 12 91 401**

### Błąd 491 - Invalid signature
Token wygasł lub jest nieprawidłowy. Wymaga ponownej rejestracji.

---

## 📚 Dokumentacja szczegółowa

- `docs/RADSRV_API_DOCUMENTATION.md` - Pełna dokumentacja API
- `PROMOCJE_EUROPLATFORMA.md` - Dokumentacja systemu promocji
- `EP_RADSRV_Instrukcja_instalacji_README.pdf` - Instrukcja instalacji RadServ

---

## 🎯 Następne kroki

1. **Rejestracja sklepu** - Zadzwoń do EuroCash (22 12 91 401)
2. **Lub: Reverse engineering PC POS** - Kup PC POS i użyj Wiresharka do przechwycenia:
   - Procesu rejestracji
   - Formatu tokena
   - Żądań do API

---

## 📞 Kontakt EuroCash

- **Wsparcie techniczne:** 22 12 91 401
- **Strona pobierania RadServ:** https://instalacja.europlatform.pl/rad3

---

*Dokumentacja stworzona przez reverse engineering protokołu RadServ*  
*Nexus POS - Konkurencja dla PC POS*

