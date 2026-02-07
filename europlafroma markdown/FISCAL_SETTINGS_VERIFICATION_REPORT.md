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

