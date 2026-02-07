# Zabezpieczenia Trybu Demo - Dokumentacja

## Przegląd

Wersja demonstracyjna NEXUS POS została zabezpieczona wielowarstwowym systemem ochrony przed obejściem ograniczeń. Wszystkie krytyczne luki bezpieczeństwa zostały naprawione.

## Zidentyfikowane Problemy

### 1. Łatwe obejście przez edycję pliku `demo-mode.json`
**Problem:** Użytkownik mógł zmienić `isDemo: true` na `false` w pliku `demo-mode.json` i wyjść z trybu demo.

**Rozwiązanie:**
- ✅ Weryfikacja kryptograficzna (hash SHA256) pliku przy każdym odczycie
- ✅ Porównanie hash z zapisanym wzorcem (wykrywa modyfikacje)
- ✅ Sprawdzanie daty modyfikacji pliku (podejrzane jeśli zbyt świeża)
- ✅ Hardcoded flag w kodzie jako dodatkowa warstwa
- ✅ Automatyczne zamknięcie aplikacji przy wykryciu próby obejścia

### 2. Updater pozwalał na pobranie pełnej wersji
**Problem:** Updater w folderze `resources` mógł być uruchomiony i pobrać pełną wersję aplikacji.

**Rozwiązanie:**
- ✅ Blokada instalacji updatera w trybie demo (`install-updater.js`)
- ✅ Blokada bezpośredniej instalacji updatera (`postinstall.js`)
- ✅ Weryfikacja trybu demo w pliku HTML updatera (`NexusUpdater.html`)
- ✅ Automatyczne usuwanie updatera z pulpitu w trybie demo
- ✅ Wszystkie IPC handlers aktualizacji zablokowane w trybie demo

## Zaimplementowane Zabezpieczenia

### Warstwa 1: Weryfikacja Pliku `demo-mode.json`

**Lokalizacja:** `main.js` - funkcja `isDemoMode()`

**Mechanizmy:**
1. **Weryfikacja zawartości:** Plik musi zawierać dokładnie `{"isDemo": true}`
2. **Weryfikacja hash:** Hash SHA256 pliku jest zapisywany przy pierwszym odczycie i porównywany przy każdym kolejnym
3. **Weryfikacja daty modyfikacji:** Plik w trybie packaged powinien mieć starą datę modyfikacji (z czasu buildu)
4. **Hardcoded flag:** Dodatkowa flaga `HARDCODED_DEMO_FLAG` może wymuszać tryb demo

```javascript
// Przykład weryfikacji hash
const fileHash = calculateFileHash(demoModePath);
if (DEMO_MODE_FILE_HASH !== fileHash) {
    // Plik został zmodyfikowany!
    return false;
}
```

### Warstwa 2: Okresowa Weryfikacja

**Lokalizacja:** `main.js` - funkcja `verifyDemoMode()`

**Mechanizmy:**
- Sprawdzanie co 15 sekund (zwiększona częstotliwość)
- Automatyczne zamknięcie aplikacji przy wykryciu próby obejścia
- Wyświetlenie komunikatu błędu przed zamknięciem

### Warstwa 3: Blokada Updatera

#### 3.1 Skrypt Instalacji Updatera
**Lokalizacja:** `scripts/install-updater.js`

**Zabezpieczenia:**
- Sprawdzenie pliku `demo-mode.json`
- Sprawdzenie hardcoded flag `DEMO_BUILD_FLAG`
- Automatyczne usuwanie updatera z pulpitu jeśli został wcześniej zainstalowany

#### 3.2 Post-Install Script
**Lokalizacja:** `postinstall.js`

**Zabezpieczenia:**
- Wielowarstwowa weryfikacja trybu demo
- Blokada bezpośredniej instalacji updatera
- Czyszczenie istniejących instalacji updatera

#### 3.3 HTML Updater
**Lokalizacja:** `NexusUpdater.html`

**Zabezpieczenia:**
- Weryfikacja przy starcie (przed załadowaniem interfejsu)
- Sprawdzenie pliku `demo-mode.json` przez fetch
- Sprawdzenie localStorage i parametrów URL
- Całkowite zablokowanie interfejsu z komunikatem błędu

```javascript
// Przykład blokady w HTML
if (data && data.isDemo === true) {
    blockUpdaterInDemoMode(); // Zastępuje cały interfejs komunikatem błędu
}
```

### Warstwa 4: Blokada IPC Handlers

**Lokalizacja:** `main.js` - wszystkie handlery `update:*`

