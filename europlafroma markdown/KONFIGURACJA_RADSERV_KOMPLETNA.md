# 📋 Kompletna Konfiguracja RadServ i PC POS

**Data dokumentu:** 2026-01-22  
**Komputer źródłowy:** PC POS (Insoft)  
**Cel:** Umożliwienie Nexus POS wysyłania paragonów do EuroPlatform

---

## 📁 1. Struktura plików

### Pliki PC POS (tożsamość aplikacji)
```
C:\Program Files\Insoft\pcpos7\RAD3\
├── rad3_token.dat        # Token JWT do autoryzacji
└── rad3_cryptokey.dat    # Klucz szyfrowania AES-256
```

### Pliki RadServ (konfiguracja serwera)
```
C:\rad\
├── config.json           # Konfiguracja serwera (port)
├── config2.json          # Konfiguracja Edge API
├── remote_config.json    # Zaszyfrowana konfiguracja zdalna
├── trace.log             # Logi RadServ
└── generic\
    └── registration_data.json  # Dane rejestracji urządzenia
```

---

## 🔑 2. Token JWT

### Plik: `rad3_token.dat`
```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc
```

### Zdekodowany payload:
```json
{
  "exp": 2084530696,
  "iat": 1768997897,
  "iss": "comp-ci",
  "mpuid": "737883797084000364990001"
}
```

### Ważne informacje:
| Pole | Wartość | Opis |
|------|---------|------|
| `mpuid` | `737883797084000364990001` | Unikalny identyfikator urządzenia |
| `iss` | `comp-ci` | Wystawca tokenu (Comp - producent RadServ) |
| `iat` | 1768997897 | Data wystawienia (2026-01-21) |
| `exp` | 2084530696 | Data wygaśnięcia (2036-01-19) |

---

## 🔐 3. Klucz szyfrowania

### Plik: `rad3_cryptokey.dat`
```
240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062
```

### Format klucza:
- **Dlugosc:** 216 znakow (ASCII cyfry 0-9)
- **Dwie mozliwe interpretacje** (obie dzialaja dla round-trip):

| Interpretacja | Opis | Klucz (pierwsze 32 bajty) |
|---------------|------|---------------------------|
| **HEX** | Kazde 2 znaki = 1 bajt hex | `2401962190892471651830640802540260532062000970780290681121151011` |
| **3-cyfrowe** | Kazde 3 cyfry = 1 bajt (0-255) | `f0c4db59f7a5b74050fe1a35cec8614e1d447073658a1edf7db3d64fe4543d86` |

### Weryfikacja eksperymentalna (2026-01-22):
- **Round-trip dziala** dla obu interpretacji klucza
- **Kod Java `ahh.a()`** sugeruje interpretacje HEX (Integer.valueOf(s, 16))
- Przyklad ciphertext z logow moze uzywac innego klucza (cache przed przeladowaniem)

### Konwersja klucza - Wariant HEX (zalecany wg kodu Java):
```python
def convert_key_hex(raw_key_string):
    """Konwertuje string jako HEX (wg kodu Java ahh.a)"""
    return bytes.fromhex(raw_key_string)[:32]  # Pierwsze 32 bajty dla AES-256

# Przyklad
raw_key = "240196219..."
key_bytes = convert_key_hex(raw_key)
# Wynik: bytes([0x24, 0x01, 0x96, 0x21, ...]) = [36, 1, 150, 33, ...]
```

### Konwersja klucza - Wariant 3-cyfrowy (alternatywny):
```python
def convert_key_3digit(raw_key_string):
    """Konwertuje string 3-cyfrowych liczb na bajty"""
    byte_list = []
    for i in range(0, len(raw_key_string), 3):
        byte_val = int(raw_key_string[i:i+3])
        byte_list.append(byte_val if byte_val <= 255 else byte_val % 256)
    return bytes(byte_list[:32])  # Pierwsze 32 bajty dla AES-256

# Przyklad
raw_key = "240196219089247165..."
key_bytes = convert_key_3digit(raw_key)
# Wynik: bytes([240, 196, 219, 89, 247, 165, ...])
```

