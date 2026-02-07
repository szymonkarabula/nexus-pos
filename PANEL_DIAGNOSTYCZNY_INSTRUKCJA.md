# 🔧 Panel Diagnostyczny x32 - Instrukcja

**Data:** 31.01.2026  
**Dla:** Komputery dotykowe bez klawiatury fizycznej  
**Wersja:** 6.1.192+ (x32)

---

## 🎯 Co To Jest?

Panel Diagnostyczny to specjalne narzędzie dla wersji 32-bitowej Nexus POS, które pozwala na:
- ✅ Otwieranie DevTools bez klawiatury F12
- ✅ Uruchamianie testów diagnostycznych jednym kliknięciem
- ✅ Kopiowanie wyników do schowka
- ✅ Naprawianie problemów automatycznie

---

## 🚀 Jak Używać?

### Krok 1: Znajdź Floating Button

Po zainstalowaniu i uruchomieniu Nexus POS x32, w prawym dolnym rogu ekranu zobaczysz **fioletowy przycisk** z ikoną narzędzi 🔧.

```
┌─────────────────────────────┐
│                             │
│                             │
│                             │
│                             │
│                    ┌───┐    │
│                    │🔧│ ← TU│
│                    └───┘    │
└─────────────────────────────┘
```

### Krok 2: Otwórz Panel

Kliknij na fioletowy przycisk. Otworzy się **Panel Diagnostyczny**.

---

## 📊 Funkcje Panelu

### 🔵 Szybkie Akcje

1. **Otwórz DevTools (F12)**
   - Otwiera konsolę developerską
   - Zamiennik dla klawisza F12

2. **Przeładuj Aplikację**
   - Restartuje aplikację
   - Użyj gdy coś nie działa

3. **Wyczyść Wyniki**
   - Czyści wszystkie wyświetlone wyniki testów

---

### 🧪 Testy Diagnostyczne

#### Test 1: Sprawdź Architekturę
**Co robi:** Sprawdza czy system to x32 czy x64

**Przycisk:** "Uruchom Test"

**Wynik przykładowy:**
```
✅ Architektura: ia32
✅ System: 32-bit (ia32)
✅ Status: Panel diagnostyczny potrzebny
```

**Przycisk:** "Kopiuj" - kopiuje wynik do schowka

---

#### Test 2: Kafelek Ustawień Drukarki
**Co robi:** Sprawdza czy kafelek "Ustawienia Drukarki" jest widoczny

**Przycisk:** "Uruchom Test"

**Wynik przykładowy (OK):**
```
✅ Kafelek: Widoczny
✅ Display: flex
✅ Visibility: visible
✅ Opacity: 1
```

**Wynik przykładowy (Problem):**
```
⚠️ Kafelek: Ukryty
⚠️ Display: none
```

**Przycisk:** "Napraw Kafelek" - pojawia się gdy kafelek jest ukryty
- Kliknij aby automatycznie naprawić problem
- Po kliknięciu kafelek powinien się pokazać

---

#### Test 3: Lista Drukarek Systemowych
**Co robi:** Sprawdza czy API drukarek działa

**Przycisk:** "Uruchom Test"

**Wynik przykładowy:**
```
✅ Znaleziono 3 drukarek:
1. Microsoft Print to PDF
2. HP LaserJet Pro
3. Canon PIXMA
```

**Przycisk:** "Kopiuj Listę" - kopiuje listę drukarek do schowka

---

#### Test 4: Porty COM (SerialPort)
**Co robi:** Sprawdza czy porty szeregowe są wykrywane

**Przycisk:** "Uruchom Test"

**Wynik przykładowy:**
```
✅ Znaleziono 2 portów:
1. COM1 - Prolific USB-to-Serial
2. COM3 - FTDI USB Serial Port
```

**Przycisk:** "Kopiuj Listę" - kopiuje listę portów do schowka

---

#### Test 5: Wszystkie Kafelki Ustawień
**Co robi:** Pokazuje listę wszystkich kafelków i ich widoczność

**Przycisk:** "Uruchom Test"

**Wynik przykładowy:**
```
📊 Znaleziono 12 kafelków ustawień:
✅ Wygląd i Personalizacja
✅ Zarządzaj Ekranem Klienta
✅ Ustawienia Drukarki
✅ Ustawienia Fiskalne
...
```

---

#### Test 6: Pełny Raport Diagnostyczny
**Co robi:** Generuje kompletny raport ze wszystkich testów

**Przycisk:** "Uruchom Pełny Test"

**Wynik:** Długi raport tekstowy ze wszystkimi informacjami

**Przycisk:** "Kopiuj Raport" - kopiuje cały raport do schowka

