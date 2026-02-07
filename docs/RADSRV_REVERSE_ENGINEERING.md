# RadServ Reverse Engineering - Dokumentacja

## 🔍 Analiza przeprowadzona: 2026-01-09

### Struktura plików RadServ

```
C:\Program Files (x86)\Comp\radsrv\
├── radsrv32.exe      (2.67 MB) - Główna usługa
├── vrad.exe          (10.77 MB) - GUI/Web interface
├── lua51.dll         (443 KB) - Biblioteka Lua
├── radsrv.config     - Konfiguracja usługi
└── license/          - Licencje OpenSSL, LuaJIT, JSON11, MinGW

C:\rad\
├── config.json       - Konfiguracja serwera
├── config2.json      - Konfiguracja Edge API i środowisk
├── remote_config.json - ZASZYFROWANY (token, dane rejestracyjne)
├── CRYPTO_KEY.txt    - Klucz szyfrowania (AES-256)
├── scripts/          - Skrypty Lua (ZASZYFROWANE)
└── generic/
    └── registration_data.json - ZASZYFROWANY
```

### Algorytmy szyfrowania

#### 1. Szyfrowanie danych (remote_config.json, registration_data.json)
- **Algorytm**: AES-256-GCM (OpenSSL)
- **Klucz**: 256-bit hex w `CRYPTO_KEY.txt`
- **Format**: `0B014A4F415785AD2AC24C237229247DFDAFFE7DC4E302BB3AF029986D98E8BF`
- **Encryption version**: 1

#### 2. Szyfrowanie skryptów Lua
- **Nagłówek**: `75-EB-09-F7` (własny format, nie standardowy LuaJIT)
- **Prawdopodobnie**: XOR lub AES z kluczem wbudowanym w exe

#### 3. JWT (JSON Web Token)
- **Weryfikacja**: RSA (klucz publiczny wbudowany w vrad.exe)
- **Podpisywanie**: Klucz prywatny na serwerze EuroPlatform
- **Issuer**: `comp-ci`

### Wbudowane tokeny testowe (w vrad.exe)

```json
// Token 1 - ważny do 2030-12-04
{
  "exp": 1922738854,
  "iat": 1607378854,
  "iss": "comp-ci",
  "mpuid": "000000000000000000000000"
}

// Token 2 - ważny do 2031-02-01
{
  "exp": 1927678018,
  "iat": 1612318018,
  "iss": "comp-ci",
  "mpuid": "000000000000000000000000"
}
```

**Uwaga**: Te tokeny mają zerowy MPUID - są tylko do testów wewnętrznych.

### Klucz publiczny RSA (weryfikacja JWT)

```
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA32EE97KTiZs2xwGaYVll
dIRYrDt1tJEi2v3EkuqHA7RTKgC7gNS+EfJR6JjW4JXUr8hd2H1Pk8fB9oKimYTc
fUncFA2N3GNGcHuG3PO6IqpcNnLRs0QDVObZf/GXgPFOhYd0nMJuhU9otiYGuRG2
jHUoln21Rl60YoZ/K7ZK0S6V1xxRjWoCqVqm7tu6ckdbsIVHGvXjqODOUc95Kn72
TZFc6YJzIEib0GU1jfWDSyHAUHdQ5Zd/a/iiBumObLWlig+mPDApXDcTK+kXrq0g
```

### Struktura MCUID

```
MCUID: 676773000000000100030001
       ^^^^^^                    - Vendor code (CCI)
             ^^^^^^^^            - Padding/Reserved
                     ^           - POS number
                      ^^^^^^^^   - Location ID + checksum?
```

### Status aktualny

- **MCUID zarejestrowany**: `676773000000000100030001`
- **Środowisko**: EP/TEST
- **Detalista**: "Kontrahent 1", Stokrotkowa 15a, Białystok 15-111
- **Promocje**: 0 (środowisko testowe)
- **Błąd deszyfrowania**: `bad decrypt` w extended_diagnostics

### Endpointy RadServ

#### Menu (HTML)
- `/menu` - Strona główna
- `/menu/diagnostics` - Diagnostyka
- `/menu/promoplus` - Promocje
- `/menu/promoplus/list` - Lista promocji
- `/menu/promoplus/download` - Pobierz promocje
- `/menu/service` - Operacje serwisowe
- `/menu/switch` - Przełączanie środowiska
- `/menu/license` - Licencja

#### API (JSON)
- `/v2/pos/online/promo/calculate` - Oblicz promocje (POST)
- Większość endpointów wymaga ważnego tokenu

### Wnioski bezpieczeństwa

1. **Nie można sfałszować tokena JWT** - klucz prywatny RSA jest tylko na serwerze EuroPlatform
2. **Skrypty Lua są chronione** - własny format szyfrowania
3. **Dane konfiguracyjne są zaszyfrowane** - AES-256-GCM
4. **Token jest per-stanowisko** - każdy pos_num = osobny token

### Jak uzyskać działający token?

1. **Oficjalnie**: Kontakt z EuroCash, rejestracja przez dealera
2. **Test**: Użyj środowiska EP/TEST z location_id bez PIN (np. 10002)
3. **Hack**: Nie możliwy bez klucza prywatnego RSA

---

*Dokumentacja stworzona podczas analizy integracji Nexus POS z EuroPlatform*
