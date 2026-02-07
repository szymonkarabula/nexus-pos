# Jak działa synchronizacja przez QR - Szczegółowy opis

## Przegląd procesu

Synchronizacja przez QR pozwala na szybkie połączenie terminala Nexus POS z portalem Nexus Cloud poprzez zeskanowanie kodu QR telefonem.

## Krok po kroku - jak to działa

### 1. W aplikacji Nexus POS

1. **Użytkownik otwiera modal synchronizacji:**
   - Przechodzi do: Ustawienia → Synchronizacja z Chmurą
   - Wybiera tryb "Skanuj QR"

2. **Aplikacja generuje token synchronizacji:**
   - Tworzy unikalny token (32 bajty hex)
   - Token jest ważny przez 5 minut
   - Zapisuje token w Firestore pod ścieżką:
     ```
     clients/{clientId}/stores/{storeId}/terminals/{terminalId}/sync/qr_token
     ```
   - Status tokenu: `pending`

3. **Aplikacja generuje kod QR:**
   - Kod QR zawiera JSON z danymi:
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
   - Kod QR jest wyświetlany w modalu

4. **Aplikacja nasłuchuje na potwierdzenie:**
   - Nasłuchuje zmian w Firestore dla ścieżki tokenu
   - Oczekuje na zmianę statusu z `pending` na `confirmed`

### 2. W portalu Nexus Cloud (na telefonie)

1. **Użytkownik loguje się do portalu:**
   - Otwiera portal Nexus Cloud w przeglądarce na telefonie
   - Loguje się do swojego konta (Firebase Auth)

2. **Użytkownik otwiera funkcję skanowania QR:**
   - Przechodzi do szczegółów terminala
   - Kliknie przycisk "Synchronizacja QR"
   - Kliknie "Rozpocznij skanowanie QR"

3. **Portal skanuje kod QR:**
   - Używa biblioteki `html5-qrcode` do skanowania
   - Odczytuje dane z kodu QR (JSON)

4. **Portal weryfikuje i potwierdza:**
   - Sprawdza czy kod QR jest typu `nexus-sync`
   - Pobiera ID zalogowanego użytkownika (Firebase Auth)
   - Aktualizuje token w Firestore:
     ```javascript
     {
       status: 'confirmed',
       confirmedAt: Date.now(),
       confirmedBy: userId, // ID użytkownika z portalu
       confirmedFrom: 'portal'
     }
     ```

### 3. Powrót do aplikacji Nexus POS

1. **Aplikacja wykrywa potwierdzenie:**
   - Nasłuchiwanie Firestore wykrywa zmianę statusu na `confirmed`
   - Wywołuje callback `handleSyncConfirmed()`

2. **Aplikacja wykonuje synchronizację:**
   - Wywołuje `performQRSync()`
   - Synchronizuje status systemu do Firestore
   - Może wykonać dodatkowe operacje synchronizacji

3. **Aplikacja wyświetla sukces:**
   - Pokazuje komunikat "Synchronizacja zakończona pomyślnie!"
   - Zamyka modal po 3 sekundach

## Struktura danych w Firestore

### Token synchronizacji

**Ścieżka:** `clients/{clientId}/stores/{storeId}/terminals/{terminalId}/sync/qr_token`

**Struktura:**
```javascript
{
  token: "hex_token_string",           // Unikalny token (32 bajty)
  expiresAt: 1234567890123,            // Timestamp wygaśnięcia (5 min)
  createdAt: 1234567890000,            // Timestamp utworzenia
  status: "pending" | "confirmed" | "completed",
  terminalId: "terminal-id",
  storeId: "store-id",
  clientId: "client-id",
  confirmedAt: 1234567890123,          // Timestamp potwierdzenia (gdy status = "confirmed")
  confirmedBy: "user-id",              // ID użytkownika z portalu
  confirmedFrom: "portal"              // Źródło potwierdzenia
}
```

## Bezpieczeństwo

1. **Tokeny wygasają** - Każdy token jest ważny tylko przez 5 minut
2. **Weryfikacja użytkownika** - Portal wymaga zalogowania przed skanowaniem
3. **Autoryzacja Firestore** - Wymagane odpowiednie uprawnienia do zapisu
4. **Jednorazowe użycie** - Token jest oznaczany jako "completed" po synchronizacji
5. **Unikalność tokenu** - Każdy token jest generowany losowo (crypto.randomBytes)

## Przepływ danych

```
┌─────────────────┐
│  Nexus POS      │
│  (Desktop)      │
└────────┬────────┘
         │
         │ 1. Generuje token
         │    i kod QR
         ▼
┌─────────────────┐
│   Firestore     │
│   (Token:       │
│    pending)     │
└────────┬────────┘
         │
         │ 2. Zapisuje token
         │
         ▼
┌─────────────────┐
│  Portal Nexus   │
│  (Telefon)      │
└────────┬────────┘
         │
         │ 3. Skanuje QR
         │    i potwierdza
         ▼
┌─────────────────┐
│   Firestore     │
│   (Token:       │
│    confirmed)   │
└────────┬────────┘
         │
         │ 4. Wykrywa zmianę
         │
         ▼
┌─────────────────┐
│  Nexus POS      │
│  (Desktop)      │
└─────────────────┘
         │
         │ 5. Wykonuje
         │    synchronizację
         ▼
    ✅ Sukces!
```

## Wymagania

### Aplikacja Nexus POS:
- ✅ Konfiguracja terminala (clientId, storeId, terminalId)
- ✅ Połączenie z Firestore
- ✅ Biblioteka `qrcode` (npm install qrcode)

### Portal Nexus Cloud:
- ✅ Firebase Auth (użytkownik zalogowany)
- ✅ Biblioteka `html5-qrcode` (CDN)
- ✅ Uprawnienia do zapisu w Firestore
- ✅ Dostęp do kamery telefonu

## Rozwiązywanie problemów

### Kod QR nie generuje się
- Sprawdź czy terminal ma pełną konfigurację (clientId, storeId, terminalId)
- Sprawdź logi w konsoli aplikacji
- Upewnij się, że biblioteka `qrcode` jest zainstalowana

### Portal nie może zeskanować QR
- Sprawdź uprawnienia kamery w przeglądarce
- Upewnij się, że biblioteka `html5-qrcode` jest załadowana
- Sprawdź czy kod QR nie jest uszkodzony

### Synchronizacja nie jest potwierdzana
- Sprawdź uprawnienia Firestore dla użytkownika portalu
- Sprawdź czy token nie wygasł (ważny 5 minut)
- Sprawdź logi w konsoli portalu i aplikacji POS

### Token wygasł
- Wygeneruj nowy kod QR (przycisk "Odśwież")
- Token jest ważny tylko 5 minut dla bezpieczeństwa
