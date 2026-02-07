# 📚 PRZYKŁADY UŻYCIA - EuroPlatform

## 🎯 Scenariusze Praktyczne

---

## Scenariusz 1: Pełna Automatyzacja (Najbardziej Polecany)

### Użycie:
```bash
node ULTIMATE_FULL_FLOW.js
```

### Kiedy używać:
- Pierwsze uruchomienie systemu
- Test nowej lokacji
- Weryfikacja poprawności integracji
- Demonstracja funkcjonalności

### Co się dzieje:
1. ✅ Szuka wolnego stanowiska (0020-0099)
2. ✅ Rejestruje się automatycznie
3. ✅ Potwierdza autoryzację
4. ✅ Restartuje RadServ
5. ✅ Wysyła diagnostykę
6. ✅ Testuje promocję Milka
7. ✅ Wysyła paragon z rabatem

### Wynik:
```
✅ Stanowisko: 737883797084000364990022
✅ Promocja: 8.00 PLN rabatu
✅ Paragon: Zaakceptowany
⏱️  Czas: 31.4s
```

---

## Scenariusz 2: Ręczny Flow (Krok po Kroku)

### Kiedy używać:
- Debugowanie
- Nauka działania systemu
- Testowanie konkretnych etapów

### Kroki:

#### Krok 1: Rejestracja
```bash
# Zmień MPUID w config.js na wolne stanowisko
node 1_register.js
```

#### Krok 2: Potwierdzenie
```bash
node 2_confirm.js
```

#### Krok 3: Restart
```bash
node 3_restart_radserv.js
# Czekaj ~25s
```

#### Krok 4: Diagnostyka
```bash
node 7_send_diagnostics.js
```

#### Krok 5: Test Promocji
```bash
node 115_milka_final_test.js
```

---

## Scenariusz 3: Test Konkretnego Produktu

### Szablon: test_custom_product.js

```javascript
const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

async function testProduct(ean, name, regularPrice, quantity = 1) {
    const tokenData = JSON.parse(fs.readFileSync(config.getTokenPath(), 'utf8'));
    
    const now = new Date();
    const date = now.toISOString().slice(0,10).replace(/-/g, '.');
    const time = now.toTimeString().slice(0,8);
    const receiptNo = Math.floor(Math.random() * 9999).toString();
    
    // ✅ Format z unit value
    const productName = `${name}{=}szt{=}0{=}${regularPrice}`;
    const totalValue = (parseFloat(regularPrice) * quantity).toFixed(2);
    
    const items = [];
    for (let i = 0; i < quantity; i++) {
        items.push({
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": String(i + 1),
            "price": regularPrice,
            "prodBarcode": ean,
            "prodCode": ean,
            "prodName": productName,
            "quantity": "1.000",
            "receiptNumber": receiptNo,
            "timestampDate": date,
            "timestampTime": time,
            "totalPositions": String(quantity),
            "value": regularPrice,
            "vat": "A"
        });
    }
    
    const calcData = {
        "radId": config.mpuid,
        "receipt": [{
            "cardNumber": "9989123456789",
            "clientCode": "123456789",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "0",
            "printerId": "",
            "printoutNumber": "0",
            "receiptNumber": receiptNo,
            "timestampDate": date,
            "timestampTime": time,
            "totalPositions": String(quantity),
            "value": totalValue
        }],
        "receiptDetails": items,
        "terminalUniqueNumber": config.mpuid
    };
    
    console.log(`🧪 TEST: ${name}`);
    console.log(`   EAN: ${ean}`);
    console.log(`   Cena: ${regularPrice} PLN × ${quantity}`);
    console.log(`   Razem: ${totalValue} PLN\n`);
    
    const encrypted = encryption.encrypt(JSON.stringify(calcData), tokenData.crypto_key);
    
    const options = {
        hostname: config.host,
        port: config.port,
        path: '/v2/pos/online/promo/calculate2',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${tokenData.token}`,
            'User-Agent': 'PcmPlatform'
        }
    };
    
    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    const decrypted = JSON.parse(encryption.decrypt(body, tokenData.crypto_key));
                    const totalDiscount = decrypted.receiptDetails.reduce((sum, item) => 
                        sum + (parseFloat(item.discount) || 0), 0);
                    
                    console.log(`📊 WYNIK:`);
                    console.log(`   Rabat: ${totalDiscount.toFixed(2)} PLN`);
                    if (totalDiscount > 0) {
                        console.log(`   ✅ PROMOCJA AKTYWNA!`);
                        decrypted.receiptDetails.forEach(item => {
                            if (parseFloat(item.discount) > 0) {
                                console.log(`   📌 ${item.discountText}`);
                            }
                        });
                    } else {
                        console.log(`   ❌ Brak promocji dla tego produktu`);
                    }
                    console.log();
                    resolve(decrypted);
                } else {
                    console.error(`❌ Błąd: Status ${res.statusCode}`);
                    reject(new Error(`Status ${res.statusCode}`));
                }
            });
        });
        req.on('error', reject);
        req.write(encrypted);
        req.end();
    });
}

