const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * ========================================================
 * TEST C: PEŁNE PORÓWNANIE - oba warianty
 * ========================================================
 * Uruchamia oba testy i porównuje wyniki
 * 
 * HIPOTEZA: EuroPlatforma dla promocji "PromoMix" wymaga osobnych pozycji,
 * a nie jednej pozycji z ilością > 1
 * 
 * Karta lojalnościowa PEŁNA: 9989005870768
 * Karta lojalnościowa POŁOWICZNA: 9989003072317
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// USTAWIENIA TESTU
const LOYALTY_CARD = '9989005870768'; // Pełne rabaty
// const LOYALTY_CARD = '9989003072317'; // Połowiczne rabaty

const PRODUCT_EAN = '7613036090650';
const PRODUCT_NAME = 'WAFEL PRINCESSA KLASYCZNA 41g';
const PRODUCT_PRICE = '2.29';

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

async function runTest(testName, receiptDetails, totalPositions, totalValue) {
    const tokenData = loadToken();
    
    const date = new Date().toISOString().slice(0,10).replace(/-/g, '.');
    const time = new Date().toTimeString().slice(0,8);
    const receiptNo = testName + '_' + Math.floor(Math.random() * 10000);
    
    // Update receiptNumber in all details
    receiptDetails = receiptDetails.map(d => ({
        ...d,
        receiptNumber: receiptNo,
        timestampDate: date,
        timestampTime: time
    }));
    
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
            "totalPositions": totalPositions.toString(),
            "value": totalValue
        }],
        "receiptDetails": receiptDetails,
        "terminalUniqueNumber": config.mpuid
    };

    const payload = JSON.stringify(calcData);
    const encryptedBody = encryption.encrypt(payload, tokenData.crypto_key);

    const res = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedBody, tokenData.token);
    
    if (res.status === 200) {
        const decrypted = encryption.decrypt(res.body, tokenData.crypto_key);
        const responseData = JSON.parse(decrypted);
        
        let totalDiscount = 0;
        let finalValue = 0;
        
        responseData.receiptDetails.forEach((item) => {
            totalDiscount += parseFloat(item.discount || 0);
            finalValue += parseFloat(item.value || 0);
        });
        
        return {
            success: true,
            totalDiscount: totalDiscount.toFixed(2),
            finalValue: finalValue.toFixed(2),
            details: responseData.receiptDetails
        };
    } else {
        return { success: false, error: res.status };
    }
}

