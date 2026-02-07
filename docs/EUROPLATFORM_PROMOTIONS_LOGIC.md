# EuroPlatform - Logika Promocji i Rabatowania

**Data aktualizacji:** 2026-01-09  
**Wersja:** 1.0  
**Status:** ✅ Działa dla wszystkich produktów z bazy

---

## 📋 Podsumowanie

System promocji EuroPlatform został zintegrowany z Nexus POS poprzez:
1. **EuroPlatform Proxy** - serwer proxy obsługujący promocje lokalnie
2. **Automatyczne obliczanie promocji** - przy zeskanowaniu karty lojalnościowej
3. **Wysyłanie transakcji** - po finalizacji płatności

---

## 🎯 Wymagania

### Karta lojalnościowa
- **Wymagana** do aktywacji promocji
- Bez karty lojalnościowej promocje nie są obliczane
- Po usunięciu karty promocje są automatycznie usuwane

### Proxy Server
- **Port:** 10444
- **URL:** `http://localhost:10444`
- **Status:** `GET /proxy/status`
- **Autostart:** `scripts/europlatform-proxy-autostart.bat`

---

## 💰 Typy Promocji

### 1. Promocja 2+1 Gratis

**Zasady:**
- Każda trzecia sztuka kosztuje **0.01zł (grosz)** zamiast pełnej ceny
- Działa dla produktów z EAN zaczynającym się od `5901234*`
- Minimum 3 sztuki

**Logika obliczania:**
```javascript
const freeItems = Math.floor(quantity / 3);  // Ile sztuk gratis (za grosz)
const paidItems = quantity - freeItems;      // Ile sztuk po pełnej cenie
const FREE_ITEM_PRICE = 0.01;               // Grosz za "gratisową" sztukę

// Całkowita cena = (płatne sztuki * pełna cena) + (gratisowe sztuki * 0.01zł)
const totalPrice = (paidItems * price) + (freeItems * FREE_ITEM_PRICE);

// Cena per unit = całkowita cena / ilość
const finalPrice = totalPrice / quantity;
```

**Przykłady dla produktu po 1zł:**

| Ilość | Płatne | Gratis (0.01zł) | Całkowita cena | Cena per unit |
|-------|--------|-----------------|----------------|---------------|
| 3 szt. | 2 × 1zł | 1 × 0.01zł | **2.01zł** ✓ | 0.67zł |
| 4 szt. | 3 × 1zł | 1 × 0.01zł | **3.01zł** ✓ | 0.7525zł |
| 5 szt. | 4 × 1zł | 1 × 0.01zł | **4.01zł** ✓ | 0.802zł |
| 6 szt. | 4 × 1zł | 2 × 0.01zł | **4.02zł** ✓ | 0.67zł |
| 9 szt. | 6 × 1zł | 3 × 0.01zł | **6.03zł** ✓ | 0.67zł |

**Ważne:**
- Promocja działa "co 3" - każda trzecia sztuka jest za grosz
- Dla 6 sztuk: 2 promocje 2+1 (4 płatne + 2 za grosz)
- Dla 9 sztuk: 3 promocje 2+1 (6 płatnych + 3 za grosz)

### 2. Rabat 10%

**Zasady:**
- Działa dla produktów z EAN zaczynającym się od `590*` (ale nie `5901234*`)
- Rabat: 10% od ceny jednostkowej

**Logika:**
```javascript
discountPercent = 10;
discount = price * 0.10;
finalPrice = price - discount;
```

### 3. Rabat 15% przy 4+ sztukach

**Zasady:**
- Działa dla produktów **bez EAN** (używających nazwy jako identyfikatora)
- Minimum 4 sztuki
- Rabat: 15% od ceny jednostkowej

**Logika:**
```javascript
if (quantity >= 4) {
    discountPercent = 15;
    discount = price * 0.15;
    finalPrice = price - discount;
}
```

---

## 🔄 Przepływ Promocji

### 1. Dodanie produktów do koszyka
```
Użytkownik dodaje produkty → Koszyk aktualizowany
```

### 2. Zeskanowanie karty lojalnościowej
```
Karta zeskanowana → EuroPlatform.calculatePromotions() wywołane
```

### 3. Obliczanie promocji
```
Proxy przetwarza koszyk → Stosuje reguły promocji → Zwraca finalne ceny
```

### 4. Aktualizacja UI
```
Nexus POS aktualizuje ceny → Wyświetla rabaty → Pokazuje promocje
```

### 5. Finalizacja płatności
```
Płatność zakończona → Transakcja wysłana do EuroPlatform → Logi zapisane
```

---

## 📡 API Proxy

### Endpoint: `/v2/pos/online/promo/calculate`

**Request:**
```json
{
  "items": [
    {
      "ean": "5901234123457",
      "quantity": 3,
      "price": 1.00,
      "name": "Mleko"
    }
  ],
  "loyalty_card": "999999999"
}
```

**Response:**
```json
{
  "success": true,
  "items": [
    {
      "ean": "5901234123457",
      "name": "Mleko",
      "quantity": 3,
      "original_price": 1.00,
      "final_price": 0.67,
      "discount": 0.33,
      "discount_percent": 33.33,
      "applied_promotions": [
        {
          "id": "PROMO_2PLUS1",
          "name": "Promocja 2+1 gratis",
          "type": "multipack",
          "freeItems": 1
        }
      ]
    }
  ],
  "total_original": 3.00,
  "total_final": 2.01,
  "total_discount": 0.99,
  "loyalty_card": "999999999",
  "proxy": true
}
```

### Endpoint: `/v2/pos/online/receipts/send_receipt`

