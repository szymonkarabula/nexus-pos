# 🗄️ Przewodnik: Szuflada Kasowa z Złączem RJ11 na Komputerze POS

## 📋 Co to jest złącze RJ11?

RJ11 to złącze telefoniczne (4-6 pinów), które jest często używane w systemach POS do podłączania szuflad kasowych. Jeśli Twój komputer POS ma złącze RJ11 i szuflada ma kabel z taką samą wtyczką, to jest to dedykowane złącze do szuflady.

---

## 🔍 Jak sprawdzić, jak działa Twoje złącze RJ11?

### Krok 1: Sprawdź Menedżer urządzeń

1. Naciśnij `Win + X` → **Menedżer urządzeń**
2. Sprawdź sekcje:
   - **"Porty (COM i LPT)"** - może być konwerter RJ11 -> COM
   - **"Urządzenia HID"** - może być widoczne jako urządzenie HID
   - **"Inne urządzenia"** - może być niewykryte (wymaga sterowników)
   - **"System"** - może być kontroler GPIO

### Krok 2: Uruchom skrypt testowy

```bash
node test-rj11-drawer.js
```

Skrypt sprawdzi:
- Dostępne porty COM (może być konwerter)
- Urządzenia w systemie
- Wsparcie GPIO
- Przetestuje otwieranie przez porty COM

---

## 🎯 Możliwe scenariusze

### Scenariusz 1: Konwerter RJ11 -> COM

**Jak rozpoznać:**
- W Menedżerze urządzeń widzisz port COM, który pojawił się po podłączeniu szuflady
- Port COM jest widoczny w `list-com-ports.js`

**Rozwiązanie:**
```bash
# Testuj port COM
node test-drawer-direct-com.js COM3
```

**Konfiguracja w aplikacji:**
1. Ustawienia → Urządzenia → Szuflada kasowa
2. Typ: **COM**
3. Wybierz port COM
4. Połącz i testuj

---

### Scenariusz 2: Kontroler GPIO (wymaga sterowników)

**Jak rozpoznać:**
- W Menedżerze urządzeń nie ma portu COM
- Może być widoczne jako "Unknown Device" lub "GPIO Controller"
- Wymaga sterowników od producenta płyty POS

**Rozwiązanie:**

1. **Sprawdź dokumentację płyty POS:**
   - Znajdź model płyty głównej
   - Sprawdź, czy producent dostarcza:
     - Sterowniki do kontrolera GPIO
     - Bibliotekę DLL do sterowania szufladą
     - SDK/API do integracji

2. **Przykładowe rozwiązania:**
   - Niektóre płyty POS mają sterowniki, które tworzą wirtualny port COM
   - Niektóre mają bibliotekę DLL z funkcjami do otwierania szuflady
   - Niektóre mają API Windows do sterowania GPIO

3. **Jeśli masz bibliotekę DLL:**
   - Możemy zintegrować ją podobnie jak w `POSNET_FISCALCOMMANDS`
   - Użyjemy `ffi-napi` do wywoływania funkcji z DLL

---

### Scenariusz 3: Konwerter RJ11 -> USB

**Jak rozpoznać:**
- W Menedżerze urządzeń widzisz urządzenie USB
- Może być widoczne jako "USB Serial Device" lub podobne

**Rozwiązanie:**
- Może być widoczne jako port COM (emulacja)
- Lub wymaga specjalnych sterowników USB

---

### Scenariusz 4: Dedykowane API od producenta

**Jak rozpoznać:**
- Producent dostarcza oprogramowanie do sterowania szufladą
- Może być SDK lub biblioteka

**Rozwiązanie:**
- Sprawdź dokumentację producenta
- Możemy zintegrować API podobnie jak inne urządzenia

---

## 🛠️ Rozwiązania praktyczne

### Rozwiązanie A: Adapter RJ11 -> USB/COM

Jeśli złącze RJ11 nie działa bezpośrednio, możesz użyć adaptera:

1. **Adapter RJ11 -> USB:**
   - BT-100U (RJ11 -> USB)
   - Tworzy wirtualny port COM
   - Działa z standardowymi komendami ESC/POS

2. **Adapter RJ11 -> RS-232 (COM):**
   - Konwerter RJ11 -> RS-232
   - Podłącza się do portu COM komputera
   - Działa z standardowymi komendami ESC/POS

