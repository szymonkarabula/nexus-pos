# Wyjaśnienie Systemu Flagowania Produktów po Synchronizacji do SQL

## 📋 Przegląd Systemu

System działa w następujący sposób:
1. **Terminal/Portal** edytuje lub dodaje produkt w Firestore → ustawia flagi `source`, `updatedBy`, `terminalId`
2. **Skrypt `firestore_to_sql_sync.py`** wykrywa zmiany z terminala/portalu → synchronizuje do SQL
3. **Po pomyślnej synchronizacji** → usuwa flagi terminala/portalu i ustawia `syncedToSQL: true`
4. **Terminal** powinien nasłuchiwać na pojawienie się flagi `syncedToSQL: true` → pobiera zaktualizowany produkt z Firestore

---

## 🔄 Cykl Życia Produktu w Firestore

### ETAP 1: Terminal/Portal edytuje produkt

**Przed synchronizacją do SQL:**
```javascript
{
  towId: "10000",
  nazwa: "PEK SZYNKA WIEP-GOT.100G 123",
  cenaDet: "4.3800",
  // ... inne pola produktu ...
  
  // FLAGI TERMINALA/PORTALU (ustawiane przez terminal/portal):
  source: "Terminal" | "Portal",        // Źródło zmiany
  updatedBy: "terminal" | "portal",     // Kto zaktualizował
  terminalId: "KASA ZTESTOWA",          // ID terminala (tylko dla terminala)
  updatedAt: "2025-12-14T12:09:57.902Z", // Data aktualizacji
  
  // BRAK FLAGI syncedToSQL - produkt NIE został jeszcze zsynchronizowany
}
```

### ETAP 2: Skrypt `firestore_to_sql_sync.py` wykrywa zmianę

Skrypt nasłuchuje na zmiany w Firestore używając **snapshot listenera**:
- Wykrywa zmiany typu `ADDED` (nowy produkt) lub `MODIFIED` (edycja produktu)
- Sprawdza czy produkt ma flagi terminala/portalu:
  ```python
  source == 'Terminal' or source == 'Portal'
  updatedBy == 'terminal' or updatedBy == 'portal'
  terminalId != '' (tylko dla terminala)
  ```
- Jeśli tak → synchronizuje produkt do bazy SQL

### ETAP 3: Po pomyślnej synchronizacji do SQL

**Po synchronizacji:**
```javascript
{
  towId: "10000",
  nazwa: "PEK SZYNKA WIEP-GOT.100G 123",
  cenaDet: "4.3800",
  // ... inne pola produktu ...
  
  // FLAGI TERMINALA/PORTALU USUNIĘTE:
  // source: USUNIĘTE (firestore.DELETE_FIELD)
  // updatedBy: USUNIĘTE (firestore.DELETE_FIELD)
  // terminalId: USUNIĘTE (firestore.DELETE_FIELD)
  
  // NOWA FLAGA - PRODUKT ZSYNCHRONIZOWANY:
  syncedToSQL: true,                    // ✅ PRODUKT ZOSTAŁ ZAPISANY DO SQL
  syncedAt: "2025-12-14T12:10:15.123Z", // Timestamp synchronizacji (SERVER_TIMESTAMP)
}
```

---

## 🔍 Szczegóły Techniczne

### Funkcja `clear_terminal_or_portal_flags_from_firestore()`

**Lokalizacja:** `firestore_to_sql_sync.py`, linia ~849

**Co robi:**
```python
def clear_terminal_or_portal_flags_from_firestore(db, product_id):
    product_ref = db.collection(f'clients/{CLIENT_ID}/stores/{STORE_ID}/products').document(str(product_id))
    
    update_data = {
        'source': firestore.DELETE_FIELD,        # Usuwa pole 'source'
        'updatedBy': firestore.DELETE_FIELD,      # Usuwa pole 'updatedBy'
        'terminalId': firestore.DELETE_FIELD,    # Usuwa pole 'terminalId'
        'syncedToSQL': True,                      # ✅ USTAWIA FLAGĘ
        'syncedAt': firestore.SERVER_TIMESTAMP   # Ustawia timestamp
    }
    
    product_ref.update(update_data)
```

**Kiedy jest wywoływana:**
- Po pomyślnej synchronizacji nowego produktu (`add_product_to_sql()`)
- Po pomyślnej aktualizacji istniejącego produktu (`update_product_data_in_sql()`)
- W obu przypadkach: po commit transakcji SQL

---

## 📡 Jak Terminal Powinien Nasłuchiwać

### Opcja 1: Firestore Snapshot Listener (REKOMENDOWANE)

Terminal powinien używać **Firestore snapshot listenera** na kolekcji produktów:

