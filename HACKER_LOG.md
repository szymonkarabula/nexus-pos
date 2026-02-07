# 🏴‍☠️ EuroPlatform Hacker Log & Protocol

**Status:** ✅ API Przyjmuje Paragony (200 OK)  
**Problem:** Dashboard nie wyświetla paragonów (wymaga poprawnej diagnostyki/statusu "Green")

---

## 1. Co Zrobiliśmy (Osiągnięcia)

1.  **Odkrycie Prawdziwego API:**
    *   RadServ to tylko proxy. Prawdziwe API jest na `edge-api.europlatform.pl`.
    *   Endpoint paragonów w chmurze to `/receipts/send_receipt` (a nie `/v2/pos/online/...` jak w RadServ).

2.  **Implementacja Protokołu (Node.js):**
    *   Napisaliśmy własnego klienta HTTP, który pomija RadServ.
    *   Zaimplementowaliśmy szyfrowanie **AES-256-CBC** (wymagane przez chmurę).
    *   Generujemy poprawne MPUID dla Nexus/CCI (`676773...`).

3.  **Sukcesy:**
    *   ✅ Rejestracja bezpośrednia w chmurze (dostajemy Token i Klucz).
    *   ✅ Wysyłka paragonów (Serwer odpowiada `requestAccepted: true`).
    *   ✅ Masowa wysyłka (test 10 paragonów przeszedł pomyślnie).

## 2. Co Dostałem (Wyniki)

*   **Rejestracja:**
    ```json
    {
      "token": "eyJhbGciOiJIUzI1NiJ9...",
      "crypto_key": "92FCA685..."
    }
    ```
*   **Wysyłka Paragonu:**
    ```json
    {
      "requestAccepted": true,
      "onlineRequestId": "..."
    }
    ```

## 3. Instrukcja dla Drugiego Cursora (PC POS)

Skopiuj poniższy kod do pliku `direct_sender.js` na komputerze z PC POS. Uruchom go przez `node direct_sender.js`.
To pozwoli Ci wysłać paragon bezpośrednio z tamtej maszyny, używając jej credentials (jeśli je masz) lub rejestrując nową "wirtualną" kasę.

### Kod do skopiowania (Minimalny Sender):

```javascript
const https = require('https');
const crypto = require('crypto');

// KONFIGURACJA
const HOST = 'edge-api.europlatform.pl';
const LOCATION_ID = 36499; // Zmień na właściwe
const PIN = '399975';      // Zmień na właściwe

// FUNKCJE SZYFRUJĄCE
function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.alloc(16, 0); // IV to same zera!
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function decrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.alloc(16, 0);
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(text, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

async function run() {
    // 1. REJESTRACJA (Generujemy losowe MPUID dla CCI)
    const posNum = Math.floor(Math.random() * 900) + 100;
    const mpuid = `676773000000000${LOCATION_ID}${posNum}`; 
    
    console.log(`Rejestracja MPUID: ${mpuid}`);
    
    const regData = JSON.stringify({
        mp_vendor_code: "CCI",
        mpuid: mpuid,
        location_id: LOCATION_ID,
        source: "rad3",
        pin: PIN
    });

    // Wykonaj request rejestracyjny...
    // (Tu wstaw funkcję request HTTP POST do /v2/auth/registration)
    // ...
    
    // 2. WYSYŁKA PARAGONU
    // Użyj endpointu: /receipts/send_receipt
    // Content-Type: application/text
    // Body: Zaszyfrowany JSON paragonu
}
```

---

## 4. Analiza PC POS (Ze zdjęcia)

Dane z Twojego zdjęcia (działający PC POS):
*   **MPUID:** `737883797084000364990001`
*   **Vendor Prefix:** `737883797084` (To jest kod ASCII dla "INSOFT")
*   **Wersja:** `3.5.2`
*   **Status:** Zielony (Aktywny)

**Wniosek:** Aby Nexus POS był widoczny w dashboardzie tak samo jak PC POS, musimy:
1.  Użyć Vendor Code `INSOFT` (lub sprawić by `CCI` przeszło diagnostykę).
2.  Wysłać poprawną diagnostykę (to ona zapala "zielone światło").

**Plan na teraz:** Uruchomię skrypt, który spróbuje zarejestrować się jako `INSOFT` używając MPUID z Twojego zakresu (`...0002`), zgadując parametr `source`, którego wcześniej brakowało.
