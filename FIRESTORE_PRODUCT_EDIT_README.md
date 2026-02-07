# 📋 Dokumentacja: Edycja i Dodawanie Produktów do Firestore

## 🎯 Cel Dokumentacji

Ten dokument zawiera **bardzo szczegółowe** informacje o systemie dodawania i edycji produktów w aplikacji terminalowej, które są synchronizowane z Firestore. Dokumentacja została stworzona w celu przeniesienia tej funkcjonalności do aplikacji chmurowej z identycznym wyglądem modali i logiką.

---

## 📁 Pliki Odpowiedzialne za Funkcjonalność

### 🔧 **Pliki JavaScript (Logika)**

#### 1. **`js/add-product-module.js`** - Moduł dodawania nowego produktu
- **Lokalizacja**: `js/add-product-module.js`
- **Funkcja główna**: `AddProductModule.open(callback)`
- **Odpowiedzialność**: 
  - Otwieranie modala do dodawania nowego produktu
  - Walidacja pól formularza
  - Sprawdzanie duplikatów (EAN, Nazwa, Nazwa na kasie)
  - Zapis do lokalnej bazy SQLite
  - Wysyłanie pełnej struktury produktu do Firestore

#### 2. **`js/price-change-module.js`** - Moduł edycji produktu
- **Lokalizacja**: `js/price-change-module.js`
- **Funkcja główna**: `PriceChangeModule.open(product, callback)`
- **Odpowiedzialność**:
  - Otwieranie modala do edycji istniejącego produktu
  - Wypełnianie formularza danymi produktu
  - Dynamiczne przeliczanie cen, marż i VAT
  - Walidacja zmian
  - Aktualizacja lokalnej bazy SQLite
  - Wysyłanie zaktualizowanych danych do Firestore

#### 3. **`main.js`** - Handler IPC dla Firestore
- **Lokalizacja**: `main.js` (linia ~6642)
- **Handler IPC**: `firestore:update-product`
- **Odpowiedzialność**:
  - Odbieranie danych produktu z renderera
  - Mapowanie pól z formatu Terminal → Firestore
  - Sprawdzanie duplikatów w Firestore
  - Scalanie istniejących danych z nowymi wartościami
  - Zapis do Firestore z merge: true

#### 4. **`preload.js`** - API Bridge Electron
- **Lokalizacja**: `preload.js`
- **Funkcja**: `window.electronAPI.updateProductInFirestore(data)`
- **Odpowiedzialność**: 
  - Most między rendererem a main process
  - Wywołuje IPC handler `firestore:update-product`

### 🎨 **Pliki CSS (Stylizacja)**

#### 1. **`css/modals.css`** - Główne style modali
- **Lokalizacja**: `css/modals.css`
- **Kluczowe klasy**:
  - `.price-modal-wrapper` - Kontener główny modala
  - `.price-modal-main` - Główna sekcja formularza
  - `.price-modal-header-compact` - Nagłówek modala
  - `.price-modal-grid-compact` - Siatka pól formularza
  - `.price-modal-field` - Pojedyncze pole formularza
  - `.price-modal-field-highlight` - Wyróżnione pole (cena brutto)
  - `.price-modal-actions` - Sekcja przycisków akcji

#### 2. **`css/product-database.css`** - Style dla bazy produktów
- **Lokalizacja**: `css/product-database.css`
- **Odpowiedzialność**: Style dla widoku listy produktów i szczegółów

### 📄 **Pliki HTML (Struktura)**

#### 1. **`Nexus-Pos.html`** - Szablon modala
- **Lokalizacja**: `Nexus-Pos.html` (linia ~2470)
- **Element**: `<div id="change-price-form-content">`
- **Odpowiedzialność**: 
  - HTML struktura formularza modala
  - Wszystkie pola input/select
  - Przyciski akcji

---

## 🔄 Przepływ Danych: Terminal → Firestore

### Krok 1: Użytkownik wypełnia formularz
- Formularz jest w modalu (`#change-price-form-content`)
- Pola są walidowane w czasie rzeczywistym
- Dynamiczne przeliczanie cen, marż i VAT

### Krok 2: Zapis do lokalnej bazy SQLite
```javascript
// Format danych dla SQLite (z add-product-module.js lub price-change-module.js)
const localProductData = {
    Id_Towaru: productId,
    Nazwa: newProductName,
    Skrot: newNameOnPos,
    Kod_EAN: newEAN || null,
    Kod_PLU: null,
    Jednostka: unit,
    Asortyment: category,
    Cena_Netto_Zakupu: purchasePrice,
    Marza: marginPercent,
    Stawka_VAT: vatRate,
    Cena_Detaliczna: netSalePrice,
    Cena_Brutto_Calculated: grossSalePrice,
    source: 'Terminal',
    updatedAt: new Date().toISOString(),
    terminalId: config.terminalId
};
```

### Krok 3: Wywołanie API Electron
```javascript
// Z renderera (JS)
const firestoreResult = await window.electronAPI.updateProductInFirestore(newProductData);
```