**Zablokowane operacje:**
- `update:check` - sprawdzanie aktualizacji
- `update:install` - instalacja aktualizacji
- `update:list-backups` - lista backupów
- `update:restore-backup` - przywracanie backupu
- `update:list-available-versions` - lista dostępnych wersji
- `update:install-version` - instalacja konkretnej wersji

**Mechanizm:**
```javascript
ipcMain.handle('update:check', async () => {
    const verifiedDemoMode = verifyDemoMode();
    if (verifiedDemoMode || IS_DEMO_MODE) {
        return { success: false, error: 'Aktualizacje wyłączone w wersji demonstracyjnej' };
    }
    // ... normalna logika
});
```

## Jak Działa System Zabezpieczeń

### Przy Uruchomieniu Aplikacji

1. **Inicjalizacja:** Aplikacja sprawdza `demo-mode.json`
2. **Zapisanie hash:** Jeśli plik istnieje, hash jest zapisywany
3. **Ustawienie flagi:** `IS_DEMO_MODE` jest ustawiane na podstawie weryfikacji
4. **Uruchomienie monitora:** Interwał sprawdzający co 15 sekund

### Podczas Działania Aplikacji

1. **Okresowe sprawdzanie:** Co 15 sekund funkcja `verifyDemoMode()` jest wywoływana
2. **Weryfikacja hash:** Hash pliku jest porównywany z zapisanym wzorcem
3. **Reakcja na zmianę:** Jeśli hash się zmienił, aplikacja jest zamykana

### Przed Krytycznymi Operacjami

1. **Weryfikacja przed operacją:** Każda krytyczna operacja wywołuje `verifyDemoMode()`
2. **Blokada w przypadku obejścia:** Jeśli tryb demo został wyłączony, operacja jest blokowana

## Testowanie Zabezpieczeń

### Test 1: Próba Edycji Pliku `demo-mode.json`
1. Uruchom aplikację w trybie demo
2. Zmień `isDemo: true` na `false` w pliku `demo-mode.json`
3. **Oczekiwany rezultat:** Aplikacja powinna wykryć zmianę w ciągu 15 sekund i zamknąć się

### Test 2: Próba Usunięcia Pliku `demo-mode.json`
1. Uruchom aplikację w trybie demo
2. Usuń plik `demo-mode.json`
3. **Oczekiwany rezultat:** Aplikacja powinna wykryć brak pliku i zamknąć się

### Test 3: Próba Uruchomienia Updatera
1. Uruchom aplikację w trybie demo
2. Spróbuj uruchomić `NexusUpdater.html` z pulpitu
3. **Oczekiwany rezultat:** Updater powinien wyświetlić komunikat o blokadzie i nie pozwolić na aktualizację

### Test 4: Próba Użycia IPC Handlerów Aktualizacji
1. Uruchom aplikację w trybie demo
2. Spróbuj wywołać `update:check` przez IPC
3. **Oczekiwany rezultat:** Handler powinien zwrócić błąd z komunikatem o blokadzie

## Ograniczenia i Uwagi

### Ograniczenia
1. **Plik demo-mode.json:** Jeśli użytkownik ma pełne uprawnienia administratora, może teoretycznie zmodyfikować plik. Jednak:
   - Hash zostanie wykryty w ciągu 15 sekund
   - Aplikacja zamknie się automatycznie
   - Weryfikacja jest wykonywana przed każdą krytyczną operacją

2. **Updater HTML:** Jeśli użytkownik uruchomi updater bezpośrednio z dysku (nie przez aplikację), może próbować go użyć. Jednak:
   - Updater sprawdza `demo-mode.json` przy starcie
   - Jeśli plik istnieje, interfejs jest całkowicie zablokowany

### Rekomendacje
1. **Dodatkowe zabezpieczenia:** Rozważ użycie code signing i integrity checks na poziomie systemu operacyjnego
2. **Monitoring:** Rozważ logowanie prób obejścia do zewnętrznego serwera
3. **Licencjonowanie:** Rozważ implementację systemu licencjonowania online dla pełnej wersji

## Podsumowanie

Wszystkie zidentyfikowane luki bezpieczeństwa zostały naprawione. System zabezpieczeń jest wielowarstwowy i obejmuje:

- ✅ Weryfikację kryptograficzną pliku konfiguracyjnego
- ✅ Okresowe sprawdzanie integralności
- ✅ Blokadę updatera na wszystkich poziomach
- ✅ Blokadę IPC handlers aktualizacji
- ✅ Automatyczne reagowanie na próby obejścia

Aplikacja jest teraz znacznie bardziej odporna na próby obejścia ograniczeń wersji demonstracyjnej.






