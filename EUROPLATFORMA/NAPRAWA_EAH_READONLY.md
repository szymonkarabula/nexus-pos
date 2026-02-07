# 🔒 Naprawa: Numer EAH jako readonly gdy pochodzi z danych firmy

## 📋 Problem
Użytkownik zgłosił, że jeśli w danych firmy jest ustawiony numer EAH (BGO), to w modalu EuroPlatform powinien być on **automatycznie przepisany** i **zablokowany do edycji**.

### Poprzednie zachowanie:
- ✅ Numer EAH był automatycznie kopiowany z `settings.fiscal.companyData.bgoNumber`
- ❌ Pole w modalu było edytowalne, co mogło prowadzić do niespójności danych

---

## ✅ Rozwiązanie

### 1. Dodano flagę `printerIdFromFiscal`
W `connectionData` dodano nowe pole:
```javascript
connectionData = {
    mcuid: null,
    mpuid: null,
    printerId: null,
    printerIdFromFiscal: false,  // ← NOWE: czy EAH pochodzi z danych firmy
    locationId: null,
    // ...
}
```

### 2. Ustawienie flagi podczas ładowania danych
```javascript
let printerIdFromSettings = euroSettings.printerId || null;
let printerIdFromFiscal = false;

if (!printerIdFromSettings && settings.fiscal && settings.fiscal.companyData && settings.fiscal.companyData.bgoNumber) {
    const bgoNumber = settings.fiscal.companyData.bgoNumber;
    printerIdFromSettings = bgoNumber.replace(/[^0-9]/g, '');
    printerIdFromFiscal = true;  // ← Flaga ustawiona na true
    console.log('[EuroplatformStatus] ✓ Numer EAH skopiowany z danych firmy:', printerIdFromSettings);
}
```

### 3. Zablokowanie pola w UI (2 miejsca w modalu)

#### A) Tab "Rejestracja" (linia ~360)
```html
<label for="ep-eah-number">
    Numer EAH (Numer Unikatowy Drukarki)
    <span class="required">*</span>
    ${connectionData.printerIdFromFiscal ? '<span style="color: #38a169; font-size: 0.85em;"> (automatycznie z danych firmy)</span>' : ''}
</label>
<input 
    type="text" 
    id="ep-eah-number" 
    class="ep-input ep-input-large ${connectionData.printerIdFromFiscal ? 'ep-input-readonly' : ''}" 
    value="${connectionData.printerId || ''}" 
    placeholder="000000000000"
    maxlength="12"
    pattern="[0-9]{12}"
    ${connectionData.printerIdFromFiscal ? 'readonly' : ''}
/>
<small class="ep-hint">
    ${connectionData.printerIdFromFiscal 
        ? '✓ Numer EAH został automatycznie skopiowany z ustawień fiskalnych. Aby go zmienić, zaktualizuj dane firmy w ustawieniach fiskalnych.' 
        : '12-cyfrowy numer unikatowy (wyświetlany jako "Numer EAH" w drukarce fiskalnej)'}
</small>
```

#### B) Tab "Rejestracja" - krok 1 (linia ~474)
Identyczna zmiana jak powyżej.

### 4. Zablokowanie edycji w event listenerze
```javascript
if (eahInput) {
    // Jeśli EAH pochodzi z danych firmy - zablokuj edycję
    if (connectionData.printerIdFromFiscal) {
        eahInput.readOnly = true;
        eahInput.classList.add('ep-input-readonly');
    }
    
    eahInput.addEventListener('input', () => {
        // Nie pozwól na edycję jeśli EAH pochodzi z danych firmy
        if (!connectionData.printerIdFromFiscal) {
            connectionData.printerId = eahInput.value.trim();
            validateAndEnableButton();
        }
    });
}
```

---

## 🎯 Rezultat

### Gdy numer EAH pochodzi z danych firmy:
- ✅ Pole jest **readonly** (szare tło, nie można edytować)
- ✅ Label pokazuje **(automatycznie z danych firmy)** w zielonym kolorze
- ✅ Hint wyświetla: *"✓ Numer EAH został automatycznie skopiowany z ustawień fiskalnych. Aby go zmienić, zaktualizuj dane firmy w ustawieniach fiskalnych."*
- ✅ Event listener blokuje próby edycji

### Gdy numer EAH NIE pochodzi z danych firmy:
- ✅ Pole jest **edytowalne** (normalne tło)
- ✅ Label bez dodatkowego tekstu
- ✅ Hint wyświetla standardową informację
- ✅ Event listener pozwala na edycję

---

## 📝 Pliki zmodyfikowane
- `js/europlatform-status.js` (linie: 16, 73-79, 82, 360-380, 474-494, 878-892)

---

## 🧪 Testowanie
1. Ustaw numer BGO w danych firmy (ustawienia fiskalne)
2. Otwórz modal EuroPlatform
3. Przejdź do zakładki "Rejestracja"
4. Sprawdź czy pole "Numer EAH" jest zablokowane i pokazuje poprawny numer
5. Usuń numer BGO z danych firmy
6. Odśwież modal
7. Sprawdź czy pole "Numer EAH" jest teraz edytowalne

---

**Data naprawy:** 2026-02-01  
**Autor:** AI Assistant  
**Status:** ✅ Gotowe do testowania
