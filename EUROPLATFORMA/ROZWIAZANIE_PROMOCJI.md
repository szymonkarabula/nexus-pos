# 🚀 ROZWIĄZANIE: Prawidłowa Obsługa Promocji (EuroPlatform)

## 🎯 Problem
Pomimo poprawnego naliczania rabatów w `calculate2`, finalne transakcje w EuroPlatformie nie były oznaczane jako promocyjne (brak "zielonego ptaszka"). Użycie standardowego endpointu `send_receipt` okazało się niewystarczające dla transakcji z aktywnymi promocjami.

## 🕵️‍♂️ Analiza Logów PC POS
Analiza dostarczonych logów (`PELNA_KOMUNIKACJA_LOGI.txt`) ujawniła kluczową różnicę w procesie finalizacji transakcji promocyjnej w porównaniu do zwykłej:

1.  **Zwykła transakcja:** `calculate` (opcjonalnie) -> `send_receipt`
2.  **Transakcja promocyjna:** `calculate2` -> **`confirm`**

### Kluczowe Odkrycia:
1.  **Endpoint:** Dla promocji należy używać `POST /v2/pos/online/promo/confirm` zamiast `send_receipt`.
2.  **OnlineRequestId:** Odpowiedź z `calculate2` zawiera unikalny identyfikator `onlineRequestId`. Ten sam ID **musi** zostać odesłany w żądaniu `confirm`, aby powiązać sprzedaż z wyliczoną promocją.
3.  **Struktura Danych:**
    *   W `confirm` wysyłamy `receiptDetails` z wartościami **już po rabacie** (takie jak zwrócił serwer w `calculate2`).
    *   Pola `discount` muszą być wypełnione.
    *   Pole `value` dla pozycji musi odpowiadać cenie po rabacie.
4.  **Format Pola `currency`:**
    *   Wymagane jest precyzyjne odwzorowanie formatu ciągu znaków walutowych z logów PC POS.
    *   Format: `PLN\t\t2\tkasjer\tPLN 0 [WARTOSC]\t` (zwróć uwagę na podwójny tabulator na początku i specyficzne odstępy).

## 🛠️ Prawidłowy Flow (Schemat)

### Krok 1: Calculate2 (Zapytanie o promocje)
Wysyłamy koszyk z cenami regularnymi.
**Odpowiedź:**
```json
{
  "onlineRequestId": 12345,
  "receiptDetails": [
    { "prodName": "Produkt A", "price": "10.00", "value": "8.00", "discount": "2.00" }
  ]
}
```

### Krok 2: Confirm (Potwierdzenie sprzedaży)
Wysyłamy żądanie do `/v2/pos/online/promo/confirm`.
**Payload:**
```json
{
  "onlineRequestId": 12345,
  "receipt": [{ 
      "value": "8.00", 
      "fiscalization": "true",
      "currency": "PLN\t\t2\tkasjer\tPLN 0 8.00\t",
      ... 
  }],
  "receiptDetails": [
    { "prodName": "Produkt A", "price": "10.00", "value": "8.00", "discount": "2.00" }
  ]
}
```

**Oczekiwana Odpowiedź:**
```json
{"isAccepted": true}
```

## ✅ Weryfikacja
Test porównawczy (A/B) na produkcie Ketchup Pudliszki potwierdził, że metoda `confirm` zwraca status `200` i ciało `{"isAccepted": true}`, co jest zgodne z zachowaniem certyfikowanego oprogramowania PC POS. Dodatkowo test C zweryfikował poprawność formatowania pola `currency`.
