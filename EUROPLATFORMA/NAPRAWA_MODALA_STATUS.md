# 🔧 NAPRAWA: Modal EuroPlatform - Błędne Wyświetlanie Statusu

**Data:** 01.02.2026  
**Problem:** Modal pokazywał "Nie połączono" mimo że RadServ działa i jest zarejestrowany  
**Status:** ✅ NAPRAWIONE

---

## 🐛 **ZIDENTYFIKOWANE PROBLEMY:**

### Problem 1: Błędna Metoda HTTP w `RadSrvClient`

**Plik:** `js/radsrv-client.js`  
**Linie:** 244, 252

**PRZED (błąd):**
```javascript
const versionData = await request('/v2/mp/version', {}, { method: 'GET' });  // ❌ BŁĄD
const statusData = await request('/v2/mp/status', {}, { method: 'GET' });    // ❌ BŁĄD
```

**PO (poprawka):**
```javascript
const versionData = await request('/v2/mp/version', {}, { method: 'POST' });  // ✅ OK
const statusData = await request('/v2/mp/status', {}, { method: 'POST' });    // ✅ OK
```

**Wyjaśnienie:**  
Endpointy RadServ `/v2/mp/version` i `/v2/mp/status` wymagają **POST**, nie GET. Dokumentacja EuroPlatform (EUROPLATFORMA/Ogólne odkrycia cz1.md, cz3.md) potwierdza to:
- `POST /v2/mp/status` - Status RadServ (200 OK)
- `POST /v2/mp/version` - Wersja RadServ (200 OK)

---

### Problem 2: Brak ID na Elementach DOM w Zakładce Status

**Plik:** `js/europlatform-status.js`  
**Funkcja:** `renderStatusTab()` (linie 140-229)

**PRZED (błąd):**
```html
<span class="ep-value mono">${connectionData.mcuid || 'Brak'}</span>
<span class="ep-value">${connectionData.radsrvVersion || 'N/A'}</span>
```
❌ Elementy **NIE MAJĄ ID**, ale funkcja `updateStatusDetails()` próbuje je znaleźć po ID!

**PO (poprawka):**
```html
<span class="ep-value mono" id="ep-mcuid-display">${connectionData.mcuid || 'Brak'}</span>
<span class="ep-value" id="ep-radsrv-version-display">${connectionData.radsrvVersion || 'N/A'}</span>
```
✅ Elementy **MAJĄ ID** - `updateStatusDetails()` może je zaktualizować!

**Dodane ID:**
- `ep-mcuid-display` - MCUID w zakładce Status
- `ep-mpuid-display` - MPUID w zakładce Status
- `ep-pos-num-display` - Numer stanowiska w zakładce Status
- `ep-radsrv-version-display` - Wersja RadServ w zakładce Status
- `ep-last-sync-display` - Ostatnia synchronizacja w zakładce Status
- `ep-connection-status-display` - Status połączenia w zakładce Status
- `ep-registration-status` - Stan rejestracji w zakładce Status

---

### Problem 3: `updateStatusDetails()` Nie Aktualizował Zakładki Status

**Plik:** `js/europlatform-status.js`  
**Funkcja:** `updateStatusDetails()` (linie 1047-1077)

**PRZED (błąd):**
```javascript
const versionEl = document.getElementById('ep-radsrv-version');  // ❌ Element nie istnieje!
const mcuidEl = document.getElementById('ep-mcuid');              // ❌ To jest input w zakładce Rejestracja!
```

**PO (poprawka):**
```javascript
// Zakładka Status - display (tylko odczyt)
const versionDisplayEl = document.getElementById('ep-radsrv-version-display');  // ✅ OK
const mcuidDisplayEl = document.getElementById('ep-mcuid-display');              // ✅ OK

// Zakładka Rejestracja - input (edytowalny)
const mcuidEl = document.getElementById('ep-mcuid');              // ✅ OK (input w zakładce Rejestracja)
```

**Wyjaśnienie:**  
Funkcja teraz aktualizuje:
1. **Zakładkę Status** (elementy `-display`) - tylko odczyt
2. **Zakładkę Rejestracja** (inputy bez suffixu) - edytowalne

---

## 🔄 **JAK TO DZIAŁA PO NAPRAWIE:**

### Sekwencja Działania:

1. **Użytkownik otwiera modal EuroPlatform**
   ```
   → init() wywołane
   ```

2. **Modal renderuje UI z pustymi danymi**
   ```
   → renderUI(container)
   → renderStatusTab() → HTML z wartościami domyślnymi (np. "Brak połączenia")
   ```

3. **Modal odpytuje RadServ**
   ```
   → checkConnectionStatus()
   → RadSrvClient.checkConnection()
   → POST /v2/mp/version ✅ (było GET ❌)
   → POST /v2/mp/status ✅ (było GET ❌)
   ```

4. **RadServ zwraca dane**
   ```
   {
     "available": true,
     "version": "3.5.1",
     "mcuid": "737883797084000364990001",
     "promotionsCount": 15
   }
   ```

5. **Modal aktualizuje connectionData**
   ```javascript
   connectionData.isConnected = true;
   connectionData.radsrvVersion = "3.5.1";
   connectionData.mcuid = "737883797084...";
   connectionData.isRegistered = true;
   ```

6. **Modal aktualizuje UI**
   ```
   → updateStatusDetails()
   → document.getElementById('ep-mcuid-display').textContent = "737883..." ✅
   → document.getElementById('ep-radsrv-version-display').textContent = "3.5.1" ✅
   → document.getElementById('ep-connection-status-display').textContent = "Aktywne" ✅
   ```