### Krok 4: Handler IPC w main.js
```javascript
// main.js - handler 'firestore:update-product'
ipcMain.handle('firestore:update-product', async (event, productData) => {
    // Mapowanie pól Terminal → Firestore
    // Sprawdzanie duplikatów
    // Zapis do Firestore
});
```

### Krok 5: Mapowanie pól i zapis do Firestore
- Pobranie istniejącego produktu z Firestore (jeśli istnieje)
- Mapowanie jednostek miary (szt → "1", kg → "2", l → "3", op. → "4")
- Scalanie istniejących danych z nowymi wartościami
- Zapis z `merge: true` (zachowuje wszystkie istniejące pola)

---

## 📊 Struktura Danych Wysyłanych do Firestore

### Pełna Struktura Produktu w Firestore

```javascript
{
    // === IDENTYFIKATORY ===
    towId: "PROD_1234567890_abc123",        // ID produktu (document ID w Firestore)
    kod: "5901234567890",                    // Kod EAN (string)
    kodPLU: null,                            // Kod PLU (string lub null)
    clientId: "QykkiXOqTnamDcI3YzHHh3P115M2", // ID klienta
    storeId: "SPYRKOWKA",                    // ID sklepu
    
    // === NAZWY ===
    nazwa: "Nazwa produktu",                 // Pełna nazwa produktu
    skrot: "Nazwa na kasie",                 // Skrócona nazwa wyświetlana na kasie
    
    // === CENY (jako stringi z 4 miejscami po przecinku) ===
    cenaDet: "15.2439",                      // Cena netto sprzedaży (string)
    cenaEw: "10.0000",                       // Cena zakupu netto (string)
    cenaHurt: "15.2439",                     // Cena hurtowa (string)
    cenaKaucji: "0.0000",                    // Cena kaucji (string)
    cenaNoc: "15.2439",                      // Cena nocna (string)
    cenaDod: "0.0000",                       // Cena dodatkowa (string)
    
    // === VAT I MARŻA ===
    stawkaVat_Procent: 23,                   // Stawka VAT w procentach (number, np. 23)
    stawka: 2300,                            // Stawka VAT * 100 (number, np. 2300 dla 23%)
    marza: "52.4390",                        // Marża w procentach (string z 4 miejscami)
    
    // === KATEGORIE I KLASYFIKACJA ===
    asortyment: "Kategoria produktu",       // Nazwa kategorii/asortymentu
    asId: "",                                // ID asortymentu (opcjonalne)
    
    // === JEDNOSTKI ===
    jMId: "1",                               // ID jednostki miary: "1"=szt, "2"=kg, "3"=l, "4"=op.
    
    // === STAN I STATUS ===
    aktualnyStanMagazynowy: 0,               // Stan magazynowy (number)
    aktywny: 1,                              // Czy produkt jest aktywny (1=tak, 0=nie)
    ukrycNaKasie: 0,                         // Czy ukryć na kasie (1=tak, 0=nie)
    
    // === BLOKADY ===
    blokCenSp: 0,                            // Blokada ceny sprzedaży
    blokCenyZak: 0,                          // Blokada ceny zakupu
    blokDostawcow: 0,                        // Blokada dostawców
    blokZmian: 0,                           // Blokada zmian
    
    // === OPCJE ===
    opcjaMarzy: 1,                           // Opcja marży (1=włączona)
    opcjaNarzutu: 1,                        // Opcja narzutu (1=włączona)
    opcjaRabatu: 0,                         // Opcja rabatu (0=wyłączona)
    cenaOtwarta: 1,                         // Cena otwarta (1=tak)
    
    // === DODATKOWE KODY ===
    kodSklepu: "",                           // Kod sklepu
    kodZgrzewki: "",                        // Kod zgrzewki
    kodCN: "",                              // Kod CN
    prefPLU: 0,                             // Prefiks PLU
    
    // === WYMIARY I WAGA ===
    waga: 0,                                 // Waga produktu
    szerokosc: 0,                           // Szerokość
    wysokosc: 0,                            // Wysokość
    glebokosc: 0,                           // Głębokość
    
    // === INNE ===
    akcyzowy: 0,                            // Czy produkt akcyzowy (1=tak, 0=nie)
    zywnosc: 0,                             // Czy żywność (1=tak, 0=nie)
    typTowaru: 0,                           // Typ towaru
    przeznaczenie: 3,                      // Przeznaczenie (3=standardowe)
    poziomCen: 0,                           // Poziom cen
    sledzPartii: 0,                         // Śledzenie partii (1=tak, 0=nie)
    termWazn: 0,                            // Termin ważności (1=tak, 0=nie)
    statusZam: 0,                           // Status zamówienia
    wysylacNaSklepInternetowy: 0,            // Wysyłać na sklep internetowy (1=tak, 0=nie)
    
    // === RABATY I NARZUTY ===
    hurtRabat: "0.0000",                    // Rabat hurtowy (string)
    nocNarzut: "0.0000",                    // Narzut nocny (string)
    ileWCalosci: "0.0000",                  // Ilość w całości (string)
    ileWZgrzewce: "0.0000",                 // Ilość w zgrzewce (string)
    
    // === OPISY ===
    opis1: "",                               // Opis 1
    opis2: "",                               // Opis 2
    opis3: "",                               // Opis 3
    opis4: "",                               // Opis 4
    
    // === INDEKSY ===
    indeks1: "",                            // Indeks 1
    indeks2: "",                            // Indeks 2
    
    // === GRUPY ===
    grupaGTU: "",                           // Grupa GTU
    cKU: "",                                // CKU
    
    // === REZERWY ===
    rezerwa1: "0;1.0;",                     // Rezerwa 1 (string)
    rezerwa2: "0.0;0.0;0.0;0.0",           // Rezerwa 2 (string)
    
    // === DATY ===
    nowoscOd: "1899-12-30T00:00:00",        // Data nowości (ISO string)
    zmiana: "2024-01-15T10:30:00.000Z",    // Data ostatniej zmiany (ISO string)
    zmianaIstotna: "2024-01-15T10:30:00.000Z", // Data istotnej zmiany (ISO string)
    
    // === POLA DODANE PRZEZ TERMINAL ===
    source: "Terminal",                     // Źródło zmiany
    updatedAt: "2024-01-15T10:30:00.000Z",  // Data aktualizacji (ISO string)
    terminalId: "KASAPRAWA1",               // ID terminala
    updatedBy: "terminal"                   // Kto zaktualizował
}
```

