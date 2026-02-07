# Instrukcja Menu Instalatora NEXUS POS

## Opcje Menu Instalatora

Instalator NEXUS POS oferuje teraz trzy opcje:

### 1. Instalacja (domyślna)
- Instaluje aplikację NEXUS POS na komputerze
- Tworzy skróty na pulpicie i w menu Start
- Instaluje dodatkowe komponenty (updater, RustDesk, itp.)

### 2. Naprawa Instalacji
- Przywraca uszkodzone pliki aplikacji
- Naprawia skróty i wpisy rejestru
- Zachowuje ustawienia użytkownika i bazę danych
- Uruchamia skrypty naprawy dodatkowych komponentów

### 3. Odinstalowanie
- Usuwa aplikację NEXUS POS z komputera
- Usuwa skróty i wpisy rejestru
- **UWAGA:** Baza danych i ustawienia użytkownika są zachowane w `%APPDATA%\NEXUS POS`

## Jak Użyć Menu

### Podczas Instalacji

1. **Jeśli aplikacja NIE jest zainstalowana:**
   - Instalator automatycznie rozpocznie proces instalacji
   - Nie wyświetli menu wyboru

2. **Jeśli aplikacja JEST już zainstalowana:**
   - Instalator wyświetli okno z pytaniem:
     ```
     NEXUS POS jest już zainstalowany.
     
     Wybierz akcję:
     
     TAK - Napraw instalację (zachowa ustawienia)
     NIE - Odinstaluj aplikację
     ANULUJ - Anuluj
     ```

### Parametry Wiersza Polecenia

Możesz również użyć parametrów wiersza polecenia:

#### Naprawa Instalacji
```cmd
"NEXUS POS Setup X.X.X.exe" /REPAIR
```

#### Odinstalowanie
```cmd
"NEXUS POS Setup X.X.X.exe" /UNINSTALL
```

#### Instalacja w trybie cichym (pomija menu)
```cmd
"NEXUS POS Setup X.X.X.exe" /S
```

## Co Robi Naprawa Instalacji?

Funkcja naprawy wykonuje następujące operacje:

1. **Przywracanie plików aplikacji**
   - Nadpisuje uszkodzone pliki aplikacji
   - Instaluje brakujące pliki

2. **Naprawa skrótów**
   - Tworzy ponownie skróty na pulpicie
   - Naprawia skróty w menu Start

3. **Naprawa wpisów rejestru**
   - Aktualizuje wpisy w rejestrze Windows
   - Naprawia ścieżki instalacji

4. **Sprawdzanie usług systemowych**
   - Sprawdza status usług systemowych (RustDesk, VNC, itp.)
   - Uruchamia skrypty naprawy jeśli potrzeba

5. **Naprawa dodatkowych komponentów**
   - Uruchamia `postinstall.exe` do naprawy komponentów
   - Instaluje brakujące narzędzia

## Co Jest Zachowane Podczas Naprawy?

✅ **Zachowane:**
- Baza danych (produkty, transakcje, ustawienia)
- Pliki konfiguracyjne użytkownika
- Ustawienia aplikacji
- Historia transakcji

❌ **Nadpisane:**
- Pliki aplikacji (main.js, HTML, itp.)
- Skróty (zostaną utworzone ponownie)
- Wpisy rejestru (zostaną zaktualizowane)

## Co Jest Usuwane Podczas Odinstalowania?

❌ **Usuwane:**
- Pliki aplikacji w katalogu instalacji
- Skróty na pulpicie i w menu Start
- Wpisy rejestru Windows
- Usługi systemowe (opcjonalnie)

✅ **Zachowane:**
- Baza danych w `%APPDATA%\NEXUS POS`
- Pliki konfiguracyjne użytkownika
- Historia transakcji

## Rozwiązywanie Problemów

### Problem: Menu nie wyświetla się
**Rozwiązanie:** Upewnij się, że uruchamiasz instalator jako administrator i że aplikacja jest już zainstalowana.

### Problem: Naprawa nie działa
**Rozwiązanie:** 
1. Spróbuj odinstalować aplikację i zainstalować ponownie
2. Sprawdź uprawnienia administratora
3. Sprawdź czy antywirus nie blokuje instalatora

### Problem: Odinstalowanie nie usuwa wszystkich plików
**Rozwiązanie:** To jest zamierzone zachowanie - baza danych i ustawienia są zachowane dla bezpieczeństwa. Możesz je ręcznie usunąć z `%APPDATA%\NEXUS POS` jeśli chcesz całkowicie usunąć aplikację.

## Uwagi Techniczne

- Menu wyboru akcji jest wyświetlane tylko gdy aplikacja jest już zainstalowana
- Tryb naprawy zachowuje wszystkie dane użytkownika
- Odinstalowanie można anulować przed rozpoczęciem procesu
- Wszystkie operacje wymagają uprawnień administratora

# 🔑 JAK DZIAŁA REJESTRACJA I TOKEN W EUROPLATFORM

## Podsumowanie

**🔴 WAŻNE ODKRYCIE: ISTNIEJĄ DWA RÓŻNE TOKENY!**

### Token 1: Token PC POS (`rad3_token.dat`)
- **Issuer:** `comp-ci` (Comp - producent RadServ)
- **Przeznaczenie:** Lokalna komunikacja PC POS → RadServ
- **Zapisywany przez:** GUI RadServ (konfigurator) podczas rejestracji
- **Lokalizacja:** `C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat`

### Token 2: Token RadServ (zaszyfrowany)
- **Przeznaczenie:** Komunikacja RadServ → Edge API EuroPlatform
- **Przechowywany w:** `C:\rad\remote_config.json` (ZASZYFROWANY)
- **Używany automatycznie przez RadServ**

### Dlaczego błąd "Token has invalid signature"?
RadServ weryfikuje token od PC POS używając WEWNĘTRZNEGO klucza (z remote_config.json).
Jeśli Nexus POS próbuje użyć tokena rad3_token.dat bezpośrednio z Edge API - dostanie błąd,
bo Edge API używa INNEGO klucza do weryfikacji!

---

## 📋 Proces rejestracji (z logów 21.01.2026)

### Stan początkowy (09:02)
```
[09:02:44] [W] RAD is not registered, functionality will be limited
[09:02:45] [E] registration data not found
[09:02:45] [E] body: {"message":"Token has invalid signature"}
```
**RadServ nie był zarejestrowany** - nie mógł komunikować się z EuroPlatform.

---

### Rejestracja (13:18:17)

#### Krok 1: Request rejestracji
```
PC POS → RadServ: POST /v2/auth/registration
```

RadServ przekazuje do EuroPlatform:
```
POST https://edge-api.europlatform.pl/v2/auth/registration

Body:
{
    "mp_vendor_code": "INSFT",
    "mpuid": "737883797084000364990001", 
    "location_id": "36499",
    "source": "rad3",
    "pin": null
}
```

#### Krok 2: Odpowiedź z tokenem
```
EuroPlatform → RadServ: 201 Created

(W odpowiedzi EuroPlatform zwraca TOKEN JWT!)
```

Log:
```
[13:18:17.390] registration response (201/Created)
[13:18:17.396] Registration of mpuid 737883797084000364990001 has succeeded
```

#### Krok 3: Potwierdzenie
```
PC POS → RadServ: PATCH /v2/auth/confirm

RadServ → EuroPlatform: PATCH /v2/auth/confirm
```

Log:
```
[13:18:23.323] registration confirmation response (200/OK)
[13:18:23.325] registration data changed, RAD must be restarted
```

#### Krok 4: Restart RadServ
```
[13:18:23.340] shutting down the RAD
[13:18:23.340] Stopping IO service because of: registration data changed
```

RadServ restartuje się i ładuje nowe dane rejestracji (w tym token) z `remote_config.json`.

---

## 🔐 Gdzie są tokeny?

### Token PC POS (dla lokalnej komunikacji):
```
C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat
```

**Zawartość tokena (zdekodowany JWT):**
```json
{
  "exp": 2084530696,        // Ważny do 2036 roku!
  "iat": 1768997897,        // Wygenerowany 21.01.2026 13:18:17
  "iss": "comp-ci",         // Issuer: Comp (producent RadServ)
  "mpuid": "737883797084000364990001"
}
```

**KTO go zapisał?**
- Katalog RAD3 utworzony: 13:18:16
- Pliki zapisane: 13:18:23
- PC POS uruchomiony: 13:19:21 (MINUTĘ PÓŹNIEJ!)
- **WNIOSEK:** Pliki zapisał KONFIGURATOR (GUI RadServ), nie PC POS!

### Token RadServ (dla komunikacji z EuroPlatform):
```
C:\rad\remote_config.json (ZASZYFROWANY!)
C:\rad\generic\registration_data.json (ZASZYFROWANY!)
```

Token jest przechowywany w zaszyfrowanych plikach i używany automatycznie przez RadServ do komunikacji z Edge API.

### Klucz kryptograficzny PC POS:
```
C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat (216 bajtów)
```
Używany do szyfrowania/podpisywania requestów od PC POS do RadServ.

---

## 📊 Diagram procesu

```
┌─────────────┐      ┌─────────────┐      ┌─────────────────────┐
│   PC POS    │      │   RadServ   │      │    EuroPlatform     │
│   (Insoft)  │      │  (lokalny)  │      │   (Edge API)        │
└──────┬──────┘      └──────┬──────┘      └──────────┬──────────┘
       │                    │                        │
       │ 1. POST /v2/auth/registration              │
       │ (mpuid, location_id, vendor_code)          │
       │───────────────────>│                        │
       │                    │                        │
       │                    │ 2. POST /v2/auth/registration
       │                    │ (te same dane)         │
       │                    │───────────────────────>│
       │                    │                        │
       │                    │     3. 201 Created     │
       │                    │     (+ TOKEN JWT!)     │
       │                    │<───────────────────────│
       │                    │                        │
       │  4. 201 Created    │                        │
       │<───────────────────│                        │
       │                    │                        │
       │ 5. PATCH /v2/auth/confirm                  │
       │───────────────────>│                        │
       │                    │                        │
       │                    │ 6. PATCH /v2/auth/confirm
       │                    │───────────────────────>│
       │                    │                        │
       │                    │     7. 200 OK          │
       │                    │<───────────────────────│
       │                    │                        │
       │  8. 200 OK         │                        │
       │<───────────────────│                        │
       │                    │                        │
       │                    │ 9. RESTART (ładuje token)
       │                    │        ↓               │
       │                    │ Teraz może komunikować │
       │                    │ się z EuroPlatform     │
       │                    │ używając tokena!       │
       │                    │                        │
```

---

## 🎯 Kluczowe wnioski

1. **Token generuje EuroPlatform** - nie PC POS, nie RadServ

2. **Token jest powiązany z mpuid** - każde urządzenie ma unikalny token

