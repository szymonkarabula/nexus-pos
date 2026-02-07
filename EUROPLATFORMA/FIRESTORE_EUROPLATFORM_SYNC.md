# Synchronizacja Ustawień Europlatformy z Firestore

## Przegląd

Zaimplementowano pełną synchronizację dwukierunkową ustawień Europlatformy z Firestore. Wszystkie dane z modala ustawień Europlatformy są teraz automatycznie zapisywane do Firestore i aplikacja nasłuchuje zmian w czasie rzeczywistym.

## Co zostało zaimplementowane

### 1. Zapis wszystkich danych do Firestore

Funkcja `saveConnectionData()` w module `EuroplatformStatus` została rozszerzona o:
- Zapis wszystkich pól z modala ustawień Europlatformy
- Automatyczną synchronizację do Firestore przez `syncToFirebase`
- Obsługę błędów synchronizacji bez przerywania działania aplikacji

**Zapisywane pola:**
- ✅ MCUID (Merchant ID)
- ✅ MPUID (Terminal Unique Number)
- ✅ Numer EAH (printerId)
- ✅ ID Lokacji (locationId)
- ✅ Numer stanowiska (posNum)
- ✅ PIN Dealera (pin)
- ✅ Vendor Code (vendorCode)
- ✅ Środowisko (environment)
- ✅ Token JWT (token)
- ✅ Klucz kryptograficzny (cryptoKey)
- ✅ Status połączenia (isConnected)
- ✅ Status rejestracji (isRegistered)
- ✅ Wersja RadServ (radsrvVersion)
- ✅ Nazwa detalisty (retailerName)
- ✅ Adres detalisty (retailerAddress)
- ✅ Miasto detalisty (retailerCity)
- ✅ Czas ostatniej synchronizacji (lastSyncTime)

### 2. Nasłuchiwanie zmian w Firestore

Dodano automatyczne nasłuchiwanie na zmiany w Firestore dla ustawień Europlatformy:
- Listener uruchamia się automatycznie przy załadowaniu modułu
- Wykrywa zmiany w czasie rzeczywistym
- Aktualizuje lokalny stan aplikacji (`connectionData`)
- Automatycznie odświeża UI modala, jeśli jest otwarty

### 3. Nowe funkcje

#### `getEuroplatformFirestorePath()`
Pobiera pełną ścieżkę Firestore dla ustawień Europlatformy:
```
clients/{clientId}/stores/{storeId}/terminals/{terminalId}/settings/europlatform
```

#### `initFirestoreListener()`
Inicjalizuje nasłuchiwanie na zmiany w Firestore. Automatycznie wywoływane przy załadowaniu modułu.

#### `handleFirestoreUpdate(europlatformData)`
Obsługuje aktualizacje z Firestore:
- Aktualizuje `connectionData`
- Odświeża UI modala, jeśli jest otwarty
- Loguje zmiany w konsoli

#### `stopFirestoreListener()`
Zatrzymuje nasłuchiwanie na zmiany w Firestore (dostępne w API modułu).

### 4. Nowa funkcja w cloudSync.js

#### `syncEuroplatformSettings(europlatformSettingsObject)`
Synchronizuje ustawienia Europlatformy do Firestore:
- Filtruje tylko dozwolone pola
- Dodaje timestamp ostatniej aktualizacji
- Zapisuje dane do ścieżki `settings/europlatform`

## Jak to działa

### Przepływ danych przy zapisie

1. Użytkownik zapisuje dane w modalu Europlatformy (np. zapisuje EAH, PIN, rejestruje stanowisko)
2. Funkcja `saveConnectionData()` zbiera wszystkie dane
3. Dane są zapisywane do lokalnej bazy danych przez `saveSettings()`
4. `syncToFirebase()` wykonuje synchronizację do Firestore
5. Dane są zapisywane w dokumencie Firestore pod ścieżką `settings/europlatform`

### Przepływ danych przy zmianach w Firestore

1. Listener wykrywa zmianę w dokumencie Firestore
2. `handleFirestoreUpdate()` otrzymuje nowe dane
3. `connectionData` jest aktualizowany
4. Jeśli modal jest otwarty, UI jest automatycznie odświeżany przez `renderUI()`

## Struktura danych w Firestore

Dokument w Firestore przechowuje obiekt z następującą strukturą:

```javascript
{
  // Identyfikatory stanowiska
  mcuid: string,                    // Merchant ID (z RadServ)
  mpuid: string,                    // Terminal Unique Number (22 cyfry)
  locationId: string,               // ID lokalizacji (6 cyfr)
  posNum: string,                   // Numer stanowiska (1-9999)
  
  // Dane konfiguracyjne
  printerId: string,                // Numer EAH drukarki fiskalnej (12 cyfr)
  pin: string,                      // PIN Dealera (6 cyfr)
  vendorCode: string,               // Kod producenta (zawsze "INSFT")
  environment: string,              // Środowisko (zawsze "EP/PROD")
  
  // Credentials
  token: string,                    // Token JWT
  cryptoKey: string,                // Klucz kryptograficzny
  
  // Status
  isConnected: boolean,             // Czy połączono z RadServ
  isRegistered: boolean,            // Czy stanowisko jest zarejestrowane
  radsrvVersion: string,            // Wersja RadServ
  
  // Dane detalisty (z RadServ)
  retailerName: string,             // Nazwa firmy
  retailerAddress: string,          // Adres
  retailerCity: string,             // Miasto
  
  // Metadata
  lastSyncTime: number,             // Timestamp ostatniej synchronizacji
  lastUpdated: string               // ISO timestamp ostatniej aktualizacji
}
```

