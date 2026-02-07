# 🔧 Naprawa: Pełne dane statusu połączenia

## 📋 Problem
Użytkownik zgłosił:
- ✅ Stanowisko jest **zarejestrowane** (MCUID widoczny)
- ✅ RadServ **działa** (wersja 3.5.2 widoczna)
- ❌ Status pokazuje **"Brak połączenia"** (powinno być "Aktywne")
- ❌ Dane konfiguracyjne są **puste** (brak ID Lokacji, PIN)

### Analiza problemu:
1. **`RadSrvClient.checkConnection()`** pobierał tylko wersję z `/v2/mp/version`
2. **`/v2/mp/status`** nie zwracał MCUID (lub endpoint nie działa poprawnie)
3. **Pełna diagnostyka HTML** (`/menu/diagnostics`) nie była wykorzystywana w `checkConnection()`
4. **Logika statusu** była błędna - `isConnected` zależało od `isRegistered`

---

## ✅ Rozwiązanie

### 1. Naprawa `RadSrvClient.checkConnection()` w `js/radsrv-client.js`

**PRZED:**
```javascript
async function checkConnection() {
    // Sprawdź /menu
    // Pobierz /v2/mp/version → version
    // Pobierz /v2/mp/status → mcuid (NIE DZIAŁA!)
    
    return {
        available: true,
        version: version,
        mcuid: mcuid,  // ❌ ZAWSZE NULL!
        // ...
    };
}
```

**PO:**
```javascript
async function checkConnection() {
    // Sprawdź /menu
    // Pobierz /v2/mp/version → version
    // Pobierz /v2/mp/status → mcuid
    
    // ✅ NOWE: Jeśli MCUID nie znaleziony w API, pobierz z diagnostyki HTML
    if (!mcuid) {
        console.log('[RadSrvClient] MCUID nie znaleziony w API, pobieram z diagnostyki...');
        try {
            const diagnostics = await getFullDiagnostics();
            if (diagnostics && !diagnostics.error) {
                mcuid = diagnostics.mcuid;
                console.log('[RadSrvClient] MCUID z diagnostyki:', mcuid);
            }
        } catch (e) {
            console.warn('[RadSrvClient] Nie udało się pobrać diagnostyki:', e.message);
        }
    }
    
    return {
        available: true,
        version: version,
        mcuid: mcuid,  // ✅ TERAZ DZIAŁA!
        isRegistered: mcuid && mcuid !== '000000000000000000000000' && mcuid.length > 0
        // ...
    };
}
```

**Kluczowa zmiana:**
- ✅ Fallback do `getFullDiagnostics()` gdy API nie zwraca MCUID
- ✅ Dodano pole `isRegistered` w wyniku
- ✅ Diagnostyka HTML jest najbardziej wiarygodnym źródłem danych

---

### 2. Naprawa logiki statusu w `js/europlatform-status.js`

**PRZED (błędna logika):**
```javascript
if (status.available) {
    connectionData.radsrvVersion = status.version || 'N/A';
    connectionData.mcuid = status.mcuid || connectionData.mcuid;
    connectionData.isRegistered = status.mcuid && status.mcuid !== '000000000000000000000000';
    
    // ❌ BŁĄD: Status "Połączono" TYLKO gdy zarejestrowane
    connectionData.isConnected = connectionData.isRegistered;
    connectionData.lastSyncTime = Date.now();
}
```

**PO (poprawna logika):**
```javascript
if (status.available) {
    // ✅ RadServ odpowiada - STATUS POŁĄCZONO (niezależnie od rejestracji!)
    connectionData.isConnected = true;
    connectionData.radsrvVersion = status.version || 'N/A';
    connectionData.isRegistered = status.isRegistered || false;
    connectionData.lastSyncTime = Date.now();
    
    // Aktualizuj MCUID jeśli dostępny
    if (status.mcuid) {
        connectionData.mcuid = status.mcuid;
        
        // Automatycznie wypełnij numer stanowiska z ostatnich 2 cyfr MCUID
        if (status.mcuid.length >= 2) {
            const posNumFromMcuid = status.mcuid.slice(-2);
            connectionData.posNum = parseInt(posNumFromMcuid, 10).toString();
            addLog(`✓ Numer stanowiska z MCUID: ${connectionData.posNum}`, 'info');
        }
    }
    
    addLog(`✓ RadServ v${status.version || 'N/A'}`, 'success');
    addLog(`✓ Stan rejestracji: ${connectionData.isRegistered ? 'Zarejestrowane' : 'Niezarejestrowane'}`, 
           connectionData.isRegistered ? 'success' : 'warning');
}
```

