# Dokumentacja: Synchronizacja Aktualizacji Produktów z Terminala do Firestore i SQL

## Opis Systemu

System synchronizacji produktów działa w dwóch kierunkach:
1. **Terminal → Firestore**: Gdy użytkownik edytuje produkt w terminalu (zmiana ceny, nazwy, itp.), dane są zapisywane do Firestore
2. **Firestore → SQL**: Skrypt powinien nasłuchiwać zmian w Firestore i aktualizować bazę danych SQL

## 1. Aktualizacja Produktu w Terminalu → Firestore

### Lokalizacja w kodzie
- **Frontend**: `js/price-change-module.js` - funkcja `_handleSave()` (linia ~592)
- **IPC Handler**: `main.js` - handler `firestore:update-product` (linia ~6606)

### ⚠️ WAŻNE: Pełna struktura produktu w Firestore

**KRYTYCZNE**: Przy aktualizacji produktu z terminala musimy wysłać **WSZYSTKIE** pola produktu, nie tylko te które zmieniamy. Inaczej baza SQL nie przyjmie takiego produktu podczas synchronizacji.

Firestore używa `{ merge: true }` ale skrypt synchronizacyjny SQL potrzebuje pełnej struktury danych.

### Pełna struktura produktu w Firestore

Produkt w Firestore zawiera następujące pola (przykład rzeczywistej struktury):

```javascript
{
    // === IDENTYFIKATORY ===
    towId: "239600",                    // ID produktu (Id_Towaru) - używane jako document ID
    kod: "1331",                        // Kod EAN
    clientId: "u3rsMGbfxEbA5hnZpSj5ZnC0Z4F3",
    storeId: "sklep-glowny",
    
    // === NAZWY ===
    nazwa: "test123",                   // Nazwa produktu
    skrot: "test123",                   // Nazwa na kasie
    
    // === CENY ===
    cenaDet: "10.5691",                 // Cena detaliczna (netto) - STRING
    cenaEw: "10.0000",                  // Cena ewidencyjna (zakupu netto) - STRING
    cenaHurt: "10.5691",                // Cena hurtowa - STRING
    cenaKaucji: "0.0000",               // Cena kaucji - STRING
    cenaNoc: "10.5691",                 // Cena nocna - STRING
    cenaDod: "0.0000",                  // Cena dodatkowa - STRING
    
    // === VAT I MARŻA ===
    stawkaVat_Procent: 23,              // Stawka VAT w procentach (number)
    stawka: 2300,                       // Stawka VAT * 100 (number)
    marza: "0.0600",                    // Marża - STRING
    
    // === KATEGORIE I KLASYFIKACJA ===
    asortyment: "Papierosy",            // Asortyment/kategoria
    asId: "3",                          // ID asortymentu
    
    // === JEDNOSTKI ===
    jMId: "1",                          // ID jednostki miary
    
    // === STAN I STATUS ===
    aktualnyStanMagazynowy: 0,          // Stan magazynowy (number)
    aktywny: 1,                         // Czy aktywny (0/1)
    ukrycNaKasie: 0,                    // Ukryć na kasie (0/1)
    
    // === BLOKADY ===
    blokCenSp: 0,                       // Blokada ceny sprzedaży
    blokCenyZak: 0,                     // Blokada ceny zakupu
    blokDostawcow: 0,                   // Blokada dostawców
    blokZmian: 0,                       // Blokada zmian
    
    // === OPCJE ===
    opcjaMarzy: 1,                      // Opcja marży
    opcjaNarzutu: 1,                    // Opcja narzutu
    opcjaRabatu: 0,                     // Opcja rabatu
    cenaOtwarta: 1,                     // Cena otwarta
    
    // === DODATKOWE KODY ===
    kodSklepu: "",                      // Kod sklepu
    kodZgrzewki: "",                    // Kod zgrzewki
    kodCN: "",                          // Kod CN
    kodPLU: "",                         // Kod PLU
    prefPLU: 0,                         // Preferowany PLU
    
    // === WYMIARY I WAGA ===
    waga: 0,                            // Waga
    szerokosc: 0,                       // Szerokość
    wysokosc: 0,                        // Wysokość
    glebokosc: 0,                       // Głębokość
    
    // === INNE ===
    akcyzowy: 0,                        // Czy akcyzowy
    zywnosc: 0,                         // Czy żywność
    typTowaru: 0,                       // Typ towaru
    przeznaczenie: 3,                   // Przeznaczenie
    poziomCen: 0,                       // Poziom cen
    sledzPartii: 0,                     // Śledzenie partii
    termWazn: 0,                        // Termin ważności
    statusZam: 0,                       // Status zamówienia
    wysylacNaSklepInternetowy: 0,       // Wysyłać na sklep internetowy
    
    // === RABATY I NARZUTY ===
    hurtRabat: "0.0000",                // Rabat hurtowy
    nocNarzut: "0.0000",                // Narzut nocny
    ileWCalosci: "0.0000",              // Ile w całości
    ileWZgrzewce: "0.0000",             // Ile w zgrzewce
    
    // === OПИСY ===
    opis1: "",                          // Opis 1
    opis2: "",                          // Opis 2
    opis3: "",                          // Opis 3
    opis4: "",                          // Opis 4
    
    // === INDEKSY ===
    indeks1: "",                        // Indeks 1
    indeks2: "",                        // Indeks 2
    
    // === GRUPY ===
    grupaGTU: "",                       // Grupa GTU
    cKU: "",                            // cKU
    
    // === REZERWY ===
    rezerwa1: "0;1.0;",                // Rezerwa 1
    rezerwa2: "0.0;0.0;0.0;0.0",       // Rezerwa 2
    
    // === DATY ===
    nowoscOd: "1899-12-30T00:00:00",   // Nowość od
    zmiana: "2025-12-13T02:16:02.160000",        // Data zmiany
    zmianaIstotna: "2025-12-13T02:16:02.160000", // Data zmiany istotnej
    
    // === POLA DODANE PRZEZ TERMINAL ===
    source: "Terminal",                 // Źródło zmiany (dodawane przez terminal)
    updatedAt: "2025-04-17T12:34:56.789Z", // Timestamp aktualizacji
    terminalId: "TERMINAL001",          // ID terminala
    updatedBy: "terminal"               // Oznaczenie źródła
}
```

