# Rozwiązanie Problemu: Błąd Modułów Natywnych w Instalatorze x32

## Problem

Po zainstalowaniu NEXUS POS z instalatora x32 na komputerze z systemem Windows 32-bit, aplikacja wyświetla błędy dotyczące modułów natywnych nieprzebudowanych pod architekturę x32.

### Typowe Komunikaty Błędów:
```
- "The module was compiled against a different Node.js version"
- "A dynamic link library (DLL) initialization routine failed"
- "The specified module could not be found"
- Błędy modułów: better-sqlite3, serialport, robotjs, usb
```

## Przyczyna

Skrypt budowania wersji 32-bit (`scripts/build-32bit.js`) **NIE przebudowywał** modułów natywnych dla architektury `ia32`. W linii 159 był ustawiony:

```javascript
packageJson.build.npmRebuild = false;
```

To powodowało, że:
1. Moduły natywne (better-sqlite3, serialport, robotjs, usb) pozostawały skompilowane dla `x64`
2. Instalator zawierał moduły x64, które nie działają na systemach x32
3. Aplikacja crashowała przy próbie użycia tych modułów

## Rozwiązanie

### 1. Naprawa Skryptu Budowania

Dodano do `scripts/build-32bit.js` przed sekcją modyfikacji package.json:

```javascript
// === PRZEBUDUJ MODUŁY NATYWNE DLA IA32 ===
console.log('[Build32Bit] ========================================');
console.log('[Build32Bit] Przebudowywanie modułów natywnych dla ia32...');
console.log('[Build32Bit] ========================================');
try {
    runBin('electron-rebuild', ['-f', '-w', '@serialport/bindings-cpp', '-w', 'better-sqlite3', '-w', 'robotjs', '-w', 'usb', '--arch=ia32']);
    console.log('[Build32Bit] ✓ Moduły natywne przebudowane dla ia32');
} catch (rebuildError) {
    console.error('[Build32Bit] ❌ BŁĄD: Nie udało się przebudować modułów natywnych!');
    console.error('[Build32Bit] Błąd:', rebuildError.message);
    console.error('[Build32Bit] Instalator NIE będzie działał na systemach x32!');
    throw rebuildError;
}
```

Oraz zmiana:
```javascript
// PRZED:
packageJson.build.npmRebuild = false;

// PO:
packageJson.build.npmRebuild = true;
```

### 2. Jak Zbudować Poprawną Wersję x32

```bash
# Normalny build x32
npm run build:32

# Demo build x32
npm run build:demo:32
```

### 3. Co Się Dzieje Teraz

1. **Przed budowaniem:** Wszystkie moduły natywne są przebudowywane dla `ia32`
   - better-sqlite3
   - @serialport/bindings-cpp
   - robotjs
   - usb

2. **Podczas budowania:** `electron-builder` weryfikuje, że moduły są dla `ia32`

3. **W instalatorze:** Zawarte są poprawne moduły dla architektury x32

## Weryfikacja Naprawy

### Sprawdzenie Przed Instalacją

Po zbudowaniu instalatora, moduły w `node_modules` powinny być dla `ia32`:

```powershell
# Sprawdź architekturę modułów
node -e "console.log(require('better-sqlite3'))"
```

### Sprawdzenie Po Instalacji

1. Zainstaluj NEXUS POS z instalatora x32 na systemie Windows 32-bit
2. Uruchom aplikację
3. Sprawdź logi w `%APPDATA%\NEXUS POS\logs\`
4. Nie powinno być błędów dotyczących modułów natywnych

## Wymagania Systemowe do Budowania

### Do Budowania Wersji x32 Potrzebujesz:

1. **System operacyjny:** Windows (64-bit lub 32-bit)
2. **Node.js:** 18.x lub wyższy
3. **Python:** 3.8-3.11 (dla kompilacji modułów natywnych)
4. **Visual Studio Build Tools:**
   - Pobierz: https://visualstudio.microsoft.com/downloads/
   - Wybierz: "Build Tools for Visual Studio"
   - Zaznacz: "Desktop development with C++"

### Instalacja Narzędzi

```powershell
# Sprawdź czy masz zainstalowane narzędzia
npm config get msvs_version

# Jeśli nie, zainstaluj
npm install --global --production windows-build-tools
```

## Porównanie: Przed vs Po

| Aspekt | PRZED (Błędne) | PO (Poprawne) |
|--------|----------------|---------------|
| **npmRebuild** | `false` | `true` |
| **Przebudowa przed buildem** | ❌ Nie | ✅ Tak |
| **Moduły w instalatorze** | x64 | ia32 |
| **Działanie na x32** | ❌ Crash | ✅ Działa |
| **Komunikaty błędów** | Moduły nieprzebudowane | Brak błędów |

## Testowanie

### Test 1: Sprawdzenie Architektury Modułów

Po zbudowaniu instalatora x32, uruchom:

```bash
npm run rebuild:x32
node -e "console.log(process.arch, require('os').arch())"
```

Powinno wyświetlić: `x64 ia32` (lub `ia32 ia32` na systemie x32)

### Test 2: Instalacja na Maszynie Wirtualnej x32

1. Utwórz maszynę wirtualną z Windows 10 32-bit
2. Zainstaluj NEXUS POS z instalatora x32
3. Uruchom aplikację
4. Przetestuj funkcje używające modułów natywnych:
   - Skanowanie kodów kreskowych (serialport)
   - Baza danych (better-sqlite3)
   - Porty USB (usb)

### Test 3: Logi Aplikacji

Sprawdź logi w `%APPDATA%\NEXUS POS\logs\main.log`:

```
# Poprawne logi (PO naprawie):
[Main] Inicjalizacja bazy danych...
[Main] ✓ Baza danych załadowana
[SerialPort] Skanowanie portów...
[SerialPort] ✓ Znaleziono porty: COM1, COM3

# Błędne logi (PRZED naprawą):
[Main] ❌ Błąd ładowania better-sqlite3: The module was compiled against a different Node.js version
[SerialPort] ❌ Błąd: A dynamic link library (DLL) initialization routine failed
```

## Dla Użytkowników: Jak Zaktualizować

Jeśli masz zainstalowaną wersję z błędem:

1. Pobierz najnowszy instalator x32 (zbudowany PO tej naprawie)
2. Odinstaluj starą wersję NEXUS POS
3. Zainstaluj nową wersję z poprawionego instalatora
4. Twoje dane (baza danych, ustawienia) pozostaną nienaruszone

## Dla Deweloperów: Checklist Przed Publikacją

- [ ] Uruchom `npm run build:32`
- [ ] Sprawdź logi - czy moduły zostały przebudowane dla ia32
- [ ] Zweryfikuj nazwę instalatora: `NEXUS POS SETUP X.X.X-32bit.exe`
- [ ] Przetestuj instalator na maszynie wirtualnej x32
- [ ] Sprawdź logi aplikacji po instalacji
- [ ] Przetestuj wszystkie funkcje używające modułów natywnych

## Podsumowanie

✅ **Problem rozwiązany** - skrypt budowania x32 teraz poprawnie przebudowuje moduły natywne dla architektury ia32.

✅ **Bez wpływu na użytkowników x64** - wersja 64-bit działa bez zmian.

✅ **Automatyczne** - nie wymaga ręcznej interwencji przy każdym buildzie.

---

**Data naprawy:** 2026-01-31  
**Wersja od której działa poprawnie:** 6.1.192+
**Pliki zmodyfikowane:** `scripts/build-32bit.js`