**Kluczowe zmiany:**
- ✅ `isConnected = true` gdy RadServ odpowiada (niezależnie od rejestracji)
- ✅ `isRegistered` pobierane z `status.isRegistered` (obliczone w `checkConnection()`)
- ✅ Automatyczne wypełnianie numeru stanowiska z MCUID
- ✅ Lepsze logowanie statusu

---

## 📊 Przepływ danych

### Krok 1: Użytkownik otwiera modal EuroPlatform
```
Modal → init() → checkConnectionStatus()
```

### Krok 2: `checkConnectionStatus()` wywołuje `RadSrvClient.checkConnection()`
```javascript
const status = await RadSrvClient.checkConnection();
```

### Krok 3: `checkConnection()` pobiera dane
```
1. Sprawdź /menu (GET) → RadServ odpowiada?
2. Pobierz /v2/mp/version (POST) → version
3. Pobierz /v2/mp/status (POST) → mcuid, promotionsCount, uptime
4. Jeśli MCUID brak → Pobierz /menu/diagnostics (GET) → HTML parsing → mcuid, mpuid, locationId, environment
5. Zwróć: { available, version, mcuid, isRegistered, ... }
```

### Krok 4: `checkConnectionStatus()` aktualizuje UI
```javascript
connectionData.isConnected = true;  // ✅ RadServ odpowiada
connectionData.isRegistered = status.isRegistered;  // ✅ Czy ma MCUID
connectionData.mcuid = status.mcuid;  // ✅ MCUID z diagnostyki
updateStatusIndicator(true);  // ✅ Zielony status
updateStatusDetails();  // ✅ Wypełnij wszystkie pola
```

### Krok 5: `checkConnectionStatus()` wywołuje `getFullDiagnostics()` (drugi raz)
```javascript
const diag = await RadSrvClient.getFullDiagnostics();
// Aktualizuj: MCUID, MPUID, locationId, environment, radsrvVersion
```

---

## 🎯 Rezultat

### Gdy RadServ działa i stanowisko jest zarejestrowane:
```
┌─────────────────────────────────────────────────────┐
│ Status:               ✅ Aktywne                    │
│ Stan rejestracji:     ✅ Zarejestrowane             │
│ MCUID:                737883797084000364990010       │
│ MPUID:                737883797084000364990010       │
│ Numer stanowiska:     10                            │
│                                                      │
│ Dane Konfiguracyjne:                                │
│   Numer EAH:          737883797084                  │
│   ID Lokacji:         003649                        │
│   PIN:                ••••                          │
│   Token:              ✅ Zapisany                   │
│   Vendor Code:        INSFT                         │
└─────────────────────────────────────────────────────┘
```

### Gdy RadServ działa ale stanowisko NIE jest zarejestrowane:
```
┌─────────────────────────────────────────────────────┐
│ Status:               ✅ Aktywne                    │
│ Stan rejestracji:     ❌ Niezarejestrowane          │
│ MCUID:                Brak                          │
│ MPUID:                Nie wygenerowano              │
│                                                      │
│ Dane Konfiguracyjne:                                │
│   Numer EAH:          Nie ustawiono                 │
│   ID Lokacji:         Nie ustawiono                 │
│   PIN:                Nie ustawiono                 │
│   Token:              ❌ Brak                       │
└─────────────────────────────────────────────────────┘
```

### Gdy RadServ NIE działa:
```
┌─────────────────────────────────────────────────────┐
│ Status:               ❌ Brak połączenia            │
│ Stan rejestracji:     ❌ Niezarejestrowane          │
│ MCUID:                Brak                          │
│ MPUID:                Nie wygenerowano              │
└─────────────────────────────────────────────────────┘
```

