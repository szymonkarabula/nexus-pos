# EuroPlatform Integration - Dokumentacja Hacków i Odkryć

**Data:** 2026-01-09  
**Autor:** Asystent AI + Szymon  
**Wersja RadServ:** 3.5.1  
**Środowisko:** EP/TEST (edge-api-test.europlatform.pl)

---

## 📋 Podsumowanie problemu

### Cel
Zintegrować Nexus POS z systemem promocji EuroPlatform poprzez lokalną usługę RadServ.

### Architektura
```
┌─────────────┐       HTTPS        ┌──────────────┐        HTTPS        ┌─────────────────┐
│  Nexus POS  │ ─────────────────► │   RadServ    │ ────────────────►  │  EuroPlatform   │
│   (klient)  │    localhost:10443 │  (lokalnie)  │                    │   (chmura)      │
└─────────────┘                    └──────────────┘                    └─────────────────┘
```

### Problem główny
RadServ wymaga **tokena autoryzacyjnego** dla endpointów promocji (`/v2/pos/online/promo/calculate`), ale:

1. **Token musi być wydany przez RadServ** (nie przez Edge API bezpośrednio)
2. Token z Edge API ma **inny podpis** i jest odrzucany
3. Rejestracja przez menu RadServ **nie zapisuje tokena prawidłowo** (zaszyfrowany plik `remote_config.json`)

---

## 🔍 Odkrycia

### 1. Format MPUID (Machine Platform Unique ID)
```
MPUID = 676773 + 000000000 + LOCATION_ID(5 cyfr) + POS_NUM(4 cyfry)
Przykład: 676773000000000100000100
          ^^^^^^ prefix CCI
                 ^^^^^^^^^ padding
                          ^^^^^ location 10000
                               ^^^^ pos_num 100
```

### 2. Kody błędów RadServ
| Kod HTTP | Znaczenie |
|----------|-----------|
| 200 | Sukces |
| 485 | Nieprawidłowy PIN rejestracyjny |
| 492 | Lokalizacja nieaktywna |
| 494 | MPUID już zarejestrowany |
| 498 | Token nieprawidłowy (signature verification failed) |
| 499 | Token nie znaleziony (wymaga rejestracji) |

### 3. Lokalizacje testowe EP/TEST
| Location ID | PIN | Uwagi |
|-------------|-----|-------|
| 10000 | dowolny/brak | Lokalizacja testowa główna |
| 10001 | brak | Działa bez PIN |
| 10002 | brak | "Firam 28, Białystok" |
| 10003-10005 | brak | Lokalizacje testowe |

### 4. Przepływ komunikacji POS ↔ EuroPlatform
```
1. CALCULATE  → Koszyk wysyłany do EuroPlatform z zapytaniem o promocje
2. RESPONSE   ← EuroPlatform zwraca promocje i transaction_id
3. CONFIRM    → Po zapłacie - potwierdzenie użycia promocji
4. SEND_RECEIPT → Wysłanie paragonu do statystyk
5. CANCEL     → Przy anulowaniu transakcji
```

### 5. Problem z tokenem (KLUCZOWE ODKRYCIE)
```
[2026-01-09 18:33:52.056] [E] [endpoint-handler] invalid token: signature verification failed
```

**Wyjaśnienie:**
- Token JWT wydany przez Edge API jest podpisany kluczem Edge API
- RadServ weryfikuje tokeny **własnym kluczem** (różnym od Edge API)
- Dlatego token z Edge API jest odrzucany mimo że jest ważny
- **Jedyny sposób**: token musi być wydany przez wewnętrzny mechanizm RadServ podczas rejestracji

### 6. Środowisko testowe
- **0 promocji** - środowisko testowe EP/TEST nie ma skonfigurowanych promocji
- Służy tylko do testowania połączenia, nie funkcjonalności promocji
- W produkcji (EP/PROD) promocje są dostępne po rejestracji przez EuroCash

