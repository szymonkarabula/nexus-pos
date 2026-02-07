# 🗄️ Przewodnik: Podłączenie Szuflady Kasowej do Komputera POS

## 📋 Spis treści
1. [Jak sprawdzić złącze szuflady](#jak-sprawdzić-złącze-szuflady)
2. [Konfiguracja w aplikacji](#konfiguracja-w-aplikacji)
3. [Testowanie](#testowanie)
4. [Rozwiązywanie problemów](#rozwiązywanie-problemów)

---

## 🔍 Jak sprawdzić złącze szuflady

### Krok 1: Sprawdź Menedżer urządzeń

1. Naciśnij `Win + X` i wybierz **Menedżer urządzeń**
2. Rozwiń sekcję **"Porty (COM i LPT)"**
3. Sprawdź, jakie porty są dostępne:
   - **COM1, COM2, COM3...** - porty szeregowe (najczęstsze)
   - **LPT1, LPT2...** - porty równoległe (rzadziej)

### Krok 2: Sprawdź fizyczne złącze

- **Złącze DB9 (9 pinów)** - port szeregowy (COM)
- **Złącze DB25 (25 pinów)** - port równoległy (LPT) lub starszy port szeregowy
- **Złącze USB** - nowsze modele
- **Dedykowane złącze GPIO** - niektóre płyty POS (może wymagać specjalnych sterowników)

### Krok 3: Uruchom skrypt testowy

```bash
node test-drawer-simple.js COM3
```

(Zastąp `COM3` właściwym portem z Menedżera urządzeń)

---

## ⚙️ Konfiguracja w aplikacji

### Metoda 1: Przez interfejs użytkownika

1. Otwórz aplikację POS
2. Przejdź do **Ustawienia** → **Urządzenia** → **Szuflada kasowa**
3. Wybierz typ połączenia: **COM**
4. Wybierz port COM z listy (np. COM3)
5. Kliknij **"Połącz"**
6. Kliknij **"Test"** - szuflada powinna się otworzyć

### Metoda 2: Bezpośrednie podłączenie przez port COM

Jeśli szuflada jest podłączona bezpośrednio do portu COM komputera POS:

1. **Sprawdź parametry portu:**
   - Prędkość transmisji (baud rate): zwykle **9600**
   - Bity danych: **8**
   - Stop bits: **1**
   - Parzystość: **None**

2. **Użyj skryptu testowego:**
   ```bash
   node test-drawer-simple.js COM3
   ```

3. **Komendy ESC/POS:**
   - Standardowa: `[0x1B, 0x70, 0x00]` - otwiera szufladę
   - Z czasem: `[0x1B, 0x70, 0x00, 0x19]` - otwiera z czasem 25ms

---

## 🧪 Testowanie

### Test 1: Podstawowy test

```bash
node test-drawer-simple.js COM3
```

Skrypt wyśle różne komendy ESC/POS i poprosi o potwierdzenie, czy szuflada się otworzyła.

### Test 2: Test przez drukarkę fiskalną

Jeśli szuflada jest podłączona do drukarki fiskalnej:

```bash
node test-novitus-drawer.js COM3
```

### Test 3: Test w aplikacji

1. Połącz szufladę w ustawieniach
2. Kliknij przycisk **"Test"** w interfejsie
3. Szuflada powinna się otworzyć

---

## 🔧 Rozwiązywanie problemów

### Problem: Port jest zajęty

**Rozwiązanie:**
- Zamknij inne aplikacje używające tego portu
- Sprawdź, czy drukarka fiskalna nie używa tego samego portu
- Uruchom aplikację jako administrator

### Problem: Szuflada nie otwiera się

**Możliwe przyczyny:**

1. **Zły port COM:**
   - Sprawdź w Menedżerze urządzeń, który port jest właściwy
   - Spróbuj innych portów COM

2. **Złe parametry portu:**
   - Sprawdź dokumentację szuflady
   - Spróbuj innych prędkości transmisji (9600, 19200, 38400)

3. **Zła komenda:**
   - Niektóre szuflady wymagają innych komend
   - Użyj skryptu testowego, aby znaleźć właściwą komendę

4. **Brak zasilania:**
   - Sprawdź, czy szuflada jest podłączona do prądu
   - Sprawdź bezpieczniki

### Problem: Port COM nie jest widoczny

**Rozwiązanie:**
- Sprawdź, czy kabel jest podłączony
- Sprawdź sterowniki w Menedżerze urządzeń
- Spróbuj odłączyć i ponownie podłączyć kabel
- Zrestartuj komputer

---

## 📝 Notatki techniczne

### Komendy ESC/POS do otwarcia szuflady

```javascript
// Standardowa komenda (pin 2, czas 0ms)
[0x1B, 0x70, 0x00]

// Z czasem otwarcia 25ms
[0x1B, 0x70, 0x00, 0x19]

// Pin 1 zamiast pin 2
[0x1B, 0x70, 0x01]

// Z maksymalnym czasem (255ms)
[0x1B, 0x70, 0x00, 0xFF]
```

### Parametry portu COM (domyślne)

- **Baud Rate:** 9600
- **Data Bits:** 8
- **Stop Bits:** 1
- **Parity:** None
- **Flow Control:** None

---

## 🆘 Wsparcie

Jeśli masz problemy:
1. Sprawdź logi aplikacji (konsola deweloperska)
2. Uruchom skrypty testowe i zapisz wyniki
3. Sprawdź dokumentację szuflady
4. Sprawdź, czy szuflada działa z innymi aplikacjami

---

## 📚 Dodatkowe informacje

### Port równoległy (LPT)

Jeśli masz port równoległy (LPT), możesz użyć biblioteki `node-printer` lub bezpośredniego dostępu do portu przez Windows API. Większość nowoczesnych szuflad używa jednak portów COM lub USB.

### Port USB

Jeśli szuflada jest podłączona przez USB, może być widoczna jako:
- Port COM (emulacja portu szeregowego)
- Urządzenie USB (wymaga specjalnych sterowników)

Sprawdź w Menedżerze urządzeń, jak Windows widzi Twoją szufladę.


