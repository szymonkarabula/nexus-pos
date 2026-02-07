# 🕵️ SZCZEGÓŁOWA ANALIZA DANYCH (WATCHDOG REPORT)

**Data analizy:** 2026-01-23 18:02 - 18:03
**Obiekt:** Transakcja "Chleb i Bułki" (Paragon nr 21)

Poniżej znajduje się szczegółowy rozbiór przepływu danych między PC POS, RadServ a Chmurą EuroPlatform, zarejestrowany przez nasze narzędzia.

---

## 1. PC POS -> RadServ (Lokalnie)
**Protokół:** HTTP (Plaintext JSON)
**Adres:** `http://127.0.0.1:10443`

PC POS wysyła **CZYSTY JSON** (niezaszyfrowany) do lokalnego serwera RadServ. To jest moment, w którym możemy przechwycić dane lub wstrzyknąć własne.

### A. Obliczanie Promocji (Calculate)
**Endpoint:** `POST /v2/pos/online/promo/calculate2`
**Czas:** 18:02:35

**Payload (PC POS):**
```json
{
  "terminalUniqueNumber": "737883797084000364990001",
  "radId": "737883797084000364990001",
  "receiptDetails": [
    {
      "prodName": "CHLEB OKRĄGŁY KROJONY 1KG",
      "price": "6.30",
      "quantity": "1.000",
      "vat": "C",
      "group": "16"
      // ... inne pozycje
    }
  ],
  "receipt": [...]
}
```

### B. Potwierdzenie Paragonu (Confirm)
**Endpoint:** `POST /v2/pos/online/promo/confirm`
**Czas:** 18:02:45

PC POS wysyła ten sam JSON, ale z dodanym `onlineRequestId` (jeśli otrzymał go w odpowiedzi na calculate) oraz finalnymi kwotami.

---

## 2. RadServ -> EuroPlatform (Chmura)
**Protokół:** HTTPS (Szyfrowany AES-256-CBC)
**Adres:** `https://edge-api.europlatform.pl`

RadServ działa jak "czarna skrzynka". Bierze czysty JSON od PC POS, szyfruje go i wysyła do chmury.

### Co robi RadServ?
1.  **Autoryzacja:** Dodaje nagłówek `Authorization: Bearer TOKEN` (Token trzymany w pamięci RAM).
2.  **Szyfrowanie:** Szyfruje całe body JSON kluczem AES.
    *   **Klucz:** `f0c4db59f7a5b74050fe1a35cec8614e1d447073658a1edf7db3d64fe4543d86` (Odkryty przez nas!)
    *   **IV:** Same zera.
3.  **Endpoint Chmurowy:**
    *   Lokalne `/v2/pos/online/promo/confirm` jest mapowane na chmurowe **`/v2/receipts/send_receipt`**.

**Log z RadServ (Dowód):**
```
[2026-01-23 18:03:05.260] [I] [13280] [http-client] session #326: POST /v2/receipts/send_receipt HTTP/1.1
```

---

## 3. Wnioski dla Nexusa

Aby Nexus mógł wysyłać paragony tak samo jak PC POS, musi:

1.  **Ignorować RadServ:** Nie ma sensu łączyć się z lokalnym RadServ, bo wymaga to skomplikowanej konfiguracji sieciowej/certyfikatów, której nie możemy łatwo obejść.
2.  **Udawać RadServ:** Nexus powinien robić dokładnie to, co robi RadServ – czyli łączyć się bezpośrednio z chmurą.

### Przepis na sukces (zrealizowany w `nexus_pos`):
1.  **Adres:** `https://edge-api.europlatform.pl`
2.  **Endpoint:** `/v2/receipts/send_receipt` (lub `/receipts/send_receipt` dla nowszych wersji API).
3.  **Szyfrowanie:** AES-256-CBC (Zero IV).
4.  **Klucz:** Otrzymany podczas rejestracji (`/v2/auth/registration`).

Dzięki temu Nexus staje się niezależnym terminalem, widocznym w EuroPlatform, bez potrzeby instalowania PC POS.
