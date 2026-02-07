# System Zapisu Danych Firmy (EAH)

## 📝 Opis

System automatycznego zapisu danych firmy (w tym numeru EAH) do pliku `company-data.json` w katalogu `AppData\Roaming\nexus-pos\`.

---

## 🎯 Cel

Zapewnić, że numer EAH (numer drukarki fiskalnej/BGO) jest zawsze dostępny dla modułów Nexus POS, w tym modułu EuroPlatform, bez konieczności ręcznego wprowadzania go w każdym module.

---

## 📂 Lokalizacja Pliku

```
C:\Users\{user}\AppData\Roaming\nexus-pos\company-data.json
```

---

## 📊 Struktura Pliku

```json
{
  "eahNumber": "123456",
  "bgoNumber": "EAH 123456",
  "source": "fiscal",
  "companyName": "Moja Firma Sp. z o.o.",
  "nip": "123-456-78-90",
  "address": "ul. Przykładowa 1, 00-000 Warszawa",
  "lastUpdate": "2026-02-01T12:30:45.123Z"
}
```

### Pola:

| Pole | Typ | Opis |
|------|-----|------|
| `eahNumber` | string | Numer EAH (same cyfry, np. "123456") |
| `bgoNumber` | string | Numer BGO z prefiksem (np. "EAH 123456") |
| `source` | string | Źródło danych ("fiscal", "manual", "mcuid") |
| `companyName` | string | Nazwa firmy |
| `nip` | string | NIP firmy |
| `address` | string | Adres firmy |
| `lastUpdate` | string | Data ostatniej aktualizacji (ISO 8601) |

---

## 🔧 Implementacja

### 1. Backend (`main.js`)

#### Handler `save-company-data`:
```javascript
ipcMain.handle('save-company-data', async (event, companyData) => {
    try {
        const appDataPath = app.getPath('userData');
        const companyDataPath = path.join(appDataPath, 'company-data.json');
        
        await fs.writeFile(
            companyDataPath, 
            JSON.stringify(companyData, null, 2), 
            'utf8'
        );
        
        console.log('[Main] ✅ Dane firmy zapisane do:', companyDataPath);
        return { success: true, path: companyDataPath };
    } catch (error) {
        console.error('[Main] ❌ Błąd zapisu danych firmy:', error);
        return { success: false, error: error.message };
    }
});
```

#### Handler `load-company-data`:
```javascript
ipcMain.handle('load-company-data', async () => {
    try {
        const appDataPath = app.getPath('userData');
        const companyDataPath = path.join(appDataPath, 'company-data.json');
        
        const fileContent = await fs.readFile(companyDataPath, 'utf8');
        const companyData = JSON.parse(fileContent);
        
        console.log('[Main] ✅ Dane firmy wczytane z:', companyDataPath);
        return { success: true, data: companyData };
    } catch (error) {
        if (error.code === 'ENOENT') {
            console.log('[Main] ℹ️  Plik company-data.json nie istnieje jeszcze');
        } else {
            console.error('[Main] ❌ Błąd odczytu danych firmy:', error);
        }
        return { success: false, error: error.message };
    }
});
```

### 2. Preload (`preload.js`)

```javascript
contextBridge.exposeInMainWorld('electronAPI', {
    // ... inne API ...
    saveCompanyData: (companyData) => ipcRenderer.invoke('save-company-data', companyData),
    loadCompanyData: () => ipcRenderer.invoke('load-company-data'),
});
```

### 3. Frontend (`js/fiscal-settings.js`)

W funkcji `save()`, po zapisie ustawień fiskalnych:

```javascript
// ✅ ZAPISZ DANE FIRMY DO company-data.json (jeśli istnieją)
if (fiscalSettings.companyData && fiscalSettings.companyData.bgoNumber) {
    try {
        const bgoNumber = fiscalSettings.companyData.bgoNumber;
        const eahNumber = bgoNumber.replace(/[^0-9]/g, '');  // Usuń "EAH " i zostaw tylko cyfry
        
        await window.electronAPI.saveCompanyData({
            eahNumber: eahNumber,
            bgoNumber: bgoNumber,
            source: 'fiscal',
            companyName: fiscalSettings.companyData.name || '',
            nip: fiscalSettings.companyData.nip || '',
            address: fiscalSettings.companyData.address || '',
            lastUpdate: new Date().toISOString()
        });
        
        console.log('[FiscalSettings] ✅ Dane firmy (EAH) zapisane do company-data.json');
    } catch (companyDataError) {
        console.warn('[FiscalSettings] ⚠️ Nie udało się zapisać danych firmy do pliku:', companyDataError);
    }
}
```

### 4. Użycie w EuroPlatform (`js/europlatform-status.js`)

W funkcji `loadConnectionData()`:

```javascript
// PRIORYTET 1: Odczytaj z pliku company-data.json
try {
    const companyDataResult = await window.electronAPI.loadCompanyData();
    if (companyDataResult.success && companyDataResult.data && companyDataResult.data.eahNumber) {
        printerIdFromSettings = companyDataResult.data.eahNumber;
        printerIdFromFiscal = true;
        console.log('[EuroplatformStatus] ✓ Numer EAH z pliku company-data.json:', printerIdFromSettings);
    }
} catch (e) {
    console.warn('[EuroplatformStatus] Nie udało się odczytać company-data.json:', e);
}

