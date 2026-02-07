# Instrukcja Budowania Wersji 32-bitowej NEXUS POS

## Wprowadzenie

NEXUS POS domyślnie buduje się dla systemów **64-bitowych (x64)**. Jeśli potrzebujesz zainstalować aplikację na starszych komputerach z **32-bitowym Windows (x86)**, musisz zbudować specjalną wersję 32-bitową.

## Wymagania Systemowe dla Wersji 32-bit

### Minimalne wymagania (użytkownik końcowy):
- **System operacyjny:** Windows 7 / 8 / 10 / 11 (32-bit)
- **Procesor:** Intel Pentium 4 lub nowszy (x86)
- **RAM:** 2 GB (zalecane 4 GB)
- **Dysk:** 500 MB wolnego miejsca
- **Rozdzielczość:** 1024x768 lub wyższa

### Wymagania do budowania instalatora (deweloper):
- **System operacyjny:** Windows (64-bit lub 32-bit)
- **Node.js:** 18.x lub wyższy
- **Python:** 3.8-3.11 (dla kompilacji modułów natywnych)
- **Visual Studio Build Tools** z komponentem "Desktop development with C++"
- **Wolne miejsce:** ~2 GB (dla node_modules i buildu)

### Obsługiwane systemy:
- ✅ Windows 7 (32-bit)
- ✅ Windows 8/8.1 (32-bit)
- ✅ Windows 10 (32-bit)
- ✅ Windows 11 (32-bit) - rzadkie, ale obsługiwane

## Jak Zbudować Wersję 32-bitową

### Krok 1: Przygotowanie

Upewnij się, że masz zainstalowane wszystkie zależności:

```bash
npm install
```

### Krok 2: Przebuduj Moduły Natywne (Opcjonalne, ale Zalecane)

Przed budowaniem, upewnij się że moduły natywne są przebudowane dla ia32:

```bash
npm run rebuild:x32
```

**LUB** użyj skryptu wsadowego (Windows):

```bash
NAPRAW_MODUŁY_X32.bat
```

### Krok 3: Budowanie Wersji 32-bit

Uruchom specjalny skrypt budowania dla 32-bit:

```bash
npm run build:32
```

**LUB** jeśli chcesz zbudować wersję DEMO 32-bit:

```bash
npm run build:demo:32
```

### Krok 4: Weryfikacja Buildu (Opcjonalne, ale Zalecane)

Po zbudowaniu, zweryfikuj czy instalator został stworzony poprawnie:

```bash
npm run verify:build:32
```

Ten skrypt sprawdzi:
- Czy instalator x32 istnieje w folderze `release/`
- Czy moduły natywne są dla architektury ia32
- Czy konfiguracja package.json jest poprawna

### Krok 5: Znajdź Instalator

Po zakończeniu budowania, instalator znajdziesz w folderze `release/`:

```
release/
├── NEXUS POS SETUP 6.1.XXX-32bit.exe    (wersja normalna)
└── NEXUS POS DEMO SETUP 6.1.XXX-32bit.exe  (wersja demo)
```

## Szybki Start: Build 32-bit w 3 Krokach

Dla doświadczonych deweloperów:

```bash
# 1. Przebuduj moduły
npm run rebuild:x32

# 2. Zbuduj instalator
npm run build:32

# 3. Zweryfikuj build
npm run verify:build:32
```

## Różnice między Wersjami 64-bit i 32-bit

| Cecha | 64-bit (x64) | 32-bit (ia32) |
|-------|--------------|---------------|
| **Nazwa instalatora** | `NEXUS POS SETUP X.X.X.exe` | `NEXUS POS SETUP X.X.X-32bit.exe` |
| **Obsługiwane systemy** | Windows 7/8/10/11 (64-bit) | Windows 7/8/10/11 (32-bit) |
| **Maksymalna RAM** | Bez limitu | ~3.5 GB |
| **Wydajność** | Lepsza | Nieco wolniejsza |
| **Rozmiar instalatora** | ~150-200 MB | ~130-180 MB |

## Automatyczne Wykrywanie Architektury

Instalator **NIE wykrywa** automatycznie architektury systemu. Musisz ręcznie wybrać odpowiednią wersję:

- Jeśli komputer ma **64-bitowy Windows** → użyj `NEXUS POS SETUP X.X.X.exe`
- Jeśli komputer ma **32-bitowy Windows** → użyj `NEXUS POS SETUP X.X.X-32bit.exe`

### Jak sprawdzić architekturę systemu?

**Metoda 1: Przez System Properties**
1. Kliknij prawym przyciskiem na "Ten komputer" / "Mój komputer"
2. Wybierz "Właściwości"
3. Sprawdź "Typ systemu":
   - "System operacyjny 64-bitowy" → użyj wersji 64-bit
   - "System operacyjny 32-bitowy" → użyj wersji 32-bit

**Metoda 2: Przez PowerShell**
```powershell
systeminfo | findstr /C:"System Type"
```

**Metoda 3: Przez CMD**
```cmd
wmic os get osarchitecture
```

## Budowanie Obu Wersji Jednocześnie

Jeśli chcesz zbudować **zarówno wersję 64-bit jak i 32-bit**, wykonaj:

```bash
# Zbuduj wersję 64-bit (domyślna)
npm run build

# Zbuduj wersję 32-bit
npm run build:32
```