### Proces aktualizacji

#### Krok 1: Edycja produktu w terminalu
Użytkownik otwiera formularz edycji ceny produktu i modyfikuje następujące pola:
- Nazwa produktu (`Nazwa` → `nazwa`)
- Nazwa na kasie (`Skrot` → `skrot`)
- Kod EAN (`Kod_EAN` → `kod`)
- Jednostka (`Jednostka` → `jMId`)
- Asortyment (`Asortyment` → `asortyment`)
- Cena zakupu netto (`Cena_Netto_Zakupu` → `cenaEw`)
- Stawka VAT (`Stawka_VAT` → `stawkaVat_Procent`)
- Cena brutto sprzedaży (`Cena_Brutto_Calculated` - obliczona z `cenaDet` i `stawkaVat_Procent`)

#### Krok 2: Pobranie pełnego produktu z Firestore
**BARDZO WAŻNE**: Przed aktualizacją należy pobrać pełny dokument produktu z Firestore, aby zachować wszystkie istniejące pola. 

**Aktualny kod w terminalu wysyła tylko zmienione pola**, ale to **BŁĄD** - należy to poprawić aby wysyłać pełną strukturę.

#### Krok 3: Mapowanie pól Terminal → Firestore

Mapowanie między polami w terminalu a polami w Firestore:

| Pole w Terminalu | Pole w Firestore | Typ | Konwersja |
|-----------------|------------------|-----|-----------|
| `Id_Towaru` | `towId` | string | Bezpośrednio (używane jako document ID) |
| `Nazwa` | `nazwa` | string | Bezpośrednio |
| `Skrot` | `skrot` | string | Bezpośrednio |
| `Kod_EAN` | `kod` | string | Bezpośrednio |
| `Kod_PLU` | `kodPLU` | string | Bezpośrednio |
| `Jednostka` | `jMId` | string | Mapuj: "szt"→"1", "kg"→"2", "l"→"3", "op."→"4" |
| `Asortyment` | `asortyment` | string | Bezpośrednio |
| `Cena_Netto_Zakupu` | `cenaEw` | string | `number.toFixed(4)` → string |
| `Marza` | `marza` | string | `number.toFixed(4)` → string |
| `Stawka_VAT` | `stawkaVat_Procent` | number | Bezpośrednio (np. 23 dla 23%) |
| `Stawka_VAT` | `stawka` | number | `Stawka_VAT * 100` (np. 23 → 2300) |
| `Cena_Detaliczna` | `cenaDet` | string | `number.toFixed(4)` → string |
| `Cena_Brutto_Calculated` | - | - | Obliczona: `cenaDet * (1 + stawkaVat_Procent/100)` |

