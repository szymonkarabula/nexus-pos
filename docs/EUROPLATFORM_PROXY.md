# EuroPlatform Proxy Server

## Problem
RadServ zwraca błąd `token not found` dla endpointu `/v2/pos/online/promo/calculate` mimo że sklep jest zarejestrowany. Token jest zaszyfrowany w pliku `remote_config.json` i RadServ nie ładuje go do pamięci HTTP handlera.

## Rozwiązanie
**EuroPlatform Proxy** - serwer proxy który:
1. Przechwytuje requesty do RadServ
2. Dla `calculate` - przetwarza lokalnie z symulacją promocji
3. Automatycznie zarządza tokenem JWT
4. Umożliwia rejestrację nowych MPUID

## Architektura

```
┌─────────────┐      HTTP      ┌──────────────────┐      HTTPS     ┌──────────────┐
│  Nexus POS  │ ───────────►  │  EuroPlatform    │ ───────────► │   RadServ    │
│             │   port 10444  │     Proxy        │   port 10443  │   (lokalny)  │
└─────────────┘               └──────────────────┘               └──────────────┘
                                      │
                                      ▼ HTTPS
                              ┌──────────────────┐
                              │  Edge API TEST   │
                              │ europlatform.pl  │
                              └──────────────────┘
```

## Uruchomienie

### Ręcznie:
```bash
cd C:\Users\szymo\Desktop\nexus_pos
node europlatform-proxy.js
```

### Przez .bat:
```bash
scripts\start-europlatform-proxy.bat
```

### Autostart z Nexus:
```bash
scripts\europlatform-proxy-autostart.bat
```

## Endpointy Proxy

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/proxy/status` | GET | Status proxy i tokena |
| `/proxy/register` | GET | Rejestracja nowego MPUID |
| `/proxy/set-token` | POST | Ręczne ustawienie tokena |

## Przykłady użycia

### Status proxy
```bash
curl http://localhost:10444/proxy/status
```
Odpowiedź:
```json
{
  "status": "running",
  "token": "loaded",
  "mcuid": "676773000000000100020777",
  "proxy_port": 10444,
  "radsrv": "rad.mparagon.pl:10443"
}
```

### Calculate promocji
```bash
curl -X POST http://localhost:10444/v2/pos/online/promo/calculate \
  -H "Content-Type: application/json" \
  -d '{"items":[{"ean":"5901234123457","quantity":3,"price":5.99}]}'
```
Odpowiedź:
```json
{
  "success": true,
  "items": [...],
  "total_original": 17.97,
  "total_final": 11.98,
  "total_discount": 5.99,
  "proxy": true
}
```

### Rejestracja nowego MPUID
```bash
curl "http://localhost:10444/proxy/register?location_id=10002&pos_num=123"
```

## Symulacja Promocji (środowisko testowe)

W środowisku EP/TEST nie ma prawdziwych promocji. Proxy symuluje:

1. **Rabat 10%** - EAN zaczynające się od `590*` (ale nie `5901234*`)
2. **2+1 gratis** - EAN zaczynające się od `5901234*` (min. 3 sztuki)

## Integracja z Nexus POS

W `radsrv-client.js` dodano:
- `useProxy` - flaga włączająca proxy (domyślnie `true`)
- `PROXY_URL` - adres proxy (`http://localhost:10444`)
- `getProxyStatus()` - sprawdza status proxy
- `registerViaProxy()` - rejestracja przez proxy

## Plik tokena

Token jest zapisywany w `europlatform-token.json`:
```json
{
  "token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "mcuid": "676773000000000100020777",
  "crypto_key": "02FFF1B8DDD7A63236E89E69DD004CA30905207791A8F31946E8D6AE8A012411",
  "updated": "2026-01-09T18:40:41.000Z"
}
```

## Troubleshooting

### Proxy nie uruchamia się
1. Sprawdź czy Node.js jest zainstalowany: `node --version`
2. Sprawdź czy port 10444 nie jest zajęty: `netstat -an | findstr 10444`

### Token expired
1. Użyj `/proxy/register` aby zarejestrować nowy MPUID
2. Lub ustaw token ręcznie przez `/proxy/set-token`

### RadServ niedostępny
1. Sprawdź czy usługa RADSRV działa
2. Sprawdź wpis `127.0.0.1 rad.mparagon.pl` w hosts

---
*Stworzone podczas reverse engineeringu EuroPlatform - 2026-01-09*
