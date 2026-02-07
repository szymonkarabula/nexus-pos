# Synchronizacja przez QR Code - Dokumentacja

## Przegląd

Dodano funkcjonalność synchronizacji z chmurą poprzez zeskanowanie kodu QR telefonem zalogowanym do portalu Nexus. System obsługuje dwie metody synchronizacji:

1. **Dotychczasowa metoda** - automatyczna synchronizacja przez Firestore
2. **Nowa metoda przez QR** - szybka synchronizacja poprzez zeskanowanie kodu QR

## Instalacja

### 1. Zainstaluj wymagane zależności

```bash
npm install qrcode
```

### 2. Pliki dodane/zmodyfikowane

#### Nowe pliki:
- `css/qr-sync.css` - Style dla modułu synchronizacji QR
- `js/qr-sync.js` - Logika frontendowa synchronizacji QR
- `portal-qr-sync.html` - Kod portalu webowego do skanowania QR

#### Zmodyfikowane pliki:
- `package.json` - Dodano zależność `qrcode`
- `cloudSync.js` - Dodano funkcje:
  - `generateQRSyncToken()` - Generuje token i kod QR
  - `listenForQRSync()` - Nasłuchuje na potwierdzenie synchronizacji
  - `performQRSync()` - Wykonuje synchronizację
- `main.js` - Dodano handlery IPC:
  - `qr-sync:generate-token` - Generuje token synchronizacji
  - `qr-sync:start-listening` - Uruchamia nasłuchiwanie
- `preload.js` - Dodano API dla frontendu:
  - `generateQRSyncToken()` - Generuje token
  - `startQRSyncListening()` - Uruchamia nasłuchiwanie
  - `onQRSyncConfirmed()` - Nasłuchuje na potwierdzenie
- `Nexus-Pos.html` - Dodano:
  - Link do CSS `qr-sync.css`
  - Link do JS `qr-sync.js`
  - Kafelek "Synchronizacja przez QR" w ustawieniach
  - Modal synchronizacji QR

## Jak używać

### W aplikacji POS:

1. Przejdź do **Ustawienia** → **Synchronizacja przez QR**
2. Kliknij kafelek "Synchronizacja przez QR"
3. Zostanie wygenerowany kod QR (ważny 5 minut)
4. Zeskanuj kod QR telefonem zalogowanym do portalu Nexus
5. Po skanowaniu synchronizacja zostanie automatycznie wykonana

### W portalu webowym:

1. Otwórz plik `portal-qr-sync.html` w przeglądarce (lub wdróż na serwerze)
2. Zaloguj się do konta Nexus (wymaga konfiguracji Firebase Auth)
3. Kliknij "Rozpocznij skanowanie QR"
4. Zeskanuj kod QR wyświetlony w aplikacji POS
5. Synchronizacja zostanie potwierdzona automatycznie

## Konfiguracja portalu

### 1. Konfiguracja Firebase

W pliku `portal-qr-sync.html` zaktualizuj konfigurację Firebase:

```javascript
const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_AUTH_DOMAIN",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_STORAGE_BUCKET",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID"
};
```

### 2. Funkcja getCurrentUserId()

Zaktualizuj funkcję `getCurrentUserId()` w `portal-qr-sync.html`, aby zwracała ID zalogowanego użytkownika:

```javascript
function getCurrentUserId() {
    // Przykład z Firebase Auth
    return firebase.auth().currentUser?.uid || 'anonymous';
    
    // Lub z własnego systemu autoryzacji
    // return localStorage.getItem('userId') || 'anonymous';
}
```

### 3. Wdrożenie portalu

Plik `portal-qr-sync.html` można:
- Wdrożyć jako osobną stronę w portalu Nexus
- Zintegrować z istniejącym portalem
- Użyć jako komponent w aplikacji React/Vue/Angular

## Struktura danych

### Token synchronizacji (Firestore)

Ścieżka: `clients/{clientId}/stores/{storeId}/terminals/{terminalId}/sync/qr_token`

```javascript
{
    token: "hex_token_string",
    expiresAt: 1234567890123, // timestamp
    createdAt: 1234567890000,
    status: "pending" | "confirmed" | "completed",
    terminalId: "terminal-id",
    storeId: "store-id",
    clientId: "client-id",
    confirmedAt: 1234567890123, // gdy status = "confirmed"
    confirmedBy: "user-id", // ID użytkownika z portalu
    confirmedFrom: "portal"
}
```

### Kod QR (JSON)

```json
{
    "type": "nexus-sync",
    "token": "hex_token_string",
    "terminalId": "terminal-id",
    "storeId": "store-id",
    "clientId": "client-id",
    "timestamp": 1234567890123
}
```

## Bezpieczeństwo

1. **Tokeny wygasają** - Każdy token jest ważny tylko przez 5 minut
2. **Weryfikacja użytkownika** - Portal wymaga zalogowania przed skanowaniem
3. **Autoryzacja Firestore** - Wymagane odpowiednie uprawnienia do zapisu w Firestore
4. **Jednorazowe użycie** - Token jest oznaczany jako "completed" po synchronizacji

## Rozwiązywanie problemów

### Kod QR nie generuje się

- Sprawdź czy biblioteka `qrcode` jest zainstalowana: `npm list qrcode`
- Sprawdź logi w konsoli aplikacji (F12)
- Upewnij się, że konfiguracja terminala jest kompletna (clientId, storeId, terminalId)

### Skanowanie nie działa w portalu

- Sprawdź uprawnienia do kamery w przeglądarce
- Upewnij się, że biblioteka `html5-qrcode` jest załadowana
- Sprawdź konfigurację Firebase w portalu

### Synchronizacja nie jest potwierdzana

- Sprawdź uprawnienia Firestore dla użytkownika portalu
- Sprawdź czy token nie wygasł (ważny 5 minut)
- Sprawdź logi w konsoli portalu i aplikacji POS

## Przyszłe rozszerzenia

- [ ] Obsługa wielu terminali jednocześnie
- [ ] Historia synchronizacji
- [ ] Powiadomienia push o synchronizacji
- [ ] Synchronizacja selektywna (tylko wybrane dane)
- [ ] Szyfrowanie tokenów