// PRIORYTET 2 (Fallback): Pobierz z danych fiskalnych
if (!printerIdFromSettings && settings.fiscal && settings.fiscal.companyData && settings.fiscal.companyData.bgoNumber) {
    const bgoNumber = settings.fiscal.companyData.bgoNumber;
    printerIdFromSettings = bgoNumber.replace(/[^0-9]/g, '');
    printerIdFromFiscal = true;
    
    // Zapisz do pliku dla przyszłości
    await window.electronAPI.saveCompanyData({
        eahNumber: printerIdFromSettings,
        bgoNumber: bgoNumber,
        source: 'fiscal'
    });
}
```

---

## 🔄 Przepływ Danych

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Użytkownik otwiera Ustawienia → Fiskalne                │
│    - Wprowadza dane firmy (w tym numer EAH)                 │
│    - Klika "Zapisz"                                         │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. FiscalSettingsModule.save()                              │
│    - Zapisuje do AppState.settings.fiscal.companyData       │
│    - Wywołuje window.electronAPI.saveSettings()             │
│    - Wykrywa companyData.bgoNumber                          │
│    - Wywołuje window.electronAPI.saveCompanyData()          │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. Backend (main.js)                                        │
│    - Odbiera dane przez IPC                                 │
│    - Zapisuje do company-data.json                          │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. Moduły (np. EuroPlatform)                                │
│    - Wywołują window.electronAPI.loadCompanyData()          │
│    - Odczytują eahNumber z pliku                            │
│    - Używają w swoich funkcjach                             │
└─────────────────────────────────────────────────────────────┘
```

---

## ✅ Zalety

1. **Centralizacja danych**: Jeden plik z danymi firmy, używany przez wszystkie moduły
2. **Persystencja**: Dane przetrwają restart aplikacji
3. **Fallback**: Jeśli plik nie istnieje, dane są pobierane z SQLite i zapisywane do pliku
4. **Prosta struktura**: JSON, łatwy do edycji i debugowania
5. **Zgodność**: Działa z istniejącym systemem ustawień fiskalnych

---

## 🧪 Testowanie

### Test 1: Zapis danych

1. Otwórz Nexus POS
2. Przejdź do: Ustawienia → Fiskalne
3. Wprowadź dane firmy:
   - Nazwa firmy: "Test Sp. z o.o."
   - NIP: "123-456-78-90"
   - **Numer BGO: "EAH 123456"**
4. Kliknij "Zapisz"
5. Sprawdź konsolę - powinien pojawić się log:
   ```
   [FiscalSettings] ✅ Dane firmy (EAH) zapisane do company-data.json: { eahNumber: '123456', bgoNumber: 'EAH 123456' }
   ```

### Test 2: Odczyt danych

1. Otwórz PowerShell:
   ```powershell
   type "$env:APPDATA\nexus-pos\company-data.json"
   ```
2. Powinien wyświetlić:
   ```json
   {
     "eahNumber": "123456",
     "bgoNumber": "EAH 123456",
     "source": "fiscal",
     "companyName": "Test Sp. z o.o.",
     "nip": "123-456-78-90",
     "address": "",
     "lastUpdate": "2026-02-01T..."
   }
   ```

### Test 3: Użycie w EuroPlatform

1. Otwórz Nexus POS
2. Przejdź do: Ustawienia → EuroPlatform → Status
3. Sprawdź czy pole "Numer EAH" jest wypełnione wartością "123456"
4. Sprawdź konsolę - powinien pojawić się log:
   ```
   [EuroplatformStatus] ✓ Numer EAH z pliku company-data.json: 123456
   ```

---

## 📅 Data Implementacji

**2026-02-01**

---

## 📝 Changelog

- **2026-02-01**: Utworzenie systemu zapisu danych firmy do `company-data.json`
  - Dodano handlery IPC w `main.js`
  - Dodano API w `preload.js`
  - Dodano automatyczny zapis w `js/fiscal-settings.js`
  - Dodano odczyt w `js/europlatform-status.js`
  - Dodano dokumentację