```javascript
// Przykład w JavaScript/TypeScript (dla terminala)
const productsRef = firestore
  .collection('clients')
  .doc(CLIENT_ID)
  .collection('stores')
  .doc(STORE_ID)
  .collection('products');

// Nasłuchuj na zmiany w produktach
productsRef.onSnapshot((snapshot) => {
  snapshot.docChanges().forEach((change) => {
    const productData = change.doc.data();
    const productId = change.doc.id;
    
    // Sprawdź czy produkt został zsynchronizowany do SQL
    if (productData.syncedToSQL === true) {
      // ✅ PRODUKT ZOSTAŁ ZAPISANY DO SQL - POBIERZ GO DO LOKALNEJ BAZY TERMINALA
      
      console.log(`Produkt ${productId} został zsynchronizowany do SQL!`);
      console.log(`Data synchronizacji: ${productData.syncedAt}`);
      
      // Pobierz pełne dane produktu i zapisz do lokalnej bazy terminala
      saveProductToLocalDatabase(productId, productData);
    }
  });
});
```

### Opcja 2: Query z Filtrem (Polling)

Jeśli snapshot listener nie jest dostępny, terminal może używać **query z filtrem**:

```javascript
// Sprawdź produkty z flagą syncedToSQL co X sekund
setInterval(async () => {
  const syncedProducts = await firestore
    .collection('clients')
    .doc(CLIENT_ID)
    .collection('stores')
    .doc(STORE_ID)
    .collection('products')
    .where('syncedToSQL', '==', true)
    .where('syncedAt', '>', lastCheckTimestamp) // Tylko nowe synchronizacje
    .get();
  
  syncedProducts.forEach((doc) => {
    const productData = doc.data();
    saveProductToLocalDatabase(doc.id, productData);
  });
  
  lastCheckTimestamp = new Date();
}, 5000); // Sprawdzaj co 5 sekund
```

---

## 🎯 Wymagania dla Terminala

### 1. Nasłuchiwanie na Zmiany

Terminal **MUSI** nasłuchiwać na:
- **Pole:** `syncedToSQL === true`
- **Kolekcja:** `clients/{CLIENT_ID}/stores/{STORE_ID}/products`
- **Typ zmiany:** `MODIFIED` (produkt został zaktualizowany w Firestore)

### 2. Identyfikacja Produktu

Terminal powinien używać:
- **`towId`** - ID produktu (to jest document ID w Firestore)
- **`syncedAt`** - timestamp synchronizacji (można użyć do uniknięcia duplikatów)

### 3. Pobieranie Danych

Po wykryciu `syncedToSQL: true`, terminal powinien:
1. Pobrać **pełne dane produktu** z Firestore
2. Zmapować pola z Firestore do lokalnej bazy terminala
3. Zaktualizować lub dodać produkt w lokalnej bazie
4. **OPCJONALNIE:** Oznaczyć produkt jako "zsynchronizowany" w lokalnej bazie (aby uniknąć ponownego przetwarzania)

### 4. Unikanie Duplikatów

Terminal może używać `syncedAt` do śledzenia ostatniej synchronizacji:
```javascript
// Zapisz timestamp ostatniej synchronizacji
let lastSyncedTimestamp = localStorage.getItem('lastSyncedTimestamp') || new Date(0);

// Filtruj tylko nowe synchronizacje
.where('syncedAt', '>', lastSyncedTimestamp)

// Po przetworzeniu, zaktualizuj timestamp
lastSyncedTimestamp = new Date();
localStorage.setItem('lastSyncedTimestamp', lastSyncedTimestamp.toISOString());
```

---

## 📝 Przykładowa Struktura Dokumentu

### Przed Synchronizacją (Terminal edytuje):
```json
{
  "towId": "10000",
  "nazwa": "PEK SZYNKA WIEP-GOT.100G 123",
  "cenaDet": "4.3800",
  "cenaEw": "3.2000",
  "stawka": 500,
  "marza": "36.8750",
  "aktualnyStanMagazynowy": 0,
  "source": "Terminal",
  "updatedBy": "terminal",
  "terminalId": "KASA ZTESTOWA",
  "updatedAt": "2025-12-14T12:09:57.902Z"
}
```

### Po Synchronizacji (Gotowe do pobrania przez terminal):
```json
{
  "towId": "10000",
  "nazwa": "PEK SZYNKA WIEP-GOT.100G 123",
  "cenaDet": "4.3800",
  "cenaEw": "3.2000",
  "stawka": 500,
  "marza": "36.8750",
  "aktualnyStanMagazynowy": 0,
  "syncedToSQL": true,
  "syncedAt": "2025-12-14T12:10:15.123Z"
}
```

**UWAGA:** Pola `source`, `updatedBy`, `terminalId` są **USUNIĘTE** z dokumentu (nie ma ich w strukturze).

---

## 🔄 Scenariusze Użycia

### Scenariusz 1: Terminal dodaje nowy produkt
1. Terminal dodaje produkt do Firestore z `source: "Terminal"`
2. `firestore_to_sql_sync.py` wykrywa zmianę → dodaje do SQL
3. Po sukcesie → ustawia `syncedToSQL: true`
4. Terminal nasłuchuje → wykrywa `syncedToSQL: true` → pobiera produkt → zapisuje do lokalnej bazy

