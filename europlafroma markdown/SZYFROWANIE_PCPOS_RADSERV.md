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
