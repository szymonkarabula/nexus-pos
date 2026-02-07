# 📋 Wysyłanie paragonów z Nexus do EuroPlatform przez RadServ

## 🏗️ Architektura

```
┌─────────────────┐                      ┌─────────────────┐                      ┌──────────────────┐
│     NEXUS       │      HTTPS/JSON      │     RadServ     │     HTTPS/AES-256    │   EuroPlatform   │
│  (inna sieć)    │ ──────────────────► │  (serwer POS)   │ ──────────────────► │     (chmura)     │
│                 │ ◄────────────────── │  port 10443     │ ◄────────────────── │                  │
└─────────────────┘                      └─────────────────┘                      └──────────────────┘
      │                                         │
      │  Nexus wysyła czysty JSON              │  RadServ szyfruje AES-256
      │  (bez szyfrowania)                     │  i przekazuje do chmury
      │                                         │
      └─────────────────────────────────────────┘
```

**Kluczowa zaleta**: Nexus nie musi znać klucza szyfrowania - RadServ obsługuje całe szyfrowanie.

---

## 🚀 Szybki start

### Na serwerze PC POS (z RadServ):

```powershell
# 1. Uruchom skrypt konfiguracyjny (jako Administrator)
.\scripts\KONFIGURACJA_RADSERV_DLA_NEXUS.bat
```

### Na komputerze z Nexus:

```powershell
# 2. Test połączenia (wstaw IP serwera PC POS)
node scripts/test-europlatform-proxy.js 192.168.1.100
```

---

## ⚙️ Konfiguracja RadServ (ręczna)

### 1. Edytuj `C:\rad\config2.json`:

```json
{
    "server": {
        "address": "0.0.0.0",
        "port": 10443
    }
}
```

### 2. Otwórz port w firewall:

```powershell
netsh advfirewall firewall add rule name="RadServ-Nexus" dir=in action=allow protocol=tcp localport=10443
```

### 3. Zrestartuj RadServ:

```powershell
net stop radsrv
net start radsrv
```

---

## 📡 API Endpointy

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/v2/pos/online/promo/calculate2` | POST | Obliczenie promocji (przed wydrukiem) |
| `/v2/pos/online/promo/confirm` | POST | Potwierdzenie paragonu (po wydruku) |
| `/v2/mp/status` | POST | Sprawdzenie statusu RadServ |

---

## 💻 Użycie w JavaScript (Nexus)

```javascript
const { EuroPlatformProxy } = require('./js/europlatform-proxy.js');

// Konfiguracja
const proxy = new EuroPlatformProxy({
    radservHost: '192.168.1.100',  // IP serwera PC POS
    radservPort: 10443,
    mpuid: '737883797084000364990001',
    printerId: 'EBT2101695501'
});

// Sprawdź połączenie
const connection = await proxy.checkConnection();
if (!connection.success) {
    console.error('Brak połączenia z RadServ!');
}

// Wyślij paragon
const result = await proxy.sendReceipt({
    receiptNumber: 123,
    dailyReportNumber: 552,
    printoutNumber: 30001,
    totalValue: 25.50,
    cashPaid: 25.50,
    items: [
        { name: 'CHLEB', code: '001', quantity: 1, price: 5.50, vat: 'C' },
        { name: 'MLEKO', code: '002', quantity: 2, price: 4.50, vat: 'C' },
        { name: 'MASŁO', code: '003', quantity: 1, price: 11.00, vat: 'C' }
    ]
});

if (result.success) {
    console.log('Paragon wysłany!');
}
```

---

## 📦 Format paragonu

### Wymagane pola:

| Pole | Typ | Opis |
|------|-----|------|
| `receiptNumber` | number | Numer paragonu |
| `totalValue` | number | Suma paragonu |
| `items` | array | Lista pozycji |

### Opcjonalne pola:

| Pole | Typ | Domyślnie |
|------|-----|-----------|
| `dailyReportNumber` | number | 0 |
| `printoutNumber` | number | 0 |
| `cashPaid` | number | = totalValue |
| `printerId` | string | z konfiguracji |
| `fiscalization` | boolean | true |

### Pozycja (item):

| Pole | Typ | Wymagane |
|------|-----|----------|
| `name` | string | ✓ |
| `price` | number | ✓ |
| `quantity` | number | (domyślnie 1) |
| `code` | string | |
| `barcode` | string | |
| `vat` | string | (domyślnie 'C') |
| `discount` | number | (domyślnie 0) |

---

## 🔧 Troubleshooting

### Problem: Connection refused

```
Sprawdź:
1. Czy RadServ działa: net start radsrv
2. Czy port 10443 jest otwarty w firewall
3. Czy config2.json ma "address": "0.0.0.0"
4. Czy podałeś poprawne IP serwera
```

### Problem: Timeout

```
Sprawdź:
1. Połączenie sieciowe między komputerami
2. Czy nie ma blokady na routerze/VPN
3. Logi RadServ: C:\rad\trace.log
```

### Problem: HTTP 400/499

```
Sprawdź:
1. Format danych (wszystkie wartości jako string!)
2. Czy MPUID jest poprawny
3. Logi RadServ
```

---

## 🔐 Bezpieczeństwo

1. **Ogranicz dostęp** - zezwól tylko na IP Nexusa:
   ```powershell
   netsh advfirewall firewall add rule name="RadServ-Nexus" dir=in action=allow protocol=tcp localport=10443 remoteip=192.168.2.100
   ```

2. **VPN** - jeśli komputery są w różnych sieciach

3. **Nie wystawiaj RadServ na Internet!**

---

## 📊 Sprawdzenie logów

```powershell
# Logi RadServ
Get-Content "C:\rad\trace.log" -Tail 50

# Logi PC POS
Get-Content "C:\Program Files\Insoft\pcpos7\Log\MPLRad3_0.log" -Tail 50
```

---

## 📝 Konfiguracja produkcyjna

| Parametr | Wartość |
|----------|---------|
| MPUID | `737883797084000364990001` |
| Printer ID | `EBT2101695501` |
| Location ID | `36499` |
| RadServ Port | `10443` |
| Panel serwisowy | `https://[IP]:10443/menu/service/login` |
| Hasło serwisowe | `202020` |