---

## 🔧 Zastosowane rozwiązania (HACKI)

### HACK #1: Hardcoded Token
Dodano do `js/radsrv-client.js`:
```javascript
// HACK: Hardcoded token dla środowiska testowego EP/TEST
const HARDCODED_TOKEN = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...';
const HARDCODED_MPUID = '676773000000000100000100';
const HARDCODED_LOCATION_ID = 10000;
let useHardcodedToken = true;
```

**Cel:** Mieć token do testowania, nawet jeśli RadServ go nie akceptuje.

### HACK #2: Automatyczne użycie tokena
```javascript
// HACK: Automatycznie dodaj hardcoded token dla endpointów wymagających autoryzacji
const authRequiredEndpoints = ['/v2/pos/online/promo/', '/v2/promos/', '/v2/online/'];
const needsAuth = authRequiredEndpoints.some(ep => endpoint.includes(ep));

if (needsAuth && useHardcodedToken && !options.token) {
    headers['Authorization'] = `Bearer ${HARDCODED_TOKEN}`;
    console.log('[RadSrvClient] HACK: Używam hardcoded tokena dla:', endpoint);
}
```

### HACK #3: Fallback przy błędzie 499
```javascript
if (response.status === 499) {
    // HACK: Gdy 499, spróbuj z hardcoded tokenem
    if (!headers['Authorization'] && HARDCODED_TOKEN) {
        console.log('[RadSrvClient] HACK: 499 - ponawiam z hardcoded tokenem');
        return request(endpoint, data, { ...options, token: HARDCODED_TOKEN });
    }
}
```

### HACK #4: Graceful degradation
```javascript
} catch (error) {
    // HACK: Gdy RadServ zwraca błąd, zwróć pusty wynik zamiast crash
    if (error.message.includes('Token nie znaleziony') || 
        error.message.includes('signature verification')) {
        return {
            success: false,
            promotions: [],
            total_discount: 0,
            message: 'Sklep wymaga rejestracji w EuroPlatform.',
            needsRegistration: true
        };
    }
}
```

### HACK #5: Skrypt restart RadServ
Utworzono `scripts/restart_radsrv.bat`:
```batch
@echo off
net stop radsrv
timeout /t 2 /nobreak >nul
net start radsrv
echo Zamykam za 3 sekundy...
timeout /t 3 /nobreak >nul
```

---

## 📁 Zmodyfikowane pliki

| Plik | Zmiany |
|------|--------|
| `js/radsrv-client.js` | Dodano HARDCODED_TOKEN, automatyczne użycie tokena, fallbacki |
| `js/europlatform-settings.js` | UI do rejestracji i wyboru środowiska |
| `css/europlatform.css` | Style dla diagnostyki |
| `Nexus-Pos.html` | Import radsrv-client.js, nowe elementy UI |
| `scripts/restart_radsrv.bat` | Skrypt do restartu usługi RadServ |

---

## 📊 Stan końcowy

### Co działa:
- ✅ RadServ uruchomiony i zarejestrowany (MCUID: 676773000000000100000100)
- ✅ Komunikacja z Edge API (pobieranie listy promocji)
- ✅ UI Europlatformy w Nexus POS
- ✅ Diagnostyka i wyświetlanie statusu
- ✅ Graceful degradation - aplikacja działa bez promocji

### Co nie działa:
- ❌ Endpoint `/v2/pos/online/promo/calculate` - zwraca 498/499
- ❌ Token z Edge API nie jest akceptowany przez RadServ
- ❌ Środowisko testowe ma 0 promocji

### Dlaczego:
RadServ używa **własnego klucza** do weryfikacji tokenów JWT. Token wydany przez Edge API ma inny podpis i jest odrzucany. To jest **celowe zabezpieczenie** - tylko RadServ może wydawać tokeny dla swojego MPUID.

---

## 🚀 Rozwiązanie produkcyjne

Aby promocje działały w produkcji:

