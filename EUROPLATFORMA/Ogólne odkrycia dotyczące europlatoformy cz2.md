# 🚀 Automatyczna Publikacja Aktualizacji

## ✅ Co zostało naprawione i skonfigurowane:

### 1. **Błąd naprawiony:**
   - ✅ Zainstalowano brakujący moduł `electron-updater`
   - ✅ Aplikacja powinna teraz uruchamiać się bez błędów

### 2. **Automatyzacja skonfigurowana:**
   - ✅ Dodano skrypt `scripts/deploy-update.js`
   - ✅ Dodano hook `postbuild` w `package.json`
   - ✅ Teraz wystarczy uruchomić `npm run build` - reszta dzieje się automatycznie!

## 📋 Jak to działa:

Gdy uruchomisz `npm run build`, automatycznie:

1. **prebuild** - Zwiększa wersję w `package.json`
2. **build** - Buduje aplikację (electron-builder)
3. **postbuild** - Automatycznie:
   - Kopiuje `latest.yml` do serwera aktualizacji
   - Kopiuje pliki `.nupkg` do serwera aktualizacji
   - Wdraża wszystko na Firebase Hosting
   - Klienci automatycznie otrzymają powiadomienie!

## 🎯 Użycie:

### Publikowanie nowej wersji:

```bash
npm run build
```

To wszystko! Skrypt automatycznie:
- ✅ Zwiększy wersję
- ✅ Zbuduje aplikację
- ✅ Skopiuje pliki aktualizacji
- ✅ Wdroży na Firebase
- ✅ Klienci dostaną aktualizację!

## 📁 Pliki które są automatycznie kopiowane:

- `release/latest.yml` → `C:\projekty\nexus-pos-updates\public\latest.yml`
- `release/*.nupkg` → `C:\projekty\nexus-pos-updates\public\*.nupkg`

## ⚙️ Konfiguracja:

Wszystko jest już skonfigurowane:
- ✅ URL serwera: `https://nexus-pos-updates.web.app`
- ✅ Projekt Firebase: `nexus-pos-updates`
- ✅ Automatyczne wdrażanie po build

## 🔧 Rozwiązywanie problemów:

### Problem: "BŁĄD: Katalog release nie istnieje!"
**Rozwiązanie:** Upewnij się, że build zakończył się sukcesem przed uruchomieniem postbuild.

### Problem: "BŁĄD podczas wdrażania na Firebase!"
**Rozwiązanie:**
1. Sprawdź czy jesteś zalogowany: `firebase login`
2. Sprawdź czy projekt jest aktywny: `firebase use nexus-pos-updates`
3. Sprawdź czy katalog `C:\projekty\nexus-pos-updates` istnieje

### Problem: "Nie znaleziono plików .nupkg!"
**Rozwiązanie:** Upewnij się, że electron-builder wygenerował pliki aktualizacji. Sprawdź konfigurację w `package.json` sekcja `build.publish`.

## 📝 Ręczne wdrażanie (jeśli potrzebne):

Jeśli chcesz wdrożyć ręcznie bez budowania:

```bash
cd C:\projekty\nexus-pos-updates
.\deploy-update.ps1
```

Lub użyj skryptu Node.js:

```bash
node scripts/deploy-update.js
```

## ✨ Gotowe!

Teraz wystarczy uruchomić `npm run build` i wszystko dzieje się automatycznie! 🎉
# Raport weryfikacji: Ustawienia Fiskalne - Porty COM i Przyciski

## 1. Lista Portów COM

### Status: ⚠️ WYMAGA POPRAWKI

**Problem z mapowaniem danych:**

W funkcji `populatePrinterList()` (linia 260):
```javascript
const ports = await (window.electronAPI.scanSerialPorts?.() || []);
```

Handler `scan-serial-ports` w `main.js` (linia 7886-7891) zwraca:
```javascript
{
    path: port.Path,        // ← Duża litera P
    manufacturer: port.Manufacturer,
    pnpId: port.InstanceId,
    status: port.Status
}
```

