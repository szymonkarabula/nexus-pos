# 🔓 EuroPlatform Direct Protocol - Hacker Report

**Status:** ✅ SUKCES  
**Data:** 2026-01-23  
**Autor:** Nexus AI  
**Cel:** Bezpośrednia wysyłka paragonów do chmury (z pominięciem RadServ)

---

## 🎯 Główne Odkrycie (The Breakthrough)

Oficjalne oprogramowanie pośredniczące (RadServ) ukrywa prawdziwą strukturę API chmurowego. Analizując ruch i pobierając definicję OpenAPI bezpośrednio z serwera produkcyjnego, odkryłem, że **ścieżki w chmurze różnią się od tych w RadServ**.

| Funkcja | Ścieżka w RadServ (Lokalna) | 🚀 Prawdziwa ścieżka w Chmurze |
|---------|-----------------------------|--------------------------------|
| **Rejestracja** | `/v2/auth/registration` | `/v2/auth/registration` |
| **Wysyłka Paragonu** | `/v2/pos/online/receipts/send_receipt` | **`/receipts/send_receipt`** |

**Przyczyna wcześniejszych błędów:** Wysyłanie żądań na adres `/v2/pos/online/...` bezpośrednio do chmury zwracało błąd `404 Not Found`, ponieważ ten prefiks jest używany tylko wewnętrznie przez RadServ.

---

## ⚙️ Specyfikacja Techniczna

### 1. Konfiguracja Połączenia
*   **Host Produkcyjny:** `edge-api.europlatform.pl`
*   **Port:** `443` (HTTPS)
*   **Content-Type:** `application/json` (dla rejestracji), `application/text` (dla paragonów)

### 2. Generowanie MPUID
Identyfikator terminala (MPUID) musi być unikalny i składać się z 24 znaków.
Format: `VVVVVVPPPPPPPLLLLLLNNNN`

*   `VVVVVV` (Vendor): `676773` (CCI/Nexus)
*   `PPPPPPPP` (Padding): `00000000`
*   `LLLLLL` (Location ID): np. `036499` (6 znaków, dopełnione zerami)
*   `NNNN` (POS Number): np. `0100` (4 znaki)

**Przykład dla Twojej lokacji:** `676773000000000364990787`

### 3. Kryptografia (AES-256-CBC)
Komunikacja wymaga szyfrowania payloadu paragonu.
*   **Algorytm:** AES-256-CBC
*   **Klucz:** 32 bajty (otrzymywane w hex podczas rejestracji)
*   **IV (Initialization Vector):** 16 bajtów **ZEROWYCH** (`0x00...00`) - to jest kluczowe, standardowe biblioteki często losują IV.
*   **Padding:** PKCS7 (standardowy)

---

## 🚀 Procedura "Hacker Mode" (Krok po Kroku)

### Krok 1: Rejestracja (Jednorazowa)
Wysyłamy czysty JSON (bez szyfrowania) aby zdobyć Token i Klucz.

**Endpoint:** `POST /v2/auth/registration`
**Body:**
```json
{
  "mp_vendor_code": "CCI",
  "mpuid": "676773000000000364990787",
  "location_id": 36499,
  "source": "rad3",
  "pin": "399975"
}
```

**Odpowiedź (Sukces 200/201):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "crypto_key": "92FCA685D39602815F79DE57EE716E7A168F3D8AFAD8DE1B72075F89EE2C99BF"
}
```

### Krok 2: Konstrukcja Paragonu
Struktura JSON musi być zgodna z formatem PC POS.

```json
{
  "terminalUniqueNumber": "MPUID_TUTAJ",
  "radId": "MPUID_TUTAJ",
  "receiptDetails": [
    {
      "prodName": "TOWAR{=}szt{=}0{=}23.00",
      "quantity": "1.0000",
      "price": "1.23",
      "value": "1.23",
      "vat": "A",
      "group": "1",
      "timestampDate": "2026.01.23",
      "timestampTime": "14:30:00",
      "receiptNumber": "12345",
      "position": "1"
      // ... reszta pól
    }
  ],
  "receipt": [
    {
      "fiscalization": "true",
      "value": "1.23",
      "receiptNumber": "12345",
      "printerId": "HACKER-PRINTER"
      // ... reszta pól nagłówka
    }
  ]
}
```

### Krok 3: Szyfrowanie i Wysyłka
1.  Zaszyfruj JSON z Kroku 2 używając `crypto_key` z Kroku 1.
2.  Wyślij zaszyfrowany ciąg (Base64) jako body.

**Endpoint:** `POST /receipts/send_receipt`  <-- UWAGA: Bez `/v2/pos/online`!
**Headers:**
*   `Authorization`: `Bearer TWOJ_TOKEN`
*   `Content-Type`: `application/text`

**Oczekiwana odpowiedź:**
```json
{
  "requestAccepted": true
}
```

---

## 💻 Gotowe Narzędzia

Na pulpicie w folderze `nexus_pos` przygotowałem gotowe skrypty implementujące ten protokół:

1.  **`send_receipt_hack.js`** - Kompletny kod w Node.js (Rejestracja + Szyfrowanie + Wysyłka).
2.  **`run_receipt_hack.bat`** - Plik uruchomieniowy.

Możesz skopiować funkcje `encrypt` i `decrypt` z pliku `.js` bezpośrednio do swojej aplikacji produkcyjnej, aby uniezależnić się od RadServ.
