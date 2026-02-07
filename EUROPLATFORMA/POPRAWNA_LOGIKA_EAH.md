# ✅ POPRAWNA LOGIKA EAH

## 🎯 Wyjaśnienie

### ❌ BŁĘDNE ZAŁOŻENIE (moje wcześniejsze):
```
EAH = pierwsze 12 cyfr z MCUID
```

### ✅ PRAWDA:
```
EAH = numer drukarki fiskalnej z DANYCH FIRMY
```

---

## 📊 Czym jest co?

### 1. **EAH (Numer drukarki fiskalnej)**
- **Źródło:** Dane firmy w ustawieniach fiskalnych
- **Przykład:** `123456` lub `000123456789`
- **Format w danych:** `"EAH 123456"` (z prefiksem) lub `"123456"` (same cyfry)
- **Lokalizacja:** 
  - `settings.fiscal.companyData.bgoNumber` (SQLite)
  - `company-data.json` (plik w AppData)

### 2. **MCUID (ID stanowiska w RadServ)**
- **Źródło:** Generowany przez RadServ podczas rejestracji
- **Przykład:** `737883797084000364990010`
- **Struktura:** `[12 cyfr nr drukarki] + [8 cyfr locationId] + [4 cyfry posNum]`
- **UWAGA:** Pierwsze 12 cyfr to numer seryjny drukarki **użyty podczas rejestracji**, NIE jest to EAH z danych firmy!

### 3. **Różnica EAH vs pierwsze 12 cyfr MCUID:**

```
Przykład 1:
- EAH w danych firmy:     123456
- MCUID:                  737883797084000364990010
                          └──────────┘
                          Numer seryjny drukarki z rejestracji
                          (NIE jest to EAH!)

Przykład 2:
- Zmieniam EAH na:        999999
- MCUID pozostaje:        737883797084000364990010
                          (nie zmienia się!)
```

---

## 🔧 POPRAWNA LOGIKA POBIERANIA EAH

### Priorytet 1: Plik `company-data.json`
```javascript
const companyDataResult = await window.electronAPI.loadCompanyData();
if (companyDataResult.success && companyDataResult.data && companyDataResult.data.eahNumber) {
    printerIdFromSettings = companyDataResult.data.eahNumber;  // np. "123456"
    console.log('[EuroplatformStatus] ✓ Numer EAH z pliku company-data.json:', printerIdFromSettings);
}
```

**Lokalizacja pliku:**
```
C:\Users\{user}\AppData\Roaming\nexus-pos\company-data.json
```

**Zawartość:**
```json
{
  "eahNumber": "123456",
  "bgoNumber": "EAH 123456",
  "source": "fiscal",
  "lastUpdate": "2026-02-01T12:00:00.000Z"
}
```

---

### Priorytet 2: Dane fiskalne (fallback)
```javascript
if (!printerIdFromSettings && settings.fiscal && settings.fiscal.companyData && settings.fiscal.companyData.bgoNumber) {
    const bgoNumber = settings.fiscal.companyData.bgoNumber;  // "EAH 123456"
    printerIdFromSettings = bgoNumber.replace(/[^0-9]/g, '');  // "123456"
    
    // Zapisz do pliku dla przyszłości
    await window.electronAPI.saveCompanyData({
        eahNumber: printerIdFromSettings,
        bgoNumber: bgoNumber,
        source: 'fiscal'
    });
}
```

---

## 📂 Przepływ danych

### Pierwszy start (brak pliku):
```
1. Użytkownik wpisuje w ustawieniach fiskalnych: "EAH 123456"
   └─ Zapisane do: settings.fiscal.companyData.bgoNumber

2. Nexus uruchamia loadConnectionData()
   └─ Odczytuje: fiscal.companyData.bgoNumber = "EAH 123456"
   └─ Parsuje: "123456"
   └─ Zapisuje do: company-data.json

3. Modal wyświetla: EAH = 123456 ✅
```

### Kolejne uruchomienia:
```
1. Nexus uruchamia loadConnectionData()
   └─ Odczytuje: company-data.json
   └─ eahNumber = "123456"

2. Modal wyświetla: EAH = 123456 ✅
```

---

## 🔍 MCUID służy TYLKO do:

### 1. locationId (8 cyfr: pozycje 12-20)
```javascript
const locationPart1 = mcuid.substring(12, 18);  // "000364"
const locationPart2 = mcuid.substring(18, 20);  // "99"
const locationId = parseInt(locationPart1 + locationPart2, 10);  // 36499
```

### 2. posNum (4 cyfry: pozycje 20-24)
```javascript
const posNumPadded = mcuid.substring(20, 24);  // "0010"
const posNum = parseInt(posNumPadded, 10);     // 10
```

### 3. Weryfikacja rejestracji
```javascript
const isRegistered = mcuid && mcuid !== '000000000000000000000000';
```

---

## ✅ Podsumowanie

| Co | Skąd pochodzi | Przykład |
|---|---|---|
| **EAH** | Dane firmy (fiscal) | `123456` |
| **locationId** | MCUID (cyfry 12-20) | `36499` |
| **posNum** | MCUID (cyfry 20-24) | `10` |
| **MCUID** | RadServ (podczas rejestracji) | `737883797084000364990010` |

---

## 🧪 Test

### Sprawdzenie EAH:
1. Ustaw w danych fiskalnych: `EAH 123456`
2. Restart Nexus
3. Otwórz modal EuroPlatform → zakładka "Status"
4. **Oczekiwany rezultat:** Numer EAH = `123456`

### Sprawdzenie pliku:
```bash
type C:\Users\{user}\AppData\Roaming\nexus-pos\company-data.json
```

**Powinien zawierać:**
```json
{
  "eahNumber": "123456",
  "bgoNumber": "EAH 123456",
  "source": "fiscal",
  "lastUpdate": "2026-02-01T..."
}
```

---

**Data:** 2026-02-01  
**Status:** ✅ Naprawione - EAH ZAWSZE z danych firmy, NIE z MCUID!