### Rozwiązanie B: Integracja z biblioteką DLL

Jeśli producent dostarcza bibliotekę DLL:

1. **Przykładowa struktura:**
   ```javascript
   // drawer_gpio.js
   const ffi = require('ffi-napi');
   const lib = ffi.Library('drawer_gpio.dll', {
       'OpenDrawer': ['int', []],  // int OpenDrawer()
       'CloseDrawer': ['int', []], // int CloseDrawer()
   });
   
   function openDrawer() {
       const result = lib.OpenDrawer();
       return result === 0; // 0 = sukces
   }
   ```

2. **Integracja z aplikacją:**
   - Dodaj moduł podobny do `NOVITUS_FISCALCOMMANDS/szuflada.js`
   - Użyj `ffi-napi` do wywoływania funkcji z DLL
   - Dodaj handler w `main.js`

### Rozwiązanie C: Windows GPIO API

Jeśli płyta POS ma kontroler GPIO dostępny przez Windows API:

1. **Wymaga:**
   - Sterowników od producenta
   - Dokumentacji API
   - Możliwe użycie `node-ffi` lub natywnego modułu C++

2. **Przykład (teoretyczny):**
   ```javascript
   // Wymaga specjalnych sterowników i dokumentacji
   // od producenta płyty POS
   ```

---

## 📝 Co musisz sprawdzić

### 1. Model płyty POS
- Sprawdź dokumentację płyty głównej
- Znajdź informacje o złączu RJ11
- Sprawdź, czy producent dostarcza sterowniki

### 2. Dokumentacja szuflady
- Sprawdź dokumentację szuflady
- Sprawdź, jakie komendy obsługuje
- Sprawdź, czy wymaga specjalnych sterowników

### 3. Menedżer urządzeń
- Sprawdź, co Windows widzi po podłączeniu
- Sprawdź, czy są dostępne sterowniki
- Sprawdź, czy jest port COM

---

## 🧪 Testowanie

### Test 1: Sprawdź porty COM
```bash
node list-com-ports.js
```

### Test 2: Test złącza RJ11
```bash
node test-rj11-drawer.js
```

### Test 3: Test portu COM (jeśli jest)
```bash
node test-drawer-direct-com.js COM3
```

---

## 🔧 Jeśli potrzebujesz pomocy

1. **Zbierz informacje:**
   - Model płyty POS
   - Model szuflady
   - Co widzisz w Menedżerze urządzeń
   - Czy masz sterowniki od producenta

2. **Sprawdź dokumentację:**
   - Dokumentacja płyty POS
   - Dokumentacja szuflady
   - Sterowniki i SDK od producenta

3. **Skontaktuj się z producentem:**
   - Zapytaj o sterowniki do złącza RJ11
   - Zapytaj o API/SDK do sterowania szufladą
   - Zapytaj o przykładowy kod

---

## 📚 Dodatkowe informacje

### Komendy ESC/POS (standardowe)

Jeśli szuflada obsługuje ESC/POS przez konwerter:

```javascript
// Standardowa komenda
[0x1B, 0x70, 0x00]

// Z czasem otwarcia
[0x1B, 0x70, 0x00, 0x19]  // 25ms
[0x1B, 0x70, 0x00, 0x64]  // 100ms
```

### Przykładowe biblioteki DLL

Jeśli producent dostarcza DLL, może mieć funkcje typu:
- `OpenDrawer()` - otwiera szufladę
- `CloseDrawer()` - zamyka szufladę
- `IsDrawerOpen()` - sprawdza stan szuflady
- `SetDrawerTimeout()` - ustawia timeout

**Uwaga:** Dokładne nazwy funkcji zależą od producenta!

---

## ✅ Podsumowanie

1. **Sprawdź Menedżer urządzeń** - zobacz, co Windows widzi
2. **Uruchom testy** - użyj skryptów testowych
3. **Sprawdź dokumentację** - płyta POS i szuflada
4. **Skontaktuj się z producentem** - jeśli potrzebujesz sterowników
5. **Rozważ adapter** - jeśli bezpośrednie podłączenie nie działa

Jeśli znajdziesz sterowniki lub bibliotekę DLL od producenta, możemy je zintegrować z aplikacją!