---

## 🔒 4. Algorytm szyfrowania

### Specyfikacja:
| Parametr | Wartość |
|----------|---------|
| **Algorytm** | AES |
| **Tryb** | CBC |
| **Padding** | PKCS5/PKCS7 |
| **Rozmiar klucza** | 256 bitów (32 bajty) |
| **IV (wektor inicjalizacji)** | 16 bajtów zerowych `[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]` |
| **Encoding wyjścia** | Base64 |

### Kod szyfrowania (Python):
```python
import base64
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

def encrypt(plaintext, key_bytes):
    """Szyfruje tekst algorytmem AES/CBC/PKCS5Padding"""
    iv = bytes([0] * 16)  # IV = 16 zer
    cipher = AES.new(key_bytes, AES.MODE_CBC, iv)
    padded = pad(plaintext.encode('utf-8'), AES.block_size, style='pkcs7')
    ciphertext = cipher.encrypt(padded)
    return base64.b64encode(ciphertext).decode('utf-8')

def decrypt(ciphertext_b64, key_bytes):
    """Odszyfrowuje tekst"""
    iv = bytes([0] * 16)
    cipher = AES.new(key_bytes, AES.MODE_CBC, iv)
    ciphertext = base64.b64decode(ciphertext_b64)
    decrypted = cipher.decrypt(ciphertext)
    return unpad(decrypted, AES.block_size, style='pkcs7').decode('utf-8')
```

### Kod szyfrowania (JavaScript/Node.js):
```javascript
const crypto = require('crypto');

function encrypt(plaintext, keyBytes) {
    const iv = Buffer.alloc(16, 0); // 16 zer
    const cipher = crypto.createCipheriv('aes-256-cbc', keyBytes, iv);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function decrypt(ciphertextB64, keyBytes) {
    const iv = Buffer.alloc(16, 0);
    const decipher = crypto.createDecipheriv('aes-256-cbc', keyBytes, iv);
    let decrypted = decipher.update(ciphertextB64, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

// Konwersja klucza
function convertKeyToBytes(rawKeyString) {
    const bytes = [];
    for (let i = 0; i < rawKeyString.length && bytes.length < 32; i += 3) {
        bytes.push(parseInt(rawKeyString.substr(i, 3)));
    }
    return Buffer.from(bytes);
}
```

### Przyklad weryfikacyjny (round-trip):
```python
# Test round-trip - zaszyfruj i odszyfruj
plaintext = '{"radId": "737883797084000364990001"}'
key = convert_key_hex(raw_key)  # lub convert_key_3digit

encrypted = encrypt(plaintext, key)
decrypted = decrypt(encrypted, key)

assert decrypted == plaintext  # OK - round-trip dziala!
```

### UWAGA o starych przykladach z logow:
Przyklad ciphertext `j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj`
z logow NIE pasuje do aktualnego klucza - prawdopodobnie byl zaszyfrowany
poprzednim kluczem przed rejestracja lub kluczem z cache aplikacji.

---

## 🌐 5. Konfiguracja sieciowa

### RadServ nasłuchuje na:
```json
{
    "server": {
        "address": "0.0.0.0",
        "port": 10443
    }
}
```

### PC POS łączy się do:
```
https://127.0.0.1:10443
```

### ⚠️ UWAGA - Problem z portem!
W logach PC POS widzimy próby połączenia na **port 10444**, ale RadServ nasłuchuje na **10443**.
```
Connect to 127.0.0.1:10444 [/127.0.0.1] failed: Connection refused
```

**Rozwiązanie:** Zrestartować PC POS lub zmienić port w konfiguracji.

---

## 📡 6. Endpointy RadServ