### Mapowanie Jednostek Miary

```javascript
const unitToJMId = {
    'szt': '1',
    'kg': '2',
    'l': '3',
    'op.': '4'
};
```

### Formatowanie Cen

Wszystkie ceny w Firestore są **stringami z 4 miejscami po przecinku**:
```javascript
const formatPrice = (price) => parseFloat(price || 0).toFixed(4);
// Przykład: 19.99 → "19.9900"
```

### Formatowanie VAT

```javascript
// Stawka VAT jako procent (number)
stawkaVat_Procent: 23  // 23%

// Stawka VAT * 100 (number)
stawka: 2300  // 23 * 100
```

---

## 🎨 Struktura HTML Modala

### Główny Kontener

```html
<div id="change-price-form-content" class="price-modal-wrapper">
    <div class="price-modal-main">
        <!-- Nagłówek -->
        <div class="price-modal-header-compact">
            <div class="price-modal-icon">
                <i class="fas fa-dollar-sign"></i>
            </div>
            <div class="price-modal-product-name-field">
                <label for="change-price-product-name">
                    <i class="fas fa-tag"></i> Nazwa produktu
                </label>
                <input type="text" id="change-price-product-name" 
                       placeholder="Nazwa produktu" autocomplete="off">
                <small>Edycja ceny produktu</small>
            </div>
        </div>

        <!-- Siatka pól formularza -->
        <div class="price-modal-grid-compact">
            <!-- Pole 1: Nazwa na kasie -->
            <div class="price-modal-field">
                <div class="price-field-icon">
                    <i class="fas fa-desktop"></i>
                </div>
                <div class="price-field-content">
                    <label for="change-price-name-on-pos">Nazwa na kasie</label>
                    <input type="text" id="change-price-name-on-pos" 
                           placeholder="Nazwa wyświetlana" 
                           inputmode="none" autocomplete="off">
                </div>
            </div>

            <!-- Pole 2: Kod EAN -->
            <div class="price-modal-field">
                <div class="price-field-icon">
                    <i class="fas fa-barcode"></i>
                </div>
                <div class="price-field-content">
                    <label for="change-price-ean">Kod EAN</label>
                    <div class="price-input-with-validation">
                        <input type="text" id="change-price-ean" 
                               placeholder="Kod EAN" 
                               inputmode="none" autocomplete="off">
                        <span class="validation-icon" id="validation-ean"></span>
                    </div>
                </div>
            </div>

            <!-- Pole 3: Cena Zakupu Netto -->
            <div class="price-modal-field">
                <div class="price-field-icon">
                    <i class="fas fa-tag"></i>
                </div>
                <div class="price-field-content">
                    <label for="change-price-purchase-net">Cena Zakupu Netto</label>
                    <input type="text" id="change-price-purchase-net" 
                           placeholder="0,00" 
                           inputmode="none" autocomplete="off" 
                           class="price-input-numpad">
                </div>
            </div>

            <!-- Pole 4: Stawka VAT -->
            <div class="price-modal-field">
                <div class="price-field-icon">
                    <i class="fas fa-percentage"></i>
                </div>
                <div class="price-field-content">
                    <label for="change-price-vat">Stawka VAT</label>
                    <select id="change-price-vat">
                        <option value="23.00">23%</option>
                        <option value="8.00">8%</option>
                        <option value="5.00">5%</option>
                        <option value="0.00">0%</option>
                    </select>
                </div>
            </div>

            <!-- Pole 5: Marża Kwotowa -->
            <div class="price-modal-field">
                <div class="price-field-icon">
                    <i class="fas fa-coins"></i>
                </div>
                <div class="price-field-content">
                    <label for="change-price-margin-amount">Marża Kwotowa</label>
                    <input type="text" id="change-price-margin-amount" 
                           placeholder="0,00" 
                           inputmode="none" autocomplete="off" 
                           class="price-input-numpad">
                </div>
            </div>

            <!-- Pole 6: Marża % -->
            <div class="price-modal-field">
                <div class="price-field-icon">
                    <i class="fas fa-chart-pie"></i>
                </div>
                <div class="price-field-content">
                    <label for="change-price-margin-percent">Marża %</label>
                    <input type="text" id="change-price-margin-percent" 
                           placeholder="0,00" 
                           inputmode="none" autocomplete="off" 
                           class="price-input-numpad">
                </div>
            </div>

            <!-- Pole 7: Asortyment -->
            <div class="price-modal-field">
                <div class="price-field-icon">
                    <i class="fas fa-tags"></i>
                </div>
                <div class="price-field-content">
                    <label for="change-price-category">Asortyment</label>
                    <select id="change-price-category">
                        <!-- Wypełniane dynamicznie -->
                    </select>
                </div>
            </div>

            <!-- Pole 8: Jednostka -->
            <div class="price-modal-field">
                <div class="price-field-icon">
                    <i class="fas fa-boxes"></i>
                </div>
                <div class="price-field-content">
                    <label for="change-price-unit">Jednostka</label>
                    <select id="change-price-unit">
                        <option value="szt">szt.</option>
                        <option value="kg">kg</option>
                        <option value="l">l</option>
                        <option value="op.">op.</option>
                    </select>
                </div>
            </div>

            <!-- Pole 9: Cena Brutto Sprzedaży (WYRÓŻNIONE) -->
            <div class="price-modal-field price-modal-field-highlight price-modal-field-full-width">
                <div class="price-field-icon">
                    <i class="fas fa-dollar-sign"></i>
                </div>
                <div class="price-field-content">
                    <label for="change-price-sell-gross">Cena Brutto Sprzedaży</label>
                    <input type="text" id="change-price-sell-gross" 
                           placeholder="0,00" 
                           inputmode="none" autocomplete="off" 
                           class="price-input-numpad price-input-main">
                </div>
            </div>
        </div>

        <!-- Przyciski akcji -->
        <div class="price-modal-actions">
            <button class="price-modal-btn price-modal-btn-cancel" 
                    id="price-modal-cancel-btn">
                <i class="fas fa-times"></i> Anuluj
            </button>
            <button class="price-modal-btn price-modal-btn-save" 
                    id="price-modal-save-btn">
                <i class="fas fa-check"></i> Zapisz Zmiany
            </button>
        </div>
    </div>

    <!-- Klawiatura numeryczna (opcjonalna) -->
    <div id="price-modal-keyboard-sidebar" class="price-modal-keyboard-bottom">
        <!-- Wypełniane dynamicznie przez NumpadInputModule -->
    </div>
</div>
```