Po zakończeniu będziesz miał oba instalatory w folderze `release/`:
```
release/
├── NEXUS POS SETUP 6.1.XXX.exe         (64-bit)
└── NEXUS POS SETUP 6.1.XXX-32bit.exe   (32-bit)
```

## Ograniczenia Wersji 32-bit

### Funkcje, które mogą działać wolniej:
- ❗ Przetwarzanie dużych baz danych (>10,000 produktów)
- ❗ Generowanie raportów z dużą ilością danych
- ❗ Synchronizacja z chmurą (przy dużych transferach)

### Funkcje w pełni obsługiwane:
- ✅ Wszystkie funkcje POS (sprzedaż, paragony)
- ✅ Drukarki fiskalne (Novitus, Posnet, Elzab)
- ✅ Szuflady kasowe
- ✅ Skanery kodów kreskowych
- ✅ Integracja z EuroPlatform
- ✅ Karty lojalnościowe
- ✅ Promocje i rabaty
- ✅ Zarządzanie produktami
- ✅ Raporty i statystyki
- ✅ Backup i przywracanie bazy danych

## Rozwiązywanie Problemów

### Problem: Błędy modułów natywnych po instalacji na systemie x32

**Objawy:**
- Błędy: "The module was compiled against a different Node.js version"
- Błędy: "A dynamic link library (DLL) initialization routine failed"
- Aplikacja crashuje przy starcie lub używaniu bazy danych/portów

**Przyczyna:** Moduły natywne nie zostały przebudowane dla architektury ia32.

**Rozwiązanie:** 
1. Upewnij się, że masz zainstalowane Visual Studio Build Tools i Python
2. Przebuduj moduły: `npm run rebuild:x32`
3. Zbuduj ponownie instalator: `npm run build:32`

**Szczegóły:** Zobacz `PROBLEM_X32_MODUŁY_ROZWIĄZANIE.md`

### Problem: Instalator 32-bit nie uruchamia się na 64-bit Windows

**Rozwiązanie:** To normalne zachowanie. Wersja 32-bit działa tylko na 32-bitowym Windows. Użyj wersji 64-bit dla 64-bitowego systemu.

### Problem: Błąd "This app can't run on your PC"

**Przyczyna:** Próbujesz uruchomić wersję 64-bit na 32-bitowym systemie.

**Rozwiązanie:** Zbuduj i użyj wersji 32-bit (`npm run build:32`).

### Problem: Aplikacja działa wolno na starym komputerze

**Rozwiązanie:**
1. Zamknij inne aplikacje podczas pracy z NEXUS POS
2. Zwiększ RAM (minimum 4 GB zalecane)
3. Wyłącz automatyczną synchronizację z chmurą (w ustawieniach)
4. Ogranicz liczbę produktów w bazie danych

### Problem: Brak pliku `postinstall.exe` podczas budowania

**Rozwiązanie:** Upewnij się, że masz zainstalowany `pkg`:

```bash
npm install -g pkg
npm install
```

## Testowanie Wersji 32-bit

### Testowanie na maszynie wirtualnej:

1. Pobierz Windows 10 32-bit ISO z Microsoft
2. Zainstaluj w VirtualBox/VMware
3. Zainstaluj NEXUS POS z instalatora 32-bit
4. Przetestuj wszystkie funkcje

### Testowanie na fizycznym komputerze:

1. Skopiuj instalator na pendrive
2. Uruchom na komputerze z 32-bitowym Windows
3. Zainstaluj jako administrator
4. Przetestuj połączenia z drukarką fiskalną i szufladą

## Kompatybilność z Aktualizacjami

⚠️ **WAŻNE:** Wersja 32-bit i 64-bit **NIE SĄ** kompatybilne w systemie automatycznych aktualizacji!

- Jeśli zainstalowałeś wersję **32-bit**, aktualizacje muszą być również **32-bit**
- Jeśli zainstalowałeś wersję **64-bit**, aktualizacje muszą być również **64-bit**

### Publikowanie aktualizacji dla obu wersji:

Musisz zbudować i wgrać na serwer **dwa osobne pakiety aktualizacji**:

```bash
# Zbuduj wersję 64-bit
npm run build

# Zbuduj wersję 32-bit
npm run build:32
```

Następnie wgraj na serwer:
```
/updates/
├── latest.yml                           (dla 64-bit)
├── latest-ia32.yml                      (dla 32-bit)
├── NEXUS POS-6.1.XXX-full.nupkg        (dla 64-bit)
└── NEXUS POS-6.1.XXX-ia32-full.nupkg   (dla 32-bit)
```

## Podsumowanie

- ✅ Użyj `npm run build:32` do budowania wersji 32-bit
- ✅ Instalator będzie miał nazwę z sufiksem `-32bit`
- ✅ Wersja 32-bit działa tylko na 32-bitowym Windows
- ✅ Wszystkie funkcje są w pełni obsługiwane
- ⚠️ Wydajność może być nieco niższa na starszych komputerach
- ⚠️ Aktualizacje muszą być zgodne z architekturą instalacji

## Wsparcie

Jeśli masz problemy z wersją 32-bit:
1. Sprawdź logi w `%APPDATA%\NEXUS POS\logs\`
2. Sprawdź Event Viewer (Windows Logs → Application)
3. Skontaktuj się z supportem technicznym

---

**Data utworzenia:** 2026-01-31  
**Wersja dokumentu:** 1.0