// PRZYKŁADY UŻYCIA:

// Test 1: Milka Bubbly Caramel (2 sztuki)
testProduct('7622210217196', 'MILKA BUBBLY CARAMEL 250G', '21.99', 2);

// Test 2: Ketchup Pudliszki (3 sztuki)
// testProduct('5900783006525', 'KETCHUP PUDLISZKI 450G', '7.99', 3);

// Test 3: Coca-Cola (4 sztuki - 3+1 gratis)
// testProduct('5449000000996', 'COCA-COLA 0.5L', '3.99', 4);
```

### Uruchomienie:
```bash
node test_custom_product.js
```

---

## Scenariusz 4: Test Różnych Kart Lojalnościowych

### test_loyalty_cards.js

```javascript
const testLoyaltyCard = async (cardNumber) => {
    console.log(`🧪 Test karty: ${cardNumber}`);
    
    // Zamień w calcData:
    const calcData = {
        receipt: [{
            cardNumber: cardNumber,
            clientCode: cardNumber.replace(/^998[89]/, '')
        }]
    };
    
    // ... reszta jak w normalnym teście
};

// Testuj różne karty:
await testLoyaltyCard('9989123456789');  // Karta testowa 1
await testLoyaltyCard('9988987654321');  // Karta testowa 2
await testLoyaltyCard('');               // Bez karty
```

---

## Scenariusz 5: Rejestracja Wielu Stanowisk

### register_multiple.js

```javascript
const config = require('./config');

async function registerMultipleStations(count) {
    const baseMpuid = config.mpuid.slice(0, -4);
    const startNum = 20;
    
    for (let i = 0; i < count; i++) {
        const posNum = String(startNum + i).padStart(4, '0');
        const mpuid = `${baseMpuid}${posNum}`;
        
        console.log(`\n🔧 Rejestracja stanowiska ${mpuid}...`);
        
        // Zmień config tymczasowo
        config.mpuid = mpuid;
        
        try {
            await require('./1_register')();
            await require('./2_confirm')();
            console.log(`✅ Stanowisko ${mpuid} zarejestrowane!`);
        } catch (e) {
            console.error(`❌ Błąd dla ${mpuid}: ${e.message}`);
        }
        
        await new Promise(r => setTimeout(r, 1000)); // Delay 1s
    }
    
    console.log('\n✅ Rejestracja zakończona!');
}

// Zarejestruj 5 stanowisk (0020-0024)
registerMultipleStations(5);
```

---

## Scenariusz 6: Monitoring Promocji (Cron Job)

### monitor_promotions.js

```javascript
const schedule = require('node-schedule');

// Sprawdzaj promocje co godzinę
schedule.scheduleJob('0 * * * *', async () => {
    console.log(`\n⏰ ${new Date().toISOString()} - Sprawdzanie promocji...`);
    
    const products = [
        { ean: '7622210217196', name: 'MILKA', price: '21.99' },
        { ean: '5900783006525', name: 'KETCHUP', price: '7.99' },
        { ean: '5449000000996', name: 'COCA-COLA', price: '3.99' }
    ];
    
    for (const product of products) {
        const result = await testProduct(product.ean, product.name, product.price, 2);
        
        // Zapisz do logu jeśli znaleziono promocję
        if (result.totalDiscount > 0) {
            fs.appendFileSync('promotions_log.txt', 
                `${new Date().toISOString()} - ${product.name}: ${result.totalDiscount} PLN\n`
            );
        }
    }
});

