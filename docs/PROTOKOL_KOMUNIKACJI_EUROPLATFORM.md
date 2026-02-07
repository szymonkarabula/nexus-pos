# Protokol Komunikacji PC POS - RadServ - EuroPlatform

**Data analizy:** 2026-01-22  
**Sesja testowa:** 14:08 - 14:11  
**Wykonane operacje:** 3 paragony fiskalne  

---

## 1. Tokeny i Klucze Autoryzacji

### 1.1 Token JWT (rad3_token.dat)

**Lokalizacja:** `C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat`  
**Rozmiar:** 196 bajtow  
**Data modyfikacji:** 2026-01-21 13:18:23  

**Pelny token:**
```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc
```

**Zdekodowany payload:**
```json
{
    "exp": 2084530696,
    "iat": 1768997897,
    "iss": "comp-ci",
    "mpuid": "737883797084000364990001"
}
```

**Interpretacja pol:**

| Pole | Wartosc | Znaczenie |
|------|---------|-----------|
| `exp` | 2084530696 | Data wygasniecia: 2036-01-21 13:18:16 |
| `iat` | 1768997897 | Data wydania: 2026-01-21 13:18:17 |
| `iss` | "comp-ci" | Wystawca: Comp (producent RadServ) |
| `mpuid` | "737883797084000364990001" | Unikalny identyfikator urzadzenia |

### 1.2 Klucz szyfrowania (rad3_cryptokey.dat)

**Lokalizacja:** `C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat`  
**Rozmiar:** 216 bajtow (znakow ASCII)  
**Data modyfikacji:** 2026-01-21 13:18:23  

**Pelny klucz:**
```
240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062
```

**Interpretacja jako 3-cyfrowe liczby (72 bajty):**
```
240, 196, 219, 089, 247, 165, 183, 064, 080, 254, 026, 053,
206, 200, 097, 078, 029, 068, 112, 115, 101, 138, 030, 223,
125, 179, 214, 079, 228, 084, 061, 134, 030, 147, 224, 022,
217, 015, 019, 102, 033, 214, 087, 165, 212, 243, 042, 062,
218, 154, 071, 089, 172, 056, 120, 139, 068, 248, 181, 042,
111, 137, 148, 212, 048, 183, 070, 129, 194, 107, 143, 062
```

**Pierwsze 32 bajty (AES-256) jako hex:**
```
f0c4db59f7a5b74050fe1a35cec8614e1d447073658a1edf7db3d64fe4543d86
```

### 1.3 Struktura MPUID

```
737883797084000364990001
|              |    |
|              |    +-- 0001 = Numer stanowiska (kasy)
|              +------- 6499 = Location ID / Shop ID
+---------------------- 7378837970840003 = ID drukarki fiskalnej
```

---

## 2. Konfiguracja RadServ

### 2.1 config.json

**Lokalizacja:** `C:\rad\config.json`

```json
{
    "server": {
        "address": "0.0.0.0",
        "port": 10443
    }
}
```

### 2.2 config2.json

**Lokalizacja:** `C:\rad\config2.json`

```json
{
    "edge_api": {
        "environment": "EP/PROD",
        "environment_selected": true,
        "environments": {
            "EP/PROD": {
                "host": "edge-api.europlatform.pl",
                "port": 443
            },
            "EP/TEST": {
                "host": "edge-api-test.europlatform.pl",
                "port": 443
            },
            "WL/PROD": {
                "host": "edge-api.hswl1.pl",
                "port": 443
            },
            "WL/TEST": {
                "host": "edge-api-t.especjal.pl",
                "port": 443
            }
        }
    },
    "server": {
        "address": "0.0.0.0",
        "port": 10443
    },
    "ui": {
        "show-window": false
    }
}
```

### 2.3 Pliki zaszyfrowane

| Plik | Lokalizacja | Rozmiar | Data modyfikacji |
|------|-------------|---------|------------------|
| remote_config.json | C:\rad\ | 6192 B | 2026-01-21 21:35:36 |
| registration_data.json | C:\rad\generic\ | 1344 B | 2026-01-21 13:18:23 |

---

## 3. Algorytm Szyfrowania

