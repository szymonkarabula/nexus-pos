# 🚀 ROZWIĄZANIE: Rejestracja Stanowiska i Wysyłka Paragonu (EuroPlatform)

**Data:** 25.01.2026  
**Status:** ✅ SUKCES  
**Cel:** Pełna aktywacja stanowiska, widoczność "zielonego ptaszka" na portalu i wysłanie zafiskalizowanego paragonu.

---

## 🔑 Kluczowe Odkrycie (Dlaczego wcześniej nie działało?)

Głównym problemem było niezrozumienie roli **RadServ** jako pośrednika (proxy).

1.  **BŁĄD:** Próbowaliśmy rejestrować się bezpośrednio w Edge API i używać otrzymanego tokenu do wysyłania paragonów przez RadServ. RadServ odrzucał te żądania (błąd 498/499), ponieważ **nie miał tego tokenu w swojej wewnętrznej, zaszyfrowanej konfiguracji**.
2.  **ROZWIĄZANIE:** Rejestracja musi przejść **PRZEZ RadServ** (`127.0.0.1:10443`). Wtedy RadServ:
    *   Przekazuje żądanie do EuroPlatform.
    *   Odbiera token.
    *   **Zapisuje go automatycznie** w swoim pliku `remote_config.json`.
    *   Po restarcie używa go do autoryzacji w chmurze.

---

## 🛠️ Procedura Krok po Kroku

Oto dokładna sekwencja działań, która doprowadziła do sukcesu dla stanowiska **...0010**.

### 1. Czyszczenie Stanu (Skrypt 109)

Zanim zarejestrowaliśmy stanowisko ponownie, musieliśmy upewnić się, że jest "czyste" po stronie serwera i lokalnie.

*   **Akcja:** Wysłanie żądania `POST /v2/auth/mcuidclear` bezpośrednio do Edge API (lub przez RadServ).
*   **Cel:** Usunięcie ewentualnych "wiszących" sesji lub blokad dla danego MPUID.

### 2. Rejestracja przez Proxy (Skrypt 109)

To jest najważniejszy krok. Żądanie wysyłamy do **localhost:10443**, a nie do edge-api.

**Endpoint:** `POST https://127.0.0.1:10443/v2/auth/registration`

**Payload:**
```json
{
    "mp_vendor_code": "INSFT",
    "mpuid": "737883797084000364990010",
    "location_id": "36499",
    "source": "rad3",
    "pin": "399975"
}
```

**Wynik:** RadServ zwraca status `201 Created` i w tle zapisuje sobie nowe poświadczenia.

### 3. Potwierdzenie Rejestracji (Skrypt 113)

Sama rejestracja nie wystarczy. Trzeba ją potwierdzić, używając tokenu otrzymanego w kroku 2.

**Endpoint:** `PATCH https://127.0.0.1:10443/v2/auth/confirm`

**Ważne:**
*   Nagłówek `Authorization: Bearer <TOKEN_Z_KROKU_2>`
*   Body musi być zaszyfrowane kluczem otrzymanym w kroku 2 (AES-256-CBC).

### 4. Restart RadServ (Skrypt 110)

Po potwierdzeniu, RadServ musi przeładować pliki konfiguracyjne.

**Akcja:** Wysłanie `GET /menu/service/restart` (wymaga logowania do menu serwisowego) lub ręczny restart usługi.

### 5. Wysłanie Paragonu (Skrypt 111)

Gdy RadServ wstał z nową konfiguracją, wysłaliśmy paragon.

**Sekwencja:**
1.  **Calculate2:** `POST /v2/pos/online/promo/calculate2`
    *   Symuluje przeliczenie koszyka.
    *   Wymusza na RadServ nawiązanie połączenia z chmurą.
2.  **Send Receipt:** `POST /v2/pos/online/receipts/send_receipt`
    *   Wysyła zafiskalizowany paragon.

**Payload Paragonu (Skrócony):**
```json
{
    "radId": "737883797084000364990010",
    "receipt": [{
        "fiscalization": "true",
        "printerId": "EBT2101695501",
        "value": "1.00",
        ...
    }],
    ...
}
```

**Wynik:** Status `200 OK`. RadServ przyjął paragon i przekazał go do EuroPlatform.

---

## 📂 Użyte Skrypty (Lokalizacja: `EUROPLATFORMA/Testowe skrypty/`)

1.  `109-clear-mcuid-edge.js` - Czyszczenie i Rejestracja przez RadServ.
2.  `113-confirm-via-radserv-with-token.js` - Potwierdzenie rejestracji (z szyfrowaniem).
3.  `110-save-token-and-restart.js` - Zapisanie tokenu lokalnie (dla naszych skryptów) i restart usługi.
4.  `111-send-receipt-final.js` - Finalna wysyłka paragonu.

---

## 📊 Weryfikacja Sukcesu

1.  **Lokalnie:** Wejdź na `https://127.0.0.1:10443/menu/diagnostics`.
    *   Pole **MCUID** nie powinno być już same zera. Powinno zawierać: `737883797084000364990010`.
2.  **Zdalnie:** Na portalu EuroPlatform przy stanowisku kończącym się na `0010` powinna być **zielona ikona**.

---

## 💡 Wnioski dla Integracji w Nexus POS

Aby zintegrować to w głównej aplikacji:

1.  Aplikacja **musi** posiadać funkcję "Zarejestruj w EuroPlatform", która wykonuje strzały do `localhost:10443`.
2.  Token otrzymany podczas rejestracji należy zapisać w bazie danych Nexusa (lub pliku), aby używać go do podpisywania żądań `calculate2` i `send_receipt`.
3.  Klucz kryptograficzny również musi być zapisany bezpiecznie.
4.  Nie należy próbować komunikować się z `edge-api.europlatform.pl` bezpośrednio – wszystko musi iść przez lokalnego RadServa.