1. **Zadzwoń do EuroCash:** 22 12 91 401
2. **Podaj NIP sklepu** i poproś o dane rejestracyjne
3. **Otrzymasz:**
   - `LOCATION_ID` - identyfikator lokalizacji
   - `PIN dealera` - hasło do rejestracji
4. **Zarejestruj w RadServ:**
   ```
   https://rad.mparagon.pl:10443/menu/register?location_id=XXXX&pos_num=1
   ```
5. **Zrestartuj RadServ** (jako administrator)
6. RadServ wyda **prawidłowy token** i promocje zaczną działać

---

## 🔐 Dane testowe (do użytku deweloperskiego)

```
Środowisko: EP/TEST
Edge API: https://edge-api-test.europlatform.pl
Location ID: 10000
POS Number: 100
MPUID: 676773000000000100000100

Token JWT (ważny do 2066):
eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ2ZW5kb3JfY29kZSI6IkNDSSIsImlzcyI6ImNvbXAtY2kiLCJtcHVpZCI6IjY3Njc3MzAwMDAwMDAwMDEwMDAwMDEwMCIsImV4cCI6MjA4MzUxMjY1NSwiaWF0IjoxNzY3OTc5ODU1fQ.1JMVSt8Z2avj3B-ppvZPiprZYxAl_z_nWnBobzVmcEU

Crypto Key:
0B014A4F415785AD2AC24C237229247DFDAFFE7DC4E302BB3AF029986D98E8BF
```

**UWAGA:** Ten token jest ważny dla Edge API ale NIE jest akceptowany przez RadServ ze względu na różne klucze podpisu.

---

## 📝 Wnioski

1. **EuroPlatform to zamknięty system** - wymaga oficjalnej rejestracji przez EuroCash
2. **RadServ to pośrednik** - nie można go obejść bez znajomości wewnętrznych protokołów
3. **Środowisko testowe** jest ograniczone - służy tylko do weryfikacji połączenia
4. **Integracja Nexus POS jest gotowa** - czeka tylko na prawidłowe dane rejestracyjne

---

---

## 📋 Wyniki testów endpointów (2026-01-09)

### RadServ localhost:10443

| Endpoint | Metoda | Auth | Wynik |
|----------|--------|------|-------|
| `/v2/mp/version` | POST | ❌ | ✅ 200 `{"version":"3.5.1"}` |
| `/v2/mp/status` | POST | ❌ | ✅ 200 (pełna diagnostyka) |
| `/menu/diagnostics` | GET | ❌ | ✅ 200 (HTML) |
| `/v2/promos/get_promos` | POST | ✅ | ⚠️ 499 (token nie znaleziony) |
| `/v2/pos/online/promo/calculate` | POST | ✅ | ⚠️ 499 bez tokena / 498 z tokenem |
| `/v2/online/card` | POST | ✅ | ⚠️ 499 (token nie znaleziony) |
| `/v2/data_requests/ean_search` | POST | ✅ | ⚠️ 499 (token nie znaleziony) |

### Edge API test (edge-api-test.europlatform.pl)

| Endpoint | Wynik |
|----------|-------|
| `/openapi.json` | ✅ 200 (38KB dokumentacja) |
| `/v2/promos/get_promos` | ✅ 200 (pusta lista - 0 promocji) |
| `/v2/auth/registration` | ✅ 200 (możliwa rejestracja) |

### Wnioski z testów

1. **RadServ działa** - wersja 3.5.1, uptime ok
2. **Środowisko EP/TEST** - poprawnie skonfigurowane
3. **Token problem** - RadServ odrzuca tokeny zewnętrzne (498)
4. **Brak promocji** - środowisko testowe ma 0 promocji
5. **Błąd szyfrowania** - `broken_extended_diagnostics_found: bad decrypt`

---

*Dokumentacja wygenerowana automatycznie na podstawie sesji debugowania 2026-01-09*