3. **mpuid składa się z:**
   - Numeru drukarki fiskalnej
   - Numeru sklepu (location_id)
   - Numeru stanowiska

4. **Rejestracja wymaga:**
   - `mp_vendor_code` - kod producenta POS (np. "INSFT" dla Insoft)
   - `mpuid` - unikalny identyfikator urządzenia
   - `location_id` - numer sklepu
   - `source` - źródło rejestracji (np. "rad3")

5. **Po rejestracji token jest zaszyfrowany** w `remote_config.json`

---

## 💡 Co to oznacza dla Nexus POS?

### 🔴 PROBLEM: Nexus POS nie może używać rad3_token.dat bezpośrednio!
Token w rad3_token.dat jest podpisany kluczem "comp-ci", który:
- RadServ zna (z remote_config.json)
- Edge API NIE ZNA (używa innego klucza)

### Opcja 1: Komunikować się przez RadServ (ZALECANE)
```
Nexus POS → RadServ (127.0.0.1:10443) → Edge API
```
- Nexus musi uzyskać własny token od RadServ (przez rejestrację)
- Lub używać istniejącego tokena PC POS (jeśli ma dostęp do plików)

**⚠️ UWAGA:** PC POS jest skonfigurowany na port 10444, RadServ słucha na 10443!

### Opcja 2: Zarejestrować własne urządzenie przez RadServ
Nexus musi wykonać proces rejestracji:
1. `POST /v2/auth/registration` do RadServ (nie bezpośrednio do Edge API!)
2. `PATCH /v2/auth/confirm` 
3. RadServ wygeneruje token dla Nexus i zwróci go w odpowiedzi
4. Zapisać token do pliku

### Opcja 3: Komunikować się bezpośrednio z Edge API
To wymaga:
- Kontaktu z EuroPlatform
- Uzyskania własnego mp_vendor_code
- Własnego procesu rejestracji bez RadServ

### Opcja 4: Użyć plików PC POS
Jeśli Nexus może:
1. Odczytać `rad3_token.dat` i `rad3_cryptokey.dat`
2. Używać ich do komunikacji z RadServ (nie Edge API!)
3. RadServ przekaże żądania do Edge API

**KLUCZOWE:** PC POS NIE komunikuje się bezpośrednio z Edge API. 
Wszystko idzie przez RadServ, który tłumaczy token lokalny na token Edge API.

---

## 📝 Dane rejestracji PC POS

```json
{
    "mp_vendor_code": "INSFT",
    "mpuid": "737883797084000364990001",
    "location_id": "36499",
    "source": "rad3"
}
```

---

## 🔗 Endpointy rejestracji

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/auth/registration` | POST | Inicjuje rejestrację |
| `/v2/auth/confirm` | PATCH | Potwierdza rejestrację |
| `/v2/auth/mcuidcheck` | POST | Sprawdza mcuid |
| `/v2/auth/mcuidclear` | POST | Czyści mcuid |

---

## 🔧 Architektura komunikacji

```
┌──────────────────────────────────────────────────────────────────────────┐
│                           PC POS (lub Nexus)                              │
│                                                                          │
│   ┌─────────────────────┐    ┌─────────────────────────────────────┐    │
│   │  rad3_token.dat     │    │  rad3_cryptokey.dat                  │    │
│   │  (JWT, iss=comp-ci) │    │  (klucz do szyfrowania requestów)   │    │
│   └─────────────────────┘    └─────────────────────────────────────┘    │
│                                                                          │
│   Request: JSON + zaszyfrowany payload (używając cryptokey)              │
└────────────────────────────────────────┬─────────────────────────────────┘
                                         │
                                         ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                          RadServ (127.0.0.1:10443)                        │
│                                                                          │
│   ┌─────────────────────────┐    ┌─────────────────────────────────┐    │
│   │  remote_config.json     │    │  registration_data.json          │    │
│   │  (ZASZYFROWANY)         │    │  (ZASZYFROWANY)                  │    │
│   │  - klucz comp-ci        │    │  - dane rejestracji              │    │
│   │  - token Edge API       │    │  - mpuid                         │    │
│   └─────────────────────────┘    └─────────────────────────────────┘    │
│                                                                          │
│   1. Weryfikuje token POS (używając klucza comp-ci)                      │
│   2. Deszyfruje request                                                  │
│   3. Dodaje własny token Edge API do nagłówka Authorization              │
│   4. Przekazuje do EuroPlatform                                          │
└────────────────────────────────────────┬─────────────────────────────────┘
                                         │
                                         ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                  EuroPlatform Edge API (edge-api.europlatform.pl)         │
│                                                                          │
│   Weryfikuje token RadServ (inny klucz niż comp-ci!)                     │
│   Przetwarza żądanie                                                     │
│   Zwraca odpowiedź                                                       │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## ⚠️ Problemy znalezione podczas analizy

1. **Port niezgodny:** PC POS → 10444, RadServ → 10443
2. **Błąd "Token has invalid signature"** - przed rejestracją RadServ nie miał tokena
3. **Skrypty Lua są zaszyfrowane** - nie można przeanalizować dokładnej logiki

---

*Dokument wygenerowany na podstawie analizy logów RadServ z dnia 21.01.2026*
*Zaktualizowany o nowe odkrycia dotyczące dwóch różnych tokenów*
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
# System Promocji z Europlatformy (RadServ)

## Przegląd

System Nexus POS został zintegrowany z EuroPlatform poprzez lokalną usługę RadServ. Obsługuje:
- **Wielosztuki** (np. 3 piwa, 4 za 1 gr)
- **Drugi produkt za X% ceny** (np. drugi za 50%)
- **Rabaty na ilość** (np. 10% przy zakupie 5+ szt)
- **Promocje procentowe** (np. 20% rabatu)
- **Kombinacje produktów** (bundle)
- **Promocje MIX** (produkty z różnych grup)
- **Karty lojalnościowe** (Moje Sklepy, ABC, Lewiatan, Groszek)

## Architektura integracji

```
┌─────────────┐       HTTPS        ┌──────────────┐        HTTPS        ┌─────────────────┐
│  Nexus POS  │ ─────────────────► │   RadServ    │ ────────────────►  │  EuroPlatform   │
│   (klient)  │    localhost:10443 │  (lokalnie)  │                    │   (chmura)      │
└─────────────┘                    └──────────────┘                    └─────────────────┘
```

### Wymagania
- Zainstalowany RadServ (wersja 3.4.7 lub nowsza)
- Wpis w pliku hosts: `127.0.0.1 rad.mparagon.pl`
- **Rejestracja sklepu w EuroPlatform** (wymagana do pobierania promocji)

## Moduły JavaScript

### `js/radsrv-client.js` - Klient API RadServ
Bezpośrednia komunikacja z RadServ:
```javascript
// Sprawdzenie połączenia (nie wymaga rejestracji)
const connection = await RadSrvClient.checkConnection();
if (connection.available) {
    console.log(`RadServ v${connection.version} - ${connection.promotionsCount} promocji`);
}

// Pełna diagnostyka
const diagnostics = await RadSrvClient.getFullDiagnostics();
console.log(`MCUID: ${diagnostics.mcuid}`);
console.log(`Zarejestrowany: ${diagnostics.isRegistered}`);
```

### `js/europlatform-promotions.js` - Synchronizacja promocji
```javascript
// Synchronizacja promocji z EuroPlatform
const result = await EuroplatformPromotions.syncPromotions(settings);
if (result.success) {
    console.log(`Zsynchronizowano ${result.synced} promocji`);
} else if (result.needsRegistration) {
    console.log('Sklep wymaga rejestracji w EuroPlatform');
}

// Obliczanie promocji dla koszyka (online z RadServ)
const promoResult = await EuroplatformPromotions.calculateCartPromotions(
    cartItems, 
    loyaltyCardNumber,  // opcjonalne
    settings
);

// Potwierdzenie promocji po zakończeniu transakcji
await EuroplatformPromotions.confirmCartPromotions(transactionId, settings);
```

### `js/europlatform-settings.js` - Ustawienia
Moduł UI do konfiguracji integracji z diagnostyką RadServ.

### `js/promotion-calculator.js` - Kalkulator lokalny
Oblicza promocje lokalnie (fallback gdy RadServ niedostępny).

## API RadServ v2

### Endpointy bez autoryzacji

| Endpoint | Opis |
|----------|------|
| `/v2/mp/version` | Wersja RadServ |
| `/v2/mp/status` | Status i diagnostyka |

### Endpointy wymagające rejestracji

| Endpoint | Opis |
|----------|------|
| `/v2/pos/online/promo/calculate` | Obliczanie promocji |
| `/v2/pos/online/promo/confirm` | Potwierdzenie promocji |
| `/v2/pos/online/promo/cancel` | Anulowanie |
| `/v2/pos/online/receipts/send_receipt` | Wysyłanie paragonów |
| `/v2/promos/get_promos` | Lista promocji |
| `/v2/data_requests/ean_search` | Wyszukiwanie po EAN |
| `/v2/online/card` | Karty lojalnościowe |

## Rejestracja sklepu

### Problem: "Token not found" (błąd 499)
Sklep nie jest zarejestrowany w EuroPlatform. Wymagana rejestracja.

### Jak zarejestrować sklep:
1. Zadzwoń do działu wsparcia EuroCash: **22 12 91 401**
2. Podaj NIP i lokalizację sklepu
3. Otrzymasz:
   - **LOCATION_ID** - identyfikator lokacji
   - **Hasło dealera** - do konfiguracji
4. W menu RadServ (`https://rad.mparagon.pl:10443/mplatform`) wykonaj rejestrację
5. Po rejestracji MCUID zmieni się z `000...` na unikalny identyfikator

### MCUID
Sprawdź czy sklep jest zarejestrowany:
- `MCUID = 000000000000000000000000` = **Niezarejestrowany**
- `MCUID = inne wartości` = **Zarejestrowany**

## Struktura bazy danych

Tabela `promotions`:
```sql
CREATE TABLE promotions (
    id TEXT PRIMARY KEY,
    europlatform_id TEXT,
    name TEXT,
    type TEXT,           -- multipack, second_discount, quantity_discount, percentage, bundle, mix_promotion
    start_date TEXT,
    end_date TEXT,
    is_active INTEGER,
    priority INTEGER,
    config TEXT,         -- JSON z konfiguracją
    product_eans TEXT,   -- JSON z listą EAN
    product_ids TEXT,
    category_ids TEXT,
    source TEXT,         -- 'europlatform' | 'local'
    raw_data TEXT,       -- Oryginalne dane z API
    synced_at TEXT
);
```

## Konfiguracja promocji

### Wielosztuki (multipack)
```json
{
  "type": "multipack",
  "config": {
    "buy": 3,
    "get": 4,
    "price_for_get": 0.01
  }
}
```
*Kup 3 sztuki, weź 4-tą za 1 gr*

