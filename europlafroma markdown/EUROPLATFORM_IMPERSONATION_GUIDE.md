# 🕵️ PORADNIK: Jak podszyć się pod Insoft PC POS 3.5.2 w EuroPlatform

**Cel:** Sprawić, aby Nexus POS był widoczny w dashboardzie EuroPlatform jako "Insoft PC POS" w wersji "3.5.2" i poprawnie wysyłał paragony.

**Potwierdzony sukces:** Stanowisko `...0006` (zrzut ekranu z 23.01.2026).

---

## 1. Rejestracja (Klucz do sukcesu)

Nie używamy lokalnego RadServ. Rejestrujemy się bezpośrednio w chmurze.

**Endpoint:** `POST https://edge-api.europlatform.pl/v2/auth/registration`

**Wymagane nagłówki:**
- `Content-Type: application/json`

**Payload (JSON):**
```json
{
    "mp_vendor_code": "INSFT",  // <--- KLUCZOWE: Vendor Insoft
    "mpuid": "737883797084000364990006", // <--- KLUCZOWE: Prefix Insoft
    "location_id": "36499",
    "source": "rad3",
    "pin": "399975"
}
```

### Konstrukcja MPUID dla Insoft:
`737883797084000` (Prefix 15 znaków) + `36499` (Location ID 5 znaków) + `0006` (Nr POS 4 znaki) = **24 znaki**

---

## 2. Diagnostyka (To co widać w Dashboardzie)

To ten request decyduje o tym, co wyświetla się na stronie (Nazwa i Wersja).

**Endpoint:** `POST https://edge-api.europlatform.pl/v2/mp/diagnostics`

**Wymagane nagłówki:**
- `Authorization: Bearer {TOKEN}`
- `Content-Type: application/text` (Payload musi być zaszyfrowany AES-256-CBC!)

**Payload (przed szyfrowaniem):**
```json
{
    "mp_ver": "3.5.2",          // <--- To wyświetla się pod nazwą programu!
    "mp_vendor_code": "INSFT",  // <--- To wyświetla się jako "Insoft PC POS"
    "mp_firmware_ver": "3.5",   // Dopasowane do wersji
    "mp_firmware_sub_ver": "2", // Dopasowane do wersji
    "mpuid": "737883797084000364990006",
    "time": "1769197200",
    "companies": [{
        "nip": "9451570046",    // NIP Sklepu (Ważne!)
        "locations": [{
            "id": "36499",
            "devices": [{
                "mcuid": "737883797084000364990006",
                "pos_ver": "3.5.2", // <--- Wersja POS
                "last_receipt_no": "0"
            }]
        }]
    }]
}
```

---

## 3. Wysyłanie Paragonów (Symulacja Pełnego Cyklu)

W oryginalnym PC POS proces wygląda tak: `Calculate` -> `Confirm`.
RadServ przetwarza to lokalnie i wysyła do chmury gotowy paragon. My, łącząc się bezpośrednio z chmurą, wysyłamy od razu efekt końcowy (Confirm).

**Endpoint:** `POST https://edge-api.europlatform.pl/receipts/send_receipt`

**Kluczowe pola w JSON:**
1. **printerId:** `EBT2101695543` (Format Elzab/Novitus, nie "Nexus")
2. **currency:** `PLN\t\t2\tkasjer\tPLN 0 10.00\t` (Format z tabulatorami!)
3. **onlineRequestId:** ID wygenerowane w kroku Calculate (my musimy je symulować, np. inkrementując).
4. **vat:** `C` (PC POS często używa C jako podstawowej stawki)
5. **group:** `16` (Grupa towarowa)

**Przykład Payloadu (przed szyfrowaniem):**
```json
{
    "radId": "737883797084000364990006",
    "terminalUniqueNumber": "737883797084000364990006",
    "onlineRequestId": 1001, // <--- Symulacja ID z calculate
    "receipt": [{
        "printerId": "EBT2101695543",
        "currency": "PLN\t\t2\tkasjer\tPLN 0 12.30\t",
        "fiscalization": "true",
        "value": "12.30",
        "dailyReportNumber": "600",
        "printoutNumber": "201",
        "receiptNumber": "201",
        "timestampDate": "2026.01.23",
        "timestampTime": "20:45:00"
    }],
    "receiptDetails": [{
        "prodName": "CHLEB OKRĄGŁY KROJONY 1KG",
        "price": "12.30",
        "quantity": "1.000",
        "vat": "C",
        "group": "16"
    }]
}
```

---

## Podsumowanie

| Element | Wartość dla Sukcesu |
|---------|---------------------|
| **Vendor** | `INSFT` |
| **MPUID Prefix** | `737883797084000...` |
| **Wersja (mp_ver)** | `3.5.2` |
| **Szyfrowanie** | AES-256-CBC (Zero IV) |
| **Komunikacja** | Bezpośrednia (Edge API), z pominięciem RadServ |
