const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * ========================================================
 * TEST A: 4 takie same wafle Princessa jako JEDNA pozycja z quantity=4
 * ========================================================
 * Hipoteza: Tak Nexus obecnie wysyła dane do EuroPlatformy
 * EAN: 7613036090650 (WAFEL PRINCESSA KLASYCZNA 41g)
 * Promocja: 1,14 zł/szt. przy zakupie 4 szt.
 * 
 * Karta lojalnościowa PEŁNA: 9989005870768
 * Karta lojalnościowa POŁOWICZNA: 9989003072317
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// USTAWIENIA TESTU
const LOYALTY_CARD = '9989005870768'; // Pełne rabaty
// const LOYALTY_CARD = '9989003072317'; // Połowiczne rabaty
// const LOYALTY_CARD = ''; // Bez karty

const PRODUCT_EAN = '7613036090650';
const PRODUCT_NAME = 'WAFEL PRINCESSA KLASYCZNA 41g';
const PRODUCT_PRICE = '2.29'; // Cena regularna (przykładowa)
const QUANTITY = '4.000'; // 4 sztuki jako quantity

function loadToken() {
    const path = config.getTokenPath();
    if (!fs.existsSync(path)) throw new Error('Brak tokenu. Uruchom 1_register.js');
    return JSON.parse(fs.readFileSync(path, 'utf8'));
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

async function testA() {
    console.log('\n========================================================');
    console.log('TEST A: 4 takie same Princessa jako JEDNA pozycja (quantity=4)');
    console.log('========================================================\n');
    console.log(`📦 Produkt: ${PRODUCT_NAME}`);
    console.log(`📦 EAN: ${PRODUCT_EAN}`);
    console.log(`📦 Cena jednostkowa: ${PRODUCT_PRICE} PLN`);
    console.log(`📦 Ilość: ${QUANTITY}`);
    console.log(`💳 Karta lojalnościowa: ${LOYALTY_CARD || 'BRAK'}\n`);
    
    try {
        const tokenData = loadToken();
        
        const date = new Date().toISOString().slice(0,10).replace(/-/g, '.');
        const time = new Date().toTimeString().slice(0,8);
        const receiptNo = 'TEST_A_' + Math.floor(Math.random() * 10000);
        
        const totalValue = (parseFloat(PRODUCT_PRICE) * parseFloat(QUANTITY)).toFixed(2);
        
        // KLUCZOWY FORMAT: 1 pozycja z quantity=4
        const calcData = {
            "radId": config.mpuid,
            "receipt": [{
                "cardNumber": LOYALTY_CARD,
                "cash": "0.00",
                "currency": "PLN\t\t2\tkasjer\t\t",
                "dailyReportNumber": "0",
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
                "price": PRODUCT_PRICE,
                "prodBarcode": PRODUCT_EAN,
                "prodCode": PRODUCT_EAN,
                "prodName": PRODUCT_NAME,
                "quantity": QUANTITY,  // <-- TU JEST 4.000
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": "1",
                "value": totalValue,
                "vat": "A"
            }],
            "terminalUniqueNumber": config.mpuid
        };

        console.log('📤 Wysyłam Calculate2...');
        console.log('📋 Payload (receiptDetails):', JSON.stringify(calcData.receiptDetails, null, 2));
        
        const payload = JSON.stringify(calcData);
        const encryptedBody = encryption.encrypt(payload, tokenData.crypto_key);

        const res = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedBody, tokenData.token);
        console.log(`\n📥 Status odpowiedzi: ${res.status}`);
        
        if (res.status === 200) {
            const decrypted = encryption.decrypt(res.body, tokenData.crypto_key);
            const responseData = JSON.parse(decrypted);
            
            console.log('\n--- PEŁNA ODPOWIEDŹ (Odszyfrowana) ---');
            console.log(JSON.stringify(responseData, null, 2));
            console.log('--------------------------------------\n');
            
            // Analiza wyników
            let totalDiscount = 0;
            let finalValue = 0;
            
            console.log('📊 ANALIZA WYNIKÓW:');
            responseData.receiptDetails.forEach((item, idx) => {
                const disc = parseFloat(item.discount || 0);
                const val = parseFloat(item.value || 0);
                totalDiscount += disc;
                finalValue += val;
                
                console.log(`   Pozycja ${idx + 1}: ${item.prodName}`);
                console.log(`      - Ilość: ${item.quantity}`);
                console.log(`      - Cena jednostkowa: ${item.price} PLN`);
                console.log(`      - Wartość: ${item.value} PLN`);
                console.log(`      - Rabat: ${item.discount} PLN`);
                if (item.discountText) {
                    console.log(`      - Tekst rabatu: ${item.discountText}`);
                }
                console.log('');
            });
            
            console.log('💰 PODSUMOWANIE:');
            console.log(`   Wartość przed rabatem: ${totalValue} PLN`);
            console.log(`   Łączny rabat: ${totalDiscount.toFixed(2)} PLN`);
            console.log(`   Do zapłaty: ${finalValue.toFixed(2)} PLN`);
            
            const expectedPrice = 4 * 1.14; // 4.56 PLN (oczekiwana cena po promocji)
            console.log(`   Oczekiwana cena po promocji: ${expectedPrice.toFixed(2)} PLN`);
            
            if (Math.abs(finalValue - expectedPrice) < 0.01) {
                console.log('\n🎉 SUKCES! Cena zgodna z oczekiwaną promocją!');
            } else if (totalDiscount > 0) {
                console.log('\n⚠️ Jest rabat, ale nie zgodny z oczekiwaną promocją');
            } else {
                console.log('\n❌ BRAK RABATU! Promocja nie zadziałała.');
            }
            
        } else {
            console.error('❌ Błąd API:', res.status);
            console.log('Body:', res.body);
        }
    } catch (e) {
        console.error('❌ Błąd:', e.message);
        console.error(e.stack);
    }
}

testA();