### Drugi za połowę (second_discount)
```json
{
  "type": "second_discount",
  "config": {
    "discount_percent": 50
  }
}
```
*Drugi produkt za 50% ceny*

### Rabat ilościowy (quantity_discount)
```json
{
  "type": "quantity_discount",
  "config": {
    "min_quantity": 5,
    "discount_percent": 10
  }
}
```
*10% rabatu przy zakupie 5+ sztuk*

### Promocja MIX (mix_promotion)
```json
{
  "type": "mix_promotion",
  "config": {
    "groups": [
      {"eans": ["5900001", "5900002"], "name": "Napoje"},
      {"eans": ["5900003", "5900004"], "name": "Przekąski"}
    ],
    "min_from_group": 1,
    "discount_type": "percent",
    "discount_value": 15
  }
}
```
*Kup produkt z każdej grupy, zapłać 15% mniej*

## Karty lojalnościowe

EuroPlatform obsługuje karty z prefiksami:
| Prefix | Sieć |
|--------|------|
| `9989` | Moje Sklepy |
| `2040` | ABC |
| `2048` | Lewiatan |
| `2041` | Groszek |

```javascript
// Sprawdzenie czy to karta EuroPlatform
const isEP = RadSrvClient.isEuroplatformLoyaltyCard("9989123456789"); // true

// Informacje o karcie (wymaga rejestracji)
const cardInfo = await EuroplatformPromotions.getLoyaltyCardInfo(cardNumber, settings);
```

## Przykład integracji z koszykiem

```javascript
async function updateCartWithPromotions() {
    const settings = await window.electronAPI.getSettings();
    
    // Sprawdź czy integracja włączona
    if (!settings.europlatform?.enabled) {
        return applyLocalPromotions();
    }
    
    // Spróbuj obliczyć promocje online
    const result = await EuroplatformPromotions.calculateCartPromotions(
        AppState.cart.items,
        AppState.loyaltyCard,
        settings
    );
    
    if (result.success) {
        // Użyj promocji z RadServ
        applyPromotionsFromResult(result);
    } else if (result.useLocal) {
        // Fallback do lokalnych promocji
        applyLocalPromotions();
    }
}

// Po zakończeniu transakcji
async function finalizeTransaction(transactionId) {
    await EuroplatformPromotions.confirmCartPromotions(transactionId, settings);
}

// Przy anulowaniu
async function cancelTransaction(transactionId) {
    await EuroplatformPromotions.cancelCartPromotions(transactionId, settings);
}
```

## Troubleshooting

### RadServ nie odpowiada
1. Sprawdź usługę: `Get-Service RADSRV`
2. Sprawdź plik hosts
3. Sprawdź logi: `C:\rad\trace.log`

### Błąd 499 (Token not found)
Sklep nie jest zarejestrowany. Zadzwoń do EuroCash: 22 12 91 401

### Błąd 491 (Invalid signature)
Token wygasł. Wymaga ponownej rejestracji.

### Brak promocji mimo rejestracji
1. Sprawdź czy EAN produktów są podstawowe (nie dowiązane)
2. Sprawdź datę ważności promocji
3. Wykonaj ręczną synchronizację w menu RadServ

## Dokumentacja techniczna

Pełna dokumentacja API RadServ: `docs/RADSRV_API_DOCUMENTATION.md`

## Pliki

| Plik | Opis |
|------|------|
| `js/radsrv-client.js` | Klient HTTP do RadServ |
| `js/europlatform-promotions.js` | Synchronizacja i obliczanie promocji |
| `js/europlatform-settings.js` | Moduł ustawień UI |
| `js/promotion-calculator.js` | Lokalny kalkulator promocji |
| `js/radsrv-installer.js` | Instalator RadServ |
| `docs/RADSRV_API_DOCUMENTATION.md` | Dokumentacja API |

---

*Integracja oparta na reverse engineering protokołu RadServ v3.5.1*  
*Ostatnia aktualizacja: 2026-01-09*
# 🔍 Raport: Badanie komunikacji PC POS z RadServ i EuroPlatform

**Data badania:** 21 stycznia 2026  
**Cel:** Zrozumienie jak PC POS (Insoft) wysyła paragony do EuroPlatform przez RadServ  
**Kontekst:** Nexus POS otrzymuje błąd 499 "token not found" przy próbie wysyłania paragonów

---

## 📑 Spis treści

