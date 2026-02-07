# 📝 Changelog Integracji EuroPlatform z Nexus POS

## [2.0.0] - 2026-01-31

### ✨ Nowe Funkcje

#### 🔧 Automatyczna Instalacja RadServ
- **Instalacja podczas setup Nexusa**: RadServ 3.5.1 instaluje się automatycznie podczas instalacji Nexus POS
- **Konfiguracja pliku hosts**: Automatyczne dodanie wpisu `127.0.0.1 rad.mparagon.pl`
- **Weryfikacja instalacji**: Sprawdzanie czy usługa RADSRV została poprawnie zainstalowana i uruchomiona
- **Fallback do instalacji ręcznej**: Jeśli automatyczna instalacja się nie powiedzie, użytkownik może zainstalować RadServ z modalu

#### 📊 Rozszerzony Modal EuroPlatform
- **PUID/MPUID**: Wyświetlanie unikalnego identyfikatora stanowiska
- **ID Lokacji**: Pokazywanie przypisanej lokalizacji
- **PIN**: Maskowane wyświetlanie PIN-u (••••••)
- **Status Połączenia**: Badge ze statusem weryfikacji (Zweryfikowane ✓ / Niezweryfikowane)
- **Liczba promocji**: Wyświetlanie ilości aktywnych promocji
- **Środowisko**: Pokazywanie aktywnego środowiska (EP/PROD / EP/TEST)

#### 🔐 Pełna Procedura Rejestracji
- **Generowanie MPUID**: Automatyczne tworzenie unikalnego identyfikatora na podstawie vendor code, location ID i numeru stanowiska
- **Rejestracja przez RadServ**: Komunikacja z lokalnym RadServ zamiast bezpośrednio z Edge API
- **Czyszczenie poprzedniej rejestracji**: Automatyczne wywołanie `/v2/auth/mcuidclear` przed nową rejestracją
- **Otrzymywanie tokenu i klucza**: Przechwytywanie `token` i `crypto_key` z odpowiedzi rejestracji
- **Restart RadServ**: Automatyczny restart usługi po rejestracji aby załadować nową konfigurację
- **Walidacja danych**: Sprawdzanie poprawności wprowadzonych danych przed rejestracją

#### ✅ Weryfikacja Połączenia
- **Przycisk "Zweryfikuj połączenie"**: Nowy przycisk do testowania integracji
- **Wysyłanie testowego paragonu**: Automatyczne wysłanie paragonu testowego do EuroPlatform
- **Weryfikacja odpowiedzi**: Sprawdzanie czy EuroPlatform przyjął paragon (status 200)
- **Zapisywanie statusu weryfikacji**: Persystencja informacji o zweryfikowanym połączeniu
- **Visual feedback**: Badge zmienia kolor na zielony po pomyślnej weryfikacji

#### 💾 Persystencja Sesji
- **Zapis w bazie SQLite**: Wszystkie dane rejestracji zapisywane w tabeli `settings`
- **Przechowywane dane**:
  - `mpuid` - unikalny identyfikator stanowiska
  - `token` - token autoryzacji
  - `crypto_key` - klucz kryptograficzny
  - `locationId` - ID lokalizacji
  - `pin` - PIN dealera
  - `posNum` - numer stanowiska
  - `vendor` - kod vendora (INSFT)
  - `registered_at` - data rejestracji
  - `connectionVerified` - czy połączenie zostało zweryfikowane
  - `lastVerified` - data ostatniej weryfikacji
- **Automatyczne wczytywanie**: Dane są wczytywane przy każdym uruchomieniu Nexusa
- **Współpraca z RadServ**: RadServ również przechowuje token w `C:\rad\remote_config.json`
- **Brak potrzeby ponownej rejestracji**: Po restarcie komputera sesja pozostaje aktywna

### 🔄 Zmiany