Ale w `populatePrinterList()` (linia 280) szukamy:
```javascript
const portName = port.comName || port.path;  // ← szuka comName (nie istnieje) lub path (mała litera)
```

**Rozwiązanie:**
Handler zwraca `path` (mała litera), więc to powinno działać, ale warto dodać obsługę różnych formatów.

### Aktualna implementacja:
- ✅ Używa `window.electronAPI.scanSerialPorts()` - dostępne w preload.js
- ✅ Sprawdza zajęte porty (waga, drukarka fiskalna)
- ✅ Oznacza zajęte porty wizualnie
- ✅ Zapisuje PNP ID w `dataset.pnpId`
- ⚠️ Może mieć problem z mapowaniem jeśli port nie ma `path` (używa fallback `comName`)

### Rekomendacja:
```javascript
// W linii 280 zmienić na:
const portName = port.path || port.comName || port.Path || '';
```

---

## 2. Przyciski Połączenia

### Status: ✅ DZIAŁA POPRAWNIE

**Przyciski w HTML (Nexus-Pos.html, linie 3178-3186):**
- ✅ `#reset-and-connect-btn` - "Połącz"
- ✅ `#disconnect-fiscal-btn` - "Rozłącz"  
- ✅ `#check-fiscal-connection-btn` - "Status"
- ✅ `#refresh-com-ports-btn` - Odśwież porty (linia 3169)

**Obsługa w `attachConnectionButtons()` (linie 335-490):**

1. **Odśwież porty** (linia 362-368):
   - ✅ Wywołuje `populatePrinterList(modal)`
   - ✅ Poprawnie obsługuje kliknięcie

2. **Rozłącz** (linia 371-388):
   - ✅ Wywołuje `window.electronAPI.fiscalDisconnect()`
   - ✅ Aktualizuje status przez `updateConnectionStatus(modal)`
   - ✅ Pokazuje powiadomienie
   - ✅ API dostępne w preload.js (linia 238)

3. **Połącz** (linia 391-449):
   - ✅ Sprawdza czy port jest wybrany
   - ✅ Pobiera `portName` i `pnpId` z selecta
   - ✅ Wywołuje `window.electronAPI.fiscalResetAndConnect({ portName, pnpId })`
   - ✅ Zapisuje ustawienia po udanym połączeniu
   - ✅ Aktualizuje status
   - ✅ API dostępne w preload.js (linia 237)

4. **Sprawdź status** (linia 452-485):
   - ✅ Wywołuje `window.electronAPI.checkFiscalConnection()`
   - ✅ Aktualizuje status przez `updateConnectionStatus(modal)`
   - ✅ Pokazuje powiadomienie
   - ✅ API dostępne w preload.js (linia 364)

**Event Delegation:**
- ✅ Używa event delegation na całym modalu
- ✅ Usuwa stare listenery przed dodaniem nowych
- ✅ Poprawnie obsługuje `preventDefault()` i `stopPropagation()`

---

## 3. Nasłuchiwanie na Zmiany Ustawień Fiskalnych

### Status: ✅ DZIAŁA (2 miejsca nasłuchiwania)

### Miejsce 1: `js/fiscal-settings.js` - Specyficzne dla ustawień fiskalnych

**Funkcja:** `initFirestoreListener()` (linia 53-83)

**Ścieżka Firestore:**
```
clients/{clientId}/stores/{storeId}/terminals/{terminalId}/settings/fiscal
```

**Jak działa:**
1. Pobiera ścieżkę przez `getFiscalSettingsFirestorePath()`
2. Uruchamia nasłuchiwanie przez `window.electronAPI.firestoreListenDoc(path)`
3. Obsługuje aktualizacje przez `window.electronAPI.onFirestoreDocUpdate()`
4. Aktualizuje `AppState.settings.fiscal` i odświeża modal jeśli otwarty

**Inicjalizacja:**
- Automatyczna przy załadowaniu modułu (linia 650-680)
- Sprawdza dostępność `electronAPI` przed uruchomieniem
- Czeka 1-2 sekundy na pełne załadowanie aplikacji