### ID Pól Formularza

| Pole | ID Inputa | Typ | Opis |
|------|-----------|-----|------|
| Nazwa produktu | `change-price-product-name` | text | Pełna nazwa produktu |
| Nazwa na kasie | `change-price-name-on-pos` | text | Skrócona nazwa wyświetlana |
| Kod EAN | `change-price-ean` | text | Kod kreskowy EAN |
| Cena Zakupu Netto | `change-price-purchase-net` | text | Cena zakupu bez VAT |
| Stawka VAT | `change-price-vat` | select | Stawka VAT (23%, 8%, 5%, 0%) |
| Marża Kwotowa | `change-price-margin-amount` | text | Marża w złotych |
| Marża % | `change-price-margin-percent` | text | Marża w procentach |
| Asortyment | `change-price-category` | select | Kategoria produktu |
| Jednostka | `change-price-unit` | select | Jednostka miary (szt, kg, l, op.) |
| Cena Brutto Sprzedaży | `change-price-sell-gross` | text | **Główne pole - wyróżnione** |

---

## 🎨 Kluczowe Style CSS

### Główne Klasy Modala

```css
/* Kontener główny modala */
.price-modal-wrapper {
    display: flex;
    flex-direction: row;
    gap: 0.75rem;
    align-items: stretch;
    height: 100%;
    flex: 1;
}

/* Główna sekcja formularza */
.price-modal-main {
    flex: 0 0 100%;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.25rem 0;
    overflow-y: auto;
    overflow-x: hidden;
}

/* Nagłówek modala */
.price-modal-header-compact {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1rem;
    background: var(--bg-numpad-panel);
    border-radius: 8px;
    margin-bottom: 0.5rem;
}

/* Siatka pól formularza */
.price-modal-grid-compact {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.75rem;
    padding: 0.5rem;
}

/* Pojedyncze pole formularza */
.price-modal-field {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem;
    background: var(--bg-panel);
    border: 1px solid var(--border-color);
    border-radius: 8px;
    transition: all 0.2s ease;
}

/* Wyróżnione pole (cena brutto) */
.price-modal-field-highlight {
    background: linear-gradient(135deg, rgba(0, 110, 255, 0.1) 0%, rgba(112, 51, 240, 0.1) 100%);
    border: 2px solid var(--nexus-blue);
    box-shadow: 0 2px 8px rgba(0, 110, 255, 0.2);
}

/* Pełna szerokość (dla ceny brutto) */
.price-modal-field-full-width {
    grid-column: 1 / -1;
}

/* Ikona pola */
.price-field-icon {
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--bg-accent-light);
    border-radius: 8px;
    color: var(--nexus-blue);
    font-size: 1.2rem;
    flex-shrink: 0;
}

/* Zawartość pola */
.price-field-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
}

/* Input główny (cena brutto) */
.price-input-main {
    font-size: 1.2rem !important;
    font-weight: 700 !important;
    background: rgba(0, 110, 255, 0.1) !important;
    border: 2.5px solid var(--nexus-blue) !important;
    box-shadow: 0 0 0 2px rgba(0, 110, 255, 0.1) !important;
}

/* Przyciski akcji */
.price-modal-actions {
    display: flex;
    gap: 0.5rem;
    margin-top: auto;
    padding-top: 0.5rem;
    border-top: 1px solid var(--border-color);
}

.price-modal-btn {
    flex: 1;
    padding: 0.5rem 0.75rem;
    border-radius: 8px;
    border: none;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s ease;
}

.price-modal-btn-save {
    background: var(--nexus-blue);
    color: white;
    box-shadow: 0 2px 4px rgba(0, 110, 255, 0.3);
}

.price-modal-btn-cancel {
    background: var(--bg-accent-light);
    color: var(--text-primary);
    border: 1.5px solid var(--border-color);
}
```

