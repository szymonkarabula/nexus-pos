# 🚀 Instrukcja Uruchamiania NEXUS POS - x32 vs x64

## ⚠️ WAŻNE: Różnica między Dev i Production

### 🔴 PROBLEM: Electron 22 NIE WSPIERA ia32 lokalnie!

**Electron 22** (używany w projekcie) **nie ma wersji 32-bitowej** dla developmentu lokalnego!
- Ostatnia wersja Electrona wspierająca ia32: **Electron 19**
- Od Electron 20+ wsparcie dla 32-bit Windows zostało usunięte

---

## 📋 Dostępne Komendy

### 1. `npm start` - Development x64 (ZALECANE)
```bash
npm start
```

**Co robi:**
1. Przebudowuje moduły natywne dla **x64**
2. Uruchamia Electron x64
3. Działa na **każdym** komputerze (32-bit i 64-bit)

**Użyj gdy:**
- ✅ Normalny development
- ✅ Testowanie funkcjonalności
- ✅ Debugowanie

---

### 2. `npm run start:32` - Symulacja x32
```bash
npm run start:32
```

**Co robi:**
1. **NIE** przebudowuje modułów (używa x64 Electron)
2. Uruchamia aplikację z flagą `NEXUS_SIMULATE_X32=true`
3. Pokazuje ostrzeżenie o symulacji

**⚠️ UWAGA:** To jest **SYMULACJA**, nie prawdziwa wersja x32!

**Użyj gdy:**
- ⚠️ Chcesz przetestować UI/UX dla x32
- ⚠️ Chcesz sprawdzić fallbacki (PowerShell zamiast SerialPort)
- ❌ **NIE** do testowania natywnych modułów!

---

### 3. `npm run build:32` - Build Instalatora x32
```bash
npm run build:32
```

**Co robi:**
1. Pobiera **prawdziwą** wersję Electron ia32
2. Przebudowuje moduły natywne dla ia32
3. Tworzy instalator: `release/NEXUS POS SETUP [wersja]-32bit.exe`

**Użyj gdy:**
- ✅ Tworzysz wersję dla komputerów 32-bit
- ✅ Chcesz przetestować PRAWDZIWĄ wersję x32
- ✅ Release produkcyjny

---

## 🔧 Jak Testować Prawdziwą Wersję x32?

### Krok 1: Zbuduj Instalator
```bash
npm run build:32
```

### Krok 2: Zainstaluj na Maszynie 32-bit
```bash
cd release
# Zainstaluj: NEXUS POS SETUP [wersja]-32bit.exe
```

### Krok 3: Testuj
- Otwórz aplikację
- Sprawdź panel diagnostyczny (przycisk klucza 🔧)
- Uruchom testy COM portów
- Sprawdź drukarki systemowe

---

## 📊 Porównanie

| Feature | `npm start` | `npm run start:32` | `npm run build:32` |
|---------|-------------|--------------------|--------------------|
| **Architektura Electron** | x64 | x64 (symulacja) | ia32 (prawdziwy) |
| **Moduły Natywne** | x64 | x64 | ia32 |
| **SerialPort** | ✅ Działa | ❌ Fallback PowerShell | ✅ Działa |
| **Drukarki** | ✅ Działa | ✅ Działa (PowerShell) | ✅ Działa |
| **Czas Uruchomienia** | ~30s | ~5s | ~10 minut |
| **Użycie** | Development | Szybki test UI | Production x32 |

---

## 🐛 Rozwiązywanie Problemów

### Problem: `is not a valid Win32 application`

**Przyczyna:** Moduły są dla ia32, a Electron jest x64 (lub odwrotnie)

**Rozwiązanie:**
```bash
# Dla x64 (normalny development)
npm start

# Dla prawdziwego x32
npm run build:32
# Zainstaluj z release/
```

### Problem: Brak portów COM w modalu

**Przyczyna:** SerialPort nie działa (normalne w symulacji)

**Rozwiązanie:**
- W `npm start:32`: Używa fallback PowerShell (powinno działać)
- W prawdziwym x32: SerialPort działa normalnie

### Problem: Brak kafelka drukarki

**Przyczyna:** Możliwe problemy z CSS lub JS

**Rozwiązanie:**
1. Otwórz DevTools (F12 lub przycisk w panelu diagnostycznym)
2. Sprawdź Console na błędy
3. Sprawdź czy element istnieje w DOM
4. Uruchom test "Kafelek Drukarki" w panelu diagnostycznym

---

## 💡 Najlepsze Praktyki

### Development (Codzienne)
```bash
npm start
```
- Szybkie
- Stabilne
- Wszystkie moduły działają

### Testowanie x32 (Przed Release)
```bash
npm run build:32
# Zainstaluj i testuj na maszynie 32-bit
```
- Prawdziwe środowisko
- Wszystkie funkcje działają
- Dokładne testy

### Szybki Test UI dla x32
```bash
npm run start:32
```
- Tylko do sprawdzenia UI
- NIE do testowania SerialPort/USB
- Szybkie uruchomienie

---

## 🎯 Podsumowanie

### ✅ DO:
- Używaj `npm start` do normalnego developmentu
- Używaj `npm run build:32` do testowania prawdziwej wersji x32
- Testuj instalator x32 na prawdziwej maszynie 32-bit

### ❌ NIE:
- Nie używaj `npm run start:32` do testowania natywnych modułów
- Nie mieszaj modułów ia32 z Electronem x64
- Nie zakładaj że symulacja = prawdziwa wersja x32

---

## 📞 Wsparcie

Jeśli masz problemy:
1. Sprawdź panel diagnostyczny (przycisk 🔧)
2. Uruchom wszystkie testy
3. Skopiuj pełny raport
4. Sprawdź logi w DevTools (F12)

---

**Ostatnia aktualizacja:** 2026-01-31
**Wersja:** 6.1.191
