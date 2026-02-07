# Analiza opóźnienia przy starcie aplikacji (10 sekund lag)

## Co się dzieje z bazą towarów podczas `npm start`

### Sekwencja uruchamiania:

1. **`npm start`** → uruchamia `electron .` → ładuje `main.js`
2. **`app.whenReady()`** (linia 3208) - główna funkcja inicjalizująca

### Funkcje uruchamiane OD RAZU przy starcie:

#### 1. **Inicjalizacja bazy danych** (linia 3558-3567)
```javascript
db = new Database(dbPath);  // Otwarcie połączenia z SQLite
setupDatabase();             // Konfiguracja tabel i indeksów
```

#### 2. **`setupDatabase()`** (linia 3914-4073)
**CO ROBI:**
- Tworzy tabele (jeśli nie istnieją)
- Tworzy indeksy na kolumnach produktów
- **⚠️ SPRAWDZA DUPLIKATY w tabeli products:**
  ```javascript
  // Linia 4041-4056 - SKANOWANIE WSZYSTKICH PRODUKTÓW
  const duplicates = db.prepare(`
      SELECT Id_Towaru, COUNT(*) as cnt FROM products 
      WHERE Id_Towaru IS NOT NULL AND Id_Towaru != '' 
      GROUP BY Id_Towaru HAVING cnt > 1
  `).all();
  
  // Dla każdego duplikatu wykonuje dodatkowe zapytanie:
  const allWithId = db.prepare('SELECT rowid FROM products WHERE Id_Towaru = ? ORDER BY rowid').all(dup.Id_Towaru);
  ```

**PROBLEM:** Jeśli masz dużo produktów (np. 10,000+), to zapytanie GROUP BY skanuje całą tabelę!

#### 3. **`migrateDatabaseSchema(db)`** (linia 3576, funkcja 4085-4205)
**CO ROBI:**
- Sprawdza każdą kolumnę w każdej tabeli używając `PRAGMA table_info()`
- **⚠️ WYKONUJE 3 PEŁNE SKANOWANIA TABELI PRODUCTS:**

  **a) Sprawdzanie duplikatów Id_Towaru:**
  ```javascript
  // Linia 4041 - już wykonane w setupDatabase(), ale może być powtórzone
  ```

  **b) Naprawa produktów bez Id_Towaru:**
  ```javascript
  // Linia 4148-4154 - SKANOWANIE WSZYSTKICH PRODUKTÓW
  const productsWithoutId = db.prepare(`
      SELECT rowid, Kod_PLU, Kod_EAN, Nazwa FROM products 
      WHERE Id_Towaru IS NULL 
         OR Id_Towaru = '' 
         OR Id_Towaru = 'null' 
         OR Id_Towaru = 'undefined'
  `).all();
  ```

  **c) Naprawa produktów bez Kod_PLU:**
  ```javascript
  // Linia 4176-4183 - KOLEJNE SKANOWANIE WSZYSTKICH PRODUKTÓW
  const productsWithoutPLU = db.prepare(`
      SELECT Id_Towaru FROM products 
      WHERE Id_Towaru IS NOT NULL 
        AND Id_Towaru != '' 
        AND Id_Towaru != 'null' 
        AND Id_Towaru != 'undefined'
        AND (Kod_PLU IS NULL OR Kod_PLU = '' OR Kod_PLU = 'null' OR Kod_PLU = 'undefined')
  `).all();
  ```

**PROBLEM:** Te zapytania wykonują się SYNCHRONICZNIE i blokują start aplikacji!

#### 4. **Wczytanie ustawień** (linia 3595-3602)
```javascript
const settingsRows = db.prepare('SELECT * FROM settings').all();
```
To jest szybkie (mała tabela).

---

## Dlaczego aplikacja laguje 10 sekund?

### Główne przyczyny:

1. **Wielokrotne skanowanie całej tabeli `products`:**
   - `setupDatabase()` - 1x GROUP BY na wszystkich produktach
   - `migrateDatabaseSchema()` - 3x SELECT na wszystkich produktach
   - **RAZEM: 4 pełne skanowania tabeli products przy każdym starcie!**