### Kolory Ikony Pól (Kolejność w siatce)

1. **Nazwa na kasie** - Niebieski (`var(--nexus-blue)`)
2. **Kod EAN** - Turkusowy (`#14b8a6`)
3. **Cena Zakupu** - Zielony (`#22c55e`)
4. **Stawka VAT** - Fioletowy (`#a855f7`)
5. **Marża Kwotowa** - Pomarańczowy (`#f97316`)
6. **Marża %** - Żółty (`#fbbf24`)
7. **Asortyment** - Różowy
8. **Jednostka** - Indigo (`#6366f1`)

---

## 🔄 Logika Przeliczania Cen

### Formuły Matematyczne

#### 1. Przeliczanie z Ceny Zakupu i Marży
```javascript
// Dane wejściowe
const purchasePrice = 10.00;      // Cena zakupu netto
const marginPercent = 50;         // Marża w %
const vatRate = 23;               // VAT w %

// Obliczenia
const netSalePrice = purchasePrice * (1 + marginPercent / 100);
// netSalePrice = 10 * 1.5 = 15.00

const grossSalePrice = netSalePrice * (1 + vatRate / 100);
// grossSalePrice = 15 * 1.23 = 18.45

const marginAmount = netSalePrice - purchasePrice;
// marginAmount = 15 - 10 = 5.00
```

#### 2. Przeliczanie z Ceny Brutto
```javascript
// Dane wejściowe
const grossSalePrice = 18.45;     // Cena brutto
const vatRate = 23;                // VAT w %
const purchasePrice = 10.00;       // Cena zakupu netto

// Obliczenia
const netSalePrice = grossSalePrice / (1 + vatRate / 100);
// netSalePrice = 18.45 / 1.23 = 15.00

const marginAmount = netSalePrice - purchasePrice;
// marginAmount = 15 - 10 = 5.00

const marginPercent = purchasePrice > 0 
    ? ((netSalePrice / purchasePrice) - 1) * 100 
    : 0;
// marginPercent = ((15 / 10) - 1) * 100 = 50%
```

#### 3. Przeliczanie z Marży Procentowej
```javascript
// Dane wejściowe
const purchasePrice = 10.00;      // Cena zakupu netto
const marginPercent = 50;          // Marża w %
const vatRate = 23;                // VAT w %

// Obliczenia
const netSalePrice = purchasePrice * (1 + marginPercent / 100);
// netSalePrice = 10 * 1.5 = 15.00

const grossSalePrice = netSalePrice * (1 + vatRate / 100);
// grossSalePrice = 15 * 1.23 = 18.45

const marginAmount = netSalePrice - purchasePrice;
// marginAmount = 15 - 10 = 5.00
```

#### 4. Przeliczanie z Marży Kwotowej
```javascript
// Dane wejściowe
const purchasePrice = 10.00;      // Cena zakupu netto
const marginAmount = 5.00;         // Marża kwotowa
const vatRate = 23;                // VAT w %

// Obliczenia
const netSalePrice = purchasePrice + marginAmount;
// netSalePrice = 10 + 5 = 15.00

const grossSalePrice = netSalePrice * (1 + vatRate / 100);
// grossSalePrice = 15 * 1.23 = 18.45

const marginPercent = purchasePrice > 0 
    ? ((netSalePrice / purchasePrice) - 1) * 100 
    : 0;
// marginPercent = ((15 / 10) - 1) * 100 = 50%
```

### Event Listeners dla Przeliczania

```javascript
// W price-change-module.js i add-product-module.js

// Przeliczanie przy zmianie ceny zakupu lub VAT
modal.querySelector('#change-price-purchase-net')
    .addEventListener('input', () => _recalculateFromPurchaseOrVAT());

modal.querySelector('#change-price-vat')
    .addEventListener('change', () => _recalculateFromPurchaseOrVAT());

// Przeliczanie przy zmianie ceny brutto
modal.querySelector('#change-price-sell-gross')
    .addEventListener('input', () => _recalculateFromGrossPrice());

// Przeliczanie przy zmianie marży procentowej
modal.querySelector('#change-price-margin-percent')
    .addEventListener('input', () => _recalculateFromMarginPercent());

// Przeliczanie przy zmianie marży kwotowej
modal.querySelector('#change-price-margin-amount')
    .addEventListener('input', () => _recalculateFromMarginAmount());
```