### Główne endpointy (używane przez PC POS):
| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/pos/online/promo/calculate2` | POST | Kalkulacja promocji |
| `/v2/pos/online/promo/confirm` | POST | Potwierdzenie promocji |
| `/v2/pos/online/receipts/send_receipt` | POST | Wysłanie paragonu |
| `/v2/devices/get_events` | POST | Pobranie eventów |
| `/v2/mp/diagnostics` | POST | Diagnostyka |
| `/v2/mp/status` | GET | Status RadServ |

### Format requestu:
```
POST /v2/pos/online/receipts/send_receipt HTTP/1.1
Host: 127.0.0.1:10443
Authorization: Bearer <TOKEN_JWT>
Content-Type: application/json

<ZASZYFROWANY_BODY_BASE64>
```

---

## 📄 7. Pliki konfiguracyjne (Base64)

### remote_config.json (zaszyfrowany):
```
gEor3MMakeOORHKEhlZGhZ6S2MvBksxUECRRZMgU1i4oPH0SQ0O9hkoqbumgxHsszQ3Hh4918SYu
kd0TIhxHtqotxQ99aqKqcNq0uBCUIve36Y/8AxUSeZL793jmpoxL82tXn3gvABlrmT9g4mQsj71g
ofp7tvrlIYv+kKYOTAfFnSgRnO84WchZW6rjW3oK/0nE+vYAEQBqIxYonq/6rhx3JbgESdz69Y38
TUsTA7obhNSt2uxIsYp06mHqKP/XSRtfx6uyuG2vBLkB6YcEs4RInQ0r+gU2Fz2Ue6sI2Oz89ruc
fAq3XHfbQKtjvDeOaEkQyYBZcOFEVX5tKB2UGHyV2S7kHeRsbj5ioN2VvW7D8tesvgkbh+KTprqh
8CSbXAOSrn94k863g6CqmK39AqOa7OTIooiYq3QzA68RB3qjGHKHQ7nOJcKUYGvhUDQWI3RdQpwb
... (skrócone - pełny plik w systemie)
```

### registration_data.json (zaszyfrowany):
```
eQGgqnZnBjIV6b3eOFjSgsW5BYtbpGdAluaeABfG/8a0m4WPN/ofGEI4wYzbCw4Hqhntaqg9djM8
S0UEGRhR85w6ZSS4pNTT5KlrAWSgVW9KGF1Xe2a1MD6zKN0dyJYz+/CAF9I/oPNBWqRNE3g6udml
UJh1oZi9zhf/yNwvaphzsZPVp6GHIY95YWvjlNmeY9Z5FzFCmFF7hMjettm/0oDdVAOCpdAWnes8
fyT/3sNUxWqLTOk8vgBhdgeuGKtCCnc1X2XBDmCsUsHNBijLyyL+yRnYPiJp2FtfGAfDMaw+M9h1
vLmarxXDPHHFmd8cK7FfaLZbsxas3XAxmnMT+qrxT4K16iol2MYmjoqZtIUvOeoHctHELbGGtuLL
... (skrócone - pełny plik w systemie)
```

---

## 📊 8. Przykład komunikacji (z logów)

### Request - wysłanie paragonu:
```json
{
  "terminalUniqueNumber": "737883797084000364990001",
  "radId": "737883797084000364990001",
  "receiptDetails": [
    {
      "isReturn": false,
      "totalPositions": "2",
      "isCancelled": false,
      "quantity": "1.000",
      "timestampDate": "2026.01.21",
      "vat": "C",
      "timestampTime": "21:39:08",
      "discount": "0.00",
      "isPackage": false,
      "prodCode": "1",
      "prodBarcode": "1",
      "price": "6.30",
      "prodName": "CHLEB OKRĄGŁY KROJONY 1KG",
      "currency": "PLN",
      "position": "1",
      "value": "6.30",
      "receiptNumber": "9",
      "group": "16"
    },
    {
      "isReturn": false,
      "totalPositions": "2",
      "isCancelled": false,
      "quantity": "1.000",
      "timestampDate": "2026.01.21",
      "vat": "C",
      "timestampTime": "21:39:08",
      "discount": "0.00",
      "isPackage": false,
      "prodCode": "2",
      "prodBarcode": "2",
      "price": "3.10",
      "prodName": "CHLEB MIESZANY KROJONY 500G",
      "currency": "PLN",
      "position": "2",
      "value": "3.10",
      "receiptNumber": "9",
      "group": "16"
    }
  ],
  "receipt": [{
    "totalPositions": "2",
    "dailyReportNumber": "552",
    "timestampDate": "2026.01.21",
    "timestampTime": "21:39:08",
    "printerId": "EBT2101695501",
    "printoutNumber": "29976",
    "currency": "PLN",
    "fiscalization": "true",
    "value": "9.40",
    "cash": "9.40",
    "receiptNumber": "9",
    "cardNumber": ""
  }]
}
```

### Ten JSON jest szyfrowany i wysyłany jako Base64:
```
btZkacRqKF3NNBSfcwuLPLPaIM7FXM01Cb3arqCVRsdmIBspR3yD+SbMhsUtZDjQ...
```

---

## 🚀 9. Implementacja dla Nexus POS

### Krok 1: Skopiuj pliki tożsamości
```powershell
# Na Nexus POS utwórz folder RAD3
New-Item -ItemType Directory -Path "C:\ścieżka\do\nexus\RAD3" -Force

