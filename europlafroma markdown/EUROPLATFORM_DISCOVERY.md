# 🔓 EuroPlatform Discovery Report

**Data:** 2026-01-09  
**Status:** Częściowy sukces - serwer testowy działa bez PIN!

---

## 🎯 Główne odkrycia

### ✅ Sukces: Rejestracja na serwerze TESTOWYM bez PIN!

```json
{
  "token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "crypto_key": "1D823B01121D68D72CB5DC72653AFD077C382F9B735246D1D5C29AF897A2E42A",
  "location_data": {
    "fullName": "centrala",
    "shortName": "centrala",
    "address": {
      "street": "Przemyslowa",
      "building": "34",
      "city": "Rzeszow",
      "postalCode": "38-457"
    }
  }
}
```

### 📡 Serwery API

| Środowisko | Host | Status |
|------------|------|--------|
| EP/PROD | edge-api.europlatform.pl:443 | Wymaga aktywnej lokacji + PIN |
| EP/TEST | edge-api-test.europlatform.pl:443 | **Działa bez PIN!** |
| WL/PROD | edge-api.hswl1.pl:443 | Nieprzetestowane |
| WL/TEST | edge-api-t.especjal.pl:443 | Nieprzetestowane |

---

## 🔐 Odkryte hasła i PIN-y

| Hasło | Do czego służy |
|-------|----------------|
| `654321` | Menu kasy Elzab Sigma (M/platform) |
| `654321` | `/menu/switch/login` - przełączanie środowiska w RadServ |
| `654321` | `/menu/save_pin` - zapisanie PIN w RadServ |

---

## 🗺️ Mapa endpointów API

### Bez autoryzacji:
- `GET /` - status serwera
- `GET /openapi.json` - **PEŁNA DOKUMENTACJA API!**
- `GET /apiee/index.html` - Swagger UI
- `POST /v2/auth/registration` - rejestracja urządzenia

### Z autoryzacją (Bearer Token):
- `POST /v2/promos/get_promos` - pobieranie promocji
- `POST /v2/mp/get_events` - eventy
- `POST /v2/mp/diagnostics` - diagnostyka
- `PATCH /v2/auth/confirm` - potwierdzenie rejestracji
- `PATCH /v2/auth/registration` - odnowienie tokena

### CRM (potencjalnie przydatne):
- `POST /crm/get_locations_data` - lokacje po NIP
- `POST /crm/check_nip` - sprawdzenie NIP

---

## 📊 Kody błędów rejestracji

| Kod | Znaczenie |
|-----|-----------|
| 201 | Sukces |
| 485 | Nieprawidłowy PIN rejestracyjny |
| 492 | Lokacja nieaktywna |
| 493 | Nie można zarejestrować w tej lokacji |
| 494 | MPUID już zarejestrowane |
| 495 | MPUID zablokowane |

---

## 🧪 Testowane lokacje

### EP/TEST:
- **1-9999**: `inactive location`
- **10000-10010**: `PIN is invalid` (AKTYWNE!)
- **99999+**: `inactive location`

### EP/PROD:
- **654321, 123456**: `PIN is invalid` (istnieją, ale PIN 654321 nie pasuje)
- **Inne**: `inactive location`

---

## 📁 Struktura RadServ

```
C:\rad\
├── config.json          # Podstawowa konfiguracja
├── config2.json         # Rozszerzona konfiguracja (tu zmiana środowiska!)
├── encryption_version   # Wersja szyfrowania (1)
├── extended_diagnostics # Zaszyfrowana diagnostyka
├── trace.log           # Logi (bardzo przydatne!)
├── scripts\            # Skrypty Lua (zaszyfrowane)
├── events\             # Eventy
├── generic\            # Dane ogólne
└── logbook\            # Logi transakcji
```

---

## 🚀 Jak zarejestrować się na EP/TEST

### Metoda 1: Skrypt automatyczny
```powershell
# Uruchom jako Administrator!
.\scripts\register_europlatform_test.ps1
```

### Metoda 2: Ręcznie

1. **Zmień środowisko w config2.json:**
```json
"environment": "EP/TEST"
```

2. **Restart RadServ (jako Admin):**
```powershell
Restart-Service radsrv
```

3. **Lub bezpośrednio przez API:**
```bash
curl -k -X POST "https://edge-api-test.europlatform.pl/v2/auth/registration" \
  -H "Content-Type: application/json" \
  -d '{"mp_vendor_code":"CCI","mpuid":"676773000000000100000001","location_id":"10000","source":"rad3"}'
```

---

## ⚠️ Ograniczenia

1. **Serwer produkcyjny** wymaga:
   - Aktywnej lokacji (location_id)
   - Pasującego PIN dealera
   - Umowy z EuroCash

2. **Serwer testowy** pozwala na:
   - Rejestrację bez PIN
   - Testowanie API
   - NIE POZWALA na prawdziwe promocje

3. **Token wymaga potwierdzenia** - endpoint `/v2/auth/confirm` 

---

## 📞 Kontakty

- **BOK EuroPlatform:** 22 12 91 400
- **Wsparcie techniczne:** 22 12 91 401
- **Email:** bok@europlatform.pl

---

*Raport wygenerowany automatycznie podczas reverse engineering RadServ 3.5.1*