7. **Użytkownik widzi poprawne dane!**
   ```
   ✓ Zarejestrowane
   MCUID: 737883797084000364990001
   Status: Aktywne
   Wersja RadServ: 3.5.1
   ```

---

## ✅ **JAK PRZETESTOWAĆ NAPRAWĘ:**

### Test 1: Sprawdzenie Konsoli Przeglądarki

1. Otwórz Nexus POS
2. Naciśnij **F12** (DevTools)
3. Przejdź do zakładki **Console**
4. Otwórz modal EuroPlatform (Ustawienia → EuroPlatform)
5. Sprawdź logi:

**Oczekiwane logi (POPRAWNE):**
```
[EuroplatformStatus] 🚀 Inicjalizacja modułu EuroPlatform
[EuroplatformStatus] 🔍 Sprawdzam status RadServ...
[EuroplatformStatus] 🔍 Sprawdzam połączenie z EuroPlatform...
[RadSrvClient] Sprawdzam połączenie z https://rad.mparagon.pl:10443
[RadSrvClient] Menu response status: 200
[RadSrvClient] Pobieram wersję z /v2/mp/version
[RadSrvClient] Wersja: {version: "3.5.1"}
[RadSrvClient] Pobieram status z /v2/mp/status
[RadSrvClient] Status: {version: "3.5.1", mcuid: "737883...", ...}
[EuroplatformStatus] Status z checkConnection: {available: true, version: "3.5.1", ...}
[EuroplatformStatus] ✓ Załadowano dane
```

**Błędne logi (PRZED NAPRAWĄ):**
```
❌ HTTP 405: Method Not Allowed  // <- GET zamiast POST
❌ Nie udało się pobrać wersji
❌ Nie udało się pobrać statusu
```

---

### Test 2: Sprawdzenie UI Modala

Otwórz modal EuroPlatform i przejdź do zakładki **"Status"**.

**Oczekiwany wynik (PO NAPRAWIE):**

| Pole | Wartość Oczekiwana |
|------|-------------------|
| Stan rejestracji | ✓ Zarejestrowane (zielony) |
| MCUID | 737883797084000364990001 |
| MPUID | 737883797084000364990001 |
| Numer stanowiska | 1 (lub inny) |
| Status | Aktywne (zielony) |
| Wersja RadServ | 3.5.1 (lub inna) |
| Ostatnia synchronizacja | Przed chwilą |
| Środowisko | EP/PROD |

**Niepoprawny wynik (PRZED NAPRAWĄ):**

| Pole | Wartość Błędna |
|------|----------------|
| Stan rejestracji | ✗ Niezarejestrowane (czerwony) ❌ |
| MCUID | Brak ❌ |
| MPUID | Nie wygenerowano ❌ |
| Status | Brak połączenia (czerwony) ❌ |
| Wersja RadServ | N/A ❌ |

---

### Test 3: Sprawdzenie Elementów DOM (DevTools)

W konsoli DevTools wpisz:

```javascript
// Sprawdź czy elementy istnieją
console.log('MCUID Display:', document.getElementById('ep-mcuid-display'));
console.log('Version Display:', document.getElementById('ep-radsrv-version-display'));
console.log('Status Display:', document.getElementById('ep-connection-status-display'));

// Sprawdź wartości
console.log('MCUID:', document.getElementById('ep-mcuid-display')?.textContent);
console.log('Version:', document.getElementById('ep-radsrv-version-display')?.textContent);
```

**Oczekiwany wynik:**
```
MCUID Display: <span class="ep-value mono" id="ep-mcuid-display">737883...</span>
Version Display: <span class="ep-value" id="ep-radsrv-version-display">3.5.1</span>
Status Display: <span class="ep-value success" id="ep-connection-status-display">Aktywne</span>

MCUID: "737883797084000364990001"
Version: "3.5.1"
```

**PRZED NAPRAWĄ (błąd):**
```
MCUID Display: null  ❌
Version Display: null  ❌
```

---

## 📝 **ZMODYFIKOWANE PLIKI:**

1. **`js/radsrv-client.js`**
   - Linia 244: `GET` → `POST` dla `/v2/mp/version`
   - Linia 252: `GET` → `POST` dla `/v2/mp/status`

2. **`js/europlatform-status.js`**
   - Linie 150-167: Dodano ID do elementów Status Stanowiska
   - Linie 178-195: Dodano ID do elementów Połączenia
   - Linie 1047-1100+: Przepisano funkcję `updateStatusDetails()` aby używała nowych ID

---

## 🎯 **WYNIK:**

✅ **Modal EuroPlatform teraz poprawnie:**
1. Odpytuje RadServ używając POST (nie GET)
2. Pobiera dane (MCUID, wersja, status połączenia)
3. Aktualizuje UI z poprawnymi wartościami
4. Pokazuje "✓ Zarejestrowane" i "Aktywne" gdy RadServ działa

---

## 🐛 **GDY COKOLWIEK NIE DZIAŁA:**

Jeśli nadal widzisz "Nie połączono":

1. **Sprawdź konsolę DevTools (F12)** - czy są błędy?
2. **Sprawdź czy RadServ działa:**
   ```powershell
   Get-Service RADSRV
   ```
3. **Sprawdź czy możesz otworzyć menu diagnostyczne:**
   ```
   https://rad.mparagon.pl:10443/menu/diagnostics
   ```
4. **Zrestartuj Nexus POS** - czasami wymaga ponownego uruchomienia

---

**Status:** ✅ UKOŃCZONE  
**Przetestowane:** NIE (wymaga testu użytkownika)  
**Następny krok:** Użytkownik musi przetestować i potwierdzić naprawę
