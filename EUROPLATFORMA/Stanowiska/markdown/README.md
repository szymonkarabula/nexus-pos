# 🏪 Stanowiska - Dokumentacja i Odkrycia

Ten folder zawiera dokumentację i odkrycia związane z zarządzaniem stanowiskami kasowymi w kontekście EuroPlatform.

## 📋 Pliki w tym folderze

- `README.md` - ten plik
- `token-manager.js` - **NOWY**: Moduł zarządzania tokenami per stanowisko
- `odkrycia.md` - znalezione informacje o stanowiskach
- `przykłady.md` - przykłady konfiguracji stanowisk
- `problemy.md` - napotkane problemy i rozwiązania
- `mpuid-struktura.md` - struktura identyfikatora mpuid

## 🆕 Nowa funkcjonalność: Zarządzanie tokenami per stanowisko

### `token-manager.js`

Moduł do zarządzania tokenami JWT i kluczami kryptograficznymi dla poszczególnych stanowisk.

#### Struktura folderów

Tokeny są zapisywane w strukturze:
```
{userData}/RAD3/
  ├── stanowisko_1/
  │   ├── rad3_token.dat
  │   └── rad3_cryptokey.dat
  ├── stanowisko_2/
  │   ├── rad3_token.dat
  │   └── rad3_cryptokey.dat
  └── ...
```

#### Główne funkcje

- `getStationNumber()` - Pobiera numer stanowiska z konfiguracji
- `saveToken(token, stationNumber)` - Zapisuje token dla stanowiska
- `saveCryptoKey(cryptoKey, stationNumber)` - Zapisuje klucz kryptograficzny
- `saveStationCredentials(token, cryptoKey, stationNumber)` - Zapisuje oba pliki
- `loadToken(stationNumber)` - Ładuje token stanowiska
- `loadCryptoKey(stationNumber)` - Ładuje klucz stanowiska
- `hasStationCredentials(stationNumber)` - Sprawdza czy stanowisko ma tokeny
- `getRegisteredStations()` - Zwraca listę zarejestrowanych stanowisk

#### Użycie

```javascript
const tokenManager = require('./Stanowiska/token-manager');

// Pobierz numer stanowiska
const stationNumber = await tokenManager.getStationNumber();

// Zapisz tokeny
await tokenManager.saveStationCredentials(token, cryptoKey, stationNumber);

// Odczytaj tokeny
const token = await tokenManager.loadToken(stationNumber);
const key = await tokenManager.loadCryptoKey(stationNumber);

// Sprawdź czy stanowisko ma tokeny
const hasCredentials = await tokenManager.hasStationCredentials(stationNumber);
```

## 🔍 Co dokumentować

1. **MPUID:**
   - Struktura identyfikatora
   - Jak jest generowany
   - Składniki (drukarka, sklep, stanowisko)

2. **Location ID:**
   - Co to jest
   - Jak jest używane
   - Gdzie jest konfigurowane

3. **Konfiguracja:**
   - Pliki konfiguracyjne
   - Parametry stanowiska
   - Synchronizacja z EuroPlatform

4. **Tokeny per stanowisko:**
   - Struktura folderów
   - Zarządzanie tokenami
   - Integracja z rejestracją

## 📚 Źródła informacji

- Analiza z `ANALIZA_PCPOS_RADSERV_EUROPLATFORM.md`
- Dokumentacja z `EUROPLATFORM_PRODUKCJA_README.md`
- Przykłady z konfiguracji PC POS
- Implementacja w `token-manager.js`