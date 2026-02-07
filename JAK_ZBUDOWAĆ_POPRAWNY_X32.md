# Jak Zbudować Poprawny Instalator x32

## Problem

Podczas budowania instalatora x32 wystąpił błąd:
```
EPERM: operation not permitted, unlink 'bindings.node'
```

Pliki modułów natywnych były zablokowane przez inny proces (prawdopodobnie Cursor, VSCode, lub stary proces Nexusa).

## Rozwiązanie Krok po Kroku

### Metoda 1: Restart Komputera (Najlepsze)

```bash
# 1. Zapisz wszystkie pliki
# 2. Zrestartuj komputer
# 3. Po restarcie:

npm run rebuild:x32
npm run build:32
```

### Metoda 2: Zamknięcie Procesów (Szybsze)

```powershell
# 1. Zamknij Cursor/VSCode
# 2. Zamknij wszystkie procesy node i electron:

Get-Process | Where-Object {$_.ProcessName -like "*node*" -or $_.ProcessName -like "*electron*"} | Stop-Process -Force

# 3. Poczekaj 5 sekund
Start-Sleep -Seconds 5

# 4. Zbuduj instalator:
npm run rebuild:x32
npm run build:32
```

### Metoda 3: Użyj Skryptu Wsadowego

```bash
# Uruchom skrypt, który automatycznie zamknie procesy i zbuduje:
NAPRAW_MODUŁY_X32.bat
```

Następnie:
```bash
npm run build:32
```

## Weryfikacja

Po zbudowaniu, sprawdź czy instalator jest poprawny:

```bash
npm run verify:build:32
```

Powinno wyświetlić:
```
✅ WERYFIKACJA UDANA
Instalator x32 został zbudowany poprawnie!
```

## Co Sprawdzić Przed Dystrybucją

1. **Rozmiar instalatora:** ~130-180 MB (jeśli mniejszy niż 50 MB, coś jest nie tak)
2. **Nazwa pliku:** `NEXUS POS SETUP X.X.X-32bit.exe`
3. **Test na maszynie wirtualnej x32:** Zainstaluj i uruchom na Windows 32-bit
4. **Logi aplikacji:** Sprawdź czy nie ma błędów modułów natywnych

## Typowe Błędy

### "EPERM: operation not permitted"
**Przyczyna:** Plik jest zablokowany przez inny proces  
**Rozwiązanie:** Zamknij wszystkie procesy node/electron lub zrestartuj komputer

### "Module did not self-register"
**Przyczyna:** Moduły są dla x64, a system jest x32  
**Rozwiązanie:** Przebuduj moduły dla ia32 przed buildem

### "The specified module could not be found"
**Przyczyna:** Moduły natywne nie zostały skompilowane  
**Rozwiązanie:** Upewnij się że masz Visual Studio Build Tools i Python

## Wymagania do Budowania

- **Windows** (64-bit lub 32-bit)
- **Node.js** 18.x+
- **Python** 3.8-3.11
- **Visual Studio Build Tools** z komponentem "Desktop development with C++"
- **Wolne miejsce:** ~2 GB

## Instalacja Narzędzi

```bash
# Sprawdź czy masz zainstalowane narzędzia
npm config get msvs_version

# Jeśli nie, zainstaluj
npm install --global --production windows-build-tools
```

## Podsumowanie

1. ✅ Zamknij wszystkie procesy node/electron
2. ✅ Przebuduj moduły: `npm run rebuild:x32`
3. ✅ Zbuduj instalator: `npm run build:32`
4. ✅ Zweryfikuj: `npm run verify:build:32`
5. ✅ Przetestuj na systemie x32

---

**Ostatnia aktualizacja:** 2026-01-31  
**Zobacz też:** `PROBLEM_X32_MODUŁY_ROZWIĄZANIE.md`