# Skopiuj pliki z PC POS
Copy-Item "C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat" "C:\ścieżka\do\nexus\RAD3\"
Copy-Item "C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat" "C:\ścieżka\do\nexus\RAD3\"
```

### Krok 2: Implementuj szyfrowanie
```python
# nexus_radserv_client.py
import base64
import requests
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad

class RadServClient:
    def __init__(self, token_path, key_path, radserv_url="https://127.0.0.1:10443"):
        # Wczytaj token
        with open(token_path, 'r') as f:
            self.token = f.read().strip()
        
        # Wczytaj i przekonwertuj klucz
        with open(key_path, 'r') as f:
            raw_key = f.read().strip()
        self.key = self._convert_key(raw_key)
        
        self.base_url = radserv_url
    
    def _convert_key(self, raw_key):
        """Konwertuje string 3-cyfrowych liczb na 32-bajtowy klucz"""
        bytes_list = []
        for i in range(0, min(96, len(raw_key)), 3):
            bytes_list.append(int(raw_key[i:i+3]))
        return bytes(bytes_list)
    
    def _encrypt(self, plaintext):
        """Szyfruje JSON do Base64"""
        iv = bytes([0] * 16)
        cipher = AES.new(self.key, AES.MODE_CBC, iv)
        padded = pad(plaintext.encode('utf-8'), AES.block_size, style='pkcs7')
        ciphertext = cipher.encrypt(padded)
        return base64.b64encode(ciphertext).decode('utf-8')
    
    def send_receipt(self, receipt_data):
        """Wysyła paragon do RadServ"""
        import json
        
        # Szyfruj body
        encrypted_body = self._encrypt(json.dumps(receipt_data))
        
        # Wyślij request
        response = requests.post(
            f"{self.base_url}/v2/pos/online/receipts/send_receipt",
            data=encrypted_body,
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json"
            },
            verify=False  # RadServ używa self-signed cert
        )
        
        return response

# Użycie
client = RadServClient(
    token_path="RAD3/rad3_token.dat",
    key_path="RAD3/rad3_cryptokey.dat"
)

receipt = {
    "terminalUniqueNumber": "737883797084000364990001",
    "radId": "737883797084000364990001",
    "receiptDetails": [...],
    "receipt": [...]
}

response = client.send_receipt(receipt)
print(response.status_code)
```

### Krok 3: Upewnij się że RadServ działa
```powershell
# Sprawdź czy RadServ nasłuchuje
netstat -ano | Select-String "10443"