**Logi:**
- `[FiscalSettings] Uruchamiam nasłuchiwanie na zmiany w Firestore: {path}`
- `[FiscalSettings] Otrzymano aktualizację z Firestore: {data}`
- `[FiscalSettings] Aktualizuję modal po zmianie w Firestore`

---

### Miejsce 2: `cloudSync.js` - Wszystkie ustawienia (w tym fiskalne)

**Funkcja:** `listenForSettingsChanges()` (linia 190-226)

**Ścieżka Firestore:**
```
clients/{clientId}/stores/{storeId}/terminals/{terminalId}/settings/all
```

**Jak działa:**
1. Nasłuchuje na dokument `settings/all` (wszystkie ustawienia razem)
2. Gdy otrzyma aktualizację:
   - Aktualizuje lokalną bazę danych SQLite
   - Wywołuje `updateLoadedSettingsCallback(allSettings)` w main.js
   - Wysyła event `firestore-settings-updated` do frontendu

**Inicjalizacja:**
- Wywoływana w `main.js` (linia 4028) po utworzeniu `mainWindow`
- Uruchamiana raz przy starcie aplikacji

**Logi:**
- `[CloudSync] Uruchamiam nasłuch na zmiany wszystkich ustawień w czasie rzeczywistym dla ścieżki: {path}`
- `[CloudSync] 🔄 Otrzymano aktualizację ustawień z Firestore`
- `[CloudSync] ✅ Zaktualizowano lokalne ustawienia z Firestore`

---

## Podsumowanie

### ✅ Co działa dobrze:
1. Przyciski są poprawnie przypisane i obsługiwane
2. API dla wszystkich operacji jest dostępne w preload.js
3. Nasłuchiwanie działa w dwóch miejscach (specyficzne + ogólne)
4. Event delegation jest poprawnie zaimplementowane

### ✅ Poprawki wprowadzone:
1. **Mapowanie portów COM** - ✅ NAPRAWIONE
   - Dodano fallback dla różnych formatów danych
   - Obsługuje: `port.path`, `port.comName`, `port.Path`
   - Dodano również fallback dla `manufacturer` i `status`

### 🔧 Wprowadzone poprawki:

**W `js/fiscal-settings.js`, linia 280-282:**
```javascript
// PRZED:
const portName = port.comName || port.path;
const manufacturer = port.manufacturer || 'Nieznany producent';
const status = port.status || '';

// PO (NAPRAWIONE):
const portName = port.path || port.comName || port.Path || '';
const manufacturer = port.manufacturer || port.Manufacturer || 'Nieznany producent';
const status = port.status || port.Status || '';
```

**Dodatkowo, w linii 164 (gdy tworzymy option):**
```javascript
// Upewnij się że portName istnieje przed utworzeniem opcji
if (!portName) return; // To już jest, ale warto sprawdzić czy działa
```

---

## Testy do wykonania:

1. ✅ Sprawdzić czy lista portów COM się wypełnia
2. ✅ Sprawdzić czy przycisk "Połącz" działa
3. ✅ Sprawdzić czy przycisk "Rozłącz" działa
4. ✅ Sprawdzić czy przycisk "Status" działa
5. ✅ Sprawdzić czy przycisk odświeżania portów działa
6. ✅ Sprawdzić czy zmiany w Firestore są wykrywane
7. ⚠️ Sprawdzić czy porty są poprawnie mapowane (różne formaty)

---

## Lokalizacja kodu:

- **Lista portów:** `js/fiscal-settings.js`, funkcja `populatePrinterList()` (linia 236-329)
- **Przyciski:** `js/fiscal-settings.js`, funkcja `attachConnectionButtons()` (linia 335-490)
- **Nasłuchiwanie 1:** `js/fiscal-settings.js`, funkcja `initFirestoreListener()` (linia 53-83)
- **Nasłuchiwanie 2:** `cloudSync.js`, funkcja `listenForSettingsChanges()` (linia 190-226)
- **Handler portów:** `main.js`, handler `scan-serial-ports` (linia 7862-7903)
- **API preload:** `preload.js` (linie 221, 237, 238, 364, 228)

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
# Analiza opóźnienia przy starcie aplikacji (10 sekund lag)