**Użyj tego raportu aby:**
- Zgłosić problem do supportu
- Diagnozować błędy
- Porównać x32 z x64

---

## 🔧 Typowe Scenariusze

### Scenariusz 1: Brak Kafelka "Ustawienia Drukarki"

1. Otwórz Panel Diagnostyczny
2. Kliknij **Test 2: Kafelek Ustawień Drukarki** → "Uruchom Test"
3. Jeśli wynik pokazuje "❌ Ukryty" lub "❌ NIE ISTNIEJE":
4. Kliknij przycisk **"Napraw Kafelek"**
5. Kafelek powinien się pojawić w menu Ustawienia
6. Zamknij panel i sprawdź menu Ustawienia

### Scenariusz 2: Brak Drukarek w Liście

1. Otwórz Panel Diagnostyczny
2. Kliknij **Test 3: Lista Drukarek** → "Uruchom Test"
3. Jeśli wynik pokazuje "⚠️ Brak drukarek":
   - Sprawdź czy drukarki są zainstalowane w systemie Windows
   - Kliknij "Przeładuj Aplikację"
   - Uruchom test ponownie
4. Jeśli nadal brak - skopiuj raport (Test 6) i wyślij do supportu

### Scenariusz 3: Brak Portów COM

1. Otwórz Panel Diagnostyczny
2. Kliknij **Test 4: Porty COM** → "Uruchom Test"
3. Jeśli wynik pokazuje "⚠️ Brak portów COM":
   - Sprawdź czy urządzenia USB/COM są podłączone
   - Sprawdź Menedżer Urządzeń Windows
   - Kliknij "Przeładuj Aplikację"
   - Uruchom test ponownie

### Scenariusz 4: Zgłaszanie Problemu

1. Otwórz Panel Diagnostyczny
2. Kliknij **Test 6: Pełny Raport** → "Uruchom Pełny Test"
3. Poczekaj na wygenerowanie raportu
4. Kliknij **"Kopiuj Raport"**
5. Wyślij raport na: support@nexus-pos.pl
6. Dołącz screenshot problemu (jeśli możliwe)

---

## 📱 Dla Komputerów Dotykowych

Panel jest w pełni przystosowany dla ekranów dotykowych:
- ✅ Duże przyciski (łatwe do kliknięcia palcem)
- ✅ Responsywny design
- ✅ Scroll w wynikach
- ✅ Kopiowanie do schowka jednym kliknięciem

---

## ⚙️ Zaawansowane

### Otwieranie DevTools

Przycisk **"Otwórz DevTools (F12)"** otwiera konsolę developerską.

**W konsoli możesz:**
- Zobaczyć szczegółowe logi
- Uruchamiać własne komendy JavaScript
- Sprawdzać błędy

**Przykładowe komendy:**
```javascript
// Sprawdź wersję
console.log(process.versions);

// Sprawdź architekturę
window.electronAPI.getArch().then(console.log);

// Sprawdź drukarki
window.electronAPI.getSystemPrinters().then(console.log);
```

---

## 🆘 Pomoc

### Panel się nie pokazuje?

1. Sprawdź czy to wersja x32 (panel tylko dla x32)
2. Przeładuj aplikację (Ctrl+R lub przycisk w panelu)
3. Sprawdź w prawym dolnym rogu ekranu

### Przycisk "Napraw" nie działa?

1. Kliknij "Przeładuj Aplikację"
2. Otwórz panel ponownie
3. Spróbuj ponownie

### Nie mogę skopiować raportu?

1. Sprawdź czy przeglądarka ma uprawnienia do schowka
2. Spróbuj zaznaczyć tekst i skopiować ręcznie (Ctrl+C)
3. Zrób screenshot raportu

---

## 📞 Kontakt

**Email:** support@nexus-pos.pl  
**Temat:** [Panel Diagnostyczny x32] Twój problem

**W wiadomości dołącz:**
1. Skopiowany raport z Test 6
2. Screenshot problemu
3. Opis co się dzieje

---

## ✅ Checklist Diagnostyczny

Przed zgłoszeniem problemu, wykonaj:

- [ ] Test 1: Architektura (czy to x32?)
- [ ] Test 2: Kafelek drukarki (czy widoczny?)
- [ ] Test 3: Lista drukarek (czy są?)
- [ ] Test 4: Porty COM (czy są?)
- [ ] Test 5: Wszystkie kafelki (ile ich?)
- [ ] Test 6: Pełny raport (skopiowany)
- [ ] Screenshot problemu (jeśli możliwe)

---

**Status:** ✅ GOTOWY DO UŻYCIA  
**Wersja:** 1.0  
**Data:** 31.01.2026  
**Build:** NEXUS POS SETUP 6.1.192-32bit.exe
