# 🔍 POS Traffic Sniffer

Narzędzia do przechwytywania i analizy komunikacji między:
- **PC POS** (Insoft) 
- **RadServ** (localhost:10443)
- **EuroPlatform** (edge-api.europlatform.pl)

---

## 📋 Zawartość katalogu

| Plik | Opis |
|------|------|
| `START_PROXY.bat` | Uruchamia proxy HTTPS (przechwytuje WSZYSTKO) |
| `START_MONITOR.bat` | Uruchamia monitor logów RadServ |
| `simple_monitor.ps1` | Prosty monitor PowerShell (bez Pythona!) |
| `proxy_sniffer.py` | Główny program proxy |
| `edge_api_sniffer.py` | Monitor Edge API |
| `logs/` | Katalog z logami |

---

## 🚀 Szybki start

### Opcja 1: Prosty monitor (bez Pythona) - NAJŁATWIEJSZY

1. **Kliknij prawym** na `simple_monitor.ps1`
2. Wybierz **"Uruchom za pomocą programu PowerShell"**
3. Wykonaj transakcję w PC POS
4. Obserwuj logi na ekranie

### Opcja 2: Pełne przechwytywanie (wymaga Pythona)

1. **Zainstaluj Python** (jeśli nie masz): https://www.python.org/downloads/
   - Podczas instalacji zaznacz ✅ "Add Python to PATH"

2. **Uruchom proxy:**
   ```
   Kliknij dwukrotnie: START_PROXY.bat
   ```

3. **Zmień konfigurację PC POS** (`pcpos7.conf`):
   ```ini
   Section: MplatformRAD3
       hostname: https://127.0.0.1:10444    # zmień z 10443 na 10444
   
   Section: EuroPlatform  
       hostname: https://127.0.0.1:10444    # zmień z 10443 na 10444
   ```

4. **Uruchom PC POS** i wykonaj transakcję

5. **Sprawdź logi** w katalogu `logs/`

---

## 📁 Struktura logów

Po uruchomieniu proxy, w katalogu `logs/` znajdziesz:

```
logs/
├── traffic_20260121_143052.log   # Log tekstowy (czytelny)
└── traffic_20260121_143052.json  # Log JSON (do analizy)
```

### Przykład logu:

```
[2026-01-21 14:30:52.123] ================================================================================
[2026-01-21 14:30:52.123] 📤 REQUEST #1
[2026-01-21 14:30:52.123]    Method: POST
[2026-01-21 14:30:52.123]    Path: /v2/pos/online/promo/calculate2
[2026-01-21 14:30:52.123]    Headers:
[2026-01-21 14:30:52.123]       Content-Type: application/json
[2026-01-21 14:30:52.123]       🔑 Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
[2026-01-21 14:30:52.123]    Body:
[2026-01-21 14:30:52.123]       {
[2026-01-21 14:30:52.123]         "radId": "737883797084000364990001",
[2026-01-21 14:30:52.123]         "receipt": [...],
[2026-01-21 14:30:52.123]         ...
[2026-01-21 14:30:52.123]       }
[2026-01-21 14:30:52.234] 📥 RESPONSE #1
[2026-01-21 14:30:52.234]    Status: 200
[2026-01-21 14:30:52.234]    Body: {...}
```

---

## 🎯 Co chcemy znaleźć

### 1. Skąd bierze się token?

Szukamy w logach:
- `Authorization: Bearer ...` - token wysyłany do RadServ
- `token` - wszelkie wzmianki o tokenie
- `/v2/auth/registration` - rejestracja urządzenia
- `/v2/auth/confirm` - potwierdzenie rejestracji

### 2. Jak wygląda pełna komunikacja?

Sekwencja typowej transakcji:
```
PC POS → RadServ: POST /v2/pos/online/promo/calculate2 (oblicz promocje)
RadServ → PC POS: 200 OK (lista promocji)

PC POS → RadServ: POST /v2/pos/online/promo/confirm (potwierdź paragon)
RadServ → PC POS: 200 OK

RadServ → EuroPlatform: POST /v2/receipts/send_receipt (wyślij paragon)
EuroPlatform → RadServ: 200 OK
```

### 3. Jak RadServ autoryzuje się do EuroPlatform?

To znajdziemy w logach RadServ (`C:\rad\trace.log`) nie w proxy, bo RadServ sam łączy się z EuroPlatform.

---

## 🔧 Zaawansowane użycie

### Przechwytywanie ruchu RadServ → EuroPlatform

RadServ łączy się z EuroPlatform w tle. Aby to zobaczyć:

1. Uruchom `START_MONITOR.bat` (opcja 1 - monitoruj logi)
2. Szukaj wpisów z `[http-client]`

### Użycie Wireshark

Dla pełnego przechwytywania pakietów SSL:

1. Zainstaluj Wireshark: https://www.wireshark.org/
2. Ustaw zmienną środowiskową dla SSL key log:
   ```
   SSLKEYLOGFILE=C:\temp\ssl-keys.log
   ```
3. W Wireshark: Edit → Preferences → Protocols → TLS → (Pre)-Master-Secret log filename: `C:\temp\ssl-keys.log`
4. Filtr: `tcp.port == 10443 || tcp.port == 443`

---

## ⚠️ Ważne uwagi

1. **Po zakończeniu testów** przywróć oryginalną konfigurację PC POS:
   ```ini
   hostname: https://127.0.0.1:10443
   ```

2. **Proxy wymaga certyfikatu SSL** - zostanie automatycznie wygenerowany przy pierwszym uruchomieniu

3. **Logi mogą zawierać wrażliwe dane** (tokeny, dane transakcji) - usuń je po analizie

4. **Uruchom jako Administrator** jeśli masz problemy z dostępem do plików

---

## 🐛 Rozwiązywanie problemów

### "Python nie jest zainstalowany"
→ Pobierz z https://www.python.org/downloads/ i zaznacz "Add Python to PATH"

### "Błąd certyfikatu SSL"
→ Proxy automatycznie generuje self-signed cert. PC POS może wymagać ignorowania błędów SSL.

### "Connection refused"
→ Sprawdź czy RadServ działa: `Get-Service radsrv`

### "Brak logów"
→ Upewnij się że PC POS łączy się z portem 10444 (proxy) nie 10443 (RadServ bezpośrednio)

---

## 📞 Kontakt

Jeśli znajdziesz coś interesującego w logach, szczególnie:
- Jak generowany jest token
- Jak wygląda rejestracja urządzenia
- Jakie nagłówki są wymagane

...zapisz logi i przekaż do dalszej analizy!

---

*Narzędzia stworzone dla badania integracji Nexus POS z EuroPlatform*