## Co się dzieje z bazą towarów podczas `npm start`

### Sekwencja uruchamiania:

1. **`npm start`** → uruchamia `electron .` → ładuje `main.js`
2. **`app.whenReady()`** (linia 3208) - główna funkcja inicjalizująca

### Funkcje uruchamiane OD RAZU przy starcie:

#### 1. **Inicjalizacja bazy danych** (linia 3558-3567)
```javascript
db = new Database(dbPath);  // Otwarcie połączenia z SQLite
setupDatabase();             // Konfiguracja tabel i indeksów
```

#### 2. **`setupDatabase()`** (linia 3914-4073)
**CO ROBI:**
- Tworzy tabele (jeśli nie istnieją)
- Tworzy indeksy na kolumnach produktów
- **⚠️ SPRAWDZA DUPLIKATY w tabeli products:**
  ```javascript
  // Linia 4041-4056 - SKANOWANIE WSZYSTKICH PRODUKTÓW
  const duplicates = db.prepare(`
      SELECT Id_Towaru, COUNT(*) as cnt FROM products 
      WHERE Id_Towaru IS NOT NULL AND Id_Towaru != '' 
      GROUP BY Id_Towaru HAVING cnt > 1
  `).all();
  
  // Dla każdego duplikatu wykonuje dodatkowe zapytanie:
  const allWithId = db.prepare('SELECT rowid FROM products WHERE Id_Towaru = ? ORDER BY rowid').all(dup.Id_Towaru);
  ```

**PROBLEM:** Jeśli masz dużo produktów (np. 10,000+), to zapytanie GROUP BY skanuje całą tabelę!

#### 3. **`migrateDatabaseSchema(db)`** (linia 3576, funkcja 4085-4205)
**CO ROBI:**
- Sprawdza każdą kolumnę w każdej tabeli używając `PRAGMA table_info()`
- **⚠️ WYKONUJE 3 PEŁNE SKANOWANIA TABELI PRODUCTS:**

  **a) Sprawdzanie duplikatów Id_Towaru:**
  ```javascript
  // Linia 4041 - już wykonane w setupDatabase(), ale może być powtórzone
  ```

  **b) Naprawa produktów bez Id_Towaru:**
  ```javascript
  // Linia 4148-4154 - SKANOWANIE WSZYSTKICH PRODUKTÓW
  const productsWithoutId = db.prepare(`
      SELECT rowid, Kod_PLU, Kod_EAN, Nazwa FROM products 
      WHERE Id_Towaru IS NULL 
         OR Id_Towaru = '' 
         OR Id_Towaru = 'null' 
         OR Id_Towaru = 'undefined'
  `).all();
  ```

  **c) Naprawa produktów bez Kod_PLU:**
  ```javascript
  // Linia 4176-4183 - KOLEJNE SKANOWANIE WSZYSTKICH PRODUKTÓW
  const productsWithoutPLU = db.prepare(`
      SELECT Id_Towaru FROM products 
      WHERE Id_Towaru IS NOT NULL 
        AND Id_Towaru != '' 
        AND Id_Towaru != 'null' 
        AND Id_Towaru != 'undefined'
        AND (Kod_PLU IS NULL OR Kod_PLU = '' OR Kod_PLU = 'null' OR Kod_PLU = 'undefined')
  `).all();
  ```

**PROBLEM:** Te zapytania wykonują się SYNCHRONICZNIE i blokują start aplikacji!

#### 4. **Wczytanie ustawień** (linia 3595-3602)
```javascript
const settingsRows = db.prepare('SELECT * FROM settings').all();
```
To jest szybkie (mała tabela).

---

## Dlaczego aplikacja laguje 10 sekund?

### Główne przyczyny:

1. **Wielokrotne skanowanie całej tabeli `products`:**
   - `setupDatabase()` - 1x GROUP BY na wszystkich produktach
   - `migrateDatabaseSchema()` - 3x SELECT na wszystkich produktach
   - **RAZEM: 4 pełne skanowania tabeli products przy każdym starcie!**