async function comparison() {
    console.log('\n========================================================');
    console.log('TEST C: PORÓWNANIE - quantity=4 vs 4 osobne pozycje');
    console.log('========================================================\n');
    console.log(`📦 Produkt: ${PRODUCT_NAME}`);
    console.log(`📦 EAN: ${PRODUCT_EAN}`);
    console.log(`📦 Cena jednostkowa: ${PRODUCT_PRICE} PLN`);
    console.log(`💳 Karta lojalnościowa: ${LOYALTY_CARD}\n`);
    
    const totalValue = (parseFloat(PRODUCT_PRICE) * 4).toFixed(2);
    const unitValue = parseFloat(PRODUCT_PRICE).toFixed(2);
    
    // =============== WARIANT A: 1 pozycja z quantity=4 ===============
    console.log('🧪 WARIANT A: 1 pozycja z quantity=4...');
    const detailsA = [{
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
        "quantity": "4.000",
        "totalPositions": "1",
        "value": totalValue,
        "vat": "A"
    }];
    
    const resultA = await runTest('A', detailsA, 1, totalValue);
    
    // =============== WARIANT B: 4 osobne pozycje z quantity=1 ===============
    console.log('🧪 WARIANT B: 4 osobne pozycje z quantity=1...');
    const detailsB = [];
    for (let i = 1; i <= 4; i++) {
        detailsB.push({
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": i.toString(),
            "price": PRODUCT_PRICE,
            "prodBarcode": PRODUCT_EAN,
            "prodCode": PRODUCT_EAN,
            "prodName": PRODUCT_NAME,
            "quantity": "1.000",
            "totalPositions": "4",
            "value": unitValue,
            "vat": "A"
        });
    }
    
    const resultB = await runTest('B', detailsB, 4, totalValue);
    
    // =============== WYNIKI ===============
    console.log('\n========================================================');
    console.log('📊 WYNIKI PORÓWNANIA');
    console.log('========================================================\n');
    
    const expectedPrice = (4 * 1.14).toFixed(2); // 4.56 PLN
    
    console.log('WARIANT A (1 pozycja, quantity=4):');
    if (resultA.success) {
        console.log(`   💰 Rabat: ${resultA.totalDiscount} PLN`);
        console.log(`   💵 Do zapłaty: ${resultA.finalValue} PLN`);
        console.log(`   ${Math.abs(parseFloat(resultA.finalValue) - parseFloat(expectedPrice)) < 0.01 ? '✅' : '❌'} Oczekiwane: ${expectedPrice} PLN`);
    } else {
        console.log(`   ❌ Błąd: ${resultA.error}`);
    }
    
    console.log('\nWARIANT B (4 pozycje, quantity=1):');
    if (resultB.success) {
        console.log(`   💰 Rabat: ${resultB.totalDiscount} PLN`);
        console.log(`   💵 Do zapłaty: ${resultB.finalValue} PLN`);
        console.log(`   ${Math.abs(parseFloat(resultB.finalValue) - parseFloat(expectedPrice)) < 0.01 ? '✅' : '❌'} Oczekiwane: ${expectedPrice} PLN`);
    } else {
        console.log(`   ❌ Błąd: ${resultB.error}`);
    }
    
    console.log('\n========================================================');
    console.log('🔍 WNIOSEK:');
    
    if (resultA.success && resultB.success) {
        const discountA = parseFloat(resultA.totalDiscount);
        const discountB = parseFloat(resultB.totalDiscount);
        
        if (discountB > discountA) {
            console.log('   ⚡ WARIANT B (4 osobne pozycje) daje WIĘKSZY rabat!');
            console.log('   ⚡ Nexus powinien wysyłać produkty jako osobne pozycje!');
        } else if (discountA > discountB) {
            console.log('   ⚡ WARIANT A (1 pozycja z quantity) daje większy rabat');
            console.log('   ⚡ Obecne rozwiązanie jest prawidłowe');
        } else {
            console.log('   ⚡ Oba warianty dają taki sam rabat');
        }
        
        if (discountA === 0 && discountB === 0) {
            console.log('\n   ⚠️ UWAGA: Brak rabatu w obu wariantach!');
            console.log('   Możliwe przyczyny:');
            console.log('   - Promocja może nie być aktywna');
            console.log('   - Cena bazowa może być inna niż przyjęta');
            console.log('   - Problem z kartą lojalnościową');
        }
    }
    
    console.log('========================================================\n');
    
    // Wypisz szczegóły odpowiedzi dla debug
    console.log('\n--- SZCZEGÓŁY WARIANT A ---');
    if (resultA.success && resultA.details) {
        resultA.details.forEach((d, i) => {
            console.log(`Pozycja ${i+1}: qty=${d.quantity}, price=${d.price}, value=${d.value}, discount=${d.discount}`);
            if (d.discountText) console.log(`   discountText: ${d.discountText}`);
        });
    }
    
    console.log('\n--- SZCZEGÓŁY WARIANT B ---');
    if (resultB.success && resultB.details) {
        resultB.details.forEach((d, i) => {
            console.log(`Pozycja ${i+1}: qty=${d.quantity}, price=${d.price}, value=${d.value}, discount=${d.discount}`);
            if (d.discountText) console.log(`   discountText: ${d.discountText}`);
        });
    }
}

comparison().catch(console.error);
