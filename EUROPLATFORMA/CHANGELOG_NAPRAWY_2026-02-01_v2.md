# Changelog Naprawy EuroPlatform - 2026-02-01 (v2)

## 🐛 Główny Problem

**Raport użytkownika:**
> "EAH się nieprawoidłowo pobiera. Kurwa nie rozumiesz. MCUID się nie zmienia. NUMER EAH pochodzi z danych firmy, i stanowi numer/kod kasy fiskalnej w nexusie jest teraz aktualnie ustawiony na EAH 123456. Kazałem Ci abyś zapisywał do pliku dane firmowe i potem z tego pliku pobierał dane..."

### Analiza:
- **Błędne założenie (moje wcześniejsze):** Myślałem że pierwsze 12 cyfr MCUID to numer EAH
- **Prawda:** EAH = numer drukarki fiskalnej z DANYCH FIRMY (np. "EAH 123456")
- **MCUID:** To ID stanowiska generowane przez RadServ, NIE ma nic wspólnego z EAH!

---

## ✅ Zmiany

### 1. Poprawiona Logika Pobierania EAH (`js/europlatform-status.js`)

#### Przed:
```javascript
// BŁĘDNE: EAH z MCUID (priorytet 1)
if (isRegistered && euroSettings.mcuid && euroSettings.mcuid.length === 24) {
    const eahFromMcuid = euroSettings.mcuid.substring(0, 12);  // ❌ TO JEST BŁĄD!
    printerIdFromSettings = eahFromMcuid;
}

// Priorytet 2: company-data.json
// Priorytet 3: fiscal settings
```

#### Po:
```javascript
// PRIORYTET 1: Plik company-data.json
const companyDataResult = await window.electronAPI.loadCompanyData();
if (companyDataResult.success && companyDataResult.data && companyDataResult.data.eahNumber) {
    printerIdFromSettings = companyDataResult.data.eahNumber;
    printerIdFromFiscal = true;
}

// PRIORYTET 2 (Fallback): Dane fiskalne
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

### 2. Poprawione Parsowanie MCUID (`js/radsrv-client.js`)

#### Przed:
```javascript
// Parsowanie MCUID: 737883797084 00036499 0010
// 12 cyfr: printerId (EAH)  ❌ BŁĄD!
let printerId = mcuid.substring(0, 12);
```

#### Po:
```javascript
// Parsowanie MCUID: 737883797084 00036499 0010
// 12 cyfr: numer seryjny drukarki (używany w MCUID, NIE jest to EAH!)
// ✅ USUNIĘTO parsowanie "printerId" - to nie jest EAH!

// MCUID służy TYLKO do:
// - locationId (8 cyfr: pozycje 12-20)
// - posNum (4 cyfry: pozycje 20-24)
```

---

### 3. Dodany System Zapisu Danych Firmy

#### `js/fiscal-settings.js` - funkcja `save()`:
```javascript
// ✅ ZAPISZ DANE FIRMY DO company-data.json (jeśli istnieją)
if (fiscalSettings.companyData && fiscalSettings.companyData.bgoNumber) {
    try {
        const bgoNumber = fiscalSettings.companyData.bgoNumber;
        const eahNumber = bgoNumber.replace(/[^0-9]/g, '');  // Usuń "EAH "
        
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

### 4. Aktualizowany Skrypt Testowy (`test-radsrv-connection.js`)

#### Dodane:
- Sekcja "TEST 6: Company Data JSON (EAH)"
- Wyraźne rozróżnienie między:
  - **EAH** (z company-data.json) = numer drukarki fiskalnej z danych firmy
  - **Numer seryjny drukarki** (z MCUID) = używany tylko w MCUID, NIE jest to EAH!

#### Nowy output:
```
💵 EAH (Numer drukarki fiskalnej):
   ✅ EAH z danych firmy:  123456
      (Format pełny:      EAH 123456)
      Źródło:             fiscal

📋 Dane z diagnostyki HTML:
   MCUID:                  737883797084000364990010
   ℹ️  Nr drukarki (MCUID):  737883797084
      (To NIE jest EAH! To numer seryjny z rejestracji)
   ID Lokacji:             36499
   Numer stanowiska:       10
```

---

## 📚 Nowa Dokumentacja

### 1. `EUROPLATFORMA/POPRAWNA_LOGIKA_EAH.md`
- Wyjaśnienie różnicy między EAH a MCUID
- Poprawna logika pobierania EAH
- Przykłady i testy

### 2. `EUROPLATFORMA/SYSTEM_ZAPISU_DANYCH_FIRMY.md`
- Opis systemu zapisu danych firmy do `company-data.json`
- Implementacja backend + frontend
- Przepływ danych
- Instrukcje testowania

---

## 🔍 Podsumowanie

| Co | Skąd pochodzi | Przykład |
|---|---|---|
| **EAH** | Dane firmy (fiscal.companyData.bgoNumber) | `123456` |
| **locationId** | MCUID (cyfry 12-20) | `36499` |
| **posNum** | MCUID (cyfry 20-24) | `10` |
| **MCUID** | RadServ (podczas rejestracji) | `737883797084000364990010` |
| **Nr seryjny drukarki** | MCUID (cyfry 0-12) | `737883797084` (NIE jest to EAH!) |

---

## ✅ Status

- [x] Poprawiona logika pobierania EAH w `europlatform-status.js`
- [x] Usunięto błędne parsowanie EAH z MCUID w `radsrv-client.js`
- [x] Dodano zapis danych firmy w `fiscal-settings.js`
- [x] Zaktualizowano skrypt testowy `test-radsrv-connection.js`
- [x] Utworzono dokumentację `POPRAWNA_LOGIKA_EAH.md`
- [x] Utworzono dokumentację `SYSTEM_ZAPISU_DANYCH_FIRMY.md`

---

## 🧪 Następne Kroki (dla użytkownika)

1. **Restart Nexus POS**
2. **Otwórz Ustawienia → Fiskalne**
3. **Sprawdź czy numer BGO to "EAH 123456"**
4. **Kliknij "Zapisz"** (żeby utworzyć plik company-data.json)
5. **Otwórz modal EuroPlatform → Status**
6. **Sprawdź czy pole "Numer EAH" = "123456"**
7. **Uruchom skrypt testowy:**
   ```bash
   node test-radsrv-connection.js
   ```

---

**Data:** 2026-02-01  
**Autor:** AI Assistant  
**Status:** ✅ Naprawione - EAH ZAWSZE z danych firmy, NIE z MCUID!
