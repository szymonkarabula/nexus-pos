# Synchronizacja Ustawień Fiskalnych z Firestore

## Przegląd

Zaimplementowano pełną synchronizację dwukierunkową ustawień fiskalnych z Firestore. Wszystkie dane z modala ustawień fiskalnych są teraz automatycznie zapisywane do Firestore i aplikacja nasłuchuje zmian w czasie rzeczywistym.

## Co zostało zaimplementowane

### 1. Zapis wszystkich danych do Firestore

Funkcja `save()` w module `FiscalSettingsModule` została rozszerzona o:
- Zapis wszystkich pól z modala ustawień fiskalnych
- Automatyczną synchronizację do Firestore przez `cloudSync.syncFiscalSettings`
- Dodatkową bezpośrednią synchronizację przez `syncToFirebase` dla pewności

**Zapisywane pola:**
- ✅ Tryb fiskalny (`enabled`)
- ✅ Auto-łączenie (`autoConnectEnabled`)
- ✅ Sterownik drukarki (`driver`: NOVITUS, POSNET, ELZAB)
- ✅ Port COM (`fiscalPrinter`)
- ✅ Metody płatności (`fiscalMethods`: cash, card, eur, usd)
- ✅ Paragon z NIP (`nipForcesFiscal`)
- ✅ Wydruki potwierdzeń (`printConfirmations`: onLogin, onOpenShift)
- ✅ Device Instance ID (`deviceInstanceId`)

### 2. Nasłuchiwanie zmian w Firestore

Dodano automatyczne nasłuchiwanie na zmiany w Firestore dla ustawień fiskalnych:
- Listener uruchamia się automatycznie przy załadowaniu modułu
- Wykrywa zmiany w czasie rzeczywistym
- Aktualizuje lokalny stan aplikacji (`AppState.settings.fiscal`)
- Automatycznie odświeża UI modala, jeśli jest otwarty

### 3. Nowe funkcje

#### `getFiscalSettingsFirestorePath()`
Pobiera pełną ścieżkę Firestore dla ustawień fiskalnych na podstawie konfiguracji terminala:
```
clients/{clientId}/stores/{storeId}/terminals/{terminalId}/settings/fiscal
```

#### `initFirestoreListener()`
Inicjalizuje nasłuchiwanie na zmiany w Firestore. Automatycznie wywoływane przy załadowaniu modułu.

#### `handleFirestoreUpdate(fiscalData)`
Obsługuje aktualizacje z Firestore:
- Aktualizuje `AppState.settings.fiscal`
- Odświeża UI modala, jeśli jest otwarty
- Loguje zmiany w konsoli

#### `stopFirestoreListener()`
Zatrzymuje nasłuchiwanie na zmiany w Firestore (dostępne w API modułu).

## Jak to działa

### Przepływ danych przy zapisie

1. Użytkownik klika "Zapisz Ustawienia Fiskalne" w modalu
2. Funkcja `save()` zbiera wszystkie dane z formularza
3. Dane są zapisywane do lokalnej bazy danych przez `saveSettings()`
4. `cloudSync.syncFiscalSettings()` synchronizuje dane do Firestore
5. Dodatkowo `syncToFirebase()` wykonuje bezpośrednią synchronizację dla pewności

### Przepływ danych przy zmianach w Firestore

1. Listener wykrywa zmianę w dokumencie Firestore
2. `handleFirestoreUpdate()` otrzymuje nowe dane
3. `AppState.settings.fiscal` jest aktualizowany
4. Jeśli modal jest otwarty, UI jest automatycznie odświeżany przez `init()`

## Struktura danych w Firestore

Dokument w Firestore przechowuje obiekt z następującą strukturą:

```javascript
{
  enabled: boolean,                    // Tryb fiskalny włączony/wyłączony
  autoConnectEnabled: boolean,         // Auto-łączenie włączone/wyłączone
  driver: string,                      // Sterownik: "NOVITUS" | "POSNET" | "ELZAB"
  fiscalPrinter: string,               // Port COM (np. "COM3")
  deviceInstanceId: string,            // PNP ID urządzenia (opcjonalne)
  fiscalMethods: {
    cash: boolean,                     // Gotówka
    card: boolean,                     // Karta
    eur: boolean,                      // EURO
    usd: boolean                       // USD
  },
  nipForcesFiscal: boolean,            // Paragon z NIP wymusza fiskalizację
  printConfirmations: {
    onLogin: boolean,                  // Potwierdzenie logowania
    onOpenShift: boolean               // Potwierdzenie otwarcia zmiany
  }
}
```

## Lokalizacja plików

- **Główny moduł:** `js/fiscal-settings.js`
- **Synchronizacja chmurowa:** `cloudSync.js` (funkcja `syncFiscalSettings`)
- **Handler zapisu:** `main.js` (handler `db-save-settings`)

## Użycie

### Automatyczne działanie

Synchronizacja działa automatycznie - nie wymaga żadnej dodatkowej konfiguracji. Po załadowaniu aplikacji:

1. Listener Firestore uruchamia się automatycznie
2. Wszystkie zapisy ustawień są synchronizowane do Firestore
3. Wszystkie zmiany w Firestore są automatycznie wykrywane i aplikowane

### Ręczne wywołanie (opcjonalne)

Jeśli potrzebujesz ręcznie zainicjalizować lub zatrzymać listener:

```javascript
// Inicjalizacja listenera
await FiscalSettingsModule.initFirestoreListener();

// Zatrzymanie listenera
FiscalSettingsModule.stopFirestoreListener();
```

## Logi i debugowanie

Moduł loguje wszystkie ważne operacje do konsoli:

- `[FiscalSettings] Uruchamiam nasłuchiwanie na zmiany w Firestore: {path}`
- `[FiscalSettings] Otrzymano aktualizację z Firestore: {data}`
- `[FiscalSettings] Zsynchronizowano ustawienia fiskalne do Firestore`
- `[FiscalSettings] Aktualizuję modal po zmianie w Firestore`

## Wymagania

- Firebase Admin SDK zainicjalizowany w `main.js`
- Plik konfiguracyjny `pos-config.json` z `clientId`, `storeId`, `terminalId`
- Moduł `cloudSync.js` załadowany i zainicjalizowany

## Uwagi

- Listener automatycznie sprawdza dostępność `electronAPI` przed inicjalizacją
- Jeśli konfiguracja terminala nie jest dostępna, nasłuchiwanie nie zostanie uruchomione
- Synchronizacja działa w obie strony: lokalne zmiany → Firestore, zmiany w Firestore → lokalny stan
- Modal automatycznie odświeża się tylko gdy jest otwarty - w przeciwnym razie dane są aktualizowane w tle

## Data implementacji

Implementacja wykonana: 2024


