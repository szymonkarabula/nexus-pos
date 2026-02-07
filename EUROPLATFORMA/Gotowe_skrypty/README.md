# 🚀 EuroPlatform - Gotowe Skrypty

## Szybki Start

### Uruchom Pełny Flow (Automatyczny)
```bash
node ULTIMATE_FULL_FLOW.js
```

**Co robi:**
1. Znajduje wolne stanowisko (0020-0099)
2. Rejestruje się w EuroPlatform
3. Potwierdza autoryzację
4. Restartuje RadServ
5. Wysyła diagnostykę POS
6. Testuje promocję Milka (2x 4 zł rabatu = 8 zł)
7. Wysyła paragon z rabatem

**Czas:** ~30-35s  
**Wynik:** Pełna transakcja z rabatem w chmurze ✅

---

## Pojedyncze Skrypty

### 1. Rejestracja
```bash
node 1_register.js
```
Rejestruje stanowisko i zapisuje token + crypto_key.

### 2. Potwierdzenie
```bash
node 2_confirm.js
```
Potwierdza autoryzację (encrypted).

### 3. Restart RadServ
```bash
node 3_restart_radserv.js
```
Restartuje RadServ (wymagane po rejestracji).

### 4. Calculate2 (Test Koszyka)
```bash
node 4_calculate_cart.js
```
Wysyła koszyk i sprawdza promocje.

### 5. Wyślij Paragon
```bash
node 5_finalize_receipt.js
```
Wysyła zwykły paragon (bez promocji).

### 6. Confirm Promo
```bash
node 6_confirm_promo.js
```
Finalizuje transakcję promocyjną.

### 7. Diagnostyka
```bash
node 7_send_diagnostics.js
```
Wysyła diagnostykę POS (NIP, wersja, itp.).

### 115. Test Milki
```bash
node 115_milka_final_test.js
```
Test promocji Milka (2 sztuki, 8 zł rabatu).

---

## Konfiguracja

### config.js
```javascript
{
  host: '127.0.0.1',
  port: 10443,
  locationId: '36499',
  pin: '399975',
  vendor: 'INSFT',
  mpuid: '737883797084000364990020',
  servicePassword: '202020'
}
```

**Zmień tylko:**
- `mpuid` - jeśli chcesz konkretne stanowisko
- `locationId` + `pin` - dla innej lokacji

---

## Wymagania

1. **RadServ 3.5.2** uruchomiony:
   ```
   https://127.0.0.1:10443
   ```

2. **Node.js** zainstalowany

3. **Dane logowania** EuroPlatform

---

## Najczęstsze Błędy

### Status 494
**Problem:** Stanowisko już zajęte  
**Rozwiązanie:** Zmień `mpuid` w config.js (np. 0020 → 0021)

### Status 405
**Problem:** Błędna metoda HTTP  
**Rozwiązanie:** Confirm wymaga PATCH, nie POST

### ECONNRESET przy restarcie
**Problem:** Normalny błąd podczas restartu RadServ  
**Rozwiązanie:** Czekaj 25s i kontynuuj

### Promocja zwraca 0.00 PLN
**Problem:** Wysyłasz ceny promocyjne zamiast regularnych  
**Rozwiązanie:** Wysyłaj REGULARNE ceny (21.99, nie 15.99)

---

## Struktura Tokenu

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "crypto_key": "a1b2c3d4e5f6...",
  "mpuid": "737883797084000364990020"
}
```

Tokeny są zapisywane w: `tokens/station_XXXXXX.json`

---

## 🎯 Kluczowe Odkrycia

### 1. Wysyłaj REGULARNE ceny
```javascript
✅ price: "21.99"  // Cena rynkowa
❌ price: "15.99"  // Cena promocyjna
```

### 2. Format prodName z unit value
```javascript
"MILKA BUBBLY CARAMEL 250G{=}szt{=}0{=}21.99"
```

### 3. Flow dla promocji
```
calculate2 → confirm (z onlineRequestId)
```

### 4. Pole rabatu
```javascript
const rabat = item.discount;  // ✅ NIE discountValue
```

---

## Dalsze Informacje

Zobacz pełny raport:  
`C:\Users\szymo\Desktop\RAPORT_EUROPLATFORM_FULL_SUCCESS.md`

---

**Wersja:** 1.0  
**Data:** 2 Lutego 2026