### 3.1 Specyfikacja

| Parametr | Wartosc |
|----------|---------|
| Algorytm | AES |
| Tryb | CBC (Cipher Block Chaining) |
| Padding | PKCS5/PKCS7 |
| Rozmiar klucza | 256 bitow (32 bajty) |
| IV (wektor inicjalizacji) | 16 bajtow zerowych |
| Encoding wyjscia | Base64 |

### 3.2 Kod Python

```python
import base64
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

def load_key_3digit(filepath):
    """Laduje klucz jako 3-cyfrowe liczby"""
    with open(filepath, 'r') as f:
        raw = f.read().strip()
    result = []
    for i in range(0, len(raw), 3):
        if len(raw[i:i+3]) == 3:
            result.append(int(raw[i:i+3]) % 256)
    return bytes(result[:32])

def encrypt(plaintext, key):
    """Szyfruje AES/CBC/PKCS5Padding"""
    iv = bytes(16)  # 16 bajtow zer
    cipher = AES.new(key, AES.MODE_CBC, iv)
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    encrypted = cipher.encrypt(padded)
    return base64.b64encode(encrypted).decode('ascii')

def decrypt(ciphertext_b64, key):
    """Odszyfrowuje"""
    iv = bytes(16)
    cipher = AES.new(key, AES.MODE_CBC, iv)
    encrypted = base64.b64decode(ciphertext_b64)
    decrypted = cipher.decrypt(encrypted)
    return unpad(decrypted, AES.block_size).decode('utf-8')
```

---

## 4. Sekwencja Komunikacji

### 4.1 Diagram przepływu

```
KASJER                  PC POS                RadServ              EuroPlatform
   |                      |                      |                      |
   | Skanuje produkty     |                      |                      |
   |--------------------->|                      |                      |
   |                      |                      |                      |
   |                      | POST /v2/devices/get_events               |
   |                      |--------------------->|                      |
   |                      |                      | POST /v2/devices/get_events
   |                      |                      |--------------------->|
   |                      |                      |<---------------------|
   |                      |<---------------------|  {"events": []}      |
   |                      |                      |                      |
   | Konczy transakcje    |                      |                      |
   |--------------------->|                      |                      |
   |                      | POST /v2/pos/online/promo/calculate2       |
   |                      |--------------------->|                      |
   |                      |                      | POST /v2/pos/online/promo/calculate
   |                      |                      |--------------------->|
   |                      |                      |<---------------------|
   |                      |<---------------------|  onlineRequestId     |
   |                      |                      |                      |
   |                      | DRUKUJE PARAGON      |                      |
   |                      | NA DRUKARCE          |                      |
   |                      | FISKALNEJ            |                      |
   |                      |                      |                      |
   |                      | POST /v2/pos/online/receipts/send_receipt  |
   |                      |--------------------->|                      |
   |                      |                      | (kolejkuje)          |
   |                      |<---------------------|  {"isAccepted":true} |
   |                      |                      |                      |
   |                      |                      | (w tle, co ~2s)      |
   |                      |                      | POST /v2/receipts/send_receipt
   |                      |                      |--------------------->|
   |                      |                      |<---------------------|
   |                      |                      |                      |
```

### 4.2 Endpointy API

| Endpoint | Metoda | Kiedy uzywany | Opis |
|----------|--------|---------------|------|
| `/v2/devices/get_events` | POST | Co 60s + po operacjach | Pobieranie eventow z serwera |
| `/v2/mp/diagnostics` | POST | Po starcie, co godzine | Wysylanie diagnostyki |
| `/v2/pos/online/promo/calculate2` | POST | PRZED fiskalizacja | Kalkulacja promocji dla koszyka |
| `/v2/pos/online/receipts/send_receipt` | POST | PO fiskalizacji | Wyslanie paragonu |
| `/v2/mp/status` | POST | Na zadanie | Status RadServ |
| `/v2/auth/registration` | POST | Przy rejestracji | Rejestracja urzadzenia |

---

## 5. Przyklady Komunikacji z Sesji Testowej

### 5.1 get_events

**Request (plaintext):**
```json
{"radId": "737883797084000364990001"}
```

