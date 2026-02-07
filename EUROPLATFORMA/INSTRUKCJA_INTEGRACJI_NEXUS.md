# 🚀 Instrukcja Integracji EuroPlatform z Nexus POS

**Data aktualizacji:** 31.01.2026  
**Wersja:** 2.0  
**Status:** ✅ PEŁNA INTEGRACJA

---

## 📋 Spis Treści

1. [Przegląd](#przegląd)
2. [Automatyczna Instalacja](#automatyczna-instalacja)
3. [Procedura Rejestracji](#procedura-rejestracji)
4. [Weryfikacja Połączenia](#weryfikacja-połączenia)
5. [Persystencja Sesji](#persystencja-sesji)
6. [Rozwiązywanie Problemów](#rozwiązywanie-problemów)

---

## 🎯 Przegląd

Nexus POS został w pełni zintegrowany z systemem promocji EuroPlatform poprzez lokalną usługę **RadServ 3.5.1**.

### Kluczowe Funkcje

✅ **Automatyczna instalacja RadServ** podczas instalacji Nexusa  
✅ **Intuicyjny modal rejestracji** z pełną diagnostyką  
✅ **Persystencja sesji** - pozostajesz zalogowany po restarcie  
✅ **Weryfikacja połączenia** przez próbne wysłanie paragonu  
✅ **Synchronizacja promocji** w czasie rzeczywistym  
✅ **Obsługa kart lojalnościowych** (Moje Sklepy, ABC, Lewiatan, Groszek)

---

## 🔧 Automatyczna Instalacja

### Podczas Instalacji Nexusa

Instalator Nexus POS automatycznie:

1. **Instaluje RadServ 3.5.1** w trybie cichym
2. **Konfiguruje plik hosts** (`127.0.0.1 rad.mparagon.pl`)
3. **Uruchamia usługę RADSRV** w tle
4. **Weryfikuje instalację** i wyświetla status

### Lokalizacja Instalacji

```
C:\Program Files\RADSRV\
├── config.json          # Konfiguracja lokalna
├── config2.json         # Konfiguracja rozszerzona
├── trace.log            # Logi bieżące
├── scripts/             # Skrypty Lua (zaszyfrowane)
└── logbook/             # Dane o paragonach i promocjach
```

### Ręczna Instalacja (jeśli automatyczna się nie powiodła)

1. Otwórz **Nexus POS**
2. Przejdź do **Ustawienia → EuroPlatform**
3. Kliknij **"Zainstaluj RadServ"**
4. Postępuj zgodnie z instrukcjami instalatora

---

## 📝 Procedura Rejestracji

### Krok 1: Uzyskaj Dane od EuroCash

Zadzwoń do EuroCash: **📞 22 12 91 401**

Podaj:
- **NIP sklepu**
- **Adres lokalizacji**

Otrzymasz:
- **LOCATION_ID** - identyfikator lokacji (np. `36499`)
- **PIN Dealera** - 6-cyfrowy kod (np. `399975`)

### Krok 2: Otwórz Modal EuroPlatform

1. Uruchom **Nexus POS**
2. Przejdź do **Ustawienia → EuroPlatform**
3. Sprawdź status połączenia (powinien być zielony jeśli RadServ działa)

### Krok 3: Zarejestruj Stanowisko

W sekcji **"Rejestracja stanowiska"**:

1. **ID Lokalizacji**: Wpisz otrzymany `LOCATION_ID`
2. **PIN Dealera**: Wpisz otrzymany 6-cyfrowy `PIN`
3. **Numer stanowiska**: Ustaw unikalną liczbę dla tej kasy (domyślnie `1`)
4. Kliknij **"Zarejestruj w EuroPlatform"**

### Krok 4: Czekaj na Rejestrację

System automatycznie:
1. Generuje **MPUID** (unikalny identyfikator stanowiska)
2. Rejestruje stanowisko przez RadServ
3. Otrzymuje **token** i **klucz kryptograficzny**
4. Restartuje RadServ (ok. 20 sekund)
5. Zapisuje dane w bazie Nexusa

### Krok 5: Sprawdź Status

Po rejestracji w sekcji **"Status"** zobaczysz:

- ✅ **RadServ**: v3.5.1
- ✅ **Środowisko**: EP/PROD
- ✅ **MCUID**: Twój unikalny identyfikator (nie same zera)
- ✅ **PUID**: Wygenerowany MPUID
- ✅ **ID Lokacji**: Twój LOCATION_ID
- ✅ **PIN**: ••••••
- ⚠️ **Status Połączenia**: Niezweryfikowane

---

## ✅ Weryfikacja Połączenia

### Dlaczego Weryfikacja Jest Ważna?

Weryfikacja potwierdza, że:
- RadServ poprawnie komunikuje się z EuroPlatform
- Token jest aktywny i ważny
- Stanowisko może wysyłać paragony
- Promocje będą działać poprawnie

### Jak Zweryfikować?

1. W modalu EuroPlatform kliknij **"Zweryfikuj połączenie"**
2. System wyśle **testowy paragon** do EuroPlatform
3. Jeśli sukces, status zmieni się na: **✅ Zweryfikowane**

### Co Się Dzieje Podczas Weryfikacji?

```javascript
// System wysyła testowy paragon:
{
    radId: "737883797084000364990010",  // Twój MPUID
    receipt: [{
        fiscalization: "false",          // Test, nie fiskalizacja
        value: "1.00",                   // Symboliczna kwota
        // ... inne pola
    }],
    receiptDetails: [{
        prodName: "Test weryfikacji",
        price: "1.00",
        quantity: "1.000"
    }]
}
```

Jeśli EuroPlatform przyjmie paragon (status 200), połączenie jest zweryfikowane.

---

## 💾 Persystencja Sesji

### Jak To Działa?

Wszystkie dane rejestracji są zapisywane w **bazie SQLite** Nexusa:

```json
{
  "europlatform": {
    "mpuid": "737883797084000364990010",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "crypto_key": "a1b2c3d4e5f6...",
    "locationId": "36499",
    "pin": "399975",
    "posNum": 1,
    "vendor": "INSFT",
    "registered_at": "2026-01-31T12:00:00.000Z",
    "connectionVerified": true,
    "lastVerified": "2026-01-31T12:05:00.000Z"
  }
}
```

### Co Jest Persystentne?

✅ **MPUID** - identyfikator stanowiska  
✅ **Token** - klucz autoryzacji  
✅ **Klucz kryptograficzny** - do szyfrowania komunikacji  
✅ **Dane lokalizacji** - LOCATION_ID, PIN, numer stanowiska  
✅ **Status weryfikacji** - czy połączenie zostało przetestowane  

### Po Restarcie Komputera

1. Nexus POS automatycznie wczytuje zapisane dane
2. RadServ ładuje swoją konfigurację z `C:\rad\remote_config.json`
3. **Pozostajesz zalogowany** - nie musisz rejestrować się ponownie
4. Promocje działają od razu

### Ponowna Rejestracja

Jeśli chcesz zarejestrować stanowisko ponownie:
1. Wpisz nowe dane w formularzu
2. Kliknij "Zarejestruj w EuroPlatform"
3. Stare dane zostaną nadpisane

---

## 🔍 Rozwiązywanie Problemów

### Problem: RadServ nie jest zainstalowany

**Objawy:**
- Status: ❌ Brak połączenia
- Komunikat: "Sprawdź czy usługa RadServ jest uruchomiona"

**Rozwiązanie:**
1. Otwórz modal EuroPlatform
2. Kliknij "Zainstaluj RadServ" w opcjach zaawansowanych
3. Lub zainstaluj ręcznie: `RAD_SERV_3.5.1_INSTALLER.exe`

### Problem: Błąd rejestracji (HTTP 499)

**Objawy:**
- Komunikat: "Token not found"
- Status: 499

**Przyczyna:** Sklep nie jest zarejestrowany w systemie EuroPlatform

**Rozwiązanie:**
1. Zadzwoń do EuroCash: **22 12 91 401**
2. Upewnij się, że podałeś poprawny NIP i adres
3. Poproś o aktywację lokalizacji
4. Spróbuj ponownie po 24h

### Problem: Błąd rejestracji (HTTP 491)

**Objawy:**
- Komunikat: "Invalid signature"
- Status: 491

**Przyczyna:** Token wygasł lub jest nieprawidłowy

**Rozwiązanie:**
1. Wyczyść poprzednią rejestrację
2. Zarejestruj stanowisko ponownie
3. Zrestartuj RadServ

### Problem: Weryfikacja nie przechodzi

**Objawy:**
- Status połączenia: ❌ Błąd weryfikacji
- Komunikat: "Błąd wysyłania paragonu"

**Rozwiązanie:**
1. Sprawdź czy RadServ działa: `sc query RADSRV`
2. Sprawdź logi RadServ: `C:\rad\trace.log`
3. Zrestartuj RadServ z modalu EuroPlatform
4. Spróbuj ponownie po 30 sekundach

### Problem: Promocje nie działają

**Objawy:**
- Promocje nie są pobierane
- Koszyk nie pokazuje rabatów

**Rozwiązanie:**
1. Sprawdź status połączenia (musi być zweryfikowane)
2. Kliknij "Pobierz promocje" w modalu
3. Sprawdź liczbę promocji w statusie (powinna być > 0)
4. Zrestartuj Nexus POS

### Problem: Po restarcie nie jestem zalogowany

**Objawy:**
- MCUID to same zera: `000000000000000000000000`
- Status: Wymagana rejestracja

**Przyczyna:** RadServ nie załadował konfiguracji

**Rozwiązanie:**
1. Sprawdź czy plik istnieje: `C:\rad\remote_config.json`
2. Zrestartuj usługę RADSRV: `net stop RADSRV && net start RADSRV`
3. Jeśli to nie pomoże, zarejestruj stanowisko ponownie

---

## 📊 Diagnostyka

### Sprawdzenie Statusu RadServ

```powershell
# Sprawdź usługę
Get-Service RADSRV

# Sprawdź port
netstat -ano | findstr "10443"

# Sprawdź logi
Get-Content C:\rad\trace.log -Tail 50
```

### Sprawdzenie Pliku Hosts

```powershell
Get-Content C:\Windows\System32\drivers\etc\hosts | Select-String "rad.mparagon"
```

Powinno zwrócić:
```
127.0.0.1 rad.mparagon.pl
```

### Test Połączenia z RadServ

```powershell
curl https://rad.mparagon.pl:10443/v2/mp/version
```

Powinno zwrócić:
```json
{"version":"3.5.1"}
```

---

## 📞 Kontakt

### Wsparcie EuroCash
- **Telefon:** 22 12 91 401
- **Strona:** https://instalacja.europlatform.pl/rad3

### Wsparcie Nexus POS
- **Email:** support@nexuspos.pl
- **Dokumentacja:** [README_EUROPLATFORMA_RADSRV.md](../README_EUROPLATFORMA_RADSRV.md)

---

## 🎉 Podsumowanie

Po wykonaniu wszystkich kroków:

✅ RadServ jest zainstalowany i działa  
✅ Stanowisko jest zarejestrowane w EuroPlatform  
✅ Połączenie jest zweryfikowane  
✅ Sesja jest persystentna po restarcie  
✅ Promocje działają automatycznie  
✅ Karty lojalnościowe są obsługiwane  

**Gratulacje! Integracja z EuroPlatform jest kompletna! 🎊**

---

*Dokumentacja stworzona dla Nexus POS - Konkurencja dla PC POS*  
*Ostatnia aktualizacja: 31.01.2026*
