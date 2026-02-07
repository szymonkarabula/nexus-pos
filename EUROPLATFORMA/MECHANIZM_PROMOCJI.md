# 🛒 MECHANIZM PROMOCJI EUROPLATFORM W NEXUS POS

**Data:** 25.01.2026  
**Status:** ✅ Zweryfikowany na środowisku PROD

---

## 1. Jak to działa? (Architektura)

Promocje w EuroPlatform są obliczane **centralnie w chmurze** (lub przez lokalne reguły w RadServ), ale z punktu widzenia Nexus POS, proces jest zawsze taki sam:

1.  **Nexus POS** wysyła zawartość koszyka do **RadServ** (`calculate2`).
2.  **RadServ** zwraca zmodyfikowany koszyk z naliczonymi rabatami (`discount`) i nowymi wartościami (`value`).
3.  **Nexus POS** aktualizuje ceny na ekranie.
4.  Po zapłacie, **Nexus POS** wysyła potwierdzenie transakcji (`send_receipt`).

---

## 2. Kluczowe Endpointy

### 📥 Obliczanie Promocji (Przed płatnością)
Endpoint: `/v2/pos/online/promo/calculate2`  
Metoda: `POST`  
Szyfrowanie: **TAK** (AES-256-CBC)

**Kiedy wołać?**
*   Po dodaniu produktu do koszyka? (Może być zbyt obciążające)
*   Po naciśnięciu przycisku "Podsumuj" / "Płatność"? (**Zalecane**)

**Ważne pola w zapytaniu:**
*   `radId` / `terminalUniqueNumber`: Twój MPUID (np. `...0010`).
*   `receiptDetails`: Tablica produktów. Kluczowe są:
    *   `prodBarcode`: EAN produktu.
    *   `quantity`: Ilość (np. "3.000").
    *   `price`: Cena regularna brutto z Twojej bazy.
    *   `value`: `price * quantity`.
*   `cardNumber`: Numer karty lojalnościowej (jeśli klient podał).

### 📤 Finalizacja (Po płatności)
Endpoint: `/v2/pos/online/receipts/send_receipt`  
Metoda: `POST`  
Szyfrowanie: **TAK**

**Ważne:** To jest fiskalne potwierdzenie sprzedaży. Musi zawierać `printerId` i `printoutNumber` z drukarki fiskalnej.

---

## 3. Scenariusz Testowy (Case Study: Kisiel)

Przeprowadziliśmy test na żywym produkcie.

**Produkt:** Kisiel Słodka Chwila (EAN: `5900437037219`)  
**Ilość:** 3 sztuki  
**Cena w POS:** 2.00 zł/szt (Suma: 6.00 zł)

**Wynik (Odpowiedź z RadServ):**
```json
{
  "receiptDetails": [
    {
      "prodBarcode": "5900437037219",
      "quantity": "3.000",
      "price": "2.00",           // Stara cena jedn.
      "value": "4.77",           // NOWA WARTOŚĆ POZYCJI!
      "discount": "1.23",        // Kwota rabatu
      "discountText": " --- KISIEL SŁOD" // Opis rabatu
    }
  ]
}
```

**Wnioski:**
1.  EuroPlatforma zwróciła nową wartość `value: 4.77` dla całej pozycji.
2.  Obliczyła rabat `discount: 1.23`.
3.  **Zadanie Nexusa:** Wyświetlić klientowi: "Rabat: -1.23 zł", "Do zapłaty: 4.77 zł".

---

## 4. Jak zaimplementować w Nexus POS?

### Krok A: Logika w `main.js` / Service
Musisz stworzyć funkcję `calculateBasket(items, cardNo)`, która:
1.  Mapuje koszyk Nexusa na format `receiptDetails` EuroPlatformy.
2.  Pobiera token i klucz z bazy danych (zapisane przy rejestracji).
3.  Szyfruje payload i wysyła do `https://127.0.0.1:10443/v2/pos/online/promo/calculate2`.
4.  Odszyfrowuje odpowiedź.
5.  Zwraca do UI listę rabatów.

### Krok B: Aktualizacja UI
Gdy `calculateBasket` zwróci dane:
1.  Dla każdej pozycji w koszyku sprawdź, czy w odpowiedzi jest odpowiadający jej element (po `position` lub `prodBarcode`).
2.  Jeśli `discount > 0`:
    *   Przekreśl starą cenę.
    *   Pokaż nową cenę.
    *   Wyświetl `discountText` pod produktem.

### Krok C: Płatność
1.  Suma do zapłaty musi wynikać z nowych wartości (`value`) zwróconych przez EuroPlatformę.
2.  Po wydruku fiskalnym, wyślij te same dane (plus numery fiskalne) do `send_receipt`.

---

## 5. Tokeny i Bezpieczeństwo

*   **Token (JWT):** Otrzymujesz go RAZ przy rejestracji (skrypt `1_register.js`). Musisz go trzymać "wiecznie" (w bazie).
*   **Klucz (Crypto Key):** Otrzymujesz go razem z tokenem. Służy do szyfrowania każdego zapytania.
*   **Rotacja:** Tokeny są ważne bardzo długo (10 lat), ale jeśli dostaniesz błąd `491 Token has invalid signature` lub `496`, może być potrzebna ponowna rejestracja/odświeżenie.

---

## 6. Przydatne Narzędzia (Skrypty)

W folderze `EUROPLATFORMA/Gotowe skrypty/`:
*   `fetch_promotions_list.js` - Pokazuje aktualne promocje (EANy).
*   `6_test_kisiel_promo.js` - Symuluje koszyk i sprawdza rabaty.
*   `encryption.js` - Gotowa implementacja AES-256-CBC.