#### Modal EuroPlatform (`js/europlatform-settings.js`)
- Dodano nowe pola do wyświetlania: PUID, ID Lokacji, PIN, Status Połączenia
- Dodano style dla badge'y statusu (verified, unverified, testing)
- Rozszerzono funkcję `checkStatus()` o wczytywanie zapisanych ustawień
- Przepisano funkcję `handleRegister()` zgodnie z procedurą z dokumentacji:
  1. Generowanie MPUID
  2. Czyszczenie poprzedniej rejestracji
  3. Rejestracja przez RadServ
  4. Restart RadServ
  5. Zapis danych w bazie
- Dodano nową funkcję `verifyConnection()` do testowania połączenia
- Dodano przycisk "Zweryfikuj połączenie" w grid akcji

#### Instalator (`postinstall.js`)
- Dodano funkcję `installRADSRV()`:
  - Sprawdzanie czy usługa RADSRV już istnieje
  - Lokalizowanie instalatora w resources/app
  - Uruchamianie instalatora w trybie cichym (`/S`)
  - Weryfikacja instalacji przez `sc query RADSRV`
  - Uruchamianie usługi jeśli jest zatrzymana
- Dodano funkcję `configureHostsFile()`:
  - Sprawdzanie czy wpis już istnieje
  - Dodawanie `127.0.0.1 rad.mparagon.pl` do pliku hosts
  - Obsługa błędów braku uprawnień

### 🐛 Poprawki

- **Błąd 499 (Token not found)**: Teraz rejestracja odbywa się przez RadServ, który automatycznie zapisuje token
- **Błąd 491 (Invalid signature)**: Czyszczenie poprzedniej rejestracji przed nową
- **Brak persystencji**: Wszystkie dane są teraz zapisywane w bazie i wczytywane przy starcie
- **Brak weryfikacji**: Dodano mechanizm testowania połączenia przez wysłanie paragonu

### 📚 Dokumentacja

- **INSTRUKCJA_INTEGRACJI_NEXUS.md**: Pełna instrukcja krok po kroku
  - Przegląd funkcji
  - Automatyczna instalacja
  - Procedura rejestracji
  - Weryfikacja połączenia
  - Persystencja sesji
  - Rozwiązywanie problemów
  - Diagnostyka
- **CHANGELOG_INTEGRACJI.md**: Ten plik - historia zmian

### 🔧 Techniczne

- **Format MPUID**: `737883797084{LOCATION_ID:6}{POS_NUM:4}`
  - Przykład: `737883797084000364990010` dla lokacji 36499, stanowisko 1
- **Endpoint rejestracji**: `POST https://127.0.0.1:10443/v2/auth/registration`
- **Endpoint weryfikacji**: `POST https://127.0.0.1:10443/v2/pos/online/receipts/send_receipt`
- **Struktura testowego paragonu**: Minimalny paragon z jedną pozycją wartości 1.00 PLN
- **Timeout restartu RadServ**: 20 sekund

---

## [1.0.0] - 2026-01-25

### ✨ Pierwsza Wersja

- Podstawowa integracja z RadServ
- Modal ustawień EuroPlatform
- Synchronizacja promocji
- Obsługa kart lojalnościowych
- Klient RadServ API v2
- Dokumentacja API

### ⚠️ Znane Problemy (rozwiązane w 2.0.0)

- Brak automatycznej instalacji RadServ
- Brak persystencji sesji po restarcie
- Brak weryfikacji połączenia
- Ręczna rejestracja przez menu RadServ
- Brak wyświetlania PUID i innych danych

---

## Legenda

- ✨ Nowe funkcje
- 🔄 Zmiany
- 🐛 Poprawki
- 📚 Dokumentacja
- 🔧 Techniczne
- ⚠️ Znane problemy
- 🔐 Bezpieczeństwo
- 💾 Baza danych
- 📊 UI/UX

---

*Changelog prowadzony dla projektu Nexus POS*  
*Ostatnia aktualizacja: 31.01.2026*