## Lokalizacja plików

- **Główny moduł:** `js/europlatform-status.js`
- **Synchronizacja chmurowa:** `cloudSync.js` (funkcja `syncEuroplatformSettings`)
- **Backend handler:** `main.js` (handler `get-firestore-path`)
- **Preload API:** `preload.js` (metoda `getFirestorePath`)

## Zmiany w plikach

### 1. `js/europlatform-status.js`
- Dodano funkcję `getEuroplatformFirestorePath()`
- Rozszerzono `saveConnectionData()` o synchronizację do Firestore
- Dodano `initFirestoreListener()` dla nasłuchiwania zmian
- Dodano `handleFirestoreUpdate()` dla obsługi aktualizacji
- Dodano `stopFirestoreListener()` dla zatrzymania nasłuchiwania
- Dodano automatyczną inicjalizację listenera przy załadowaniu modułu

### 2. `cloudSync.js`
- Dodano funkcję `syncEuroplatformSettings()`
- Dodano eksport funkcji w `module.exports`

### 3. `main.js`
- Dodano handler `get-firestore-path` dla pobierania ścieżki Firestore

### 4. `preload.js`
- Dodano metodę `getFirestorePath` w `electronAPI`

## Testowanie

### Test zapisu do Firestore

1. Otwórz modal Europlatformy (Ustawienia → Europlatforma)
2. Wprowadź dane (EAH, PIN, ID Lokacji)
3. Zapisz dane lub zarejestruj stanowisko
4. Sprawdź w konsoli logi:
   - `[EuroplatformStatus] Zapisano dane lokalnie`
   - `[EuroplatformStatus] ✅ Zsynchronizowano dane Europlatformy do Firestore`
5. Sprawdź w Firestore Console czy dane zostały zapisane w:
   ```
   clients/{clientId}/stores/{storeId}/terminals/{terminalId}/settings/europlatform
   ```

### Test nasłuchiwania zmian

1. Otwórz modal Europlatformy
2. W Firestore Console zmień jakieś pole (np. `pin`)
3. Sprawdź w konsoli logi:
   - `[EuroplatformStatus] 🔄 Otrzymano aktualizację z Firestore`
   - `[EuroplatformStatus] Aktualizuję dane z Firestore: ...`
4. Sprawdź czy UI modala został automatycznie odświeżony

## Bezpieczeństwo

- **Token i klucz kryptograficzny** są zapisywane do Firestore, ale dostęp do nich jest chroniony przez reguły Firestore
- **PIN Dealera** jest zapisywany w Firestore - upewnij się, że reguły Firestore ograniczają dostęp tylko do autoryzowanych użytkowników
- Wszystkie operacje są logowane w konsoli dla celów diagnostycznych

## Rozwiązywanie problemów

### Dane nie są zapisywane do Firestore

1. Sprawdź czy Firestore jest zainicjalizowany:
   ```javascript
   console.log('[Main] Firestore initialized:', !!firestoreDb);
   ```

2. Sprawdź czy plik `pos-config.json` zawiera `clientId`, `storeId`, `terminalId`

3. Sprawdź logi w konsoli pod kątem błędów synchronizacji

### Listener nie działa

1. Sprawdź czy `electronAPI.firestoreListenDoc` jest dostępne:
   ```javascript
   console.log('firestoreListenDoc available:', !!window.electronAPI?.firestoreListenDoc);
   ```

2. Sprawdź logi w konsoli - powinny pojawić się komunikaty o uruchomieniu listenera

3. Sprawdź czy modal jest otwarty - listener inicjalizuje się przy załadowaniu modułu

## Przyszłe ulepszenia

- [ ] Dodać obsługę konfliktów przy jednoczesnej edycji z portalu i aplikacji
- [ ] Dodać historię zmian ustawień Europlatformy
- [ ] Dodać walidację danych przed zapisem do Firestore
- [ ] Dodać szyfrowanie wrażliwych danych (token, cryptoKey, PIN)
- [ ] Dodać możliwość wyłączenia synchronizacji z Firestore

## Changelog

### 2026-02-01
- ✅ Dodano synchronizację ustawień Europlatformy do Firestore
- ✅ Dodano nasłuchiwanie na zmiany w czasie rzeczywistym
- ✅ Dodano funkcję `syncEuroplatformSettings()` w `cloudSync.js`
- ✅ Dodano handler `get-firestore-path` w `main.js`
- ✅ Dodano metodę `getFirestorePath` w `preload.js`
- ✅ Rozszerzono `saveConnectionData()` o synchronizację do Firestore
- ✅ Dodano automatyczną inicjalizację listenera Firestore