**Request (zaszyfrowany, Base64):**
```
j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj
```

**Response:**
```json
{"events": []}
```

**Log PC POS (MPLRad3_0.log):**
```
2026-01-22 14:09:02.219 002C --- FINEST  -> POST /v2/devices/get_events
2026-01-22 14:09:02.225 002C --- FINEST  {"radId": "737883797084000364990001"}
2026-01-22 14:09:02.231 002C --- FINEST  j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj
2026-01-22 14:09:02.626 002C --- FINEST  <- [200]
2026-01-22 14:09:02.627 002C --- FINEST  {"events": []}
```

### 5.2 diagnostics

**Request (plaintext):**
```json
{
  "mp_ver": "7.9.66.158",
  "companies": [{
    "nip": "",
    "locations": [{
      "devices": [{
        "mcuid": "737883797084000364990001",
        "pos_ver": "7.9.66.158",
        "last_receipt_no": "29977"
      }],
      "id": "36499"
    }]
  }],
  "mp_firmware_ver": "7.9.66",
  "mpuid": "737883797084000364990001",
  "mp_firmware_sub_ver": "158",
  "time": "1769087343",
  "mp_vendor_code": "INSFT"
}
```

**Response:**
```json
{"requestAccepted": true}
```

### 5.3 calculate2 - Paragon #14 (1 pozycja)

**Request (plaintext):**
```json
{
  "terminalUniqueNumber": "737883797084000364990001",
  "radId": "737883797084000364990001",
  "receiptDetails": [{
    "isReturn": false,
    "totalPositions": "1",
    "isCancelled": false,
    "quantity": "1.000",
    "timestampDate": "2026.01.22",
    "vat": "A",
    "timestampTime": "14:09:34",
    "discount": "0.00",
    "isPackage": false,
    "prodCode": "111",
    "prodBarcode": "111",
    "price": "1.00",
    "prodName": "TORBA NA ZAKUPY{=}szt{=}0{=}23.00",
    "currency": "PLN",
    "position": "1",
    "value": "1.00",
    "receiptNumber": "14",
    "group": "29"
  }],
  "receipt": [{
    "totalPositions": "1",
    "dailyReportNumber": "0",
    "timestampDate": "2026.01.22",
    "timestampTime": "14:09:34",
    "printerId": "",
    "printoutNumber": "0",
    "currency": "PLN\\t\\t2\\tkasjer\\t\\t",
    "value": "1.00",
    "cash": "0.00",
    "receiptNumber": "14",
    "cardNumber": ""
  }]
}
```

**Response (z onlineRequestId):**
```json
{
  "terminalUniqueNumber": "737883797084000364990001",
  "radId": "737883797084000364990001",
  "onlineRequestId": 5,
  "receiptDetails": [...],
  "receipt": [{
    "advertisements": []
  }]
}
```

### 5.4 send_receipt - Wyslanie paragonu #14 PO FISKALIZACJI

**Request (plaintext):**
```json
{
  "terminalUniqueNumber": "737883797084000364990001",
  "radId": "737883797084000364990001",
  "receiptDetails": [{
    "isReturn": false,
    "totalPositions": "1",
    "isCancelled": false,
    "quantity": "1.0000",
    "timestampDate": "2026.01.22",
    "vat": "A",
    "timestampTime": "14:09:39",
    "discount": "0.00",
    "isPackage": false,
    "prodCode": "111",
    "prodBarcode": "111",
    "price": "1.00",
    "prodName": "TORBA NA ZAKUPY{=}szt{=}0{=}23.00",
    "currency": "PLN",
    "position": "1",
    "value": "1.00",
    "receiptNumber": "14",
    "group": "29"
  }],
  "receipt": [{
    "totalPositions": "1",
    "dailyReportNumber": "552",
    "timestampDate": "2026.01.22",
    "timestampTime": "14:09:39",
    "printerId": "EBT2101695501",
    "printoutNumber": "29978",
    "currency": "PLN\\t2\\tkasjer\\tPLN 0 1.00\\t",
    "fiscalization": "true",
    "value": "1.00",
    "cash": "1.00",
    "receiptNumber": "14",
    "cardNumber": ""
  }]
}
```

