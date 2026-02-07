# NEXUS POS

Nowoczesny system sprzedaży (Point of Sale) dla małych i średnich sklepów.

## Funkcje

- ✅ Sprzedaż detaliczna z obsługą kodów kreskowych
- ✅ Integracja z drukarkami fiskalnymi (Novitus, Posnet, Elzab)
- ✅ Zarządzanie produktami i magazynem
- ✅ Raporty i statystyki sprzedaży
- ✅ Integracja z EuroPlatform (promocje, karty lojalnościowe)
- ✅ Automatyczne aktualizacje
- ✅ Zdalny dostęp i zarządzanie
- ✅ Backup i synchronizacja z chmurą

## Wymagania Systemowe

### Wersja 64-bit (domyślna)
- **System:** Windows 7/8/10/11 (64-bit)
- **Procesor:** Intel Core i3 lub nowszy
- **RAM:** 4 GB (zalecane 8 GB)
- **Dysk:** 500 MB wolnego miejsca

### Wersja 32-bit (dla starszych komputerów)
- **System:** Windows 7/8/10/11 (32-bit)
- **Procesor:** Intel Pentium 4 lub nowszy
- **RAM:** 2 GB (zalecane 4 GB)
- **Dysk:** 500 MB wolnego miejsca

## Instalacja

### Dla Użytkowników

1. Pobierz odpowiedni instalator:
   - **64-bit Windows:** `NEXUS POS SETUP X.X.X.exe`
   - **32-bit Windows:** `NEXUS POS SETUP X.X.X-32bit.exe`

2. Uruchom instalator jako administrator

3. Postępuj zgodnie z instrukcjami na ekranie

### Dla Deweloperów

```bash
# Sklonuj repozytorium
git clone https://github.com/twoja-nazwa/nexus-pos.git
cd nexus-pos

# Zainstaluj zależności
npm install

# Uruchom w trybie deweloperskim
npm start
```

## Budowanie

### Budowanie wersji 64-bit (domyślna)

```bash
# Wersja produkcyjna
npm run build

# Wersja demo
npm run build:demo
```

### Budowanie wersji 32-bit

```bash
# Wersja produkcyjna 32-bit
npm run build:32

# Wersja demo 32-bit
npm run build:demo:32
```

Szczegółowe instrukcje: [BUDOWANIE_32BIT.md](BUDOWANIE_32BIT.md)

## Struktura Projektu

```
nexus-pos/
├── main.js                 # Główny proces Electron
├── bootstrap.js            # Bootstrap aplikacji
├── preload.js              # Preload script
├── Nexus-Pos.html         # Główny interfejs użytkownika
├── js/                    # Moduły JavaScript
├── css/                   # Style CSS
├── backend/               # Backend (C++ executables)
├── drivers/               # Sterowniki drukarek fiskalnych
├── scripts/               # Skrypty buildowania
├── release/               # Zbudowane instalatory
└── package.json           # Konfiguracja projektu
```

## Skrypty NPM

| Komenda | Opis |
|---------|------|
| `npm start` | Uruchom aplikację w trybie deweloperskim |
| `npm run build` | Zbuduj wersję produkcyjną (64-bit) |
| `npm run build:32` | Zbuduj wersję produkcyjną (32-bit) |
| `npm run build:demo` | Zbuduj wersję demo (64-bit) |
| `npm run build:demo:32` | Zbuduj wersję demo (32-bit) |
| `npm run rebuild` | Przebuduj natywne moduły (x64) |
| `npm run rebuild:x32` | Przebuduj natywne moduły (ia32) |
| `npm run verify:build:32` | Zweryfikuj build 32-bit |

## Dokumentacja

- [Instrukcja Budowania 32-bit](BUDOWANIE_32BIT.md)
- [Instrukcja Aktualizacji](INSTRUKCJA_AKTUALIZACJI.md)
- [Instrukcja Instalacji](INSTRUKCJA_MENU_INSTALATORA.md)
- [Integracja z EuroPlatform](README_EUROPLATFORMA_RADSRV.md)
- [Instalacja Agenta](AGENT_INSTALLATION.md)

## Wsparcie dla Starszych Systemów

NEXUS POS obsługuje starsze komputery z 32-bitowym Windows. Zobacz [BUDOWANIE_32BIT.md](BUDOWANIE_32BIT.md) dla szczegółów.

### Jak sprawdzić architekturę systemu?

**Windows:**
```cmd
systeminfo | findstr /C:"System Type"
```

**PowerShell:**
```powershell
[Environment]::Is64BitOperatingSystem
```

## Rozwiązywanie Problemów

### Aplikacja nie uruchamia się

1. Sprawdź czy używasz odpowiedniej wersji (32-bit vs 64-bit)
2. Uruchom jako administrator
3. Sprawdź logi w `%APPDATA%\NEXUS POS\logs\`

### Błąd "This app can't run on your PC"

Używasz niewłaściwej wersji instalatora:
- Na 64-bit Windows → użyj `NEXUS POS SETUP X.X.X.exe`
- Na 32-bit Windows → użyj `NEXUS POS SETUP X.X.X-32bit.exe`

### Błędy modułów natywnych na systemie 32-bit

**Objawy:** 
- "The module was compiled against a different Node.js version"
- Aplikacja crashuje przy starcie
- Błędy: better-sqlite3, serialport, robotjs, usb

**Rozwiązanie:**

Pobierz poprawnie zbudowany instalator x32 (wersja 6.1.192+). Starsze wersje miały błąd w skrypcie budowania.

**Dla deweloperów:**

```bash
# Przebuduj moduły dla ia32
npm run rebuild:x32

# Zbuduj instalator
npm run build:32

# Zweryfikuj
npm run verify:build:32
```

Szczegóły: [PROBLEM_X32_MODUŁY_ROZWIĄZANIE.md](PROBLEM_X32_MODUŁY_ROZWIĄZANIE.md)

### Drukarka fiskalna nie działa

1. Sprawdź połączenie (USB/COM)
2. Zainstaluj sterowniki drukarki
3. Skonfiguruj port w ustawieniach aplikacji

## Technologie

- **Electron** - Framework aplikacji desktopowej
- **Node.js** - Backend runtime
- **SQLite** - Baza danych
- **C++** - Moduły natywne (drukarki, szuflady)
- **HTML/CSS/JavaScript** - Interfejs użytkownika

## Licencja

Proprietary - Wszystkie prawa zastrzeżone

## Kontakt

- **Email:** support@nexus-pos.pl
- **Telefon:** +48 XXX XXX XXX
- **Strona:** https://nexus-pos.pl

---

**Wersja:** 6.1.191  
**Data aktualizacji:** 2026-01-31
