# 🚀 Nowe Funkcje Aktualizacji

## ✅ Co zostało dodane:

### 1. **Data Wersji**
   - ✅ Data buildu jest automatycznie zapisywana w `package.json` podczas `npm run build`
   - ✅ Data wyświetlana jest obok numeru wersji w UI aktualizacji
   - ✅ Format: "26 listopada 2025, 23:15"

### 2. **Automatyczny Backup Przed Aktualizacją**
   - ✅ Przed każdą aktualizacją automatycznie tworzony jest backup:
     - Baza danych (produkty, kasjerzy, ustawienia)
     - Wszystkie produkty
     - Wszystkie ustawienia
     - Wszystcy kasjerzy
   - ✅ Backup zapisywany jest w: `%userData%/update_backups/`
   - ✅ Nazwa pliku: `pre_update_backup_[wersja]_to_[nowa_wersja]_[timestamp].json`

### 3. **Przywracanie Backupów**
   - ✅ Lista wszystkich backupów przed aktualizacją w UI
   - ✅ Przywracanie backupu jednym kliknięciem
   - ✅ Po przywróceniu aplikacja automatycznie się przeładowuje
   - ✅ Przywracane są:
     - Produkty
     - Ustawienia
     - Kasjerzy

### 4. **UI do Zarządzania**
   - ✅ Sekcja "Backupy Przed Aktualizacją" w modalu aktualizacji
   - ✅ Lista backupów z datą i wersjami
   - ✅ Przycisk "Przywróć" przy każdym backupie
   - ✅ Przycisk "Odśwież Listę Backupów"

## 📋 Jak to działa:

### Automatyczny Backup:
1. Gdy dostępna jest nowa wersja i zostanie pobrana
2. Automatycznie tworzony jest backup przed instalacją
3. Backup zawiera pełną kopię bazy danych
4. Użytkownik otrzymuje powiadomienie o utworzeniu backupu

### Przywracanie:
1. Otwórz ustawienia → Aktualizacje Aplikacji
2. Zobacz listę backupów w sekcji "Backupy Przed Aktualizacją"
3. Kliknij "Przywróć" przy wybranym backupie
4. Potwierdź operację
5. Aplikacja przywróci dane i przeładuje się

## 🔧 Lokalizacja Backupów:

Backupy są przechowywane w:
```
%APPDATA%/nexus-pos/update_backups/
```

Lub w katalogu userData aplikacji Electron.

## ⚠️ Ważne:

- **Backup jest tworzony automatycznie** - nie musisz nic robić
- **Backup zawiera pełną kopię** - produkty, ustawienia, kasjerzy
- **Przywracanie zastępuje obecne dane** - upewnij się, że to chcesz zrobić
- **Backupy są przechowywane lokalnie** - nie są synchronizowane z chmurą

## 📝 Przykład użycia:

1. **Aktualizacja dostępna:**
   - Aplikacja wykrywa nową wersję
   - Pobiera aktualizację
   - **Automatycznie tworzy backup** przed instalacją
   - Czeka na potwierdzenie instalacji

2. **Po aktualizacji (jeśli problemy):**
   - Otwórz ustawienia → Aktualizacje
   - Zobacz listę backupów
   - Wybierz backup z przed problematycznej aktualizacji
   - Kliknij "Przywróć"
   - Aplikacja przywróci dane i przeładuje się

## 🎯 Korzyści:

- ✅ **Bezpieczeństwo** - zawsze masz backup przed aktualizacją
- ✅ **Łatwe przywracanie** - jeden klik, wszystko wraca
- ✅ **Automatyzacja** - nie musisz pamiętać o backupie
- ✅ **Przejrzystość** - widzisz datę wersji i historię backupów

---

**Uwaga:** Backupy są przechowywane lokalnie. Jeśli chcesz dodatkowe zabezpieczenie, możesz ręcznie skopiować pliki backupów do innej lokalizacji.