---

## ✅ Walidacja Formularza

### Walidacja Nazwy Produktu

```javascript
function _validateProductName(name, trim = true) {
    if (!name) return '';
    
    // Usuń nieprawidłowe znaki
    let validated = name.replace(/[^\w\sąćęłńóśźżĄĆĘŁŃÓŚŹŻ.,\-_()#]/g, '');
    
    // Usuń wielokrotne spacje
    validated = validated.replace(/\s+/g, ' ');
    
    // Ogranicz długość do 200 znaków
    if (validated.length > 200) {
        validated = validated.substring(0, 200);
    }
    
    // Usuń spacje na początku i końcu (jeśli trim = true)
    if (trim) {
        validated = validated.trim();
    } else {
        validated = validated.replace(/^\s+/, '');
    }
    
    return validated;
}
```

### Walidacja EAN

```javascript
function _validateEAN(ean) {
    if (!ean) return '';
    
    // Usuń wszystkie znaki, które nie są cyframi
    let validated = ean.replace(/[^\d]/g, '');
    
    // Ogranicz długość do 13 znaków (standardowy EAN-13)
    if (validated.length > 13) {
        validated = validated.substring(0, 13);
    }
    
    return validated;
}
```

### Sprawdzanie Duplikatów

```javascript
async function _checkForDuplicates(newEAN, newProductName, newSkrot = '', currentProductId = null) {
    // Sprawdź duplikat EAN
    if (newEAN && newEAN.trim() !== '') {
        const eanSearchResult = await window.electronAPI.searchProducts({ 
            query: newEAN.trim(), 
            page: 1, 
            limit: 100 
        });
        
        if (eanSearchResult.success && eanSearchResult.products) {
            const duplicateByEAN = eanSearchResult.products.find(p => 
                p.Kod_EAN && 
                p.Kod_EAN.trim().toUpperCase() === newEAN.trim().toUpperCase() &&
                p.Id_Towaru !== currentProductId // Wyklucz aktualnie edytowany produkt
            );
            
            if (duplicateByEAN) {
                return {
                    isDuplicate: true,
                    field: 'EAN',
                    message: `Produkt z kodem EAN "${newEAN}" już istnieje w bazie (ID: ${duplicateByEAN.Id_Towaru || 'brak'}, Nazwa: ${duplicateByEAN.Nazwa || 'brak'}).`
                };
            }
        }
    }
    
    // Sprawdź duplikat nazwy produktu
    if (newProductName && newProductName.trim() !== '') {
        const nameSearchResult = await window.electronAPI.searchProducts({ 
            query: newProductName.trim(), 
            page: 1, 
            limit: 100 
        });
        
        if (nameSearchResult.success && nameSearchResult.products) {
            const duplicateByName = nameSearchResult.products.find(p => 
                p.Nazwa && 
                p.Nazwa.trim().toLowerCase() === newProductName.trim().toLowerCase() &&
                p.Id_Towaru !== currentProductId
            );
            
            if (duplicateByName) {
                return {
                    isDuplicate: true,
                    field: 'Nazwa',
                    message: `Produkt o nazwie "${newProductName}" już istnieje w bazie (ID: ${duplicateByName.Id_Towaru || 'brak'}, EAN: ${duplicateByName.Kod_EAN || 'brak'}).`
                };
            }
        }
    }
    
    // Sprawdź duplikat nazwy na kasie (Skrot)
    if (newSkrot && newSkrot.trim() !== '') {
        const skrotSearchResult = await window.electronAPI.searchProducts({ 
            query: newSkrot.trim(), 
            page: 1, 
            limit: 100 
        });
        
        if (skrotSearchResult.success && skrotSearchResult.products) {
            const duplicateBySkrot = skrotSearchResult.products.find(p => {
                const productSkrot = p.Skrot || p.Nazwa || '';
                return productSkrot && 
                       productSkrot.trim().toLowerCase() === newSkrot.trim().toLowerCase() &&
                       p.Id_Towaru !== currentProductId;
            });
            
            if (duplicateBySkrot) {
                return {
                    isDuplicate: true,
                    field: 'Skrot',
                    message: `Produkt o nazwie na kasie "${newSkrot}" już istnieje w bazie (ID: ${duplicateBySkrot.Id_Towaru || 'brak'}, EAN: ${duplicateBySkrot.Kod_EAN || 'brak'}).`
                };
            }
        }
    }
    
    return { isDuplicate: false };
}
```

### Wizualna Walidacja (Ikony)