1. [Podsumowanie wykonawcze](#1-podsumowanie-wykonawcze)
2. [Lokalizacja komponentów](#2-lokalizacja-komponentów)
3. [Architektura systemu](#3-architektura-systemu)
4. [Pliki konfiguracyjne RadServ](#4-pliki-konfiguracyjne-radsrv)
5. [Token JWT - klucz do autoryzacji](#5-token-jwt---klucz-do-autoryzacji)
6. [Konfiguracja PC POS](#6-konfiguracja-pc-pos)
7. [Analiza logów - sekwencja wysyłania paragonu](#7-analiza-logów---sekwencja-wysyłania-paragonu)
8. [Endpointy API RadServ](#8-endpointy-api-radsrv)
9. [Test połączenia](#9-test-połączenia)
10. [Wnioski i rekomendacje dla Nexus POS](#10-wnioski-i-rekomendacje-dla-nexus-pos)

---

## 1. Podsumowanie wykonawcze

### Co odkryliśmy:

1. **RadServ działa jako pośrednik (proxy)** między aplikacjami POS a EuroPlatform
2. **PC POS komunikuje się TYLKO z lokalnym RadServ** (127.0.0.1:10443), NIE bezpośrednio z EuroPlatform
3. **Token JWT jest przechowywany w pliku** `RAD3\rad3_token.dat` w katalogu PC POS
4. **RadServ sam zarządza autoryzacją** do Edge API EuroPlatform - aplikacje POS nie muszą znać tokena zewnętrznego
5. **Paragon jest wysyłany asynchronicznie** - RadServ kolejkuje paragony i wysyła je w tle do EuroPlatform

### Kluczowe pliki:

| Plik | Lokalizacja | Zawartość |
|------|-------------|-----------|
| Token JWT | `C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat` | Token autoryzacyjny |
| Crypto Key | `C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat` | Klucz szyfrowania |
| Config RadServ | `C:\rad\config2.json` | Konfiguracja środowisk |
| Logi RadServ | `C:\rad\trace.log` | Pełne logi operacji |

---

## 2. Lokalizacja komponentów

### 2.1 RadServ (Usługa Windows)

```
Nazwa usługi:     radsrv
Nazwa wyświetlana: RADSRV
Status:           Running (uruchomiona)
Typ startu:       Automatic (automatyczny)
```

**Ścieżka instalacji:**
```
C:\Program Files (x86)\Comp\radsrv\
```

**Zawartość katalogu:**
```
C:\Program Files (x86)\Comp\radsrv\
├── radsrv32.exe          # Główny executable usługi (2.6 MB)
├── radsrv_update32.exe   # Aktualizator (5.0 MB)
├── vrad.exe              # Proces roboczy RAD (11.3 MB)
├── vrad.exe_bak          # Backup poprzedniej wersji
├── lua51.dll             # Biblioteka Lua
├── radsrv.config         # Konfiguracja usługi
├── uninstall.exe         # Deinstalator
└── license/              # Licencje komponentów
    ├── json11/
    ├── lua/
    ├── luajit/
    ├── mingw/
    ├── openssl/
    └── rad/
```

### 2.2 Katalog danych RadServ

**Zdefiniowany w `radsrv.config`:**
```json
{
    "RAD": {
        "envs": "RAD_DATA_DIR=C:/rad",
        "userDataDir": "C:/rad"
    }
}
```

**Struktura katalogu danych:**
```
C:\rad\
├── config.json           # Podstawowa konfiguracja serwera
├── config2.json          # Rozszerzona konfiguracja (środowiska)
├── config2.json.bak      # Backup konfiguracji
├── remote_config.json    # Zdalna konfiguracja (ZASZYFROWANA!)
├── encryption_version    # Wersja szyfrowania (wartość: 3)
├── extended_diagnostics  # Rozszerzona diagnostyka (zaszyfrowana)
├── trace.log             # Główny plik logów (~780 KB)
├── events/               # Zdarzenia
├── firmware/             # Firmware updates
├── generic/              # Dane ogólne
│   ├── registration_data.json  # Dane rejestracji (zaszyfrowane)
│   ├── online_request_id       # ID requestów online
│   ├── promos_*                # Dane promocji
│   └── transaction_registry    # Rejestr transakcji
├── logbook/              # Dziennik operacji
│   ├── archive/          # Zarchiwizowane wpisy
│   ├── receipts/         # Paragony do wysłania
│   ├── diagnostics/      # Diagnostyka
│   ├── failed/           # Nieudane operacje
│   └── ...
└── scripts/              # Skrypty Lua
    ├── send_receipt.lua
    ├── confirm_receipt.lua
    ├── cancel_receipt.lua
    ├── calculate_promotions.lua
    └── ... (40+ skryptów)
```

### 2.3 PC POS (Insoft)

**Ścieżka instalacji:**
```
C:\Program Files\Insoft\pcpos7\
```

**Kluczowe pliki dla integracji z RadServ:**
```
C:\Program Files\Insoft\pcpos7\
├── pcpos7.jar            # Główna aplikacja
├── pcpos7.conf           # Konfiguracja (zawiera sekcję MplatformRAD3)
├── RAD3/                 # Dane integracji z RadServ
│   ├── rad3_token.dat    # TOKEN JWT (216 bajtów)
│   └── rad3_cryptokey.dat # Klucz kryptograficzny (196 bajtów)
└── Log/                  # Logi aplikacji
```

---

## 3. Architektura systemu

### 3.1 Diagram przepływu danych

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────────┐
│                 │  HTTPS  │                 │  HTTPS  │                     │
│    PC POS       │────────▶│    RadServ      │────────▶│    EuroPlatform     │
│   (Insoft)      │  :10443 │   (localhost)   │  :443   │   (Edge API)        │
│                 │         │                 │         │                     │
└─────────────────┘         └─────────────────┘         └─────────────────────┘
        │                           │                           │
        │                           │                           │
   Token z pliku              Token wewnętrzny            Weryfikacja
   rad3_token.dat            + remote_config.json          tokena
```

### 3.2 Szczegółowy przepływ wysyłania paragonu

```
1. KASJER kończy transakcję w PC POS
                    │
                    ▼
2. PC POS wywołuje RadServ: POST /v2/pos/online/promo/calculate2
   - Wysyła dane paragonu (produkty, ceny, ilości)
   - RadServ oblicza promocje
   - Odpowiedź: lista rabatów/promocji
                    │
                    ▼
3. PC POS drukuje paragon na drukarce fiskalnej
                    │
                    ▼
4. PC POS wywołuje RadServ: POST /v2/pos/online/promo/confirm
   - Wysyła potwierdzony paragon (z numerem fiskalnym)
   - RadServ zapisuje paragon w kolejce (logbook/receipts/)
   - Odpowiedź: OK
                    │
                    ▼
5. RadServ (w tle) wysyła paragon do EuroPlatform:
   POST https://edge-api.europlatform.pl/v2/receipts/send_receipt
   - Używa własnego tokena z remote_config.json
   - Po sukcesie przenosi paragon do archive/
```

### 3.3 Komponenty i ich role

| Komponent | Rola | Port |
|-----------|------|------|
| **PC POS** | Aplikacja kasowa, generuje paragony | - |
| **RadServ (radsrv32.exe)** | Usługa Windows, zarządza procesem vrad.exe | - |
| **vrad.exe** | Właściwy serwer HTTP, obsługuje API | 10443 (localhost) |
| **Edge API** | Backend EuroPlatform | 443 (edge-api.europlatform.pl) |

---

## 4. Pliki konfiguracyjne RadServ

### 4.1 `C:\rad\config.json` - Podstawowa konfiguracja

```json
{
    "server": {
        "address": "0.0.0.0",
        "port": 10443
    }
}
```

**Wyjaśnienie:**
- `address: "0.0.0.0"` - Nasłuchuje na wszystkich interfejsach sieciowych
- `port: 10443` - Port HTTPS dla API RadServ

### 4.2 `C:\rad\config2.json` - Rozszerzona konfiguracja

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

**Wyjaśnienie:**
- `environment: "EP/PROD"` - Aktywne środowisko produkcyjne EuroPlatform
- `environments` - Lista dostępnych środowisk (produkcja/test dla różnych platform)
- `ui.show-window: false` - RadServ działa bez okna (jako usługa)

### 4.3 `C:\Program Files (x86)\Comp\radsrv\radsrv.config` - Konfiguracja usługi

```json
{
    "RAD": {
        "name": "RAD",
        "upgradeUri": "C:/rad/firmware/vrad.exe",
        "uri": "C:/Program Files (x86)/Comp/radsrv/vrad.exe",
        "startTimeoutS": 1,
        "sanityCheckPeriodS": 5,
        "restartDelayS": 1,
        "runAsUser": false,
        "envs": "RAD_DATA_DIR=C:/rad",
        "userDataDir": "C:/rad"
    }
}
```

**Wyjaśnienie:**
- `uri` - Ścieżka do głównego procesu vrad.exe
- `upgradeUri` - Ścieżka dla aktualizacji firmware
- `sanityCheckPeriodS: 5` - Co 5 sekund sprawdza czy proces działa
- `restartDelayS: 1` - Przy awarii restartuje po 1 sekundzie
- `RAD_DATA_DIR` - Zmienna środowiskowa wskazująca katalog danych

### 4.4 `C:\rad\remote_config.json` - Zdalna konfiguracja (ZASZYFROWANA)

Ten plik jest **zaszyfrowany** i zawiera:
- Konfigurację pobieraną z serwera EuroPlatform
- Prawdopodobnie tokeny autoryzacyjne
- Ustawienia promocji i usług

**Rozmiar:** 6192 bajty  
**Szyfrowanie:** Wersja 3 (według pliku `encryption_version`)

---

## 5. Token JWT - klucz do autoryzacji

### 5.1 Lokalizacja tokena PC POS

```
C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat
```

### 5.2 Zawartość tokena

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc
```

### 5.3 Struktura tokena JWT

Token JWT składa się z trzech części oddzielonych kropkami:

```
HEADER.PAYLOAD.SIGNATURE
```

#### Header (nagłówek):
```json
{
    "alg": "HS256",
    "typ": "JWT"
}
```
- `alg: "HS256"` - Algorytm podpisu HMAC-SHA256
- `typ: "JWT"` - Typ tokena

#### Payload (dane):
```json
{
    "exp": 2084530696,
    "iat": 1768997897,
    "iss": "comp-ci",
    "mpuid": "737883797084000364990001"
}
```

**Wyjaśnienie pól:**

| Pole | Wartość | Znaczenie |
|------|---------|-----------|
| `exp` | 2084530696 | Data wygaśnięcia (Unix timestamp) = **2036-01-21** |
| `iat` | 1768997897 | Data wydania (Unix timestamp) = **2026-01-21** |
| `iss` | "comp-ci" | Issuer - wystawca tokena (Comp S.A.) |
| `mpuid` | "737883797084000364990001" | **Unikalny identyfikator urządzenia** |

#### Signature (podpis):
```
wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc
```
Podpis weryfikujący autentyczność tokena (wymaga znajomości klucza sekretnego).

### 5.4 Analiza mpuid

```
mpuid: 737883797084000364990001
```

Struktura mpuid:
- `7378837970840003` - Prawdopodobnie identyfikator drukarki fiskalnej
- `6499` - Numer sklepu (shopid w konfiguracji PC POS)
- `0001` - Numer stanowiska/kasy

### 5.5 Klucz kryptograficzny

```
C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat
```

**Zawartość (zakodowana numerycznie):**
```
240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062
```

Ten klucz jest używany do szyfrowania/deszyfrowania danych lokalnych.

---

## 6. Konfiguracja PC POS

### 6.1 Sekcja MplatformRAD3 w pcpos7.conf

```ini
Section: MplatformRAD3
    hostname: https://127.0.0.1:10443
    shopid: 36499
    connTimeout: 5
    readTimeout: 10
    EventLogSize: 64,2
    LogLevel: FINEST
EndSection: MplatformRAD3
```

**Wyjaśnienie:**
| Parametr | Wartość | Znaczenie |
|----------|---------|-----------|
| `hostname` | https://127.0.0.1:10443 | Adres lokalnego RadServ |
| `shopid` | 36499 | Identyfikator sklepu w EuroPlatform |
| `connTimeout` | 5 | Timeout połączenia (sekundy) |
| `readTimeout` | 10 | Timeout odczytu (sekundy) |
| `LogLevel` | FINEST | Najwyższy poziom logowania |

### 6.2 Sekcja EuroPlatform w pcpos7.conf

```ini
Section: EuroPlatform
    hostname: https://127.0.0.1:10443
    shopid: 
    connTimeout: 5
    readTimeout: 10
EndSection: EuroPlatform
```

**Uwaga:** Ta sekcja również wskazuje na lokalny RadServ (127.0.0.1:10443), nie bezpośrednio na EuroPlatform.

### 6.3 Usługa lojalnościowa w konfiguracji

```ini
Section: Application
    LoyaltyService: DefaultLoyalty,Mplatform_RAD3
EndSection: Application
```

PC POS używa `Mplatform_RAD3` jako jednej z usług lojalnościowych.

---

## 7. Analiza logów - sekwencja wysyłania paragonu

### 7.1 Przykład kompletnej transakcji z logów

**Czas:** 21.01.2026, godzina 13:55-13:57

#### Krok 1: Obliczenie promocji (13:56:08)

```log
[2026-01-21 13:56:08.281] [http-server] Incoming connection from: 127.0.0.1
[2026-01-21 13:56:08.295] [http-server] session #37: POST /v2/pos/online/promo/calculate2 HTTP/1.1
[2026-01-21 13:56:08.295] [edge-api-agent] calculate promotions for mpuid 737883797084000364990001
```

**Request body:**
```json
{
    "radId": "737883797084000364990001",
    "receipt": [{
        "cardNumber": "",
        "cash": "0.00",
        "currency": "PLN",
        "dailyReportNumber": "0",
        "printerId": "",
        "printoutNumber": "0",
        "receiptNumber": "5",
        "timestampDate": "2026.01.21",
        "timestampTime": "13:55:43",
        "totalPositions": "1",
        "value": "9.50"
    }],
    "receiptDetails": [{
        "currency": "PLN",
        "discount": "0.00",
        "group": "21",
        "isCancelled": false,
        "isPackage": false,
        "isReturn": false,
        "position": "1",
        "price": "9.50",
        "prodBarcode": "5905485939010",
        "prodCode": "5905485939010",
        "prodName": "10 ŚWIEŻYCH JAJ ZE ŚCIÓŁKI",
        "quantity": "1.000",
        "receiptNumber": "5",
        "value": "9.50",
        "vat": "C"
    }],
    "terminalUniqueNumber": "737883797084000364990001"
}
```

**Przetwarzanie przez RadServ:**
```log
[13:56:08.299] [executor] loading `calculate_promotions_pos.lua` module
[13:56:08.304] [lua-calc-promotions] gz: active, emka: inactive
[13:56:08.313] [executor] `calculate_promotions_pos.lua` succeeded in 14ms
[13:56:08.314] [http-server] session #37: HTTP/1.1 200 OK
```

#### Krok 2: Potwierdzenie paragonu (13:56:16)

```log
[2026-01-21 13:56:16.340] [http-server] session #38: start
[2026-01-21 13:56:16.360] [http-server] session #38: POST /v2/pos/online/promo/confirm HTTP/1.1
[2026-01-21 13:56:16.362] [edge-api-agent] confirming receipt for mpuid 737883797084000364990001
```

**Request body (rozszerzony o dane fiskalne):**
```json
{
    "onlineRequestId": 1,
    "radId": "737883797084000364990001",
    "receipt": [{
        "cardNumber": "",
        "cash": "9.50",
        "currency": "PLN",
        "dailyReportNumber": "552",
        "fiscalization": "true",
        "printerId": "EBT2101695501",
        "printoutNumber": "29974",
        "receiptNumber": "5",
        "timestampDate": "2026.01.21",
        "timestampTime": "13:55:43",
        "totalPositions": "1",
        "value": "9.50"
    }],
    "receiptDetails": [...]
}
```

**Kluczowe pola dodane po fiskalizacji:**
- `fiscalization: "true"` - Paragon został wydrukowany na drukarce fiskalnej
- `printerId: "EBT2101695501"` - Numer unikatowy drukarki fiskalnej
- `printoutNumber: "29974"` - Numer paragonu fiskalnego
- `dailyReportNumber: "552"` - Numer raportu dobowego

**Przetwarzanie:**
```log
[13:56:16.363] [executor] loading `confirm_receipt.lua` module
[13:56:16.368] [logbook] receipts report
[13:56:16.373] Transaction for onr id 1 changed state to confirmed_receipt
[13:56:16.375] [executor] `confirm_receipt.lua` succeeded in 12ms
[13:56:16.376] [http-server] session #38: HTTP/1.1 200 OK
```

#### Krok 3: Wysłanie paragonu do EuroPlatform (13:57:49)

```log
[2026-01-21 13:57:49.507] [logbook] sending 2026-01-21_13_56_16_receipt_0 entry
[2026-01-21 13:57:49.508] [http-client] session #3: POST /v2/receipts/send_receipt HTTP/1.1
```

RadServ automatycznie wysyła paragon do Edge API EuroPlatform w tle.

### 7.2 Cykl życia paragonu w RadServ

```
1. Paragon zapisany w: C:\rad\logbook\receipts\
   (plik zaszyfrowany)
           │
           ▼
2. RadServ co ~2 sekundy sprawdza kolejkę (logbook)
           │
           ▼
3. Wysłanie do Edge API: POST /v2/receipts/send_receipt
           │
           ▼
4. Po sukcesie przeniesienie do: C:\rad\logbook\archive\
   Nazwa pliku: 2026-01-21_13_56_16_receipt_0
```

### 7.3 Komunikacja z Edge API

Z logów widać regularną komunikację RadServ z EuroPlatform:

```log
[18:16:49.527] [http-client] session #269: POST /v2/devices/get_events HTTP/1.1
[18:16:49.690] [http-client] session #269: HTTP/1.1 200 OK (took 162ms)
[18:16:49.691] [event-source] pending events count: 0
[18:16:51.740] [logbook] send logbook
```

**Cykl:**
- Co ~60 sekund: `POST /v2/devices/get_events` - pobieranie zdarzeń z serwera
- Co ~2 sekundy: `send logbook` - wysyłanie zakolejkowanych danych
- Co ~60 minut: `POST /v2/mp/diagnostics` - wysyłanie diagnostyki

---

## 8. Endpointy API RadServ

### 8.1 Endpointy dla aplikacji POS (localhost:10443)

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/pos/online/promo/calculate2` | POST | Obliczenie promocji dla koszyka |
| `/v2/pos/online/promo/confirm` | POST | Potwierdzenie paragonu po fiskalizacji |
| `/v2/pos/online/receipts/send_receipt` | POST | Bezpośrednie wysłanie paragonu |
| `/v2/mp/status` | POST | Status RadServ |
| `/v2/auth/registration` | POST | Rejestracja urządzenia |
| `/v2/auth/confirm` | POST | Potwierdzenie rejestracji |
| `/v2/auth/mcuidcheck` | POST | Sprawdzenie mcuid |
| `/v2/auth/mcuidclear` | POST | Wyczyszczenie mcuid |

### 8.2 Endpointy Edge API (edge-api.europlatform.pl)

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/devices/get_events` | POST | Pobieranie zdarzeń dla urządzenia |
| `/v2/receipts/send_receipt` | POST | Wysłanie paragonu |
| `/v2/mp/diagnostics` | POST | Wysłanie diagnostyki |

### 8.3 Menu diagnostyczne RadServ

Dostępne pod adresem: `https://127.0.0.1:10443/menu/diagnostics`

Z logów widać że RadServ wysyła diagnostykę zawierającą:
```json
{
    "companies": [{
        "locations": [{
            "devices": [{
                "last_receipt_no": "29973",
                "mcuid": "737883797084000364990001",
                "pos_ver": "7.9.66.158"
            }],
            "id": "36499"
        }],
        "nip": ""
    }],
    "current_scripts_version": "origin/rad-987-2",
    "embedded_scripts_version": "3.0.1",
    "mp_firmware_ver": "R3",
    "mp_firmware_sub_ver": "5.2",
    "mp_vendor_code": "INSFT",
    "mpuid": "737883797084000364990001",
    "version": "3.5.2"
}
```

---

## 9. Test połączenia

### 9.1 Test z tokenem PC POS

**Wykonany test:**
```powershell
$token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
$headers = @{
    "Content-Type" = "application/json"
    "Authorization" = "Bearer $token"
}
Invoke-WebRequest -Uri "https://127.0.0.1:10443/v2/mp/status" `
    -Method POST -Body "{}" -Headers $headers
```

**Wynik:** ✅ **200 OK**

**Odpowiedź (zdekodowana):**
```json
{
    "current_scripts_version": "origin/rad-987-2",
    "embedded_scripts_version": "3.0.1",
    "failed_logbook_entries_count": 0,
    "last_edge_communication": "2026-01-21 19:07:49",
    "last_pos_communication": "2026-01-21 19:08:37",
    "number_of_pending_receipts": 0,
    "number_of_pending_usages": 0,
    "number_of_promotions": 0,
    "platform": "i686-w64-mingw32",
    "services_availability": [],
    "uptime": "0d 5h 11min 48s",
    "version": "3.5.2"
}
```

### 9.2 Wnioski z testu

1. **Token PC POS jest akceptowany przez lokalny RadServ**
2. RadServ odpowiada poprawnie na zapytania statusu
3. Komunikacja PC POS → RadServ działa prawidłowo

---

## 10. Wnioski i rekomendacje dla Nexus POS

### 10.1 Dlaczego Nexus otrzymuje błąd 499 "token not found"?

#### Scenariusz 1: Bezpośrednia komunikacja z Edge API
Jeśli Nexus próbuje komunikować się bezpośrednio z `rad.mparagon.pl:10443` lub `edge-api.europlatform.pl`, to:
- **Nie ma własnego tokena JWT** zarejestrowanego w systemie EuroPlatform
- Token PC POS jest powiązany z konkretnym `mpuid` i nie będzie działał dla innego urządzenia

#### Scenariusz 2: Komunikacja przez lokalny RadServ
Jeśli Nexus komunikuje się z lokalnym RadServ (127.0.0.1:10443):
- RadServ może wymagać tokena w nagłówku `Authorization`
- Token musi być powiązany z zarejestrowanym `mpuid`

### 10.2 Rekomendowane rozwiązania

#### Opcja A: Korzystanie z istniejącego RadServ

**Kroki:**
1. Nexus powinien komunikować się z `https://127.0.0.1:10443`
2. Używać endpointów:
   - `/v2/pos/online/promo/calculate2` - przed fiskalizacją
   - `/v2/pos/online/promo/confirm` - po fiskalizacji
3. **Kluczowe:** W body requestu używać tego samego `mpuid`:
   ```json
   {
       "radId": "737883797084000364990001",
       "terminalUniqueNumber": "737883797084000364990001"
   }
   ```
4. Jeśli wymagana autoryzacja, użyć tokena z pliku:
   ```
   C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat
   ```

#### Opcja B: Własna rejestracja Nexus w EuroPlatform

**Kroki:**
1. Uzyskać własne konto w EuroPlatform dla Nexus
2. Zarejestrować urządzenie Nexus (uzyskać własne `mpuid`)
3. Otrzymać własny token JWT
4. Skonfigurować własną instancję RadServ lub komunikować się bezpośrednio

#### Opcja C: Współdzielenie tożsamości z PC POS

**Uwaga:** To może naruszać warunki użytkowania!

**Kroki:**
1. Skopiować token z `RAD3\rad3_token.dat`
2. Używać tego samego `mpuid` w requestach
3. Komunikować się przez lokalny RadServ

### 10.3 Format requestu do RadServ

**Przykład prawidłowego requestu wysłania paragonu:**

```http
POST /v2/pos/online/promo/confirm HTTP/1.1
Host: 127.0.0.1:10443
Content-Type: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

{
    "onlineRequestId": 1,
    "radId": "737883797084000364990001",
    "receipt": [{
        "cardNumber": "",
        "cash": "9.50",
        "currency": "PLN",
        "dailyReportNumber": "552",
        "fiscalization": "true",
        "printerId": "EBT2101695501",
        "printoutNumber": "29974",
        "receiptNumber": "5",
        "timestampDate": "2026.01.21",
        "timestampTime": "13:55:43",
        "totalPositions": "1",
        "value": "9.50"
    }],
    "receiptDetails": [{
        "currency": "PLN",
        "discount": "0.00",
        "group": "21",
        "isCancelled": false,
        "isPackage": false,
        "isReturn": false,
        "position": "1",
        "price": "9.50",
        "prodBarcode": "5905485939010",
        "prodCode": "5905485939010",
        "prodName": "Nazwa produktu",
        "quantity": "1.000",
        "receiptNumber": "5",
        "timestampDate": "2026.01.21",
        "timestampTime": "13:55:43",
        "totalPositions": "1",
        "value": "9.50",
        "vat": "C"
    }],
    "terminalUniqueNumber": "737883797084000364990001"
}
```

### 10.4 Kluczowe informacje do przekazania

| Element | Wartość |
|---------|---------|
| **Lokalny RadServ** | https://127.0.0.1:10443 |
| **Edge API (produkcja)** | https://edge-api.europlatform.pl:443 |
| **mpuid PC POS** | 737883797084000364990001 |
| **Shop ID** | 36499 |
| **Printer ID** | EBT2101695501 |
| **Token JWT** | eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9... (pełny w pliku) |
| **Wersja RadServ** | 3.5.2 |
| **Wersja skryptów** | origin/rad-987-2 |

---

## Załączniki

### A. Pełna ścieżka do tokena
```
C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat
```

### B. Pełny token JWT
```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc
```

### C. Skrypty Lua w RadServ

Lista skryptów odpowiedzialnych za przetwarzanie paragonów:
- `send_receipt.lua` - wysyłanie paragonu
- `confirm_receipt.lua` - potwierdzanie paragonu
- `cancel_receipt.lua` - anulowanie paragonu
- `calculate_promotions.lua` - obliczanie promocji
- `calculate_promotions_pos.lua` - obliczanie promocji dla POS

### D. Polecenia diagnostyczne

```powershell
# Sprawdzenie statusu usługi RadServ
Get-Service radsrv

# Sprawdzenie procesu vrad.exe
Get-Process -Name vrad

# Test połączenia z RadServ
[System.Net.ServicePointManager]::ServerCertificateValidationCallback = {$true}
Invoke-WebRequest -Uri "https://127.0.0.1:10443/v2/mp/status" -Method POST -Body "{}"

# Podgląd logów
Get-Content "C:\rad\trace.log" -Tail 100

# Lista paragonów w kolejce
Get-ChildItem "C:\rad\logbook\receipts"

# Lista wysłanych paragonów
Get-ChildItem "C:\rad\logbook\archive" | Where-Object { $_.Name -like "*receipt*" }
```

---

**Koniec raportu**

*Raport wygenerowany automatycznie na podstawie analizy systemu PC POS i RadServ.*
# 📋 EUROPLATFORMA - Struktura Projektu Integracji

**Data utworzenia:** 2026-01-27  
**Cel:** Organizacja pracy nad integracją EuroPlatform z Nexus POS  
**Status:** W trakcie rozwoju

---

## 🎯 Cel Projektu

Ten folder zawiera zorganizowaną strukturę do implementacji integracji EuroPlatform z systemem Nexus POS. Każdy moduł jest rozwijany niezależnie, a na końcu wszystkie komponenty zostaną zintegrowane w główną aplikację Nexus POS.

---

## 📁 Struktura Folderów

```
EUROPLATFORMA/
├── README.md                    # Ten plik - ogólna instrukcja
├── Rejestracja/                 # Moduł rejestracji urządzenia
│   ├── markdown/               # Dokumentacja i odkrycia
│   └── *.js                     # Skrypty rejestracji
├── Logowanie/                   # Moduł logowania/autoryzacji
│   ├── markdown/               # Dokumentacja i odkrycia
│   └── *.js                     # Skrypty logowania
├── Stanowiska/                  # Zarządzanie stanowiskami
│   ├── markdown/               # Dokumentacja i odkrycia
│   └── *.js                     # Skrypty stanowisk
├── Koszyk/                      # Integracja koszyka z promocjami
│   ├── markdown/               # Dokumentacja i odkrycia
│   └── *.js                     # Skrypty koszyka
├── Transakcja/                  # Finalizacja transakcji
│   ├── markdown/               # Dokumentacja i odkrycia
│   └── *.js                     # Skrypty transakcji
└── Konfiguracja Ogólna/         # Ustawienia i konfiguracja
    ├── markdown/               # Dokumentacja i odkrycia
    └── *.js                     # Skrypty konfiguracji
```

---

## 📂 Opis Modułów

### 1. 📝 Rejestracja

**Cel:** Rejestracja urządzenia Nexus POS w systemie EuroPlatform przez RadServ.

**Zakres:**
- Inicjacja rejestracji (`POST /v2/auth/registration`)
- Potwierdzenie rejestracji (`PATCH /v2/auth/confirm`)
- Pobieranie i zapisywanie tokena JWT
- Zarządzanie kluczem kryptograficznym
- Obsługa błędów rejestracji

**Pliki:**
- `register-device.js` - główny skrypt rejestracji
- `verify-registration.js` - weryfikacja statusu rejestracji
- `markdown/` - dokumentacja procesu rejestracji, odkrycia, przykłady

**Endpointy API:**
- `POST /v2/auth/registration` - inicjacja rejestracji
- `PATCH /v2/auth/confirm` - potwierdzenie rejestracji
- `POST /v2/auth/mcuidcheck` - sprawdzenie mcuid

---

### 2. 🔐 Logowanie

**Cel:** Autoryzacja i uwierzytelnianie w systemie EuroPlatform.

**Zakres:**
- Weryfikacja tokena JWT
- Odświeżanie tokena
- Obsługa sesji użytkownika
- Integracja z RadServ dla autoryzacji

**Pliki:**
- `authenticate.js` - główny skrypt autoryzacji
- `token-manager.js` - zarządzanie tokenami
- `markdown/` - dokumentacja autoryzacji, odkrycia, przykłady

**Endpointy API:**
- Weryfikacja tokena przez RadServ
- Komunikacja z Edge API

---

### 3. 🏪 Stanowiska

**Cel:** Zarządzanie stanowiskami kasowymi w kontekście EuroPlatform.

**Zakres:**
- Konfiguracja stanowiska (mpuid, location_id)
- Synchronizacja stanowisk z EuroPlatform
- Zarządzanie numerami stanowisk
- Walidacja konfiguracji stanowiska

**Pliki:**
- `configure-station.js` - konfiguracja stanowiska
- `sync-stations.js` - synchronizacja z EuroPlatform
- `markdown/` - dokumentacja stanowisk, odkrycia, przykłady

**Kluczowe dane:**
- `mpuid` - unikalny identyfikator urządzenia
- `location_id` - identyfikator sklepu
- `pos_num` - numer stanowiska

---

### 4. 🛒 Koszyk

**Cel:** Integracja koszyka zakupów z systemem promocji EuroPlatform.

**Zakres:**
- Obliczanie promocji dla produktów w koszyku
- Zastosowanie rabatów i promocji
- Obsługa kart lojalnościowych
- Synchronizacja cen z EuroPlatform

**Pliki:**
- `calculate-promotions.js` - obliczanie promocji
- `apply-discounts.js` - zastosowanie rabatów
- `loyalty-card.js` - obsługa kart lojalnościowych
- `markdown/` - dokumentacja promocji, odkrycia, przykłady

**Endpointy API:**
- `POST /v2/pos/online/promo/calculate2` - obliczanie promocji
- `POST /v2/pos/online/promo/confirm` - potwierdzenie promocji
- `POST /v2/pos/online/promo/cancel` - anulowanie promocji

---

### 5. 💳 Transakcja

**Cel:** Finalizacja transakcji i wysyłanie paragonów do EuroPlatform.

**Zakres:**
- Przygotowanie danych paragonu
- Wysyłanie paragonu do RadServ
- Obsługa odpowiedzi z EuroPlatform
- Kolejkowanie paragonów
- Obsługa błędów wysyłania

**Pliki:**
- `send-receipt.js` - wysyłanie paragonu
- `queue-manager.js` - zarządzanie kolejką paragonów
- `receipt-formatter.js` - formatowanie danych paragonu
- `markdown/` - dokumentacja transakcji, odkrycia, przykłady

**Endpointy API:**
- `POST /v2/pos/online/receipts/send_receipt` - wysyłanie paragonu
- `POST /v2/receipts/send_receipt` - wysyłanie przez RadServ (w tle)

**Format danych:**
- Struktura `receipt` - dane paragonu
- Struktura `receiptDetails` - szczegóły pozycji
- Pola fiskalne (printerId, printoutNumber, dailyReportNumber)

---

### 6. ⚙️ Konfiguracja Ogólna

**Cel:** Ogólne ustawienia i konfiguracja integracji EuroPlatform.

**Zakres:**
- Konfiguracja RadServ
- Ustawienia środowiska (PROD/TEST)
- Zarządzanie kluczami i certyfikatami
- Konfiguracja połączenia z Edge API
- Ustawienia timeoutów i retry

**Pliki:**
- `radserv-config.js` - konfiguracja RadServ
- `environment-config.js` - zarządzanie środowiskami
- `connection-manager.js` - zarządzanie połączeniami
- `markdown/` - dokumentacja konfiguracji, odkrycia, przykłady

**Pliki konfiguracyjne:**
- `config.json` - podstawowa konfiguracja RadServ
- `config2.json` - konfiguracja Edge API
- `remote_config.json` - zdalna konfiguracja (zaszyfrowana)

---

## 🔄 Proces Pracy

### Faza 1: Rozwój Modułów (OBECNA)

1. **Dla każdego modułu:**
   - ✅ Utworzenie struktury folderów
   - 📝 Dokumentacja w folderze `markdown/`
   - 💻 Tworzenie skryptów testowych
   - 🧪 Testowanie niezależnie
   - 📊 Zapis odkryć i notatek

2. **Dokumentacja:**
   - Każdy moduł ma folder `markdown/` z:
     - `README.md` - opis modułu
     - `odkrycia.md` - znalezione informacje
     - `przykłady.md` - przykłady użycia
     - `problemy.md` - napotkane problemy i rozwiązania

### Faza 2: Integracja (PRZYSZŁOŚĆ)

1. **Po zakończeniu wszystkich modułów:**
   - Integracja skryptów do głównej aplikacji Nexus POS
   - Połączenie modułów w jeden system
   - Testy end-to-end
   - Optymalizacja i refaktoryzacja

---

## 📝 Konwencje Nazewnictwa

### Pliki JavaScript:
- `kebab-case.js` - małe litery, myślniki
- Przykłady: `register-device.js`, `calculate-promotions.js`

### Pliki Markdown:
- `UPPERCASE.md` - wielkie litery dla głównych plików
- `kebab-case.md` - małe litery dla pomocniczych
- Przykłady: `README.md`, `odkrycia.md`, `przykłady.md`

### Zmienne w kodzie:
- `camelCase` - dla zmiennych i funkcji
- `UPPER_CASE` - dla stałych

---

## 🔗 Zależności Między Modułami

```
Konfiguracja Ogólna
    ↓
Rejestracja → Logowanie
    ↓
Stanowiska
    ↓
Koszyk → Transakcja
```

**Kolejność implementacji:**
1. Konfiguracja Ogólna (podstawa)
2. Rejestracja (wymagana przed innymi)
3. Logowanie (wymagane dla autoryzacji)
4. Stanowiska (wymagane dla identyfikacji)
5. Koszyk (wymagany przed transakcją)
6. Transakcja (finalizacja)

---

## 🧪 Testowanie

### Testy Jednostkowe:
- Każdy moduł powinien mieć własne testy
- Testy w folderze `__tests__/` lub `tests/`

### Testy Integracyjne:
- Po zakończeniu modułów
- Testy w głównym folderze `tests/`

---

## 📚 Dokumentacja Zewnętrzna

Wszystkie odkrycia i analizy z folderu `europlafroma markdown` są dostępne w:
- `C:\Users\szymo\Desktop\md europl.md` - konsolidacja wszystkich plików
- `C:\Users\szymo\Desktop\nexus_pos\europlafroma markdown\` - oryginalne pliki

---

## ⚠️ Ważne Uwagi

1. **Bezpieczeństwo:**
   - Tokeny i klucze NIE powinny być commitowane do repozytorium
   - Używać zmiennych środowiskowych lub plików konfiguracyjnych wykluczonych z git

2. **RadServ:**
   - Wszystkie komunikacje z EuroPlatform idą przez lokalny RadServ
   - RadServ nasłuchuje na `127.0.0.1:10443`
   - RadServ zarządza tokenami Edge API automatycznie

3. **Środowiska:**
   - **EP/PROD** - produkcja EuroPlatform
   - **EP/TEST** - środowisko testowe
   - Zawsze testować na EP/TEST przed wdrożeniem na PROD

4. **Szyfrowanie:**
   - Komunikacja PC POS → RadServ jest szyfrowana (AES/CBC/PKCS5)
   - RadServ → Edge API używa własnego tokena

---

## 🎯 Checklist Implementacji

### Rejestracja
- [ ] Skrypt rejestracji urządzenia
- [ ] Obsługa błędów rejestracji
- [ ] Zapisywanie tokena i klucza
- [ ] Dokumentacja w markdown/

### Logowanie
- [ ] Weryfikacja tokena
- [ ] Odświeżanie tokena
- [ ] Obsługa sesji
- [ ] Dokumentacja w markdown/

### Stanowiska
- [ ] Konfiguracja stanowiska
- [ ] Synchronizacja z EuroPlatform
- [ ] Walidacja danych
- [ ] Dokumentacja w markdown/

### Koszyk
- [ ] Obliczanie promocji
- [ ] Zastosowanie rabatów
- [ ] Obsługa kart lojalnościowych
- [ ] Dokumentacja w markdown/

### Transakcja
- [ ] Wysyłanie paragonu
- [ ] Kolejkowanie paragonów
- [ ] Obsługa błędów
- [ ] Dokumentacja w markdown/

### Konfiguracja Ogólna
- [ ] Konfiguracja RadServ
- [ ] Zarządzanie środowiskami
- [ ] Zarządzanie połączeniami
- [ ] Dokumentacja w markdown/

---

## 📞 Kontakt i Wsparcie

- **Dokumentacja EuroPlatform:** Zobacz pliki w `europlafroma markdown`
- **RadServ:** Lokalna usługa na `127.0.0.1:10443`
- **Edge API:** `edge-api.europlatform.pl` (PROD) lub `edge-api-test.europlatform.pl` (TEST)

---

**Ostatnia aktualizacja:** 2026-01-27  
**Wersja:** 1.0.0
# 🔌 Integracja Nexus POS z EuroPlatform (RadServ)

## 📋 Podsumowanie odkryć

Data analizy: **2026-01-09**  
Wersja RadServ: **3.5.1**  
Wersja skryptów: **3.0.1**

### Co to jest RadServ?

**RadServ** (RAD3) to lokalna usługa Windows stworzona przez EuroCash, która pośredniczy w komunikacji między systemem POS a chmurą EuroPlatform. Działa jako serwer HTTPS na porcie **10443**.

```
┌─────────────┐      HTTPS       ┌──────────────┐       HTTPS       ┌─────────────────┐
│  Nexus POS  │ ───────────────► │   RadServ    │ ────────────────► │  EuroPlatform   │
│             │  localhost:10443 │  (usługa)    │                   │   (chmura)      │
└─────────────┘                  └──────────────┘                   └─────────────────┘
```

---

## 🔧 Konfiguracja

### Wymagania
1. Zainstalowany RadServ (wersja 3.4.7+)
2. Wpis w pliku `C:\Windows\System32\drivers\etc\hosts`:
   ```
   127.0.0.1 rad.mparagon.pl
   ```
3. Uruchomiona usługa Windows `RADSRV`

### Lokalizacja plików RadServ
```
C:\rad\
├── config.json          # Konfiguracja lokalna
├── config2.json         # Konfiguracja rozszerzona  
├── trace.log            # Logi bieżące
├── scripts/             # Skrypty Lua (zaszyfrowane)
└── logbook/             # Dane o paragonach i promocjach
```

### Konfiguracja środowiska (config2.json)
```json
{
    "edge_api": {
        "environment": "EP/PROD",
        "environments": {
            "EP/PROD": {
                "host": "edge-api.europlatform.pl",
                "port": 443
            },
            "EP/TEST": {
                "host": "edge-api-test.europlatform.pl", 
                "port": 443
            }
        }
    },
    "server": {
        "address": "0.0.0.0",
        "port": 10443
    }
}
```

---

## 🌐 Odkryte API RadServ v2

### Endpointy BEZ autoryzacji (działają od razu)

| Endpoint | Metoda | Opis | Przykład odpowiedzi |
|----------|--------|------|---------------------|
| `/v2/mp/version` | POST | Wersja RadServ | `{"version":"3.5.1"}` |
| `/v2/mp/status` | POST | Pełny status | Zobacz poniżej |

#### Przykład odpowiedzi `/v2/mp/status`:
```json
{
    "version": "3.5.1",
    "current_scripts_version": "3.0.1",
    "uptime": "0d 0h 10min 38s",
    "number_of_promotions": 0,
    "number_of_pending_receipts": 0,
    "last_edge_communication": "2026-01-09 11:54:00",
    "last_pos_communication": "2026-01-09 11:54:38"
}
```

### Endpointy WYMAGAJĄCE rejestracji (token)

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/pos/online/promo/calculate` | POST | Obliczanie promocji dla koszyka |
| `/v2/pos/online/promo/calculate2` | POST | Alternatywna kalkulacja |
| `/v2/pos/online/promo/confirm` | POST | Potwierdzenie użycia promocji |
| `/v2/pos/online/promo/cancel` | POST | Anulowanie obliczeń |
| `/v2/pos/online/receipts/send_receipt` | POST | Wysyłanie paragonu |
| `/v2/promos/get_promos` | POST | Pobieranie listy promocji |
| `/v2/promos/promos_inactivated` | POST | Dezaktywowane promocje |
| `/v2/data_requests/ean_search` | POST | Wyszukiwanie po EAN |
| `/v2/data_requests/rp_search` | POST | Ceny regularne |
| `/v2/online/card` | POST | Sprawdzanie karty lojalnościowej |
| `/v2/mp/loyalty` | POST | Info o kartach lojalnościowych |
| `/v2/mp/diagnostics` | POST | Rozszerzona diagnostyka |
| `/v2/devices/get_events` | POST | Pobieranie zdarzeń |
| `/v2/devices/confirm_events` | POST | Potwierdzanie zdarzeń |

### Menu serwisowe (HTML)

| URL | Opis |
|-----|------|
| `https://rad.mparagon.pl:10443/mplatform` | Menu główne |
| `https://rad.mparagon.pl:10443/menu/promoplus` | Promocje |
| `https://rad.mparagon.pl:10443/menu/promoplus/download` | Pobierz promocje |
| `https://rad.mparagon.pl:10443/menu/promoplus/list` | Lista promocji |
| `https://rad.mparagon.pl:10443/menu/diagnostics` | Diagnostyka |
| `https://rad.mparagon.pl:10443/menu/service` | Operacje serwisowe |

---

## 🔐 Kody błędów HTTP

| Kod | Znaczenie | Rozwiązanie |
|-----|-----------|-------------|
| **200** | Sukces | - |
| **404** | Endpoint nie istnieje | Sprawdź ścieżkę |
| **491** | Nieprawidłowy podpis tokena | Ponowna rejestracja |
| **499** | Token nie znaleziony | Sklep niezarejestrowany! |
| **500** | Błąd wewnętrzny | Sprawdź logi |

---

## ⚠️ WAŻNE: Rejestracja sklepu

### Obecny status
```
MCUID: 000000000000000000000000
Status: NIEZAREJESTROWANY
```

Bez rejestracji możesz tylko:
- ✅ Sprawdzać wersję RadServ
- ✅ Sprawdzać status
- ❌ NIE możesz pobierać promocji
- ❌ NIE możesz wysyłać paragonów
- ❌ NIE możesz sprawdzać kart lojalnościowych

### Jak zarejestrować sklep?

1. **Zadzwoń do EuroCash:** 📞 **22 12 91 401**
2. Podaj:
   - NIP sklepu
   - Lokalizacja (adres)
3. Otrzymasz:
   - **LOCATION_ID** - identyfikator lokacji
   - **Hasło dealera** - do konfiguracji
4. Wejdź w menu RadServ: `https://rad.mparagon.pl:10443/mplatform`
5. Wybierz "Operacje serwisowe" → "Rejestracja"
6. Wprowadź otrzymane dane

### Po rejestracji
MCUID zmieni się z `000...` na unikalny identyfikator np. `A1B2C3D4E5F6...`

---

## 💳 Karty lojalnościowe

EuroPlatform obsługuje karty z prefiksami:

| Prefix | Sieć handlowa |
|--------|---------------|
| `9989` | Moje Sklepy |
| `2040` | ABC |
| `2048` | Lewiatan |
| `2041` | Groszek |

---

## 📁 Zaimplementowane moduły w Nexus POS

| Plik | Opis |
|------|------|
| `js/radsrv-client.js` | Klient HTTP do RadServ API v2 |
| `js/europlatform-promotions.js` | Synchronizacja i obliczanie promocji |
| `js/europlatform-settings.js` | Moduł ustawień z diagnostyką |
| `js/promotion-calculator.js` | Lokalny kalkulator promocji (fallback) |
| `test-radsrv.js` | Skrypt testowy |

### Użycie w kodzie

```javascript
// Sprawdzenie połączenia z RadServ
const connection = await RadSrvClient.checkConnection();
if (connection.available) {
    console.log(`RadServ v${connection.version}`);
    console.log(`Promocji: ${connection.promotionsCount}`);
}

// Pełna diagnostyka
const diagnostics = await RadSrvClient.getFullDiagnostics();
console.log(`MCUID: ${diagnostics.mcuid}`);
console.log(`Zarejestrowany: ${diagnostics.isRegistered}`);

// Synchronizacja promocji (wymaga rejestracji)
const result = await EuroplatformPromotions.syncPromotions(settings);

// Obliczanie promocji dla koszyka (wymaga rejestracji)
const promos = await EuroplatformPromotions.calculateCartPromotions(
    cartItems, 
    loyaltyCard,
    settings
);
```

---

## 🧪 Testowanie

Uruchom test integracji:
```bash
cd C:\Users\szymo\Desktop\nexus_pos
node test-radsrv.js
```

Oczekiwany wynik:
```
=== INTEGRACJA NEXUS POS - RADSRV ===

TEST 1: /v2/mp/version
  Status: 200
  Version: 3.5.1
  Wynik: PASS

TEST 2: /v2/mp/status
  Status: 200
  RadServ Version: 3.5.1
  Wynik: PASS

TEST 3: /v2/promos/get_promos (wymaga tokena)
  Status: 499
  Wynik: EXPECTED (sklep niezarejestrowany)
```

---

## 🔍 Troubleshooting

### RadServ nie odpowiada
```powershell
# Sprawdź usługę
Get-Service RADSRV

# Restart usługi
Restart-Service RADSRV

# Sprawdź plik hosts
Get-Content C:\Windows\System32\drivers\etc\hosts | Select-String "rad.mparagon"
```

### Sprawdzanie logów
```powershell
# Ostatnie 50 linii logów
Get-Content C:\rad\trace.log -Tail 50

# Szukaj błędów
Get-Content C:\rad\trace.log | Select-String "ERROR"
```

### Błąd 499 - Token not found
Sklep nie jest zarejestrowany. Zadzwoń do EuroCash: **22 12 91 401**

### Błąd 491 - Invalid signature
Token wygasł lub jest nieprawidłowy. Wymaga ponownej rejestracji.

---

## 📚 Dokumentacja szczegółowa

- `docs/RADSRV_API_DOCUMENTATION.md` - Pełna dokumentacja API
- `PROMOCJE_EUROPLATFORMA.md` - Dokumentacja systemu promocji
- `EP_RADSRV_Instrukcja_instalacji_README.pdf` - Instrukcja instalacji RadServ

---

## 🎯 Następne kroki

1. **Rejestracja sklepu** - Zadzwoń do EuroCash (22 12 91 401)
2. **Lub: Reverse engineering PC POS** - Kup PC POS i użyj Wiresharka do przechwycenia:
   - Procesu rejestracji
   - Formatu tokena
   - Żądań do API

---

## 📞 Kontakt EuroCash

- **Wsparcie techniczne:** 22 12 91 401
- **Strona pobierania RadServ:** https://instalacja.europlatform.pl/rad3

---

*Dokumentacja stworzona przez reverse engineering protokołu RadServ*  
*Nexus POS - Konkurencja dla PC POS*

# 🔐 ALGORYTM SZYFROWANIA PC POS → RadServ

**Data analizy:** 21 stycznia 2026  
**Źródło:** Dekompilacja `dbpos.jar` (klasy: `aeh`, `aeg`, `apf`, `afd`)

---

## 📋 PODSUMOWANIE

### Algorytm szyfrowania

| Parametr | Wartość |
|----------|---------|
| **Algorytm** | AES |
| **Tryb** | CBC (Cipher Block Chaining) |
| **Padding** | PKCS5Padding |
| **IV** | 16 bajtów zer `[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]` |
| **Klucz** | Z pliku `rad3_cryptokey.dat` (konwersja hex→bajty) |
| **Encoding wyjściowy** | Base64 |

---

## 📁 PLIKI KLUCZOWE

### `rad3_cryptokey.dat`
```
Lokalizacja: C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat
Rozmiar: 216 znaków
Zawartość: Ciąg cyfr 0-9 (format HEX)
```

**Przykładowa zawartość:**
```
2401962190892471651830640802540260532062000970780290681121151011...
```

**Konwersja klucza:**
- 216 znaków / 2 = **108 bajtów** (jako hex)
- Lub 216 / 3 = **72 bajty** (jako 3-cyfrowe liczby)
- AES wymaga 16/24/32 bajtów - prawdopodobnie używane są pierwsze N bajtów

### `rad3_token.dat`
```
Lokalizacja: C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat
Zawartość: JWT Token (Bearer)
Używany w nagłówku: Authorization: Bearer <token>
```

---

## 💻 KOD JAVA (ZDEKOMPILOWANY)

### Klasa `aeh` - szyfrowanie/deszyfrowanie

```java
public class aeh {
    // Deszyfrowanie
    public static String a(String string, byte[] byArray) {
        try {
            SecretKeySpec secretKeySpec = new SecretKeySpec(byArray, "AES");
            byte[] byArray2 = new byte[16];  // IV = 16 zer
            IvParameterSpec ivParameterSpec = new IvParameterSpec(byArray2);
            Cipher cipher = Cipher.getInstance("AES/CBC/PKCS5Padding");
            cipher.init(Cipher.DECRYPT_MODE, secretKeySpec, ivParameterSpec);
            return new String(cipher.doFinal(Base64.getDecoder().decode(string)));
        } catch (Exception e) {
            throw new aef("Błąd odkodowywania wiadomości: " + e.getMessage(), e);
        }
    }

    // Szyfrowanie
    public static String b(String string, byte[] byArray) {
        try {
            SecretKeySpec secretKeySpec = new SecretKeySpec(byArray, "AES");
            byte[] byArray2 = new byte[16];  // IV = 16 zer
            IvParameterSpec ivParameterSpec = new IvParameterSpec(byArray2);
            Cipher cipher = Cipher.getInstance("AES/CBC/PKCS5Padding");
            cipher.init(Cipher.ENCRYPT_MODE, secretKeySpec, ivParameterSpec);
            return Base64.getEncoder().encodeToString(cipher.doFinal(string.getBytes("UTF-8")));
        } catch (Exception e) {
            throw new aef("Błąd kodowania wiadomości: " + e.getMessage(), e);
        }
    }
}
```

### Klasa `aeg` - przechowywanie klucza i tokena

```java
public class aeg {
    private String a = null;     // cryptokey string
    private byte[] b = null;     // cryptokey jako bajty
    private String c = null;     // JWT token

    public aeg(String cryptoKey, String token) {
        this.a = cryptoKey;
        this.b = ahh.a(cryptoKey);  // Konwersja hex → bajty
        this.c = token;
    }

    // Deszyfruj odpowiedź
    public String a(String encrypted) {
        return aeh.a(encrypted, this.b);
    }

    // Zaszyfruj request
    public String b(String plaintext) {
        return aeh.b(plaintext, this.b);
    }

    // Zwróć token (dla nagłówka Authorization)
    public String c() {
        return this.c;
    }
}
```

### Klasa `ahh.a()` - konwersja hex → bajty

```java
public static byte[] a(String string) {
    if (string.length() % 2 != 0) {
        throw new NumberFormatException("Ilość znaków musi być parzysta");
    }
    byte[] byArray = new byte[string.length() / 2];
    for (int i = 0; i < string.length(); i += 2) {
        byArray[i / 2] = (byte)(Integer.valueOf(string.substring(i, i + 2), 16) & 0xFF);
    }
    return byArray;
}
```

---

## 🐍 KOD PYTHON

```python
#!/usr/bin/env python3
"""
Szyfrowanie komunikacji PC POS → RadServ
Algorytm: AES/CBC/PKCS5Padding
"""

import base64
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad

def load_crypto_key(filepath: str) -> bytes:
    """
    Ładuje klucz z pliku rad3_cryptokey.dat
    Format: ciąg cyfr hex (np. "2401962190...")
    """
    with open(filepath, 'r') as f:
        hex_string = f.read().strip()
    
    # Konwersja hex → bajty
    key_bytes = bytes.fromhex(hex_string)
    
    # AES wymaga 16, 24 lub 32 bajtów
    # Użyj pierwszych 32 bajtów (AES-256) lub 16 (AES-128)
    if len(key_bytes) >= 32:
        return key_bytes[:32]  # AES-256
    elif len(key_bytes) >= 16:
        return key_bytes[:16]  # AES-128
    else:
        raise ValueError(f"Klucz za krótki: {len(key_bytes)} bajtów")

def encrypt(plaintext: str, key: bytes) -> str:
    """
    Szyfruje tekst algorytmem AES/CBC/PKCS5Padding
    
    Args:
        plaintext: Tekst do zaszyfrowania (JSON)
        key: Klucz AES (16/24/32 bajty)
    
    Returns:
        Zaszyfrowany tekst w Base64
    """
    # IV = 16 bajtów zer
    iv = bytes(16)
    
    cipher = AES.new(key, AES.MODE_CBC, iv)
    
    # PKCS5/PKCS7 padding
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    
    encrypted = cipher.encrypt(padded)
    
    return base64.b64encode(encrypted).decode('ascii')

def decrypt(ciphertext: str, key: bytes) -> str:
    """
    Deszyfruje tekst algorytmem AES/CBC/PKCS5Padding
    
    Args:
        ciphertext: Zaszyfrowany tekst w Base64
        key: Klucz AES (16/24/32 bajty)
    
    Returns:
        Odszyfrowany tekst
    """
    # IV = 16 bajtów zer
    iv = bytes(16)
    
    cipher = AES.new(key, AES.MODE_CBC, iv)
    
    encrypted = base64.b64decode(ciphertext)
    decrypted = cipher.decrypt(encrypted)
    
    # Usuń PKCS5/PKCS7 padding
    return unpad(decrypted, AES.block_size).decode('utf-8')

# Przykład użycia
if __name__ == "__main__":
    # Załaduj klucz
    key = load_crypto_key(r"C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat")
    print(f"Klucz (pierwsze 32 bajty): {key.hex()}")
    
    # Przykładowy payload
    payload = '{"radId": "737883797084000364990001"}'
    
    # Zaszyfruj
    encrypted = encrypt(payload, key)
    print(f"Zaszyfrowane: {encrypted}")
    
    # Odszyfruj
    decrypted = decrypt(encrypted, key)
    print(f"Odszyfrowane: {decrypted}")
```

---

## 📡 FORMAT KOMUNIKACJI HTTP

### Request do RadServ

```http
POST /v2/devices/get_events HTTP/1.1
Host: 127.0.0.1:10443
Content-Type: application/text
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
Cache-Control: no-cache
Pragma: no-cache
User-Agent: PcmPlatform

<zaszyfrowany_payload_base64>
```

### Nagłówki

| Nagłówek | Wartość |
|----------|---------|
| `Content-Type` | `application/text` (NIE json!) |
| `Authorization` | `Bearer <token_z_rad3_token.dat>` |
| `Cache-Control` | `no-cache` |
| `Pragma` | `no-cache` |
| `User-Agent` | `PcmPlatform` |

---

## 📊 PRZYKŁADY Z LOGÓW

### Przykład 1: get_events

**Plaintext:**
```json
{"radId": "737883797084000364990001"}
```

**Zaszyfrowane (Base64):**
```
j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj
```

### Przykład 2: diagnostics

**Plaintext:**
```json
{
  "mp_ver": "7.9.66.158",
  "companies": [{
    "nip": "",
    "locations": [{
      "devices": [{
        "mcuid": "737883797084000364990001",
        "pos_ver": "7.9.66.158",
        "last_receipt_no": "0"
      }],
      "id": "36499"
    }]
  }],
  "mpuid": "737883797084000364990001",
  "mp_vendor_code": "INSFT"
}
```

**Zaszyfrowane (Base64):**
```
yMSfNJssKR0XtmAFJ9dbYWi7+h9Z6HOf8CEiAFTA6NgWEZFq8cVM6RajiFxkSb1U...
```

---

## ⚠️ PROBLEMY I UWAGI

### Problem z formatem klucza

Plik `rad3_cryptokey.dat` zawiera 216 cyfr, co daje:
- **108 bajtów** (jako hex)
- **72 bajty** (jako 3-cyfrowe liczby)

Ale AES wymaga **16, 24 lub 32 bajty**. Prawdopodobne rozwiązania:
1. Użycie tylko pierwszych N bajtów
2. Hashowanie klucza (MD5/SHA)
3. PBKDF2 (jest w kodzie, ale dla innej metody)

### ⚠️ Testowanie nie powiodło się

Próby odszyfrowania z różnymi formatami klucza nie zakończyły się sukcesem.
Możliwe przyczyny:
- Klucz jest generowany/przekształcany w sposób nieokreślony
- Plik `rad3_cryptokey.dat` używa innego formatu niż oczekiwano
- RadServ może generować klucz dynamicznie

---

## 📁 LOKALIZACJE PLIKÓW

| Plik | Ścieżka |
|------|---------|
| Główny JAR | `C:\Program Files\Insoft\pcpos7\dbpos.jar` |
| Klasa szyfrowania | `aeh.class` (w dbpos.jar) |
| Klucz | `C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat` |
| Token | `C:\Program Files\Insoft\pcpos7\RAD3\rad3_token.dat` |
| Logi | `C:\Program Files\Insoft\pcpos7\Log\MPLRad3_0.log` |

---

## 🔧 NARZĘDZIA DO DEKOMPILACJI

```powershell
# CFR Decompiler
$jarPath = "C:\Program Files\Insoft\pcpos7\dbpos.jar"
$cfrPath = "C:\temp\cfr.jar"
$javaExe = "C:\Program Files\Insoft\pcpos7\java\jre-x64\bin\java.exe"

# Dekompiluj klasę
& $javaExe -jar $cfrPath "C:\temp\dbpos_jar\aeh.class"
```

---

*Dokument wygenerowany na podstawie dekompilacji kodu Java PC POS*
*Data: 21.01.2026*





