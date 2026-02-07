# Naprawa Błędnego Pobierania EAH

## 📋 Problem

**Raport:**  
> "EAH się nieprawoidłowo pobiera. Powinien być EAH 123456"

**Przyczyna:**  
Logika w `js/europlatform-status.js` błędnie priorytetowała EAH:
1. ❌ **PRIORYTET 1 (BŁĘDNY):** EAH z MCUID (pierwsze 12 cyfr) - "737883797084"
2. ✅ **PRIORYTET 2:** company-data.json
3. ✅ **PRIORYTET 3:** fiscal.companyData.bgoNumber - "123456"

### Błędne Założenie:
```
MCUID: 737883797084000364990010
       └──────────┘
       Myślałem że to EAH
```

### Prawda:
- **EAH to numer drukarki fiskalnej z DANYCH FIRMY** (np. "123456")
- **Pierwsze 12 cyfr MCUID to numer seryjny drukarki używany podczas rejestracji**
- **To NIE jest EAH!**

---

## 🔧 Rozwiązanie

### 1. Poprawiona Logika Priorytetów

```javascript
// PRIORYTET 1: company-data.json
let printerIdFromSettings = null;
let printerIdFromFiscal = false;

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

// PRIORYTET 2 (Fallback): Dane fiskalne
if (!printerIdFromSettings && settings.fiscal && settings.fiscal.companyData && settings.fiscal.companyData.bgoNumber) {
    const bgoNumber = settings.fiscal.companyData.bgoNumber;
    printerIdFromSettings = bgoNumber.replace(/[^0-9]/g, '');
    printerIdFromFiscal = true;
    
    // Zapisz do pliku dla przyszłości
    try {
        await window.electronAPI.saveCompanyData({
            eahNumber: printerIdFromSettings,
            bgoNumber: bgoNumber,
            source: 'fiscal'
        });
        console.log('[EuroplatformStatus] ✓ EAH zapisany do company-data.json');
    } catch (e) {
        console.warn('[EuroplatformStatus] Nie udało się zapisać EAH do pliku:', e);
    }
}
```

---

### 2. Dodany System Zapisu Danych Firmy

#### Lokalizacja pliku:
```
C:\Users\{user}\AppData\Roaming\nexus-pos\company-data.json
```

#### Zawartość:
```json
{
  "eahNumber": "123456",
  "bgoNumber": "EAH 123456",
  "source": "fiscal",
  "companyName": "Moja Firma",
  "nip": "123-456-78-90",
  "address": "ul. Przykładowa 1",
  "lastUpdate": "2026-02-01T12:00:00.000Z"
}
```

#### Automatyczny zapis w `js/fiscal-settings.js`:
```javascript
// W funkcji save(), po zapisie ustawień fiskalnych:
if (fiscalSettings.companyData && fiscalSettings.companyData.bgoNumber) {
    try {
        const bgoNumber = fiscalSettings.companyData.bgoNumber;
        const eahNumber = bgoNumber.replace(/[^0-9]/g, '');
        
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
        console.warn('[FiscalSettings] ⚠️ Nie udało się zapisać danych firmy:', companyDataError);
    }
}
```

---

### 3. Usunięto Błędne Parsowanie EAH z MCUID

#### Przed (`js/radsrv-client.js`):
```javascript
// ❌ BŁĄD!
const printerId = mcuid.substring(0, 12);  // "737883797084"
return {
    mcuid: mcuid,
    printerId: printerId,  // To NIE jest EAH!
    locationId: parsedLocationId,
    posNum: posNum,
    // ...
};
```

#### Po:
```javascript
// ✅ POPRAWNE
// UWAGA: Pierwsze 12 cyfr to numer seryjny drukarki z rejestracji
// To NIE jest EAH z danych firmy! EAH pochodzi z fiscal.companyData.bgoNumber
const locationPart1 = mcuid.substring(12, 18);
const locationPart2 = mcuid.substring(18, 20);
const posNumPadded = mcuid.substring(20, 24);

parsedLocationId = parseInt(locationPart1 + locationPart2, 10).toString();
posNum = parseInt(posNumPadded, 10).toString();

return {
    mcuid: mcuid,
    // ✅ Usunięto printerId - to było błędne założenie
    locationId: parsedLocationId,
    posNum: posNum,
    // ...
};
```

---

## 📊 Wyjaśnienie: EAH vs MCUID

| Co | Opis | Przykład | Źródło |
|---|---|---|---|
| **EAH** | Numer drukarki fiskalnej/BGO | `123456` | Dane firmy (fiscal.companyData.bgoNumber) |
| **MCUID** | ID stanowiska w RadServ | `737883797084000364990010` | RadServ (podczas rejestracji) |
| **Nr seryjny drukarki** | Pierwsze 12 cyfr MCUID | `737883797084` | MCUID (cyfry 0-12) - **NIE jest to EAH!** |
| **Location ID** | ID lokacji | `36499` | MCUID (cyfry 12-20) |
| **POS Number** | Numer stanowiska | `10` | MCUID (cyfry 20-24) |

### Kluczowa różnica:
```
MCUID: 737883797084 00036499 0010
       └──────────┘ └──────┘ └──┘
       Nr seryjny  Location  POS
       drukarki    ID        Num
       (z rejestr.)

EAH:   123456
       └──────┘
       Z danych firmy (fiscal.companyData.bgoNumber)
```

---

## 🔄 Przepływ Danych

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Użytkownik wpisuje w ustawieniach fiskalnych:           │
│    Numer BGO: "EAH 123456"                                  │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. FiscalSettingsModule.save()                              │
│    - Zapisuje do fiscal.companyData.bgoNumber               │
│    - Wywołuje saveCompanyData() → company-data.json         │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. EuroplatformStatus.loadConnectionData()                  │
│    - Odczytuje z company-data.json → eahNumber: "123456"    │
│    - Wyświetla w modalu: Numer EAH = 123456 ✅              │
└─────────────────────────────────────────────────────────────┘
```

---

## ✅ Rezultat

### Przed:
```
Modal EuroPlatform:
  Numer EAH: 737883797084 ❌ (z MCUID, błędnie!)
```

### Po:
```
Modal EuroPlatform:
  Numer EAH: 123456 ✅ (z danych firmy, poprawnie!)
```

---

## 🧪 Test

1. **Ustaw w ustawieniach fiskalnych:** `"EAH 123456"`
2. **Zapisz ustawienia fiskalne**
3. **Sprawdź plik:**
   ```powershell
   type "$env:APPDATA\nexus-pos\company-data.json"
   ```
   **Oczekiwany wynik:**
   ```json
   {
     "eahNumber": "123456",
     "bgoNumber": "EAH 123456",
     "source": "fiscal",
     ...
   }
   ```
4. **Otwórz modal EuroPlatform → Status**
5. **Sprawdź pole "Numer EAH":** Powinno być `123456` ✅

---

## 📚 Powiązana Dokumentacja

- `POPRAWNA_LOGIKA_EAH.md` - Szczegółowe wyjaśnienie logiki
- `SYSTEM_ZAPISU_DANYCH_FIRMY.md` - Opis systemu zapisu do pliku
- `CHANGELOG_NAPRAWY_2026-02-01_v2.md` - Pełny changelog

---

**Data:** 2026-02-01  
**Status:** ✅ Naprawione - EAH zawsze z danych firmy!
