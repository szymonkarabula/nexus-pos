# 🔍 ZADANIE: Zbadaj jak PC POS wysyła paragony do EuroPlatform

## Problem
Nexus POS nie może wysyłać paragonów do EuroPlatform bo RadServ zwraca **błąd 499** (token not found).
PC POS (Insoft) na tym komputerze **wysłał paragon** - widać go na stronie EuroPlatform.

**Cel:** Zbadaj jak PC POS komunikuje się z RadServ i jak autoryzuje wysyłanie paragonów.

---

## 📋 Zadania do wykonania

### 1. Znajdź lokalizację RadServ i PC POS

```powershell
# Znajdź gdzie jest RadServ
Get-Service radsrv | Format-List *
Get-Process -Name "vrad*" | Format-List Path
Get-ChildItem "C:\Program Files" -Filter "*rad*" -Directory
Get-ChildItem "C:\Program Files (x86)" -Filter "*rad*" -Directory
Get-ChildItem "C:\EuroCash" -Recurse -ErrorAction SilentlyContinue | Select-Object FullName

# Znajdź gdzie jest PC POS
Get-Process -Name "*pcpos*","*insoft*" | Format-List Path
Get-ChildItem "C:\Program Files" -Filter "*insoft*" -Directory
Get-ChildItem "C:\Program Files (x86)" -Filter "*insoft*" -Directory
Get-ChildItem "C:\Program Files" -Filter "*pcpos*" -Directory
```

### 2. Sprawdź pliki konfiguracyjne RadServ

```powershell
# Gdy znajdziesz folder RadServ, przejrzyj pliki konfiguracyjne:
Get-ChildItem "ŚCIEŻKA_DO_RADSRV" -Recurse | Format-Table Name, Length, LastWriteTime

# Szczególnie interesują nas:
# - config.json
# - config2.json  
# - remote_config.json (zaszyfrowany - zawiera token)
# - CRYPTO_KEY.txt
# - *.json
```

### 3. Sprawdź logi RadServ

```powershell
# Znajdź logi
Get-ChildItem "ŚCIEŻKA_DO_RADSRV" -Filter "*.log" -Recurse
Get-ChildItem "ŚCIEŻKA_DO_RADSRV\logs" -ErrorAction SilentlyContinue

# Przeczytaj ostatnie logi (szukaj informacji o tokenach, paragonach)
Get-Content "ŚCIEŻKA_DO_LOGU" -Tail 200
```

### 4. Monitoruj ruch sieciowy podczas wysyłania paragonu

```powershell
# Uruchom Fiddler lub Wireshark i:
# 1. Otwórz PC POS
# 2. Zrób testową transakcję (paragon)
# 3. Zapisz ruch HTTP/HTTPS

# Lub użyj PowerShell do przechwycenia:
netsh trace start capture=yes tracefile=C:\temp\pcpos_trace.etl
# ... zrób transakcję w PC POS ...
netsh trace stop
```

### 5. Sprawdź jak PC POS wywołuje RadServ API

**Najważniejsze pytania:**
- Czy PC POS wysyła token w nagłówku `Authorization: Bearer ...`?
- Jeśli tak - skąd bierze ten token?
- Czy używa innego endpointu niż `/v2/pos/online/receipts/send_receipt`?
- Czy używa jakiegoś certyfikatu klienta?

### 6. Sprawdź zawartość remote_config.json

```powershell
# Znajdź plik remote_config.json
Get-ChildItem -Path "C:\" -Filter "remote_config.json" -Recurse -ErrorAction SilentlyContinue

# Wyświetl zawartość (będzie zaszyfrowana, ale może są jakieś wskazówki)
Get-Content "ŚCIEŻKA\remote_config.json"
```

### 7. Sprawdź czy jest plik z tokenem

```powershell
# Szukaj plików które mogą zawierać token
Get-ChildItem -Path "C:\" -Filter "*token*.json" -Recurse -ErrorAction SilentlyContinue
Get-ChildItem -Path "C:\ProgramData" -Filter "*.json" -Recurse -ErrorAction SilentlyContinue | Where-Object { $_.Length -lt 10000 }
```

---

## 📝 Co chcemy wiedzieć (odpowiedzi do przekazania)

1. **Gdzie jest zainstalowany RadServ?** (pełna ścieżka)

2. **Zawartość plików konfiguracyjnych:**
   - `config.json`
   - `config2.json`
   - `CRYPTO_KEY.txt` (jeśli istnieje)

3. **Czy w logach RadServ jest informacja o tokenach?**

4. **Jak PC POS autoryzuje się do RadServ?**
   - Czy wysyła token JWT?
   - Czy używa certyfikatu?
   - Czy używa innego mechanizmu?

5. **Jakie nagłówki HTTP wysyła PC POS do RadServ?**

6. **Czy jest jakiś plik z tokenem w formacie plain text?**

---

## 🔧 Szybki test - sprawdź czy RadServ akceptuje tokena z PC POS

```powershell
# Test połączenia z RadServ
Invoke-WebRequest -Uri "https://rad.mparagon.pl:10443/v2/mp/status" -Method POST -Body "{}" -ContentType "application/json" -SkipCertificateCheck

# Sprawdź diagnostykę
Start-Process "https://rad.mparagon.pl:10443/menu/diagnostics"
```

---

## ⚡ Najszybszy sposób

Jeśli masz dostęp do **Fiddler** lub podobnego narzędzia:

1. Uruchom Fiddler z opcją "Decrypt HTTPS"
2. Otwórz PC POS
3. Zrób transakcję (paragon)
4. W Fiddler znajdź request do `rad.mparagon.pl` lub `127.0.0.1:10443`
5. Skopiuj **cały request** z nagłówkami - szczególnie `Authorization`

---

**Przekaż wyniki tego badania, a znajdziemy sposób żeby Nexus też mógł wysyłać paragony!**
