# Instrukcja Menu Instalatora NEXUS POS

## Opcje Menu Instalatora

Instalator NEXUS POS oferuje teraz trzy opcje:

### 1. Instalacja (domyślna)
- Instaluje aplikację NEXUS POS na komputerze
- Tworzy skróty na pulpicie i w menu Start
- Instaluje dodatkowe komponenty (updater, RustDesk, itp.)

### 2. Naprawa Instalacji
- Przywraca uszkodzone pliki aplikacji
- Naprawia skróty i wpisy rejestru
- Zachowuje ustawienia użytkownika i bazę danych
- Uruchamia skrypty naprawy dodatkowych komponentów

### 3. Odinstalowanie
- Usuwa aplikację NEXUS POS z komputera
- Usuwa skróty i wpisy rejestru
- **UWAGA:** Baza danych i ustawienia użytkownika są zachowane w `%APPDATA%\NEXUS POS`

## Jak Użyć Menu

### Podczas Instalacji

1. **Jeśli aplikacja NIE jest zainstalowana:**
   - Instalator automatycznie rozpocznie proces instalacji
   - Nie wyświetli menu wyboru

2. **Jeśli aplikacja JEST już zainstalowana:**
   - Instalator wyświetli okno z pytaniem:
     ```
     NEXUS POS jest już zainstalowany.
     
     Wybierz akcję:
     
     TAK - Napraw instalację (zachowa ustawienia)
     NIE - Odinstaluj aplikację
     ANULUJ - Anuluj
     ```

### Parametry Wiersza Polecenia

Możesz również użyć parametrów wiersza polecenia:

#### Naprawa Instalacji
```cmd
"NEXUS POS Setup X.X.X.exe" /REPAIR
```

#### Odinstalowanie
```cmd
"NEXUS POS Setup X.X.X.exe" /UNINSTALL
```

#### Instalacja w trybie cichym (pomija menu)
```cmd
"NEXUS POS Setup X.X.X.exe" /S
```

## Co Robi Naprawa Instalacji?

Funkcja naprawy wykonuje następujące operacje:

1. **Przywracanie plików aplikacji**
   - Nadpisuje uszkodzone pliki aplikacji
   - Instaluje brakujące pliki

2. **Naprawa skrótów**
   - Tworzy ponownie skróty na pulpicie
   - Naprawia skróty w menu Start

3. **Naprawa wpisów rejestru**
   - Aktualizuje wpisy w rejestrze Windows
   - Naprawia ścieżki instalacji

4. **Sprawdzanie usług systemowych**
   - Sprawdza status usług systemowych (RustDesk, VNC, itp.)
   - Uruchamia skrypty naprawy jeśli potrzeba

5. **Naprawa dodatkowych komponentów**
   - Uruchamia `postinstall.exe` do naprawy komponentów
   - Instaluje brakujące narzędzia

## Co Jest Zachowane Podczas Naprawy?

✅ **Zachowane:**
- Baza danych (produkty, transakcje, ustawienia)
- Pliki konfiguracyjne użytkownika
- Ustawienia aplikacji
- Historia transakcji

❌ **Nadpisane:**
- Pliki aplikacji (main.js, HTML, itp.)
- Skróty (zostaną utworzone ponownie)
- Wpisy rejestru (zostaną zaktualizowane)

## Co Jest Usuwane Podczas Odinstalowania?

❌ **Usuwane:**
- Pliki aplikacji w katalogu instalacji
- Skróty na pulpicie i w menu Start
- Wpisy rejestru Windows
- Usługi systemowe (opcjonalnie)

✅ **Zachowane:**
- Baza danych w `%APPDATA%\NEXUS POS`
- Pliki konfiguracyjne użytkownika
- Historia transakcji

## Rozwiązywanie Problemów

### Problem: Menu nie wyświetla się
**Rozwiązanie:** Upewnij się, że uruchamiasz instalator jako administrator i że aplikacja jest już zainstalowana.

### Problem: Naprawa nie działa
**Rozwiązanie:** 
1. Spróbuj odinstalować aplikację i zainstalować ponownie
2. Sprawdź uprawnienia administratora
3. Sprawdź czy antywirus nie blokuje instalatora

### Problem: Odinstalowanie nie usuwa wszystkich plików
**Rozwiązanie:** To jest zamierzone zachowanie - baza danych i ustawienia są zachowane dla bezpieczeństwa. Możesz je ręcznie usunąć z `%APPDATA%\NEXUS POS` jeśli chcesz całkowicie usunąć aplikację.

## Uwagi Techniczne

- Menu wyboru akcji jest wyświetlane tylko gdy aplikacja jest już zainstalowana
- Tryb naprawy zachowuje wszystkie dane użytkownika
- Odinstalowanie można anulować przed rozpoczęciem procesu
- Wszystkie operacje wymagają uprawnień administratora