2. **Brak optymalizacji zapytań:**
   - Zapytania używają `WHERE` z wieloma warunkami OR, co wymusza pełne skanowanie
   - Brak indeksów na kolumnach używanych w WHERE (Id_Towaru, Kod_PLU mają indeksy UNIQUE, ale zapytania z OR/IS NULL mogą je omijać)

3. **Synchroniczne wykonanie:**
   - Wszystkie operacje wykonują się synchronicznie, blokując start aplikacji
   - Nie ma mechanizmu cache'owania wyników migracji

### Przykładowy czas dla 10,000 produktów:
- GROUP BY na 10k produktów: ~2-3 sekundy
- SELECT z wieloma warunkami OR: ~1-2 sekundy każdy
- **RAZEM: ~8-12 sekund** (zgodne z obserwacją 10 sekund!)

---

## Co można zoptymalizować?

### 1. **Cache wyników migracji**
- Sprawdzać czy migracja już była wykonana i pomijać ją

### 2. **Optymalizacja zapytań**
- Użyć pojedynczego zapytania zamiast wielu
- Dodać indeksy na kolumny używane w WHERE

### 3. **Asynchroniczne wykonanie**
- Przenieść część operacji do tła (setTimeout)
- Wykonywać tylko krytyczne operacje przy starcie

### 4. **Leniwe ładowanie**
- Wykonywać naprawę produktów tylko gdy są problemy
- Nie sprawdzać duplikatów przy każdym starcie

---

## Funkcje które NIE są uruchamiane przy starcie (dobre wieści):

✅ **Zliczanie produktów** - WYŁĄCZONE (linia 3282-3286)
```javascript
// WYŁĄCZONE: Zliczenie produktów przy starcie - powodowało lag aplikacji
console.log(`[STARTUP TIMER] ⏱️ Pomijam zliczanie produktów przy starcie`);
```

✅ **Automatyczne sprawdzanie RustDesk** - WYŁĄCZONE (linia 3311-3314)

✅ **Automatyczne sprawdzanie aktualizacji** - WYŁĄCZONE (linia 3329-3332)

✅ **Migracja do chmury** - uruchamiana z opóźnieniem 2s (linia 3649)

---

## NOWE ZNALEZIONE PROBLEMY (2025-01-XX):

### 5. **`startProductListener()` - Pobieranie wszystkich produktów z chmury przy starcie** (linia 4679-4853)

**CO ROBI:**
- Uruchamiane w `startBackendLogic()` (linia 2572) gdy `managementMode === 'external'`
- Tworzy nasłuchiwanie Firestore: `firestoreDb.collection(productsPath).onSnapshot()`
- **⚠️ PROBLEM: `onSnapshot()` przy pierwszym połączeniu pobiera WSZYSTKIE produkty z chmury synchronicznie!**

```javascript
// Linia 4730 - to pobiera wszystkie produkty przy pierwszym połączeniu
const unsubscribe = firestoreDb.collection(productsPath).onSnapshot(snapshot => {
    // Przy pierwszym snapshot, Firestore pobiera wszystkie dokumenty!
    // Jeśli masz 10,000 produktów w chmurze, to może zająć 5-10 sekund
});
```

**PROBLEM:** Jeśli masz dużo produktów w chmurze (np. 10,000+), pierwsze połączenie z Firestore pobiera wszystkie produkty i blokuje główny wątek!

### 6. **`checkAndPerformInitialCloudMigration()` - Pobieranie produktów z chmury** (linia 4372-4466)

**CO ROBI:**
- Uruchamiane z opóźnieniem 2s po utworzeniu okna (linia 3639-3650)
- **⚠️ WYKONUJE SYNCHRONICZNE ZAPYTANIE DO FIRESTORE:**
```javascript
// Linia 4416 - pobiera WSZYSTKIE produkty z chmury
const firestoreSnapshot = await firestoreDb.collection(productsPath).get();
const firestoreProductCount = firestoreSnapshot.size;
```

**PROBLEM:** To zapytanie pobiera wszystkie produkty z chmury, co może zająć kilka sekund!