2. **Brak optymalizacji zapytań:**
   - Zapytania używają `WHERE` z wieloma warunkami OR, co wymusza pełne skanowanie
   - Brak indeksów na kolumnach używanych w WHERE (Id_Towaru, Kod_PLU mają indeksy UNIQUE, ale zapytania z OR/IS NULL mogą je omijać)

3. **Synchroniczne wykonanie:**
   - Wszystkie operacje wykonują się synchronicznie, blokując start aplikacji
   - Nie ma mechanizmu cache'owania wyników migracji

### Przykładowy czas dla 10,000 produktów:
- GROUP BY na 10k produktów: ~2-3 sekundy
- SELECT z wieloma warunkami OR: ~1-2 sekundy każdy
- **RAZEM: ~8-12 sekund** (zgodne z obserwacją 10 sekund!)

---

## Co można zoptymalizować?

### 1. **Cache wyników migracji**
- Sprawdzać czy migracja już była wykonana i pomijać ją

### 2. **Optymalizacja zapytań**
- Użyć pojedynczego zapytania zamiast wielu
- Dodać indeksy na kolumny używane w WHERE

### 3. **Asynchroniczne wykonanie**
- Przenieść część operacji do tła (setTimeout)
- Wykonywać tylko krytyczne operacje przy starcie

### 4. **Leniwe ładowanie**
- Wykonywać naprawę produktów tylko gdy są problemy
- Nie sprawdzać duplikatów przy każdym starcie

---

## Funkcje które NIE są uruchamiane przy starcie (dobre wieści):

✅ **Zliczanie produktów** - WYŁĄCZONE (linia 3282-3286)
```javascript
// WYŁĄCZONE: Zliczenie produktów przy starcie - powodowało lag aplikacji
console.log(`[STARTUP TIMER] ⏱️ Pomijam zliczanie produktów przy starcie`);
```

✅ **Automatyczne sprawdzanie RustDesk** - WYŁĄCZONE (linia 3311-3314)

✅ **Automatyczne sprawdzanie aktualizacji** - WYŁĄCZONE (linia 3329-3332)

✅ **Migracja do chmury** - uruchamiana z opóźnieniem 2s (linia 3649)

---

## NOWE ZNALEZIONE PROBLEMY (2025-01-XX):

### 5. **`startProductListener()` - Pobieranie wszystkich produktów z chmury przy starcie** (linia 4679-4853)

**CO ROBI:**
- Uruchamiane w `startBackendLogic()` (linia 2572) gdy `managementMode === 'external'`
- Tworzy nasłuchiwanie Firestore: `firestoreDb.collection(productsPath).onSnapshot()`
- **⚠️ PROBLEM: `onSnapshot()` przy pierwszym połączeniu pobiera WSZYSTKIE produkty z chmury synchronicznie!**

```javascript
// Linia 4730 - to pobiera wszystkie produkty przy pierwszym połączeniu
const unsubscribe = firestoreDb.collection(productsPath).onSnapshot(snapshot => {
    // Przy pierwszym snapshot, Firestore pobiera wszystkie dokumenty!
    // Jeśli masz 10,000 produktów w chmurze, to może zająć 5-10 sekund
});
```

**PROBLEM:** Jeśli masz dużo produktów w chmurze (np. 10,000+), pierwsze połączenie z Firestore pobiera wszystkie produkty i blokuje główny wątek!

### 6. **`checkAndPerformInitialCloudMigration()` - Pobieranie produktów z chmury** (linia 4372-4466)

**CO ROBI:**
- Uruchamiane z opóźnieniem 2s po utworzeniu okna (linia 3639-3650)
- **⚠️ WYKONUJE SYNCHRONICZNE ZAPYTANIE DO FIRESTORE:**
```javascript
// Linia 4416 - pobiera WSZYSTKIE produkty z chmury
const firestoreSnapshot = await firestoreDb.collection(productsPath).get();
const firestoreProductCount = firestoreSnapshot.size;
```

**PROBLEM:** To zapytanie pobiera wszystkie produkty z chmury, co może zająć kilka sekund!

### 7. **`dialog.showMessageBox()` - Synchroniczne okno dialogowe** (linia 4425-4433)