console.log('📡 Monitoring promocji uruchomiony (co godzinę)');
```

---

## Scenariusz 7: Integracja z Nexus POS

### W main.js dodaj:

```javascript
// Import
const europlatform = require('./EUROPLATFORMA/Gotowe skrypty/ULTIMATE_FULL_FLOW');

// Przy pierwszym uruchomieniu:
if (!localStorage.getItem('europlatform_mpuid')) {
    console.log('🚀 Pierwsza konfiguracja EuroPlatform...');
    const result = await europlatform.runUltimateFlow();
    if (result.success) {
        localStorage.setItem('europlatform_mpuid', result.mpuid);
        localStorage.setItem('europlatform_token', JSON.stringify(result.tokenData));
    }
}

// Przy wysyłaniu paragonu:
async function sendReceipt(items, totalAmount) {
    const mpuid = localStorage.getItem('europlatform_mpuid');
    const tokenData = JSON.parse(localStorage.getItem('europlatform_token'));
    
    // 1. Calculate2 (sprawdź promocje)
    const calcResult = await calculatePromotions(items, mpuid, tokenData);
    
    // 2. Fiskalizuj (drukarka fiskalna)
    const fiscalData = await printFiscalReceipt(calcResult.receiptDetails);
    
    // 3. Confirm (wyślij do chmury z danymi fiskalnymi)
    await confirmPromotion(calcResult.onlineRequestId, fiscalData, tokenData);
}
```

---

## Scenariusz 8: Debugging

### debug_flow.js

```javascript
const DEBUG = true;

function log(step, data) {
    if (DEBUG) {
        console.log(`\n🔍 [DEBUG] ${step}:`);
        console.log(JSON.stringify(data, null, 2));
    }
}

// W każdym kroku:
log('REQUEST calculate2', calcData);
const res = await request('/v2/pos/online/promo/calculate2', calcData);
log('RESPONSE calculate2', JSON.parse(decrypt(res.body)));
```

### Sprawdź logi RadServ:
```powershell
Get-Content "C:\rad\trace.log" -Tail 100 | Select-String "calculate2|discount|error"
```

---

## 🎯 Najlepsze Praktyki

### 1. Zawsze używaj REGULARNYCH cen
```javascript
✅ price: "21.99"  // Cena SKU z bazy
❌ price: "15.99"  // Cena po rabacie
```

### 2. Dodawaj unit value do nazwy
```javascript
const prodName = `${baseName}{=}szt{=}0{=}${price}`;
```

### 3. Zapisuj tokeny
```javascript
fs.writeFileSync(`tokens/station_${mpuid}.json`, JSON.stringify(tokenData));
```

### 4. Obsługuj błędy gracefully
```javascript
try {
    await calculate2();
} catch (e) {
    if (e.message.includes('ECONNRESET')) {
        // Normalne przy restarcie
    } else {
        console.error('Rzeczywisty błąd:', e);
    }
}
```

### 5. Cache'uj odpowiedzi calculate2
```javascript
const cacheKey = items.map(i => i.ean).join('-');
if (cache.has(cacheKey)) {
    return cache.get(cacheKey);
}
```

---

## 📞 Pomoc

### Problem z promocjami?
1. Sprawdź czy wysyłasz REGULARNE ceny
2. Sprawdź format prodName (z unit value)
3. Sprawdź kartę lojalnościową
4. Sprawdź logi RadServ

### Problem z rejestracją?
1. Sprawdź czy RadServ działa (`https://127.0.0.1:10443`)
2. Sprawdź Location ID i PIN
3. Spróbuj innego MPUID
4. Zrestartuj RadServ

### Problem z tokenem?
1. Usuń stary token: `rm tokens/station_*.json`
2. Zarejestruj ponownie: `node 1_register.js`
3. Zrestartuj RadServ

---

**Koniec Przykładów**

*Więcej informacji w RAPORT_EUROPLATFORM_FULL_SUCCESS.md*