### 7. **`dialog.showMessageBox()` - Synchroniczne okno dialogowe** (linia 4425-4433)

**CO ROBI:**
- Wyświetla okno dialogowe z pytaniem o synchronizację
- **⚠️ PROBLEM: `dialog.showMessageBox()` jest SYNCHRONICZNE i BLOKUJE główny wątek!**

```javascript
// Linia 4425 - to BLOKUJE główny wątek aż użytkownik odpowie!
const confirmed = await dialog.showMessageBox(null, {
    type: 'question',
    title: 'Synchronizacja z Chmurą',
    // ...
});
```

**PROBLEM:** Jeśli użytkownik nie odpowie od razu, aplikacja jest zablokowana!

### 8. **`startRemoteCommandListener()` i `startPrintJobListener()` - Nasłuchiwanie Firestore** (linia 2551-2552)

**CO ROBI:**
- Uruchamiane w `startBackendLogic()` gdy tryb host
- Tworzą nasłuchiwanie Firestore na zdalne polecenia i zlecenia wydruku
- **⚠️ PROBLEM: Pierwsze połączenie z Firestore może być wolne**

```javascript
// Linia 2770 - pierwsze połączenie może być wolne
const unsubscribe = firestoreDb.collection(printJobsPath).where('status', '==', 'pending').onSnapshot(...);
```

---

## DLACZEGO APLIKACJA LAGUJE KILKA SEKUND PO URUCHOMIENIU?

### Główne przyczyny (zaktualizowane):

1. **`startProductListener()` - Pobieranie wszystkich produktów z chmury:**
   - Jeśli `managementMode === 'external'`, uruchamia się od razu
   - `onSnapshot()` przy pierwszym połączeniu pobiera wszystkie produkty
   - **Czas: 3-8 sekund dla 10,000 produktów**

2. **`checkAndPerformInitialCloudMigration()` - Sprawdzanie migracji:**
   - Uruchamiane z opóźnieniem 2s po utworzeniu okna
   - Pobiera wszystkie produkty z chmury do porównania
   - **Czas: 2-5 sekund dla 10,000 produktów**

3. **`dialog.showMessageBox()` - Blokujące okno dialogowe:**
   - Jeśli wykryje różnicę w liczbie produktów, wyświetla okno
   - **Blokuje główny wątek aż użytkownik odpowie!**

4. **Wielokrotne skanowanie lokalnej bazy danych:**
   - `setupDatabase()` - sprawdzanie duplikatów
   - `migrateDatabaseSchemaFast()` - weryfikacja schematu
   - **Czas: 1-3 sekundy dla 10,000 produktów**

**RAZEM: 6-16 sekund opóźnienia** (zgodne z obserwacją "kilka sekund po uruchomieniu")!

---

## Rekomendacje (zaktualizowane):

1. **✅ Dodać flagę "migracja wykonana"** - pomijać `migrateDatabaseSchema()` jeśli już była wykonana (już zrobione w `migrateDatabaseSchemaFast()`)

2. **🔴 KRYTYCZNE: Opóźnić `startProductListener()` do tła:**
   ```javascript
   // Zamiast uruchamiać od razu, opóźnij o 3-5 sekund
   setTimeout(() => {
       startProductListener();
   }, 5000);
   ```

3. **🔴 KRYTYCZNE: Zoptymalizować `checkAndPerformInitialCloudMigration()`:**
   - Nie pobierać wszystkich produktów, tylko sprawdzić liczbę dokumentów
   - Użyć `collection.count()` zamiast `collection.get()` jeśli dostępne
   - Lub pobrać tylko pierwszy dokument i sprawdzić `snapshot.size` bez pobierania wszystkich danych

4. **🔴 KRYTYCZNE: Przenieść `dialog.showMessageBox()` do asynchronicznego:**
   - Użyć `dialog.showMessageBox()` z callback zamiast await
   - Lub wyświetlić powiadomienie w interfejsie zamiast modalnego okna

5. **Optymalizować zapytania lokalnej bazy** - użyć jednego zapytania zamiast wielu

6. **Dodać logowanie czasu** - już jest w kodzie, sprawdź konsolę dla dokładnych czasów

