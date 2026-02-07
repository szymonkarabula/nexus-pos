# Dokumentacja Synchronizacji Ustawień z Firestore

## 📋 Spis treści
1. [Struktura ścieżki Firestore](#struktura-ścieżki-firestore)
2. [Lokalizacja dokumentu](#lokalizacja-dokumentu)
3. [Struktura danych](#struktura-danych)
4. [Przykłady odczytu z chmury](#przykłady-odczytu-z-chmury)
5. [Nasłuchiwanie zmian](#nasłuchiwanie-zmian)
6. [Format danych](#format-danych)

---

## 1. Struktura ścieżki Firestore

### Pełna ścieżka do dokumentu ustawień:
```
clients/{clientId}/stores/{storeId}/terminals/{terminalId}/settings/all
```

### Przykład rzeczywistej ścieżki:
```
clients/VvrY8VvTRNhsSxGNuzPXPTfKF6A2/stores/Nexus_Test/terminals/Nexus_Pos/settings/all
```

### Składniki ścieżki:
- **`clients/{clientId}`** - Kolekcja klientów (identyfikator klienta)
- **`stores/{storeId}`** - Kolekcja sklepów (identyfikator sklepu)
- **`terminals/{terminalId}`** - Kolekcja terminali (identyfikator terminala)
- **`settings/all`** - Dokument zawierający wszystkie ustawienia

---

## 2. Lokalizacja dokumentu

### Typ dokumentu:
- **Typ**: Dokument (Document), nie kolekcja
- **Metoda zapisu**: `firestoreDb.doc(path).set(data, { merge: true })`
- **Metoda odczytu**: `firestoreDb.doc(path).get()`

### Konfiguracja terminala:
Dane `clientId`, `storeId`, `terminalId` są przechowywane w pliku konfiguracyjnym:
- **Lokalizacja**: `{userData}/pos-config.json` (Electron: `app.getPath('userData')`)
- **Struktura pliku**:
```json
{
    "clientId": "VvrY8VvTRNhsSxGNuzPXPTfKF6A2",
    "storeId": "Nexus_Test",
    "terminalId": "Nexus_Pos"
}
```

---

## 3. Struktura danych

### Główny obiekt ustawień:
Dokument `settings/all` zawiera **cały obiekt ustawień** jako płaski dokument Firestore.

### Przykładowa struktura danych:
```json
{
    "fiscal": {
        "driver": "NOVITUS",
        "fiscalPrinter": "COM3",
        "deviceInstanceId": "USB\\VID_1234&PID_5678\\...",
        "autoConnectEnabled": true,
        "companyData": {
            "name": "Nazwa Firmy",
            "address": "Adres firmy",
            "nip": "1234567890",
            "city": "Miasto",
            "postalCode": "00-000"
        },
        "cashier": {
            "name": "Kierownik",
            "pin": "1234"
        }
    },
    "networking": {
        "hostPort": 8080,
        "hostSharingMode": "shared_shift",
        "guestMode": false
    },
    "customerDisplay": {
        "mode": "promo",
        "orientation": "landscape",
        "screensaver": {
            "delayAfterTransaction": 30,
            "files": []
        }
    },
    "appearance": {
        "darkMode": true,
        "fullscreen": true,
        "zoom": 100,
        "windowWidth": 1280,
        "windowHeight": 768,
        "layoutMode": "standard",
        "showModalNumpad": true,
        "showModalOsk": false,
        "enableUiSounds": true,
        "posLayout": false,
        "hideScheduleModule": false,
        "hideGoalsModule": false
    },
    "devices": {
        "scale": {
            "port": "COM4",
            "baudRate": 9600
        },
        "cashDrawer": {
            "printerName": "Drukarka",
            "method": 1
        }
    },
    "europlatform": {
        "storeId": "STORE123"
    },
    "productDb": {
        "mode": "external",
        "syncEnabled": true
    }
}
```

---

## 4. Przykłady odczytu z chmury

### JavaScript (Firebase Admin SDK):
```javascript
const admin = require('firebase-admin');
const serviceAccount = require('./firebase-admin-key.json');

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// Odczyt ustawień dla konkretnego terminala
async function getTerminalSettings(clientId, storeId, terminalId) {
    const settingsPath = `clients/${clientId}/stores/${storeId}/terminals/${terminalId}/settings/all`;
    const doc = await db.doc(settingsPath).get();
    
    if (doc.exists) {
        return doc.data();
    } else {
        return null;
    }
}

// Przykład użycia:
const settings = await getTerminalSettings(
    'VvrY8VvTRNhsSxGNuzPXPTfKF6A2',
    'Nexus_Test',
    'Nexus_Pos'
);

console.log('Ustawienia fiskalne:', settings.fiscal);
console.log('Port hosta:', settings.networking?.hostPort);
```

### Python (Firebase Admin SDK):
```python
import firebase_admin
from firebase_admin import credentials, firestore

cred = credentials.Certificate('firebase-admin-key.json')
firebase_admin.initialize_app(cred)
db = firestore.client()

def get_terminal_settings(client_id, store_id, terminal_id):
    settings_path = f'clients/{client_id}/stores/{store_id}/terminals/{terminal_id}/settings/all'
    doc_ref = db.document(settings_path)
    doc = doc_ref.get()
    
    if doc.exists:
        return doc.to_dict()
    else:
        return None

# Przykład użycia:
settings = get_terminal_settings(
    'VvrY8VvTRNhsSxGNuzPXPTfKF6A2',
    'Nexus_Test',
    'Nexus_Pos'
)

print('Ustawienia fiskalne:', settings.get('fiscal'))
print('Port hosta:', settings.get('networking', {}).get('hostPort'))
```

### Odczyt wszystkich terminali w sklepie:
```javascript
async function getAllTerminalsSettings(clientId, storeId) {
    const terminalsPath = `clients/${clientId}/stores/${storeId}/terminals`;
    const terminalsSnapshot = await db.collection(terminalsPath).get();
    
    const allSettings = {};
    
    for (const terminalDoc of terminalsSnapshot.docs) {
        const terminalId = terminalDoc.id;
        const settingsPath = `${terminalsPath}/${terminalId}/settings/all`;
        const settingsDoc = await db.doc(settingsPath).get();
        
        if (settingsDoc.exists) {
            allSettings[terminalId] = settingsDoc.data();
        }
    }
    
    return allSettings;
}
```

### Odczyt wszystkich sklepów klienta:
```javascript
async function getAllStoresSettings(clientId) {
    const storesPath = `clients/${clientId}/stores`;
    const storesSnapshot = await db.collection(storesPath).get();
    
    const allSettings = {};
    
    for (const storeDoc of storesSnapshot.docs) {
        const storeId = storeDoc.id;
        const terminalsPath = `${storesPath}/${storeId}/terminals`;
        const terminalsSnapshot = await db.collection(terminalsPath).get();
        
        allSettings[storeId] = {};
        
        for (const terminalDoc of terminalsSnapshot.docs) {
            const terminalId = terminalDoc.id;
            const settingsPath = `${terminalsPath}/${terminalId}/settings/all`;
            const settingsDoc = await db.doc(settingsPath).get();
            
            if (settingsDoc.exists) {
                allSettings[storeId][terminalId] = settingsDoc.data();
            }
        }
    }
    
    return allSettings;
}
```

---

## 5. Nasłuchiwanie zmian

### Real-time listener (JavaScript):
```javascript
const settingsPath = `clients/${clientId}/stores/${storeId}/terminals/${terminalId}/settings/all`;

const unsubscribe = db.doc(settingsPath).onSnapshot((docSnapshot) => {
    if (docSnapshot.exists) {
        const settings = docSnapshot.data();
        console.log('Ustawienia zostały zaktualizowane:', settings);
        
        // Obsłuż aktualizację ustawień
        handleSettingsUpdate(settings);
    }
}, (error) => {
    console.error('Błąd nasłuchiwania:', error);
});

// Aby zatrzymać nasłuchiwanie:
// unsubscribe();
```

---

## 6. Format danych

### Typy danych w Firestore:
- **Obiekty zagnieżdżone**: Wszystkie ustawienia są zapisywane jako zagnieżdżone obiekty
- **Boolean**: `true` / `false`
- **Number**: Liczby całkowite i zmiennoprzecinkowe
- **String**: Tekst
- **Array**: Tablice (np. `screensaver.files`)

### Ważne uwagi:
1. **Merge strategy**: Ustawienia są zapisywane z opcją `{ merge: true }`, co oznacza że:
   - Nowe pola są dodawane
   - Istniejące pola są aktualizowane
   - Pola nieobecne w nowych danych pozostają bez zmian

2. **Kompletność danych**: Dokument zawiera **wszystkie** ustawienia aplikacji, nie tylko wybrane sekcje

3. **Synchronizacja dwukierunkowa**:
   - Zmiany lokalne → Firestore (gdy użytkownik zapisze ustawienia)
   - Zmiany w Firestore → Lokalna baza (gdy inny terminal zmieni ustawienia)

### Przykład zapisu (z kodu):
```javascript
// W cloudSync.js
async function syncAllSettings(settingsObject) {
    const fullPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/settings/all`;
    await firestoreDb.doc(fullPath).set(settingsObject, { merge: true });
}
```

---

## 7. Mapowanie pól ustawień

### Sekcja `fiscal`:
- `driver`: Sterownik drukarki fiskalnej (np. "NOVITUS", "ELZAB", "POSNET")
- `fiscalPrinter`: Port COM drukarki (np. "COM3")
- `deviceInstanceId`: Identyfikator urządzenia USB
- `autoConnectEnabled`: Czy automatycznie łączyć z drukarką
- `companyData`: Dane firmy (nazwa, adres, NIP, miasto, kod pocztowy)
- `cashier`: Dane kasjera (nazwa, PIN)

### Sekcja `networking`:
- `hostPort`: Port serwera hosta (domyślnie 8080)
- `hostSharingMode`: Tryb współdzielenia ("shared_shift" lub inne)
- `guestMode`: Czy terminal działa w trybie gościa

### Sekcja `customerDisplay`:
- `mode`: Tryb wyświetlania ("promo", "screensaver", itp.)
- `orientation`: Orientacja ekranu ("landscape", "portrait")
- `screensaver`: Ustawienia wygaszacza (opóźnienie, pliki)

### Sekcja `appearance`:
- `darkMode`: Tryb ciemny
- `fullscreen`: Pełny ekran
- `zoom`: Powiększenie interfejsu (w procentach)
- `windowWidth`, `windowHeight`: Rozmiar okna
- `layoutMode`: Tryb układu interfejsu
- `showModalNumpad`, `showModalOsk`: Wyświetlanie klawiatur
- `enableUiSounds`: Dźwięki interfejsu
- `posLayout`: Specjalny układ POS
- `hideScheduleModule`, `hideGoalsModule`: Ukrywanie modułów

### Sekcja `devices`:
- `scale`: Ustawienia wagi (port, prędkość transmisji)
- `cashDrawer`: Ustawienia szuflady (nazwa drukarki, metoda otwierania)

### Sekcja `europlatform`:
- `storeId`: Identyfikator sklepu w systemie Europlatform

### Sekcja `productDb`:
- `mode`: Tryb bazy produktów ("external", "internal")
- `syncEnabled`: Czy synchronizacja jest włączona

---

## 8. Przykłady zapytań

### Pobierz wszystkie terminale z określonym portem hosta:
```javascript
// Uwaga: Firestore nie obsługuje zapytań na zagnieżdżonych polach bezpośrednio
// Musisz pobrać wszystkie dokumenty i przefiltrować lokalnie

async function getTerminalsWithPort(clientId, storeId, port) {
    const terminalsPath = `clients/${clientId}/stores/${storeId}/terminals`;
    const terminalsSnapshot = await db.collection(terminalsPath).get();
    
    const results = [];
    
    for (const terminalDoc of terminalsSnapshot.docs) {
        const settingsPath = `${terminalsPath}/${terminalDoc.id}/settings/all`;
        const settingsDoc = await db.doc(settingsPath).get();
        
        if (settingsDoc.exists) {
            const settings = settingsDoc.data();
            if (settings.networking?.hostPort === port) {
                results.push({
                    terminalId: terminalDoc.id,
                    settings: settings
                });
            }
        }
    }
    
    return results;
}
```

### Pobierz wszystkie terminale z określonym sterownikiem fiskalnym:
```javascript
async function getTerminalsWithFiscalDriver(clientId, storeId, driver) {
    const terminalsPath = `clients/${clientId}/stores/${storeId}/terminals`;
    const terminalsSnapshot = await db.collection(terminalsPath).get();
    
    const results = [];
    
    for (const terminalDoc of terminalsSnapshot.docs) {
        const settingsPath = `${terminalsPath}/${terminalDoc.id}/settings/all`;
        const settingsDoc = await db.doc(settingsPath).get();
        
        if (settingsDoc.exists) {
            const settings = settingsDoc.data();
            if (settings.fiscal?.driver === driver) {
                results.push({
                    terminalId: terminalDoc.id,
                    settings: settings
                });
            }
        }
    }
    
    return results;
}
```

---

## 9. Bezpieczeństwo

### Wymagane uprawnienia Firestore:
- **Odczyt**: `firestore.documents.get`
- **Zapis**: `firestore.documents.create`, `firestore.documents.update`
- **Nasłuchiwanie**: `firestore.documents.listen`

### Rekomendacje:
1. Używaj Firebase Admin SDK z kluczem serwisowym (nie klucza klienta)
2. Ogranicz dostęp do odpowiednich kolekcji w regułach Firestore
3. Nie przechowuj wrażliwych danych (np. haseł) w ustawieniach

---

## 10. Rozwiązywanie problemów

### Dokument nie istnieje:
- Sprawdź czy terminal zapisał ustawienia przynajmniej raz
- Sprawdź czy ścieżka jest poprawna (clientId, storeId, terminalId)

### Dane są nieaktualne:
- Użyj real-time listenera zamiast jednorazowego odczytu
- Sprawdź czy synchronizacja działa poprawnie w terminalu

### Błędy uprawnień:
- Sprawdź konfigurację Firebase Admin SDK
- Sprawdź reguły bezpieczeństwa Firestore

---

## 11. Kontakt i wsparcie

W razie pytań lub problemów, sprawdź:
- Logi aplikacji Nexus POS (konsola deweloperska)
- Logi Firebase (Firebase Console)
- Dokumentację Firebase Admin SDK

---

**Ostatnia aktualizacja**: 2025-01-XX
**Wersja**: 1.0