```javascript
function _updateValidationIcon(iconId, isValid, message = null) {
    const icon = modal.querySelector(`#${iconId}`);
    
    if (!icon) return;
    
    // Ukryj ikonę jeśli isValid === null
    if (isValid === null) {
        icon.classList.remove('show', 'validation-valid', 'validation-invalid');
        return;
    }
    
    // Pokaż ikonę
    icon.classList.add('show');
    
    if (isValid) {
        // Zielony ptaszek ✓
        icon.classList.add('validation-valid');
        icon.innerHTML = '<i class="fas fa-check-circle"></i>';
        icon.setAttribute('title', 'Wartość jest dostępna');
    } else {
        // Czerwony X ✗ z tooltipem
        icon.classList.add('validation-invalid');
        icon.innerHTML = '<i class="fas fa-times-circle"></i>';
        icon.setAttribute('title', message);
        
        // Dodaj tooltip z komunikatem błędu
        if (message) {
            const tooltip = document.createElement('div');
            tooltip.className = 'validation-tooltip';
            tooltip.textContent = message;
            icon.parentElement.appendChild(tooltip);
        }
    }
}
```

### Wymagane Pola

Przy dodawaniu nowego produktu, następujące pola są **wymagane**:
- ✅ Nazwa produktu (`change-price-product-name`)
- ✅ Nazwa na kasie (`change-price-name-on-pos`)
- ✅ Cena Zakupu Netto (`change-price-purchase-net`) - musi być > 0
- ✅ Cena Brutto Sprzedaży (`change-price-sell-gross`) - musi być > 0
- ✅ Stawka VAT (`change-price-vat`)
- ✅ Asortyment (`change-price-category`)
- ✅ Jednostka (`change-price-unit`)

**Opcjonalne pola**:
- ⚪ Kod EAN (`change-price-ean`) - jeśli podany, musi mieć min. 8 cyfr

---

## 🔐 Ścieżka w Firestore

### Struktura Ścieżki

```
clients/{clientId}/stores/{storeId}/products/{productId}
```

### Przykład

```
clients/QykkiXOqTnamDcI3YzHHh3P115M2/stores/SPYRKOWKA/products/PROD_1234567890_abc123
```

### Pobieranie Konfiguracji

```javascript
// W main.js
const configPath = path.join(app.getPath('userData'), 'pos-config.json');
const config = JSON.parse(fs.readFileSync(configPath));

const productsPath = `clients/${config.clientId}/stores/${config.storeId}/products`;
const productPath = `${productsPath}/${productData.Id_Towaru}`;
const productRef = firestoreDb.doc(productPath);
```

---

## 🔄 Proces Zapisu do Firestore (Szczegółowy)

### Krok 1: Pobranie Istniejącego Produktu

```javascript
const existingProductDoc = await productRef.get();
const existingProduct = existingProductDoc.exists ? existingProductDoc.data() : {};
```

### Krok 2: Mapowanie Pól Terminal → Firestore

```javascript
const newValues = {
    // IDENTYFIKATORY
    towId: productData.Id_Towaru,
    kod: productData.Kod_EAN || existingProduct.kod || null,
    kodPLU: productData.Kod_PLU || existingProduct.kodPLU || null,
    
    // NAZWY
    nazwa: productData.Nazwa || existingProduct.nazwa || 'Brak nazwy',
    skrot: productData.Skrot || productData.Nazwa || existingProduct.skrot || existingProduct.nazwa || 'Brak nazwy',
    
    // CENY (jako stringi z 4 miejscami)
    cenaDet: (productData.Cena_Detaliczna || 0).toFixed(4),
    cenaEw: (productData.Cena_Netto_Zakupu || 0).toFixed(4),
    marza: (productData.Marza || 0).toFixed(4),
    
    // VAT
    stawkaVat_Procent: parseFloat(productData.Stawka_VAT) || 0,
    stawka: (parseFloat(productData.Stawka_VAT) || 0) * 100,
    
    // KATEGORIE I JEDNOSTKI
    asortyment: productData.Asortyment || existingProduct.asortyment || null,
    jMId: mapUnitToJMId(productData.Jednostka || existingProduct.jMId || '1'),
    
    // METADANE TERMINALA
    source: 'Terminal',
    updatedAt: new Date().toISOString(),
    terminalId: config.terminalId || 'unknown',
    updatedBy: 'terminal',
    zmiana: new Date().toISOString()
};
```

### Krok 3: Sprawdzenie Duplikatów w Firestore

```javascript
// Sprawdź duplikat EAN
if (newValues.kod && newValues.kod.trim() !== '') {
    const eanQuery = await firestoreDb.collection(productsPath)
        .where('kod', '==', newValues.kod.trim())
        .get();
    const duplicateByEAN = eanQuery.docs.find(doc => doc.id !== productData.Id_Towaru);
    if (duplicateByEAN) {
        return { 
            success: false, 
            error: `Produkt z kodem EAN "${newValues.kod}" już istnieje w Firestore...` 
        };
    }
}