### Scenariusz 2: Terminal edytuje istniejący produkt
1. Terminal aktualizuje produkt w Firestore z `source: "Terminal"`
2. `firestore_to_sql_sync.py` wykrywa zmianę → aktualizuje w SQL
3. Po sukcesie → ustawia `syncedToSQL: true`
4. Terminal nasłuchuje → wykrywa `syncedToSQL: true` → pobiera zaktualizowany produkt → aktualizuje lokalną bazę

### Scenariusz 3: Portal edytuje produkt
1. Portal aktualizuje produkt w Firestore z `source: "Portal"`
2. `firestore_to_sql_sync.py` wykrywa zmianę → aktualizuje w SQL
3. Po sukcesie → ustawia `syncedToSQL: true`
4. Terminal nasłuchuje → wykrywa `syncedToSQL: true` → pobiera zaktualizowany produkt → aktualizuje lokalną bazę

---

## ⚠️ Ważne Uwagi

1. **Flaga `syncedToSQL` jest ustawiana TYLKO po pomyślnej synchronizacji do SQL**
   - Jeśli synchronizacja się nie powiedzie, flaga NIE jest ustawiana
   - Produkt pozostaje z flagami `source`, `updatedBy`, `terminalId`

2. **Timestamp `syncedAt` jest ustawiany przez Firestore (`SERVER_TIMESTAMP`)**
   - Zawsze używa czasu serwera, nie czasu klienta
   - Można użyć do sortowania i filtrowania

3. **Flagi terminala/portalu są USUWANE, nie ustawiane na null**
   - Używane jest `firestore.DELETE_FIELD`
   - Pole po prostu nie istnieje w dokumencie

4. **Terminal powinien nasłuchiwać na `MODIFIED` zmiany**
   - `ADDED` - nowy dokument (nie dotyczy, bo produkt już istnieje)
   - `MODIFIED` - dokument został zaktualizowany (✅ to nas interesuje)
   - `REMOVED` - dokument został usunięty (nie dotyczy)

---

## 📋 Checklist dla Terminala

- [ ] Nasłuchiwanie na kolekcję `clients/{CLIENT_ID}/stores/{STORE_ID}/products`
- [ ] Filtrowanie zmian typu `MODIFIED`
- [ ] Sprawdzanie flagi `syncedToSQL === true`
- [ ] Pobieranie pełnych danych produktu z Firestore
- [ ] Mapowanie pól z Firestore do lokalnej bazy terminala
- [ ] Aktualizacja lub dodanie produktu w lokalnej bazie
- [ ] Obsługa błędów (np. brak połączenia z Firestore)
- [ ] Unikanie duplikatów (używanie `syncedAt`)

---

## 🔗 Powiązane Pliki

- **`firestore_to_sql_sync.py`** - skrypt synchronizujący produkty z Firestore do SQL
- **`clear_terminal_or_portal_flags_from_firestore()`** - funkcja ustawiająca flagę `syncedToSQL`
- **Kolekcja Firestore:** `clients/{CLIENT_ID}/stores/{STORE_ID}/products`

---

## 💡 Przykładowy Prompt dla Agenta Cursor

```
Zmodyfikuj terminal Nexus POS, aby nasłuchiwał na potwierdzenie synchronizacji produktów do bazy SQL.

WYMAGANIA:
1. Terminal powinien używać Firestore snapshot listenera na kolekcji produktów
2. Nasłuchiwać na zmiany typu MODIFIED, gdzie syncedToSQL === true
3. Po wykryciu takiej zmiany, pobrać pełne dane produktu z Firestore
4. Zmapować pola z Firestore do lokalnej bazy terminala (SQLite/LocalDB)
5. Zaktualizować lub dodać produkt w lokalnej bazie terminala

STRUKTURA DANYCH:
- Kolekcja: clients/{CLIENT_ID}/stores/{STORE_ID}/products
- Document ID: towId (ID produktu)
- Flaga synchronizacji: syncedToSQL (boolean, true gdy zsynchronizowany)
- Timestamp: syncedAt (timestamp synchronizacji)

MAPOWANIE PÓL (Firestore → Lokalna Baza):
- towId → TowId
- nazwa → Nazwa
- cenaDet → CenaDet
- cenaEw → CenaEw
- stawka → Stawka
- marza → Marza
- aktualnyStanMagazynowy → StanMag
- (dodaj inne potrzebne pola)

UNIKANIE DUPLIKATÓW:
- Użyj syncedAt do śledzenia ostatniej synchronizacji
- Przetwarzaj tylko produkty z syncedAt > ostatnia_synchronizacja

OBSŁUGA BŁĘDÓW:
- Jeśli Firestore nie jest dostępny, loguj błąd i kontynuuj działanie
- Jeśli lokalna baza nie może zapisać produktu, loguj błąd i kontynuuj
```

---

**Data utworzenia:** 2025-12-14  
**Wersja:** 1.0