**Uwaga**: Większość pól cenowych w Firestore są **stringami** z 4 miejscami po przecinku, nie liczbami!

#### Krok 4: Scalanie danych

**Przykładowy pseudokod** jak powinno działać (obecny kod tego nie robi - trzeba poprawić):

```javascript
// 1. Pobierz pełny dokument produktu z Firestore
const existingProductDoc = await firestoreDb
    .collection(productsPath)
    .doc(productId)
    .get();

const existingProduct = existingProductDoc.data();

// 2. Przygotuj nowe wartości z formularza (przykład)
const newValues = {
    nazwa: newProductName,
    skrot: newNameOnPos,
    kod: newEAN,
    cenaEw: purchasePrice.toFixed(4), // string z 4 miejscami
    stawkaVat_Procent: vatRate,      // number (23)
    stawka: vatRate * 100,           // number (2300)
    cenaDet: netSalePrice.toFixed(4), // string z 4 miejscami
    marza: marginPercent.toFixed(4),  // string z 4 miejscami
    asortyment: categorySelect.value,
    jMId: mapUnitToJMId(unitSelect.value)
};

// 3. Scal istniejące dane z nowymi wartościami
const fullProductData = {
    ...existingProduct,  // Zachowaj wszystkie istniejące pola
    ...newValues,        // Nadpisz tylko zmienione pola
    // Dodaj metadane terminala
    source: 'Terminal',
    updatedAt: new Date().toISOString(),
    terminalId: config.terminalId || 'unknown',
    updatedBy: 'terminal',
    zmiana: new Date().toISOString() // Aktualizuj datę zmiany
};

// 4. Zapisz pełny obiekt do Firestore
await firestoreDb.doc(productPath).set(fullProductData, { merge: true });
```

#### Krok 5: Zapis do Firestore
Handler `firestore:update-product` w `main.js`:

1. **Walidacja duplikatów**: Sprawdza czy kod EAN lub nazwa (`Skrot`) nie kolidują z innymi produktami
2. **Dodanie metadanych**: Dodaje pola `source: 'Terminal'`, `updatedAt`, `terminalId`, `updatedBy: 'terminal'`
3. **Zapis**: Używa `firestoreDb.doc(productPath).set(updateData, { merge: true })` aby nadpisać/utworzyć dokument

**Ścieżka Firestore**: `clients/{clientId}/stores/{storeId}/products/{Id_Towaru}`

**Przykład ścieżki**: `clients/CLIENT123/stores/STORE456/products/1000`

### ⚠️ Uwaga o aktualnej implementacji

**OBECNY KOD JEST NIEPOPRAWNY**: Terminal wysyła tylko część pól produktu. To powoduje, że w Firestore zapisują się tylko zmienione pola, a reszta pozostaje bez zmian dzięki `{ merge: true }`. 

Jednak jeśli skrypt synchronizacyjny SQL oczekuje pełnej struktury produktu przy synchronizacji, może wystąpić problem. **Zalecane jest poprawienie kodu terminala**, aby przed aktualizacją pobierał pełny dokument z Firestore i scalał go z nowymi wartościami.

## 2. Wykrywanie Zmian w Firestore → SQL

### Mechanizm wykrywania zmian

Firestore oferuje **real-time listeners** (`onSnapshot`), które automatycznie wywołują callback przy każdej zmianie w kolekcji.

### Strategia implementacji skryptu

#### Opcja A: Nasłuchiwanie w czasie rzeczywistym (Rekomendowane)
Użyj `onSnapshot` aby otrzymywać powiadomienia o zmianach natychmiast:

```javascript
// Pseudo-kod
firestore.collection(productsPath).onSnapshot(snapshot => {
    snapshot.docChanges().forEach(change => {
        if (change.type === 'added' || change.type === 'modified') {
            const productData = change.doc.data();
            
            // Sprawdź źródło zmiany
            if (productData.source === 'Terminal') {
                // To jest zmiana z terminala - zaktualizuj SQL
                updateProductInSQL(productData);
            }
        }
    });
});
```

#### Opcja B: Polling (co X sekund)
Jeśli nie możesz użyć real-time listenerów, wykonuj zapytanie okresowe:

```javascript
// Pseudo-kod
setInterval(async () => {
    const snapshot = await firestore.collection(productsPath)
        .where('source', '==', 'Terminal')
        .where('updatedAt', '>', lastCheckTimestamp)
        .get();
    
    snapshot.forEach(doc => {
        updateProductInSQL(doc.data());
    });
}, 5000); // Co 5 sekund
```

### Filtrowanie zmian z terminala

**Kluczowe pole**: `source === 'Terminal'`

Zmiany z terminala mają zawsze:
- `source: 'Terminal'`
- `updatedBy: 'terminal'`
- `updatedAt`: ISO timestamp zmiany
- `terminalId`: ID terminala

**WAŻNE**: Nie wszystkie zmiany w Firestore pochodzą z terminala! Mogą być też zmiany:
- Z importu z Europlatform
- Z innych systemów
- Z ręcznych edycji w konsoli Firestore

**Rozpoznawanie zmian z terminala**:
1. Sprawdź `source === 'Terminal'` LUB
2. Sprawdź `updatedBy === 'terminal'` LUB
3. Sprawdź obecność pola `terminalId`

## 3. Struktura Tabeli SQL

### Tabela `products` w SQLite (z `main.js:4293-4310`)

```sql
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    Id_Towaru TEXT, 
    Kod_EAN TEXT, 
    Kod_PLU TEXT, 
    Nazwa TEXT NOT NULL, 
    Cena_Detaliczna REAL NOT NULL, 
    Cena_Brutto_Calculated REAL, 
    Stawka_VAT TEXT NOT NULL, 
    Asortyment TEXT, 
    Nazwa_Kaucji TEXT, 
    Cena_Kaucji REAL,
    Jednostka TEXT DEFAULT 'szt',
    Cena_Netto_Zakupu REAL DEFAULT 0,
    Marza REAL DEFAULT 0,
    UNIQUE(Kod_EAN), 
    UNIQUE(Kod_PLU)
);
```

### Mapowanie pól: Firestore → SQL

| Pole w Firestore | Pole w SQL | Typ SQL | Konwersja/Uwagi |
|------------------|------------|---------|-----------------|
| `towId` | `Id_Towaru` | TEXT | ID produktu (klucz) - używany jako document ID w Firestore |
| `nazwa` | `Nazwa` | TEXT NOT NULL | Nazwa produktu |
| `skrot` | - | - | Nie jest zapisywane w SQL (tylko w Firestore) |
| `kod` | `Kod_EAN` | TEXT | Kod EAN - UNIQUE constraint |
| `kodPLU` | `Kod_PLU` | TEXT | Kod PLU - UNIQUE constraint |
| `jMId` | `Jednostka` | TEXT | Mapuj: "1"→"szt", "2"→"kg", "3"→"l", "4"→"op." |
| `asortyment` | `Asortyment` | TEXT | Kategoria |
| `cenaEw` | `Cena_Netto_Zakupu` | REAL | String → parseFloat() |
| `marza` | `Marza` | REAL | String → parseFloat() |
| `stawkaVat_Procent` | `Stawka_VAT` | TEXT NOT NULL | number → String() (np. 23 → "23") |
| `cenaDet` | `Cena_Detaliczna` | REAL NOT NULL | String → parseFloat() |
| - | `Cena_Brutto_Calculated` | REAL | Oblicz: `cenaDet * (1 + stawkaVat_Procent/100)` |

**Pola nie zapisywane w SQL** (tylko w Firestore):
- `source`, `updatedAt`, `terminalId`, `updatedBy` - metadane terminala
- Wszystkie pozostałe pola z pełnej struktury produktu (wymiary, blokady, opcje, itp.)

## 4. Przykładowa Implementacja Skryptu

### Pseudokod skryptu synchronizacji

