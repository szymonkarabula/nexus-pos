# 🗄️ Skrypty Testowe Szuflady Kasowej

Ten folder zawiera skrypty testowe do diagnozowania i testowania szuflady kasowej.

## 📋 Dostępne Skrypty

### 1. **MENU-TESTY-SZUFŁADY.bat** (Główny Menu)
Uruchom ten plik, aby otworzyć menu z wszystkimi dostępnymi testami.

### 2. **1-list-com-ports.bat**
Wyświetla listę wszystkich dostępnych portów COM w systemie.

### 3. **2-test-drawer-direct-com.bat**
Testuje otwieranie szuflady podłączonej bezpośrednio do portu COM.

**Użycie:**
```batch
2-test-drawer-direct-com.bat COM3
```

### 4. **3-test-drawer-simple.bat**
Testuje otwieranie szuflady przez drukarkę fiskalną Novitus.

**Użycie:**
```batch
3-test-drawer-simple.bat COM3
```

### 5. **4-test-rj11-drawer.bat**
Testuje szufladę podłączoną przez złącze RJ11 na komputerze POS.

### 6. **5-check-pos-hardware.bat**
Identyfikuje sprzęt POS (płyta główna, porty, urządzenia).

## 🚀 Jak Używać

### Sposób 1: Przez Menu (Zalecane)
1. Kliknij dwukrotnie na `MENU-TESTY-SZUFŁADY.bat`
2. Wybierz test z menu
3. Postępuj zgodnie z instrukcjami

### Sposób 2: Bezpośrednio
1. Kliknij dwukrotnie na odpowiedni plik `.bat`
2. Postępuj zgodnie z instrukcjami

## 📝 Opis Testów

### Test 1: Lista Portów COM
- Skanuje system w poszukiwaniu portów COM
- Wyświetla informacje o każdym porcie (producent, VID/PID, itp.)
- Pomaga zidentyfikować port, do którego podłączona jest szuflada

### Test 2: Test przez Port COM
- Testuje otwieranie szuflady bezpośrednio przez port COM
- Wysyła różne komendy ESC/POS
- Sprawdza, która komenda otwiera szufladę

### Test 3: Test przez Drukarkę Fiskalną
- Testuje otwieranie szuflady przez drukarkę fiskalną Novitus
- Wymaga połączenia z drukarką fiskalną
- Używa modułu `NOVITUS_FISCALCOMMANDS`

### Test 4: Test Złącza RJ11
- Sprawdza dostępne porty COM (może być konwerter RJ11 -> COM)
- Sprawdza urządzenia w systemie
- Testuje otwieranie przez porty COM
- Pokazuje możliwe rozwiązania

### Test 5: Identyfikacja Sprzętu
- Pobiera informacje o płycie głównej
- Listuje porty COM/LPT
- Sprawdza urządzenia PnP i USB
- Wskazuje urządzenia wymagające sterowników

## ⚠️ Uwagi

1. **Zamknij główną aplikację POS** przed uruchomieniem testów (szczególnie test 3)
2. **Uruchom jako administrator** jeśli masz problemy z dostępem do portów
3. **Sprawdź Menedżer urządzeń** (Win+X → Menedżer urządzeń) aby zobaczyć dostępne porty
4. **Zapisz wyniki testów** - mogą być przydatne przy konfiguracji

## 🔧 Rozwiązywanie Problemów

### Problem: "Port jest zajęty"
- Zamknij główną aplikację POS
- Zamknij inne programy używające portu COM
- Uruchom jako administrator

### Problem: "Port nie istnieje"
- Sprawdź Menedżer urządzeń
- Sprawdź, czy kabel jest podłączony
- Sprawdź, czy sterowniki są zainstalowane

### Problem: "Brak biblioteki serialport"
- Upewnij się, że jesteś w katalogu głównym projektu
- Uruchom: `npm install`

## 📚 Dodatkowe Informacje

Więcej informacji znajdziesz w:
- `PRZEWODNIK_SZUFŁADA_POS.md` - przewodnik ogólny
- `RJ11_DRAWER_GUIDE.md` - przewodnik dla złącza RJ11