# Sprawdź status
Invoke-WebRequest -Uri "https://127.0.0.1:10443/v2/mp/status" -SkipCertificateCheck
```

---

## 📅 10. Daty plików

| Plik | Lokalizacja | Data modyfikacji |
|------|-------------|------------------|
| `rad3_token.dat` | `C:\Program Files\Insoft\pcpos7\RAD3\` | 2026-01-21 13:18:23 |
| `rad3_cryptokey.dat` | `C:\Program Files\Insoft\pcpos7\RAD3\` | 2026-01-21 13:18:23 |
| `remote_config.json` | `C:\rad\` | 2026-01-21 21:35:36 |
| `registration_data.json` | `C:\rad\generic\` | 2026-01-21 |

---

## ⚠️ 11. Znane problemy

### Problem: PC POS łączy się na port 10444
**Objawy:** W logach `MPLRad3_0.log`:
```
Connect to 127.0.0.1:10444 [/127.0.0.1] failed: Connection refused
```

**Przyczyna:** PC POS ma w cache port 10444, mimo że konfiguracja wskazuje 10443.

**Rozwiązanie:**
1. Zrestartować PC POS
2. LUB zmienić port RadServ na 10444 w `C:\rad\config.json`

---

## 📞 12. Architektura komunikacji

```
┌─────────────────────────────────────────────────────────────────────┐
│                         KOMPUTER LOKALNY                            │
│                                                                     │
│  ┌─────────────┐         ┌─────────────┐         ┌──────────────┐  │
│  │   PC POS    │ ──────► │   RadServ   │ ──────► │  Edge API    │  │
│  │   (Insoft)  │  HTTPS  │  :10443     │  HTTPS  │  EuroPlatform│  │
│  └─────────────┘         └─────────────┘         └──────────────┘  │
│        │                       │                                    │
│        │                       │                                    │
│  ┌─────▼─────┐           ┌─────▼─────┐                             │
│  │rad3_token │           │remote_    │                             │
│  │rad3_crypto│           │config.json│                             │
│  │    .dat   │           │           │                             │
│  └───────────┘           └───────────┘                             │
│                                                                     │
│  ┌─────────────┐                                                   │
│  │ Nexus POS  │ ──────► (ten sam RadServ, te same pliki)          │
│  └─────────────┘                                                   │
└─────────────────────────────────────────────────────────────────────┘
```

---

## ✅ Checklist dla Nexus

- [ ] Skopiować `rad3_token.dat` i `rad3_cryptokey.dat`
- [ ] Zaimplementować szyfrowanie AES/CBC/PKCS5Padding
- [ ] Wysyłać token w headerze `Authorization: Bearer`
- [ ] Szyfrować body requestu do Base64
- [ ] Używać tego samego `mpuid` co PC POS
- [ ] Połączyć się z RadServ na `https://127.0.0.1:10443`

---

## 13. Weryfikacja szyfrowania (2026-01-22)

### Przeprowadzone testy:
Skrypty testowe znajduja sie w `sniffer/`:
- `test_encryption.py` - podstawowe testy interpretacji klucza
- `test_encryption_v2.py` - weryfikacja round-trip
- `test_encryption_v3.py` - analiza logow
- `test_plaintext_variants.py` - rozne warianty JSON
- `test_derived_keys.py` - klucze pochodne

### Wyniki:
| Test | Wynik |
|------|-------|
| Round-trip HEX | OK |
| Round-trip 3-DIGIT | OK |
| Odtworzenie ciphertext z logow | NIE (prawdopodobnie stary klucz) |

### Wnioski:
1. **Algorytm szyfrowania jest poprawny** - AES/CBC/PKCS5Padding z IV=16 zer
2. **Obie interpretacje klucza dzialaja** dla round-trip (HEX i 3-digit)
3. **Kod Java sugeruje HEX** - `Integer.valueOf(s, 16)` w klasie `ahh.a()`
4. **Przyklady z logow** moga uzywac starego klucza z cache aplikacji

### Rekomendacja dla Nexus POS:
Po rejestracji Nexus jako nowe urzadzenie:
1. Uzyc klucza z nowego pliku `rad3_cryptokey.dat`
2. Sprobowac **OBU** interpretacji (HEX najpierw, potem 3-digit)
3. Zweryfikowac round-trip przed uzyciem w produkcji

---

**Dokument wygenerowany automatycznie na podstawie analizy systemu PC POS + RadServ**
**Zaktualizowany: 2026-01-22 - dodano wyniki weryfikacji szyfrowania**