---

## 🔍 Diagnostyka

### Sprawdzenie w konsoli przeglądarki (F12):
```javascript
// Test 1: Sprawdź połączenie
const status = await RadSrvClient.checkConnection();
console.log('Status:', status);
// Oczekiwany wynik:
// {
//   available: true,
//   version: "3.5.2",
//   mcuid: "737883797084000364990010",
//   isRegistered: true,
//   promotionsCount: 0,
//   uptime: null
// }

// Test 2: Sprawdź diagnostykę
const diag = await RadSrvClient.getFullDiagnostics();
console.log('Diagnostyka:', diag);
// Oczekiwany wynik:
// {
//   mcuid: "737883797084000364990010",
//   mpuid: "737883797084000364990010",
//   locationId: "003649",
//   environment: "EP/PROD",
//   radsrvVersion: "3.5.2",
//   isRegistered: true
// }
```

---

## 📝 Pliki zmodyfikowane

### `js/radsrv-client.js`
- Linia 251-276: Dodano fallback do `getFullDiagnostics()` w `checkConnection()`
- Linia 262-268: Dodano pole `isRegistered` w wyniku

### `js/europlatform-status.js`
- Linia 966-986: Poprawiono logikę `isConnected` i `isRegistered`
- Linia 967: `isConnected = true` gdy RadServ odpowiada (niezależnie od rejestracji)
- Linia 969: `isRegistered` pobierane z `status.isRegistered`

---

## 🧪 Testowanie

### Test 1: RadServ działa, stanowisko zarejestrowane
1. Upewnij się że RadServ działa (https://rad.mparagon.pl:10443/menu)
2. Otwórz modal EuroPlatform → zakładka "Status"
3. **Oczekiwany rezultat:**
   - Status: **"Aktywne"** (zielony)
   - Stan rejestracji: **"✓ Zarejestrowane"** (zielony)
   - MCUID: **widoczny** (np. `737883797084000364990010`)
   - Dane konfiguracyjne: **wypełnione**

### Test 2: RadServ działa, stanowisko NIE zarejestrowane
1. Usuń pliki z `AppData\Roaming\nexus-pos\RAD3\`
2. Restart RadServ
3. Otwórz modal EuroPlatform → zakładka "Status"
4. **Oczekiwany rezultat:**
   - Status: **"Aktywne"** (zielony) ← RadServ odpowiada!
   - Stan rejestracji: **"✗ Niezarejestrowane"** (czerwony)
   - MCUID: **"Brak"**

### Test 3: RadServ NIE działa
1. Zatrzymaj usługę RadServ (`net stop RADSRV`)
2. Otwórz modal EuroPlatform → zakładka "Status"
3. **Oczekiwany rezultat:**
   - Status: **"Brak połączenia"** (czerwony)
   - Stan rejestracji: **"✗ Niezarejestrowane"** (czerwony)

---

## 🎓 Wnioski

### Dlaczego poprzednie rozwiązanie było błędne?
```javascript
// ❌ BŁĄD: Status "Połączono" zależał od rejestracji
connectionData.isConnected = connectionData.isRegistered;
```

**Problem:** RadServ może działać (odpowiadać na requesty) ale stanowisko może być niezarejestrowane.  
**Konsekwencja:** Status pokazywał "Brak połączenia" mimo że RadServ działał.

### Dlaczego nowe rozwiązanie jest poprawne?
```javascript
// ✅ POPRAWNIE: Status "Połączono" zależy od odpowiedzi RadServ
connectionData.isConnected = true;  // Jeśli status.available === true
```

**Logika:**
- **`isConnected`** = Czy RadServ odpowiada? (czy usługa działa?)
- **`isRegistered`** = Czy stanowisko ma MCUID? (czy jest zarejestrowane w systemie?)

**To są DWA NIEZALEŻNE STANY!**

---

**Data naprawy:** 2026-02-01  
**Autor:** AI Assistant  
**Status:** ✅ Gotowe do testowania
