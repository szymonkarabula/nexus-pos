const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * ========================================================
 * TEST: PRINCESSA z różnymi cenami
 * ========================================================
 * Aby znaleźć problem, musimy wiedzieć jaką cenę ma produkt w systemie.
 * 
 * UŻYCIE:
 *   node TEST_PRINCESSA_CENA.js [cena]
 * 
 * PRZYKŁADY:
 *   node TEST_PRINCESSA_CENA.js 2.29
 *   node TEST_PRINCESSA_CENA.js 1.99
 *   node TEST_PRINCESSA_CENA.js 2.50
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CENA = process.argv[2] || '2.29';
const PRODUCT_EAN = '7613036090650';
const LOYALTY_CARD = '9989005870768';
const MPUID = '737883797084000364990031';

function loadToken() {
    const tokenPath = `${config.tokenDir}/station_${MPUID}.json`;
    return JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
}

function request(path, method, data, token) {
    const options = {
        hostname: config.host,
        port: config.port,
        path: path,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${token}`,
            'Content-Length': Buffer.byteLength(data)
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function test() {
    console.log('\n========================================================');
    console.log('TEST PRINCESSA Z RÓŻNYMI CENAMI');
    console.log('========================================================\n');
    
    console.log(`Testuję cenę: ${CENA} PLN`);
    console.log(`EAN: ${PRODUCT_EAN}`);
    console.log(`Karta: ${LOYALTY_CARD}`);
    console.log('');
    
    const tokenData = loadToken();
    const date = new Date().toISOString().slice(0,10).replace(/-/g, '.');
    const time = new Date().toTimeString().slice(0,8);
    const receiptNo = 'PRICE_' + Math.floor(Math.random() * 10000);
    
    const totalValue = (4 * parseFloat(CENA)).toFixed(2);
    
    // 1 pozycja z quantity=4 (jak Nexus)
    const calcData = {
        "radId": MPUID,
        "receipt": [{
            "cardNumber": LOYALTY_CARD,
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "0",
            "fiscalization": "false",
            "printerId": "",
            "printoutNumber": "0",
            "receiptNumber": receiptNo,
            "timestampDate": date,
            "timestampTime": time,
            "totalPositions": "1",
            "value": totalValue
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": parseFloat(CENA).toFixed(2),
            "prodBarcode": PRODUCT_EAN,
            "prodCode": PRODUCT_EAN,
            "prodName": `WAFEL PRINCESSA KLASYCZNA 41g{=}szt{=}0{=}${parseFloat(CENA).toFixed(2)}`,
            "quantity": "4.000",
            "receiptNumber": receiptNo,
            "timestampDate": date,
            "timestampTime": time,
            "totalPositions": "1",
            "value": totalValue,
            "vat": "A"
        }],
        "terminalUniqueNumber": MPUID
    };

    console.log('📤 Wysyłam do EuroPlatformy...');
    
    const payload = JSON.stringify(calcData);
    const encryptedBody = encryption.encrypt(payload, tokenData.crypto_key);

    const res = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedBody, tokenData.token);
    
    if (res.status === 200) {
        const decrypted = encryption.decrypt(res.body, tokenData.crypto_key);
        const result = JSON.parse(decrypted);
        
        const detail = result.receiptDetails[0];
        const discount = parseFloat(detail.discount);
        const finalValue = parseFloat(detail.value);
        
        console.log('\n📊 WYNIKI:');
        console.log(`   Cena przed: ${totalValue} PLN (4 x ${CENA})`);
        console.log(`   Rabat: ${discount.toFixed(2)} PLN`);
        console.log(`   Cena po: ${finalValue.toFixed(2)} PLN`);
        console.log(`   Cena jednostkowa po rabacie: ${(finalValue / 4).toFixed(2)} PLN`);
        
        const expectedFinal = 4 * 1.14;
        console.log(`\n   Oczekiwana cena końcowa: ${expectedFinal.toFixed(2)} PLN`);
        
        if (Math.abs(finalValue - expectedFinal) < 0.02) {
            console.log('   ✅ PROMOCJA DZIAŁA PRAWIDŁOWO!');
        } else {
            console.log(`   ⚠️ Różnica: ${(finalValue - expectedFinal).toFixed(2)} PLN`);
        }
        
        if (detail.discountText) {
            console.log(`   Tekst promocji: "${detail.discountText}"`);
        }
        
        console.log('\n========================================================');
        console.log('SYMULACJA NEXUSA:');
        console.log('========================================================');
        console.log('Nexus odbiera odpowiedź i oblicza nową cenę jednostkową:');
        console.log(`   detail.value = ${detail.value}`);
        console.log(`   quantity = 4`);
        console.log(`   newPrice = ${detail.value} / 4 = ${(finalValue / 4).toFixed(2)} PLN`);
        console.log(`\nJeśli Nexus nie pokazuje rabatu, sprawdź:`);
        console.log('   1. Czy karta lojalnościowa jest zeskanowana?');
        console.log('   2. Logi [EuroPlatform] w konsoli DevTools (F12)');
        console.log('   3. Czy EuroPlatforma jest włączona w ustawieniach?');
        
    } else {
        console.error(`❌ Błąd: ${res.status}`);
    }
}

test().catch(console.error);
