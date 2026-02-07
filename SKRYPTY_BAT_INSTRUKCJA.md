# Skrypty BAT do Uruchamiania NEXUS POS

## Opis

Wraz z NEXUS POS instalują się pomocnicze skrypty BAT, które ułatwiają uruchamianie i diagnozowanie aplikacji.

Wszystkie skrypty znajdują się w **tym samym folderze co NEXUS POS.exe**.

---

## 📝 Dostępne Skrypty

### 1. **URUCHOM_NEXUS.bat**
**Najprostszy sposób uruchomienia**

- Automatycznie znajduje NEXUS POS.exe
- Uruchamia aplikację w normalnym trybie
- Nie wymaga wpisywania ścieżek

**Użycie:**
```cmd
Kliknij dwukrotnie na plik
```

---

### 2. **URUCHOM_NEXUS_KONSOLA.bat**
**Uruchomienie z widoczną konsolą**

- Uruchamia aplikację z widocznym oknem konsoli
- Pozwala zobaczyć wszystkie komunikaty debugowania
- Przydatne do diagnozowania problemów
- Konsola pozostaje otwarta - zamknięcie okna konsoli zamyka aplikację

**Użycie:**
```cmd
Kliknij dwukrotnie na plik
```

**Kiedy używać:**
- Gdy aplikacja się nie uruchamia
- Gdy potrzebujesz zobaczyć komunikaty błędów
- Podczas testowania nowych funkcji

---

### 3. **URUCHOM_NEXUS_Z_LOGAMI.bat**
**Uruchomienie z zapisem logów**

- Uruchamia aplikację i zapisuje wszystkie komunikaty do pliku
- Plik logu zapisywany jest na **pulpicie** z datą i godziną
- Po zamknięciu aplikacji możesz otworzyć log w Notatniku
- Przydatne do wysyłania raportów do supportu

**Użycie:**
```cmd
Kliknij dwukrotnie na plik
```

**Plik logu:**
```
Pulpit\NEXUS_LOG_RRRRMMDD_GGMMSS.txt
```

**Kiedy używać:**
- Gdy potrzebujesz wysłać raport błędu do supportu
- Gdy chcesz mieć zapis wszystkich komunikatów
- Do analizy problemów występujących sporadycznie

---

### 4. **NEXUS_START_DEBUG_32BIT.bat**
**Uruchomienie diagnostyczne (32-bit)**

- Sprawdza zależności systemowe (Visual C++, .NET Framework)
- Uruchamia aplikację z pełnym logowaniem
- Zapisuje logi do `%TEMP%\nexus_debug.log`
- Specjalnie dla wersji 32-bitowej

**Użycie:**
```cmd
Kliknij dwukrotnie na plik
```

**Kiedy używać:**
- Gdy masz problemy z wersją 32-bitową
- Gdy potrzebujesz sprawdzić zależności systemowe
- Do głębszej diagnostyki

---

### 5. **NEXUS_DIAGNOSTYKA_32BIT.bat**
**Pełna diagnostyka systemu (32-bit)**

- Generuje **kompletny raport diagnostyczny**
- Sprawdza:
  - Informacje o systemie
  - Architekturę Windows
  - Zainstalowane komponenty (Visual C++, .NET)
  - Lokalizację NEXUS POS
  - Ostatnie błędy z Event Log
  - Logi aplikacji
- Zapisuje raport na **pulpicie**: `NEXUS_DIAGNOSTYKA_RAPORT.txt`

**Użycie:**
```cmd
Kliknij dwukrotnie na plik
```

**Kiedy używać:**
- Przed kontaktem z supportem
- Gdy aplikacja w ogóle się nie uruchamia
- Do kompleksowej analizy problemów

---

## 🔍 Jak Działają Skrypty?

Wszystkie skrypty automatycznie szukają `NEXUS POS.exe` w następującej kolejności:

1. **Folder skryptu** (najpierw - tam gdzie są zainstalowane)
2. `%LOCALAPPDATA%\Programs\NEXUS POS\`
3. `%ProgramFiles%\NEXUS POS\`
4. `%ProgramFiles(x86)%\NEXUS POS\`

**Nie musisz niczego konfigurować** - skrypty zawsze znajdą aplikację!

---

## 🚀 Przykłady Użycia

### Scenariusz 1: Normalne uruchomienie
```
1. Kliknij dwukrotnie: URUCHOM_NEXUS.bat
2. Aplikacja się uruchomi
```

### Scenariusz 2: Aplikacja nie działa - potrzebuję zobaczyć błąd
```
1. Kliknij dwukrotnie: URUCHOM_NEXUS_KONSOLA.bat
2. Przeczytaj komunikaty w konsoli
3. Zrób screenshot błędu
```

### Scenariusz 3: Potrzebuję raportu dla supportu
```
1. Kliknij dwukrotnie: NEXUS_DIAGNOSTYKA_32BIT.bat
2. Poczekaj na wygenerowanie raportu
3. Wyślij plik NEXUS_DIAGNOSTYKA_RAPORT.txt do supportu
```

### Scenariusz 4: Aplikacja się zamyka od razu - nie wiem dlaczego
```
1. Kliknij dwukrotnie: URUCHOM_NEXUS_Z_LOGAMI.bat
2. Aplikacja się zamknie, ale log będzie zapisany
3. Otwórz plik logu z pulpitu
4. Zobacz co się stało przed zamknięciem
```

---

## 📍 Lokalizacja Skryptów

**Standardowa instalacja:**
```
%LOCALAPPDATA%\Programs\NEXUS POS\
├── NEXUS POS.exe
├── URUCHOM_NEXUS.bat
├── URUCHOM_NEXUS_KONSOLA.bat
├── URUCHOM_NEXUS_Z_LOGAMI.bat
├── NEXUS_START_DEBUG_32BIT.bat
└── NEXUS_DIAGNOSTYKA_32BIT.bat
```

Lub:
```
C:\Program Files\NEXUS POS\
├── NEXUS POS.exe
├── URUCHOM_NEXUS.bat
└── ... (pozostałe skrypty)
```

---

## ⚙️ Wymagania

- **Windows 7 lub nowszy** (32-bit lub 64-bit)
- **Uprawnienia użytkownika** (nie wymaga administratora)
- **NEXUS POS musi być zainstalowany**

---

## 🆘 Rozwiązywanie Problemów

### Problem: Skrypt nie znajduje NEXUS POS.exe

**Rozwiązanie:**
1. Sprawdź czy NEXUS POS jest zainstalowany
2. Uruchom instalator ponownie
3. Skrypt automatycznie powinien znaleźć aplikację

### Problem: Brak uprawnień do zapisu logów

**Rozwiązanie:**
Logi są zapisywane na pulpicie lub w %TEMP% - nie wymaga to uprawnień administratora.

### Problem: Konsola zamyka się od razu

**Rozwiązanie:**
To normalne dla `URUCHOM_NEXUS.bat` - aplikacja uruchamia się w tle.
Użyj `URUCHOM_NEXUS_KONSOLA.bat` aby widzieć konsolę.

---

## 📞 Kontakt

Jeśli nadal masz problemy:

1. **Uruchom:** `NEXUS_DIAGNOSTYKA_32BIT.bat`
2. **Wyślij raport** z pulpitu do: support@nexus-pos.pl
3. **Dołącz screenshot** błędu (jeśli występuje)

---

**Data utworzenia:** 2026-01-31  
**Wersja:** 1.0  
**Dla:** NEXUS POS 6.1.191+
