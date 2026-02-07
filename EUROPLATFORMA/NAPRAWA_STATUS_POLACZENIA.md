# 🔌 Naprawa: Status połączenia i wyświetlanie danych konfiguracyjnych

## 📋 Problem
Użytkownik zgłosił:
1. **Status "Połączono" powinien się wyświetlać TYLKO gdy stanowisko jest zarejestrowane** (zgodnie ze stroną diagnostyczną RadServ: https://rad.mparagon.pl:10443/menu/diagnostics)
2. **W danych konfiguracyjnych brakuje ID Lokacji, PIN i Token**
3. **Dane muszą być zapisywane do pliku konfiguracyjnego podczas rejestracji**

### Poprzednie zachowanie:
- ❌ Status "Połączono" wyświetlał się gdy RadServ odpowiadał (nawet bez rejestracji)
- ❌ W sekcji "Dane Konfiguracyjne" brakowało ID Lokacji i PIN
- ✅ Dane były zapisywane do `settings.europlatform` (SQLite)
- ✅ Token i klucz były zapisywane do plików per stanowisko

---

## ✅ Rozwiązanie

### 1. Zmiana logiki statusu połączenia

**Przed:**
```javascript
if (status.available) {
    connectionData.isConnected = true;  // ❌ Zawsze true gdy RadServ odpowiada
    connectionData.mcuid = status.mcuid || connectionData.mcuid;
    connectionData.isRegistered = status.mcuid && status.mcuid !== '000000000000000000000000';
}
```

**Po:**
```javascript
if (status.available) {
    connectionData.radsrvVersion = status.version || 'N/A';
    connectionData.mcuid = status.mcuid || connectionData.mcuid;
    connectionData.isRegistered = status.mcuid && status.mcuid !== '000000000000000000000000';
    
    // ✅ Status "Połączono" TYLKO gdy stanowisko jest zarejestrowane
    connectionData.isConnected = connectionData.isRegistered;
    connectionData.lastSyncTime = Date.now();
}
```

**Rezultat:**
- ✅ Status "Aktywne" / "Połączony" → **TYLKO gdy stanowisko ma MCUID** (jest zarejestrowane)
- ✅ Status "Brak połączenia" / "Rozłączony" → gdy RadServ nie odpowiada **LUB** stanowisko nie jest zarejestrowane

---

### 2. Rozszerzenie sekcji "Dane Konfiguracyjne"

**Przed:**
```html
<div class="ep-config-grid">
    <div class="ep-status-item">
        <span class="ep-label">Numer EAH:</span>
        <span class="ep-value mono">${connectionData.printerId || 'Nie ustawiono'}</span>
    </div>
    <div class="ep-status-item">
        <span class="ep-label">ID Lokacji:</span>
        <span class="ep-value">${connectionData.locationId || 'Nie ustawiono'}</span>
    </div>
    <div class="ep-status-item">
        <span class="ep-label">Vendor Code:</span>
        <span class="ep-value mono">INSFT</span>
    </div>
    <div class="ep-status-item">
        <span class="ep-label">Token:</span>
        <span class="ep-value ${connectionData.token ? 'success' : 'danger'}">
            ${connectionData.token ? '✓ Zapisany' : '✗ Brak'}
        </span>
    </div>
</div>
```

**Po:**
```html
<div class="ep-config-grid">
    <div class="ep-status-item">
        <span class="ep-label">Numer EAH:</span>
        <span class="ep-value mono" id="ep-config-eah">${connectionData.printerId || 'Nie ustawiono'}</span>
    </div>
    <div class="ep-status-item">
        <span class="ep-label">ID Lokacji:</span>
        <span class="ep-value" id="ep-config-location">${connectionData.locationId || 'Nie ustawiono'}</span>
    </div>
    <div class="ep-status-item">
        <span class="ep-label">PIN:</span>
        <span class="ep-value mono" id="ep-config-pin">${connectionData.pin ? '•'.repeat(connectionData.pin.length) : 'Nie ustawiono'}</span>
    </div>
    <div class="ep-status-item">
        <span class="ep-label">Token:</span>
        <span class="ep-value ${connectionData.token ? 'success' : 'danger'}" id="ep-config-token">
            ${connectionData.token ? '✓ Zapisany' : '✗ Brak'}
        </span>
    </div>
    <div class="ep-status-item">
        <span class="ep-label">Vendor Code:</span>
        <span class="ep-value mono">INSFT</span>
    </div>
</div>
```

**Zmiany:**
- ✅ Dodano **ID** do wszystkich elementów (`ep-config-eah`, `ep-config-location`, `ep-config-pin`, `ep-config-token`)
- ✅ Dodano pole **PIN** (wyświetlane jako kropki: `••••`)
- ✅ Vendor Code przeniesiony na koniec

---

### 3. Aktualizacja danych konfiguracyjnych w `updateStatusDetails()`

Dodano kod aktualizujący dane konfiguracyjne:

```javascript
// === DANE KONFIGURACYJNE (zakładka Status) ===
const configEahEl = document.getElementById('ep-config-eah');
if (configEahEl) {
    configEahEl.textContent = connectionData.printerId || 'Nie ustawiono';
}

const configLocationEl = document.getElementById('ep-config-location');
if (configLocationEl) {
    configLocationEl.textContent = connectionData.locationId || 'Nie ustawiono';
}

const configPinEl = document.getElementById('ep-config-pin');
if (configPinEl) {
    configPinEl.textContent = connectionData.pin ? '•'.repeat(connectionData.pin.length) : 'Nie ustawiono';
}

const configTokenEl = document.getElementById('ep-config-token');
if (configTokenEl) {
    configTokenEl.textContent = connectionData.token ? '✓ Zapisany' : '✗ Brak';
    configTokenEl.className = `ep-value ${connectionData.token ? 'success' : 'danger'}`;
}
```

---

## 📁 Mechanizm zapisu danych

### 1. Zapis do SQLite (główne ustawienia)

**Funkcja:** `saveConnectionData()` (linia 116-139)

```javascript
async function saveConnectionData() {
    try {
        const settings = await window.electronAPI.getSettings();
        settings.europlatform = {
            ...settings.europlatform,
            mcuid: connectionData.mcuid,
            mpuid: connectionData.mpuid,
            printerId: connectionData.printerId,
            locationId: connectionData.locationId,
            posNum: connectionData.posNum,
            pin: connectionData.pin,
            vendorCode: connectionData.vendorCode,
            environment: connectionData.environment,
            lastSyncTime: connectionData.lastSyncTime,
            token: connectionData.token,
            cryptoKey: connectionData.cryptoKey
        };
        
        await window.electronAPI.saveSettings(settings);
        console.log('[EuroplatformStatus] Zapisano dane');
    } catch (error) {
        console.error('[EuroplatformStatus] Błąd zapisu danych:', error);
    }
}
```

**Lokalizacja:** SQLite database → tabela `settings` → klucz `europlatform`

---

### 2. Zapis tokenów per stanowisko (pliki)

**Funkcja:** `window.electronAPI.saveEuroplatformCredentials()` (wywoływana w `handleRegisterStation()`)

**Handler w main.js:** `save-europlatform-credentials` (linia 9519-9578)

```javascript
ipcMain.handle('save-europlatform-credentials', async (event, { stationNumber, token, cryptoKey, mpuid }) => {
    const userDataPath = app.getPath('userData');
    const stationFolder = path.join(userDataPath, 'RAD3', `stanowisko_${stationNumber}`);
    
    // Tworzy pliki:
    // - rad3_token.dat (token JWT w base64)
    // - rad3_cryptokey.dat (klucz w hex)
    // - info.json (MPUID, data utworzenia)
});
```

**Lokalizacja plików:**
```
C:\Users\{user}\AppData\Roaming\nexus-pos\RAD3\stanowisko_{posNum}\
├── rad3_token.dat         (token JWT w base64)
├── rad3_cryptokey.dat     (klucz kryptograficzny w hex)
└── info.json              (MPUID, createdAt)
```

**Przykład:**
```
C:\Users\szymo\AppData\Roaming\nexus-pos\RAD3\stanowisko_1\
├── rad3_token.dat
├── rad3_cryptokey.dat
└── info.json
```

---

### 3. Synchronizacja z Firestore (opcjonalna)

Dane są również synchronizowane z Firestore Cloud (jeśli skonfigurowano):

**Ścieżka Firestore:**
```
clients/{clientId}/stores/{storeId}/terminals/{terminalId}/settings/all
```

**Struktura:**
```json
{
    "europlatform": {
        "mcuid": "...",
        "mpuid": "...",
        "printerId": "...",
        "locationId": "...",
        "posNum": "1",
        "pin": "****",
        "token": "...",
        "cryptoKey": "...",
        "lastSyncTime": 1738435200000
    }
}
```

---

## 🎯 Rezultat

### Gdy stanowisko NIE jest zarejestrowane:
- ❌ Status: **"Brak połączenia"** (czerwony)
- ❌ Stan rejestracji: **"✗ Niezarejestrowane"** (czerwony)
- ❌ Token: **"✗ Brak"** (czerwony)
- ℹ️ Dane konfiguracyjne: mogą być częściowo wypełnione (EAH, ID Lokacji)

### Gdy stanowisko JEST zarejestrowane:
- ✅ Status: **"Aktywne"** / **"Połączony"** (zielony)
- ✅ Stan rejestracji: **"✓ Zarejestrowane"** (zielony)
- ✅ Token: **"✓ Zapisany"** (zielony)
- ✅ Dane konfiguracyjne: **wszystkie pola wypełnione**
  - Numer EAH: `123456789012`
  - ID Lokacji: `123456`
  - PIN: `••••`
  - Token: `✓ Zapisany`
  - Vendor Code: `INSFT`

---

## 📝 Pliki zmodyfikowane
- `js/europlatform-status.js` (linie: 962-968, 205-233, 1164-1197)

---

## 🧪 Testowanie

### Test 1: Stanowisko niezarejestrowane
1. Usuń pliki z `AppData\Roaming\nexus-pos\RAD3\`
2. Wyczyść dane EuroPlatform w ustawieniach (SQLite)
3. Restart Nexus
4. Otwórz modal EuroPlatform → zakładka "Status"
5. **Oczekiwany rezultat:**
   - Status: **"Brak połączenia"** (czerwony)
   - Stan rejestracji: **"✗ Niezarejestrowane"** (czerwony)
   - Token: **"✗ Brak"** (czerwony)

### Test 2: Rejestracja stanowiska
1. Przejdź do zakładki "Rejestracja"
2. Wypełnij dane (EAH, ID Lokacji, Numer stanowiska, PIN)
3. Kliknij "Zarejestruj stanowisko"
4. Poczekaj na restart RadServ (~20 sekund)
5. **Oczekiwany rezultat:**
   - Powiadomienie: "Stanowisko zarejestrowane pomyślnie!"
   - Status: **"Aktywne"** (zielony)
   - Stan rejestracji: **"✓ Zarejestrowane"** (zielony)
   - Token: **"✓ Zapisany"** (zielony)
   - Dane konfiguracyjne: wszystkie pola wypełnione

### Test 3: Weryfikacja plików
1. Otwórz `C:\Users\{user}\AppData\Roaming\nexus-pos\RAD3\stanowisko_1\`
2. **Oczekiwany rezultat:**
   - Plik `rad3_token.dat` istnieje i zawiera token w base64
   - Plik `rad3_cryptokey.dat` istnieje i zawiera klucz w hex
   - Plik `info.json` istnieje i zawiera MPUID + datę utworzenia

### Test 4: Restart aplikacji
1. Zamknij Nexus
2. Uruchom ponownie
3. Otwórz modal EuroPlatform → zakładka "Status"
4. **Oczekiwany rezultat:**
   - Wszystkie dane załadowane z SQLite
   - Status: **"Aktywne"** (zielony)
   - Dane konfiguracyjne: wszystkie pola wypełnione

---

**Data naprawy:** 2026-02-01  
**Autor:** AI Assistant  
**Status:** ✅ Gotowe do testowania
