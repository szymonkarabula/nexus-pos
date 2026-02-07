# Instrukcja Publikacji Aktualizacji dla NEXUS POS

## Wprowadzenie

System automatycznej aktualizacji pozwala klientom na automatyczne pobieranie i instalowanie nowych wersji aplikacji bez konieczności ręcznej instalacji z pendrive'a.

## Wymagania

1. **Serwer HTTP/HTTPS** - Musisz mieć dostęp do serwera, na którym będziesz hostować pliki aktualizacji
2. **Dostęp do serwera** - Możliwość wgrywania plików na serwer (FTP, SSH, panel hostingowy)

## Konfiguracja Serwera Aktualizacji

### 1. Przygotowanie Katalogu na Serwerze

Na Twoim serwerze utwórz katalog dla aktualizacji, np.:
```
/updates/
```

Ten katalog musi być dostępny przez HTTP/HTTPS pod adresem:
```
https://twoja-domena.pl/updates/
```

### 2. Konfiguracja URL w package.json

W pliku `package.json` znajdź sekcję `build.publish` i ustaw właściwy URL:

```json
"publish": {
  "provider": "generic",
  "url": "https://twoja-domena.pl/updates/"
}
```

**WAŻNE:** Zamień `https://twoja-domena.pl/updates/` na rzeczywisty adres Twojego serwera!

### 3. Konfiguracja URL w main.js

W pliku `main.js` znajdź linię z `autoUpdater.setFeedURL` i ustaw ten sam URL:

```javascript
autoUpdater.setFeedURL({
    provider: 'generic',
    url: 'https://twoja-domena.pl/updates/' // ZMIEŃ NA SWÓJ URL!
});
```

## Publikacja Nowej Wersji

### Krok 1: Zwiększ Numer Wersji

W pliku `package.json` zwiększ numer wersji:

```json
"version": "6.1.95"  // Zwiększ z 6.1.94 na 6.1.95 (lub wyższą)
```

### Krok 2: Zbuduj Aplikację

Uruchom komendę build:

```bash
npm run build
```

Lub jeśli używasz skryptu:

```bash
npm run prebuild
npm run build
```

### Krok 3: Znajdź Wygenerowane Pliki

Po zbudowaniu znajdziesz pliki w katalogu `release/`:

- `NEXUS POS Setup 6.1.95.exe` - Instalator dla użytkowników
- `latest.yml` - Plik metadanych aktualizacji (WAŻNY!)
- `NEXUS POS-6.1.95-full.nupkg` - Pakiet aktualizacji

### Krok 4: Wgraj Pliki na Serwer

Wgraj następujące pliki do katalogu `/updates/` na serwerze:

1. **`latest.yml`** - Ten plik MUSI być dostępny pod adresem:
   ```
   https://twoja-domena.pl/updates/latest.yml
   ```

2. **`NEXUS POS-6.1.95-full.nupkg`** - Pakiet aktualizacji:
   ```
   https://twoja-domena.pl/updates/NEXUS POS-6.1.95-full.nupkg
   ```

3. **Opcjonalnie:** `NEXUS POS Setup 6.1.95.exe` - Jeśli chcesz udostępnić pełny instalator

### Krok 5: Sprawdź Dostępność

Upewnij się, że pliki są dostępne przez przeglądarkę:

- Otwórz: `https://twoja-domena.pl/updates/latest.yml`
- Powinieneś zobaczyć zawartość pliku YAML

## Struktura Plików na Serwerze

```
/updates/
├── latest.yml                    (Zawsze najnowsza wersja)
├── NEXUS POS-6.1.95-full.nupkg  (Aktualna wersja)
├── NEXUS POS-6.1.94-full.nupkg  (Poprzednia wersja - opcjonalnie)
└── ...
```

**WAŻNE:** Plik `latest.yml` musi zawsze wskazywać na najnowszą wersję!

## Jak Działa Aktualizacja

1. **Automatyczne sprawdzanie:**
   - Przy starcie aplikacji (po 5 sekundach)
   - Co 4 godziny podczas pracy aplikacji

2. **Ręczne sprawdzanie:**
   - Użytkownik może kliknąć "Sprawdź dostępność aktualizacji" w ustawieniach

3. **Proces aktualizacji:**
   - Aplikacja pobiera `latest.yml` z serwera
   - Porównuje wersję z aktualną wersją aplikacji
   - Jeśli dostępna jest nowsza wersja, pobiera pakiet `.nupkg`
   - Po pobraniu użytkownik może zainstalować aktualizację
   - Aplikacja restartuje się z nową wersją

## Rozwiązywanie Problemów

### Problem: Aktualizacja nie jest wykrywana

**Rozwiązanie:**
1. Sprawdź, czy `latest.yml` jest dostępny pod właściwym URL
2. Sprawdź, czy URL w `package.json` i `main.js` jest identyczny
3. Sprawdź logi aplikacji (w konsoli deweloperskiej)

### Problem: Błąd pobierania aktualizacji

**Rozwiązanie:**
1. Sprawdź, czy plik `.nupkg` jest dostępny pod URL wskazanym w `latest.yml`
2. Sprawdź uprawnienia plików na serwerze (muszą być czytelne)
3. Sprawdź, czy serwer obsługuje HTTPS (zalecane)

### Problem: Aktualizacja nie instaluje się

**Rozwiązanie:**
1. Upewnij się, że aplikacja ma uprawnienia administratora
2. Sprawdź, czy nie ma innych instancji aplikacji uruchomionych
3. Sprawdź logi aplikacji

## Bezpieczeństwo

1. **HTTPS:** Zawsze używaj HTTPS dla serwera aktualizacji
2. **Weryfikacja:** electron-updater automatycznie weryfikuje podpisy plików
3. **Kontrola dostępu:** Ogranicz dostęp do katalogu `/updates/` tylko do odczytu

## Przykładowa Konfiguracja Serwera (Apache)

Jeśli używasz Apache, możesz dodać do `.htaccess`:

```apache
<Directory "/updates">
    Options -Indexes
    AllowOverride None
    Require all granted
</Directory>
```

## Przykładowa Konfiguracja Serwera (Nginx)

Jeśli używasz Nginx, dodaj do konfiguracji:

```nginx
location /updates/ {
    alias /path/to/updates/;
    autoindex off;
    add_header Cache-Control "no-cache";
}
```

## Podsumowanie

1. ✅ Zwiększ wersję w `package.json`
2. ✅ Zbuduj aplikację (`npm run build`)
3. ✅ Wgraj `latest.yml` i `.nupkg` na serwer
4. ✅ Sprawdź dostępność plików przez przeglądarkę
5. ✅ Klienci automatycznie otrzymają powiadomienie o aktualizacji

---

**Uwaga:** Pamiętaj, aby zawsze testować aktualizację na środowisku testowym przed publikacją dla wszystkich klientów!