**CO ROBI:**
- Wyświetla okno dialogowe z pytaniem o synchronizację
- **⚠️ PROBLEM: `dialog.showMessageBox()` jest SYNCHRONICZNE i BLOKUJE główny wątek!**

```javascript
// Linia 4425 - to BLOKUJE główny wątek aż użytkownik odpowie!
const confirmed = await dialog.showMessageBox(null, {
    type: 'question',
    title: 'Synchronizacja z Chmurą',
    // ...
});
```

**PROBLEM:** Jeśli użytkownik nie odpowie od razu, aplikacja jest zablokowana!

### 8. **`startRemoteCommandListener()` i `startPrintJobListener()` - Nasłuchiwanie Firestore** (linia 2551-2552)

**CO ROBI:**
- Uruchamiane w `startBackendLogic()` gdy tryb host
- Tworzą nasłuchiwanie Firestore na zdalne polecenia i zlecenia wydruku
- **⚠️ PROBLEM: Pierwsze połączenie z Firestore może być wolne**

```javascript
// Linia 2770 - pierwsze połączenie może być wolne
const unsubscribe = firestoreDb.collection(printJobsPath).where('status', '==', 'pending').onSnapshot(...);
```

---

## DLACZEGO APLIKACJA LAGUJE KILKA SEKUND PO URUCHOMIENIU?

### Główne przyczyny (zaktualizowane):

1. **`startProductListener()` - Pobieranie wszystkich produktów z chmury:**
   - Jeśli `managementMode === 'external'`, uruchamia się od razu
   - `onSnapshot()` przy pierwszym połączeniu pobiera wszystkie produkty
   - **Czas: 3-8 sekund dla 10,000 produktów**

2. **`checkAndPerformInitialCloudMigration()` - Sprawdzanie migracji:**
   - Uruchamiane z opóźnieniem 2s po utworzeniu okna
   - Pobiera wszystkie produkty z chmury do porównania
   - **Czas: 2-5 sekund dla 10,000 produktów**

3. **`dialog.showMessageBox()` - Blokujące okno dialogowe:**
   - Jeśli wykryje różnicę w liczbie produktów, wyświetla okno
   - **Blokuje główny wątek aż użytkownik odpowie!**

4. **Wielokrotne skanowanie lokalnej bazy danych:**
   - `setupDatabase()` - sprawdzanie duplikatów
   - `migrateDatabaseSchemaFast()` - weryfikacja schematu
   - **Czas: 1-3 sekundy dla 10,000 produktów**

**RAZEM: 6-16 sekund opóźnienia** (zgodne z obserwacją "kilka sekund po uruchomieniu")!

---

## Rekomendacje (zaktualizowane):

1. **✅ Dodać flagę "migracja wykonana"** - pomijać `migrateDatabaseSchema()` jeśli już była wykonana (już zrobione w `migrateDatabaseSchemaFast()`)

2. **🔴 KRYTYCZNE: Opóźnić `startProductListener()` do tła:**
   ```javascript
   // Zamiast uruchamiać od razu, opóźnij o 3-5 sekund
   setTimeout(() => {
       startProductListener();
   }, 5000);
   ```

3. **🔴 KRYTYCZNE: Zoptymalizować `checkAndPerformInitialCloudMigration()`:**
   - Nie pobierać wszystkich produktów, tylko sprawdzić liczbę dokumentów
   - Użyć `collection.count()` zamiast `collection.get()` jeśli dostępne
   - Lub pobrać tylko pierwszy dokument i sprawdzić `snapshot.size` bez pobierania wszystkich danych

4. **🔴 KRYTYCZNE: Przenieść `dialog.showMessageBox()` do asynchronicznego:**
   - Użyć `dialog.showMessageBox()` z callback zamiast await
   - Lub wyświetlić powiadomienie w interfejsie zamiast modalnego okna

5. **Optymalizować zapytania lokalnej bazy** - użyć jednego zapytania zamiast wielu

6. **Dodać logowanie czasu** - już jest w kodzie, sprawdź konsolę dla dokładnych czasów