```javascript
// 1. Połącz się z Firestore
const firestore = initializeFirestore();

// 2. Pobierz konfigurację (clientId, storeId)
const config = loadConfig(); // Z pliku pos-config.json lub zmiennych środowiskowych
const productsPath = `clients/${config.clientId}/stores/${config.storeId}/products`;

// 3. Połącz się z bazą SQL
const sqlDb = connectToSQLDatabase();

// 4. Nasłuchuj zmian w Firestore
firestore.collection(productsPath).onSnapshot(snapshot => {
    snapshot.docChanges().forEach(change => {
        const productId = change.doc.id;
        const productData = change.doc.data();
        
        // 5. Sprawdź czy zmiana pochodzi z terminala
        if (productData.source === 'Terminal' || productData.updatedBy === 'terminal') {
            console.log(`[SYNC] Wykryto zmianę z terminala: ${productId}`);
            
            // 6. Mapuj dane z Firestore na strukturę SQL
            // UWAGA: Firestore używa innych nazw pól niż SQL!
            const sqlData = {
                Id_Towaru: productId, // document ID w Firestore = towId
                Kod_EAN: productData.kod || null, // kod → Kod_EAN
                Kod_PLU: productData.kodPLU || null, // kodPLU → Kod_PLU
                Nazwa: productData.nazwa || 'Brak nazwy', // nazwa → Nazwa
                Cena_Detaliczna: parseFloat(productData.cenaDet || 0), // cenaDet (string) → parseFloat
                Cena_Brutto_Calculated: calculateGrossPrice(
                    parseFloat(productData.cenaDet || 0), 
                    parseFloat(productData.stawkaVat_Procent || 0)
                ), // Oblicz z cenaDet i stawkaVat_Procent
                Stawka_VAT: String(productData.stawkaVat_Procent || 0), // stawkaVat_Procent (number) → String
                Asortyment: productData.asortyment || null, // asortyment → Asortyment
                Jednostka: mapJMIdToUnit(productData.jMId), // jMId → Jednostka (mapowanie)
                Cena_Netto_Zakupu: parseFloat(productData.cenaEw || 0), // cenaEw (string) → parseFloat
                Marza: parseFloat(productData.marza || 0) // marza (string) → parseFloat
            };
            
            // Funkcje pomocnicze
            function calculateGrossPrice(netPrice, vatPercent) {
                return roundToTwoDecimals(netPrice * (1 + vatPercent / 100));
            }
            
            function mapJMIdToUnit(jmId) {
                const mapping = { "1": "szt", "2": "kg", "3": "l", "4": "op." };
                return mapping[jmId] || "szt";
            }
            
            function roundToTwoDecimals(num) {
                return Math.round(num * 100) / 100;
            }
            
            // 7. Wykonaj UPSERT w SQL (INSERT OR REPLACE)
            upsertProductInSQL(sqlDb, sqlData);
        }
    });
});

function upsertProductInSQL(db, data) {
    const stmt = db.prepare(`
        INSERT INTO products (
            Id_Towaru, Kod_EAN, Kod_PLU, Nazwa, 
            Cena_Detaliczna, Cena_Brutto_Calculated, Stawka_VAT,
            Asortyment, Jednostka, Cena_Netto_Zakupu, Marza
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(Id_Towaru) DO UPDATE SET
            Kod_EAN = excluded.Kod_EAN,
            Kod_PLU = excluded.Kod_PLU,
            Nazwa = excluded.Nazwa,
            Cena_Detaliczna = excluded.Cena_Detaliczna,
            Cena_Brutto_Calculated = excluded.Cena_Brutto_Calculated,
            Stawka_VAT = excluded.Stawka_VAT,
            Asortyment = excluded.Asortyment,
            Jednostka = excluded.Jednostka,
            Cena_Netto_Zakupu = excluded.Cena_Netto_Zakupu,
            Marza = excluded.Marza
    `);
    
    stmt.run(
        data.Id_Towaru,
        data.Kod_EAN,
        data.Kod_PLU,
        data.Nazwa,
        data.Cena_Detaliczna,
        data.Cena_Brutto_Calculated,
        data.Stawka_VAT,
        data.Asortyment,
        data.Jednostka,
        data.Cena_Netto_Zakupu,
        data.Marza
    );
}
```

## 5. Ważne Uwagi i Edge Cases

### 5.1 Duplikaty EAN/PLU
- Tabela SQL ma `UNIQUE(Kod_EAN)` i `UNIQUE(Kod_PLU)`
- Przed aktualizacją sprawdź czy zmiana EAN/PLU nie powoduje konfliktu
- Jeśli konflikt: zaktualizuj produkt o istniejącym EAN/PLU zamiast tworzyć nowy

### 5.2 Konwersja typów i nazw pól

**Różne nazwy pól**:
- Firestore używa camelCase/snake_case: `towId`, `nazwa`, `cenaDet`, `stawkaVat_Procent`, `jMId`
- SQL używa PascalCase: `Id_Towaru`, `Nazwa`, `Cena_Detaliczna`, `Stawka_VAT`, `Jednostka`

**Konwersje typów**:
- `stawkaVat_Procent` w Firestore: `number` (0, 5, 8, 23) → SQL: `TEXT` → `String(productData.stawkaVat_Procent)`
- `cenaDet`, `cenaEw`, `marza` w Firestore: `string` z 4 miejscami (np. `"10.5691"`) → SQL: `REAL` → `parseFloat(productData.cenaDet)`
- `jMId` w Firestore: `string` ("1", "2", "3", "4") → SQL: `Jednostka` ("szt", "kg", "l", "op.")

### 5.3 Null vs Empty String
- W Firestore brak pola = `undefined`
- W SQL użyj `NULL` zamiast pustych stringów gdzie to możliwe

### 5.4 Timestamp `updatedAt`
- Format: ISO 8601 string (np. `"2025-04-17T12:34:56.789Z"`)
- Możesz użyć tego pola do śledzenia ostatniej synchronizacji
- Porównuj timestampy aby unikać aktualizacji starszych zmian

### 5.5 Pole `Skrot`
- Jest zapisywane w Firestore, ale **NIE** w tabeli SQL `products`
- Jeśli potrzebujesz tego pola w SQL, musisz dodać kolumnę

### 5.6 Obsługa usuniętych produktów
- Firestore może zwrócić `change.type === 'removed'`
- Decyzja: czy usuwać produkt z SQL czy tylko oznaczać jako nieaktywny?

## 6. Konfiguracja

### Plik konfiguracyjny: `pos-config.json`

Lokalizacja: `{userData}/pos-config.json` (Electron: `app.getPath('userData')`)

Struktura:
```json
{
    "clientId": "CLIENT123",
    "storeId": "STORE456",
    "terminalId": "TERMINAL001"
}
```

### Ścieżka Firestore
```
clients/{clientId}/stores/{storeId}/products/{Id_Towaru}
```

### Credentials Firestore
Skrypt będzie potrzebował:
- Pliku credentials JSON z Firebase Admin SDK LUB
- Zmiennych środowiskowych z kluczami API

## 7. Logowanie i Monitoring

Zalecane logowanie:
- Każda wykryta zmiana z terminala (z `Id_Towaru`, `updatedAt`)
- Każda aktualizacja SQL (sukces/błąd)
- Błędy konwersji danych
- Konflikty UNIQUE constraint

Przykład:
```javascript
console.log(`[SYNC] [${new Date().toISOString()}] Zaktualizowano produkt ${data.Id_Towaru} (${data.Nazwa})`);
```

## 8. Testowanie

### Scenariusze testowe:
1. **Zmiana ceny produktu** w terminalu → sprawdź aktualizację w SQL
2. **Zmiana nazwy produktu** → sprawdź aktualizację w SQL
3. **Zmiana kodu EAN** → sprawdź czy nie powoduje konfliktu UNIQUE
4. **Jednoczesne zmiany** → sprawdź czy wszystkie są zsynchronizowane
5. **Brak połączenia** → sprawdź retry/logowanie błędów

### Przykładowe zapytanie SQL do weryfikacji:
```sql
SELECT Id_Towaru, Nazwa, Cena_Brutto_Calculated, Cena_Detaliczna 
FROM products 
WHERE Id_Towaru = '1000';
```

## 9. Przypadki Graniczne

### 9.1 Produkt istnieje w Firestore, ale nie w SQL
→ Wykonaj INSERT

### 9.2 Produkt istnieje w SQL, ale dane są starsze niż w Firestore
→ Wykonaj UPDATE (porównaj `updatedAt` jeśli to możliwe)

### 9.3 `source` nie jest ustawione na "Terminal"
→ **IGNORUJ** tę zmianę (może pochodzić z innego źródła)

### 9.4 Błąd podczas aktualizacji SQL
→ Zaloguj błąd, ale kontynuuj przetwarzanie innych zmian

## 10. Funkcje Pomocnicze do Mapowania

### Mapowanie jednostek miary

```javascript
// Firestore jMId → SQL Jednostka
function mapJMIdToUnit(jmId) {
    const mapping = {
        "1": "szt",
        "2": "kg", 
        "3": "l",
        "4": "op."
    };
    return mapping[jmId] || "szt";
}

// SQL Jednostka → Firestore jMId (dla aktualizacji w drugą stronę)
function mapUnitToJMId(unit) {
    const mapping = {
        "szt": "1",
        "kg": "2",
        "l": "3",
        "op.": "4"
    };
    return mapping[unit] || "1";
}
```

### Obliczanie ceny brutto

```javascript
function calculateGrossPrice(netPrice, vatPercent) {
    // netPrice: number (cena netto)
    // vatPercent: number (stawka VAT, np. 23 dla 23%)
    return Math.round((netPrice * (1 + vatPercent / 100)) * 100) / 100;
}
```

### Parsowanie pól cenowych z Firestore

```javascript
function parsePriceField(firestoreValue) {
    // Firestore przechowuje ceny jako string z 4 miejscami po przecinku
    // Przykład: "10.5691" → 10.5691
    if (typeof firestoreValue === 'string') {
        return parseFloat(firestoreValue) || 0;
    }
    return firestoreValue || 0;
}

function formatPriceForFirestore(price) {
    // Formatuj cenę jako string z 4 miejscami po przecinku
    return price.toFixed(4);
}
```

## 11. Przykład Pełnej Synchronizacji

### Przykład: Obsługa zmiany produktu w skrypcie synchronizacji

```javascript
// Nasłuchuj zmian w Firestore
firestore.collection(productsPath).onSnapshot(snapshot => {
    snapshot.docChanges().forEach(change => {
        const productId = change.doc.id; // to jest towId
        const productData = change.doc.data();
        
        // Sprawdź czy zmiana pochodzi z terminala
        if (productData.source === 'Terminal' || productData.updatedBy === 'terminal') {
            console.log(`[SYNC] Wykryto zmianę z terminala: ${productId}`);
            
            // Mapuj dane z Firestore na SQL
            const sqlData = {
                Id_Towaru: productId,
                Kod_EAN: productData.kod || null,
                Kod_PLU: productData.kodPLU || null,
                Nazwa: productData.nazwa || 'Brak nazwy',
                Cena_Detaliczna: parsePriceField(productData.cenaDet),
                Cena_Brutto_Calculated: calculateGrossPrice(
                    parsePriceField(productData.cenaDet),
                    productData.stawkaVat_Procent || 0
                ),
                Stawka_VAT: String(productData.stawkaVat_Procent || 0),
                Asortyment: productData.asortyment || null,
                Jednostka: mapJMIdToUnit(productData.jMId),
                Cena_Netto_Zakupu: parsePriceField(productData.cenaEw),
                Marza: parsePriceField(productData.marza)
            };
            
            // Wykonaj UPSERT
            upsertProductInSQL(sqlDb, sqlData);
        }
    });
});
```

## 12. Podsumowanie - Kluczowe Punkty

✅ **Identyfikacja zmian z terminala**: `source === 'Terminal'` LUB `updatedBy === 'terminal'`

✅ **Klucz główny**: `towId` w Firestore (document ID) = `Id_Towaru` w SQL

✅ **Różne nazwy pól**: Firestore używa camelCase (`nazwa`, `cenaDet`, `stawkaVat_Procent`) a SQL PascalCase (`Nazwa`, `Cena_Detaliczna`, `Stawka_VAT`)

✅ **Konwersja typów**: 
   - Ceny w Firestore jako string z 4 miejscami → `parseFloat()` dla SQL
   - `stawkaVat_Procent` (number) → `String()` dla SQL
   - `jMId` ("1", "2", "3", "4") → `Jednostka` ("szt", "kg", "l", "op.")

✅ **Pełna struktura produktu**: Terminal powinien pobrać pełny dokument z Firestore przed aktualizacją, aby zachować wszystkie pola

✅ **UPSERT**: Użyj `INSERT ... ON CONFLICT DO UPDATE` dla aktualizacji

✅ **UNIQUE constraints**: Obsługa konfliktów `Kod_EAN` (`kod`) i `Kod_PLU` (`kodPLU`)

✅ **Ścieżka Firestore**: `clients/{clientId}/stores/{storeId}/products/{towId}`

✅ **Pole nie zapisywane w SQL**: `skrot` i wszystkie pozostałe pola z pełnej struktury (tylko w Firestore)

---

**Data utworzenia**: 2025-04-17  
**Wersja**: 1.0  
**Autor**: Dokumentacja systemu synchronizacji Terminal ↔ Firestore ↔ SQL