// Sprawdź duplikat nazwy na kasie
if (newValues.skrot && newValues.skrot.trim() !== '') {
    const nameQuery = await firestoreDb.collection(productsPath)
        .where('skrot', '==', newValues.skrot.trim())
        .get();
    const duplicateByName = nameQuery.docs.find(doc => doc.id !== productData.Id_Towaru);
    if (duplicateByName) {
        return { 
            success: false, 
            error: `Produkt o nazwie "${newValues.skrot}" już istnieje w Firestore...` 
        };
    }
}
```

### Krok 4: Scalanie Danych

```javascript
const fullProductData = {
    ...existingProduct,  // Zachowaj wszystkie istniejące pola
    ...newValues,        // Nadpisz tylko zmienione pola
    clientId: config.clientId,
    storeId: config.storeId
};
```

### Krok 5: Zapis do Firestore

```javascript
await productRef.set(fullProductData, { merge: true });
```

**Uwaga**: `merge: true` oznacza, że:
- Jeśli dokument istnieje, tylko podane pola zostaną zaktualizowane
- Jeśli dokument nie istnieje, zostanie utworzony z wszystkimi polami
- Wszystkie istniejące pola, które nie są w `fullProductData`, pozostaną niezmienione

---

## 🎯 Różnice Między Dodawaniem a Edycją

### Dodawanie Nowego Produktu (`add-product-module.js`)

1. **Generowanie ID produktu**:
   ```javascript
   const productId = newEAN || `PROD_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
   ```

2. **Pełna struktura produktu**:
   - Tworzy **wszystkie** pola wymagane przez Firestore
   - Ustawia domyślne wartości dla pól opcjonalnych
   - Dodaje pola metadanych terminala

3. **Walidacja**:
   - Sprawdza czy wszystkie wymagane pola są wypełnione
   - Sprawdza duplikaty EAN, Nazwy i Nazwy na kasie
   - Waliduje format EAN (min. 8 cyfr jeśli podany)

### Edycja Istniejącego Produktu (`price-change-module.js`)

1. **Używanie istniejącego ID**:
   ```javascript
   Id_Towaru: currentProduct.Id_Towaru
   ```

2. **Częściowa aktualizacja**:
   - Aktualizuje tylko zmienione pola
   - Zachowuje istniejące wartości dla pól niezmienionych
   - Firestore automatycznie scala dane z `merge: true`

3. **Walidacja zmian**:
   - Sprawdza duplikaty tylko jeśli wartości się zmieniły
   - Porównuje nowe wartości ze starymi
   - Wyklucza aktualnie edytowany produkt z sprawdzania duplikatów

---

## 🚨 Obsługa Błędów

### Błędy Walidacji

```javascript
// Przykład błędu walidacji
if (validationErrors) {
    const errorMessages = validationErrors.map(err => `• ${err.field}: ${err.message}`).join('\n');
    await NotificationModule.confirm(
        `Nie można dodać produktu. Popraw następujące błędy walidacji:\n\n${errorMessages}`,
        "Błędy walidacji"
    );
    return;
}
```

### Błędy Duplikatów

```javascript
// Przykład błędu duplikatu
if (duplicateCheck.isDuplicate) {
    await NotificationModule.confirm(
        duplicateCheck.message,
        `Duplikat ${duplicateCheck.field}`
    );
    return;
}
```

### Błędy Zapisu do Firestore

```javascript
try {
    const firestoreResult = await window.electronAPI.updateProductInFirestore(newProductData);
    if (!firestoreResult.success) {
        console.warn('[AddProduct] Ostrzeżenie: Nie udało się zapisać w Firestore:', firestoreResult.error);
        // Nie przerywamy - lokalna aktualizacja się powiodła
    }
} catch (err) {
    console.error('[AddProduct] Błąd zapisu:', err);
    NotificationModule.error(`Błąd zapisu: ${err.message}`, "Błąd");
}
```

---

## 📝 Notatki Implementacyjne

### Ważne Uwagi

1. **Format liczb**: Wszystkie ceny w Firestore są **stringami z 4 miejscami po przecinku** (np. `"19.9900"`)

2. **Format VAT**: 
   - `stawkaVat_Procent` - liczba (np. `23`)
   - `stawka` - liczba * 100 (np. `2300`)

3. **Jednostki miary**: Mapowanie na `jMId`:
   - `szt` → `"1"`
   - `kg` → `"2"`
   - `l` → `"3"`
   - `op.` → `"4"`

4. **Merge w Firestore**: Zawsze używaj `{ merge: true }` przy zapisie, aby zachować istniejące pola

5. **Sprawdzanie duplikatów**: Sprawdzaj zarówno w lokalnej bazie SQLite jak i w Firestore

6. **Walidacja w czasie rzeczywistym**: Używaj debounce (500ms) dla walidacji podczas pisania

7. **Dynamiczne przeliczanie**: Aktualizuj wszystkie powiązane pola przy zmianie dowolnego pola cenowego

---

## 🔗 Powiązane Pliki

- `js/add-product-module.js` - Moduł dodawania produktu
- `js/price-change-module.js` - Moduł edycji produktu
- `main.js` - Handler IPC dla Firestore (linia ~6642)
- `preload.js` - API Bridge Electron
- `css/modals.css` - Style modali
- `css/product-database.css` - Style bazy produktów
- `Nexus-Pos.html` - Szablon HTML modala (linia ~2470)

---

## 📞 Kontakt i Wsparcie

W razie pytań dotyczących implementacji, proszę o kontakt z zespołem deweloperskim.

---

**Ostatnia aktualizacja**: 2024-01-15
**Wersja dokumentacji**: 1.0