**Response:**
```json
{"isAccepted": true}
```

---

## 6. Struktura Danych JSON

### 6.1 receiptDetails (pozycja paragonu)

| Pole | Typ | Przyklad | Opis |
|------|-----|----------|------|
| isReturn | boolean | false | Czy zwrot |
| totalPositions | string | "3" | Laczna liczba pozycji |
| isCancelled | boolean | false | Czy anulowane |
| quantity | string | "1.000" | Ilosc (3 miejsca po przecinku) |
| timestampDate | string | "2026.01.22" | Data (RRRR.MM.DD) |
| vat | string | "A", "B", "C" | Stawka VAT |
| timestampTime | string | "14:09:34" | Czas (GG:MM:SS) |
| discount | string | "0.00" | Rabat |
| isPackage | boolean | false | Czy opakowanie |
| prodCode | string | "111" | Kod produktu |
| prodBarcode | string | "111" | Kod kreskowy |
| price | string | "1.00" | Cena jednostkowa |
| prodName | string | "TORBA..." | Nazwa produktu |
| currency | string | "PLN" | Waluta |
| position | string | "1" | Numer pozycji |
| value | string | "1.00" | Wartosc pozycji |
| receiptNumber | string | "14" | Numer paragonu |
| group | string | "29" | Grupa towarowa |

### 6.2 receipt (naglowek paragonu)

**PRZED fiskalizacja (calculate2):**

| Pole | Wartosc przed | Wartosc po | Opis |
|------|---------------|------------|------|
| dailyReportNumber | "0" | "552" | Numer raportu dobowego |
| printerId | "" | "EBT2101695501" | Numer drukarki fiskalnej |
| printoutNumber | "0" | "29978" | Numer wydruku |
| fiscalization | brak | "true" | Flaga fiskalizacji |
| cash | "0.00" | "1.00" | Zaplacona gotowka |

### 6.3 Stawki VAT

| Kod | Stawka | Opis |
|-----|--------|------|
| A | 23% | Podstawowa |
| B | 8% | Obnizona |
| C | 5% | Obnizona (zywnosc) |
| D | 0% | Zwolniona |

### 6.4 Format prodName

```
NAZWA_PRODUKTU{=}JEDNOSTKA{=}0{=}STAWKA_VAT
```

Przykład: `TORBA NA ZAKUPY{=}szt{=}0{=}23.00`

---

## 7. Format Naglowkow HTTP

```http
POST /v2/pos/online/receipts/send_receipt HTTP/1.1
Host: 127.0.0.1:10443
Content-Type: application/text
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Cache-Control: no-cache
Pragma: no-cache
User-Agent: PcmPlatform

<zaszyfrowany_payload_base64>
```

**WAŻNE:**
- Content-Type to `application/text` (NIE `application/json`!)
- Body jest zaszyfrowane (AES/CBC) i zakodowane Base64
- Token JWT w naglowku Authorization

---

## 8. Dane Sklepu z Sesji Testowej

| Parametr | Wartosc |
|----------|---------|
| Location ID (shopid) | 36499 |
| MPUID | 737883797084000364990001 |
| MCUID | 737883797084000364990001 |
| Printer ID | EBT2101695501 |
| Daily Report Number | 552 |
| Last Receipt Number | 29978 |
| POS Version | 7.9.66.158 |
| Vendor Code | INSFT |

---

## 9. Checklist dla Nexus POS

- [ ] Szyfrowanie AES/CBC/PKCS5Padding (klucz 32 bajty, IV=16 zer)
- [ ] Content-Type: application/text
- [ ] Authorization: Bearer <token>
- [ ] Endpoint calculate2 PRZED fiskalizacja
- [ ] Endpoint send_receipt PO fiskalizacji
- [ ] Format prodName: `NAZWA{=}JEDNOSTKA{=}0{=}STAWKA`
- [ ] Pola fiskalne w send_receipt (printerId, printoutNumber, fiscalization)

---

**Dokument wygenerowany na podstawie analizy sesji testowej PC POS**  
**Data: 2026-01-22 14:08-14:11**  
**Paragony: #14, #15, #16**