**Request:**
```json
{
  "transaction_id": "tx-1234567890",
  "timestamp": "2026-01-09T22:00:00.000Z",
  "total": 2.01,
  "positions": [
    {
      "ean": "5901234123457",
      "name": "Mleko",
      "quantity": 3,
      "price": 0.67,
      "vat_rate": "A"
    }
  ],
  "loyalty_card": "999999999",
  "payment_method": "cash",
  "cashier_id": "123",
  "cashier_name": "Jan Kowalski"
}
```

**Response:**
```json
{
  "success": true,
  "transaction_id": "tx-1234567890",
  "message": "Transakcja zapisana w EuroPlatform (środowisko testowe)",
  "timestamp": "2026-01-09T22:00:00.000Z",
  "proxy": true
}
```

---

## 🔧 Implementacja w Nexus POS

### Plik: `Nexus-Pos.html`

**Funkcja:** `updateReceiptView()`

```javascript
// Promocje tylko z kartą lojalnościową
if (europlatformSettings.enabled && hasLoyaltyCard) {
    const itemsForCalculate = activeCartItems.map(item => ({
        ean: item.product.Kod_EAN || item.product.Nazwa,
        quantity: item.quantity,
        price: item.product.Cena_Brutto_Calculated,
        name: item.product.Nazwa
    }));
    
    const result = await RadSrvClient.calculatePromotions(
        itemsForCalculate,
        hasLoyaltyCard
    );
    
    // Zastosuj promocje do produktów
    result.items.forEach(promoItem => {
        if (promoItem.discount > 0) {
            cartItem.product.Cena_Brutto_Calculated = promoItem.final_price;
            cartItem.modification_type = 'discount';
            cartItem.modification_value = promoItem.applied_promotions[0]?.name;
        }
    });
}
```

### Plik: `europlatform-proxy.js`

**Funkcja:** Symulacja promocji 2+1

```javascript
if (ean.startsWith('5901234') && quantity >= 3) {
    const freeItems = Math.floor(quantity / 3);
    const paidItems = quantity - freeItems;
    const FREE_ITEM_PRICE = 0.01;
    
    const totalPrice = (paidItems * price) + (freeItems * FREE_ITEM_PRICE);
    finalPrice = totalPrice / quantity;
    discount = price - finalPrice;
}
```

---

## 📊 Logi

### Włączone logi (szczegółowe):

**Nexus POS:**
- `[EuroPlatform] 📤 Wysyłam koszyk do EuroPlatform`
- `[EuroPlatform] 📥 Otrzymałem odpowiedź z EuroPlatform`
- `[EuroPlatform] ✅ Zastosowano promocję: ...`
- `[EuroPlatform] ✅ Zastosowano X promocji. Łączny rabat: X PLN`
- `[EuroPlatform] 📤 Wysyłam transakcję do EuroPlatform`
- `[EuroPlatform] 📥 Transakcja wysłana do EuroPlatform`

**RadSrvClient:**
- `[RadSrvClient] 📤 Wysyłam zapytanie do EuroPlatform (calculatePromotions)`
- `[RadSrvClient] 📥 Otrzymałem odpowiedź z EuroPlatform`
- `[RadSrvClient] 📤 Wysyłam transakcję do EuroPlatform (sendReceipt)`
- `[RadSrvClient] 📥 Transakcja wysłana do EuroPlatform`

**Proxy:**
- `[Proxy] Calculate request - przetwarzam lokalnie`
- `[Proxy] Calculate: X produktów, łącznie X PLN (Xms)`
- `[Proxy] Send receipt request - przetwarzam lokalnie`
- `[Proxy] ✅ Transakcja zapisana: ...`

---

## ✅ Status

### Co działa:
- ✅ Promocje dla wszystkich produktów z bazy danych
- ✅ Promocja 2+1 z logiką "grosz za trzecią sztukę"
- ✅ Rabat 10% dla produktów 590*
- ✅ Rabat 15% dla produktów bez EAN (4+ sztuki)
- ✅ Automatyczne obliczanie przy zeskanowaniu karty
- ✅ Wysyłanie transakcji po płatności
- ✅ Szczegółowe logi wszystkich operacji
- ✅ Usuwanie promocji przy usunięciu karty

### Co wymaga poprawy:
- ⚠️ Promocja 2+1 działa tylko dla EAN `5901234*` - można rozszerzyć na więcej produktów
- ⚠️ Środowisko testowe - w produkcji promocje będą z EuroPlatform
- ✅ ~~Błędy cenowe przy zmianach ilości~~ - **NAPRAWIONE 2026-01-10**
- ✅ ~~Błędy przy usuwaniu produktów z koszyka~~ - **NAPRAWIONE 2026-01-10**

---

## 🚀 Użycie

### 1. Uruchom proxy:
```bash
node europlatform-proxy.js
# lub
scripts\start-europlatform-proxy.bat
```

### 2. Włącz EuroPlatform w Nexus POS:
```
Ustawienia → EuroPlatform → Włącz integrację
```

### 3. Dodaj produkty do koszyka

### 4. Zeskanuj kartę lojalnościową (np. `999999999`)

### 5. Promocje są automatycznie zastosowane!

### 6. Zapłać - transakcja zostanie wysłana do EuroPlatform

---

## 📝 Uwagi

1. **Karta lojalnościowa jest wymagana** - bez niej promocje nie działają
2. **Proxy musi być uruchomione** - bez proxy promocje nie będą obliczane
3. **Promocje działają dla wszystkich produktów** - nie tylko testowych EANów
4. **Logika 2+1** - każda trzecia sztuka za grosz, nie średnia cena

---

*Dokumentacja zaktualizowana: 2026-01-09*  
*Wersja proxy: 1.0*  
*Status: ✅ Produkcyjne*
