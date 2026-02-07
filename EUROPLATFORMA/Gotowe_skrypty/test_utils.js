const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * Narzędzie pomocnicze do testowania promocji.
 * Wersja 2.0: Automatycznie wysyła paragon po naliczeniu promocji.
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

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

async function runPromoTest(testName, items) {
    console.log(`\n🛒 TEST: ${testName}`);
    console.log('📦 Produkty w koszyku:');
    
    // Generujemy unikalny numer paragonu dla tego testu
    const receiptNo = Math.floor(Math.random() * 10000).toString();
    const date = new Date().toISOString().slice(0,10).replace(/-/g, '.');
    const time = new Date().toTimeString().slice(0,8);

    let totalValueStart = 0;
    const receiptDetailsStart = items.map((item, index) => {
        const val = (parseFloat(item.price) * parseFloat(item.quantity)).toFixed(2);
        totalValueStart += parseFloat(val);
        console.log(`   - ${item.name} (EAN: ${item.ean}) x${item.quantity} [${item.price} PLN]`);
        
        return {
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": (index + 1).toString(),
            "price": item.price,
            "prodBarcode": item.ean,
            "prodCode": item.ean,
            "prodName": item.name,
            "quantity": item.quantity,
            "receiptNumber": receiptNo,
            "timestampDate": date,
            "timestampTime": time,
            "totalPositions": items.length.toString(),
            "value": val,
            "vat": "A"
        };
    });

    try {
        const tokenData = loadToken();
        
        // 1. CALCULATE2
        console.log('🔄 1. Obliczam promocje (Calculate2)...');
        const calcData = {
            "radId": config.mpuid,
            "receipt": [{
                "cardNumber": "", 
                "cash": "0.00",
                "currency": "PLN\t\t2\tkasjer\t\t",
                "dailyReportNumber": "0",
                "printerId": "",
                "printoutNumber": "0",
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": items.length.toString(),
                "value": totalValueStart.toFixed(2)
            }],
            "receiptDetails": receiptDetailsStart,
            "terminalUniqueNumber": config.mpuid
        };

        const payloadCalc = JSON.stringify(calcData);
        const encryptedCalc = encryption.encrypt(payloadCalc, tokenData.crypto_key);

        const resCalc = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedCalc, tokenData.token);
        
        if (resCalc.status !== 200) {
            console.error(`❌ Błąd Calculate2: ${resCalc.status}`);
            return;
        }

        // Deszyfrowanie odpowiedzi
        const decryptedCalc = encryption.decrypt(resCalc.body, tokenData.crypto_key);
        const responseData = JSON.parse(decryptedCalc);
        
        console.log('📊 Wynik kalkulacji:');
        let totalDiscount = 0;
        let finalValue = 0;

        responseData.receiptDetails.forEach(item => {
            const disc = parseFloat(item.discount);
            const val = parseFloat(item.value);
            finalValue += val;
            
            if (disc > 0) {
                totalDiscount += disc;
                console.log(`   ✅ ${item.prodName}: -${disc} PLN (${item.discountText || 'Rabat'})`);
            } else {
                console.log(`   ⬜ ${item.prodName}: Brak rabatu`);
            }
        });
        console.log(`💰 Łączny rabat: ${totalDiscount.toFixed(2)} PLN`);
        console.log(`💵 Do zapłaty: ${finalValue.toFixed(2)} PLN`);

        // 2. SEND RECEIPT (Zafiskalizowanie z nowymi cenami)
        console.log('🧾 2. Wysyłam paragon (Send Receipt)...');
        
        const receiptData = {
            "radId": config.mpuid,
            "receipt": [{
                "cardNumber": "",
                "cash": finalValue.toFixed(2), // Płacimy tyle ile wyszło po rabacie
                "currency": `PLN\t2\tkasjer\tPLN 0 ${finalValue.toFixed(2)}\t`,
                "dailyReportNumber": "552",
                "fiscalization": "true", // WAŻNE: Oznacza że paragon jest fiskalny
                "printerId": "EBT2101695501",
                "printoutNumber": Math.floor(Math.random() * 100000).toString(),
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": items.length.toString(),
                "value": finalValue.toFixed(2)
            }],
            // WAŻNE: Wysyłamy details TAKIE JAKIE WRÓCIŁY z calculate2 (z rabatami)
            "receiptDetails": responseData.receiptDetails,
            "terminalUniqueNumber": config.mpuid
        };

        const payloadReceipt = JSON.stringify(receiptData);
        const encryptedReceipt = encryption.encrypt(payloadReceipt, tokenData.crypto_key);

        const resReceipt = await request('/v2/pos/online/receipts/send_receipt', 'POST', encryptedReceipt, tokenData.token);
        
        if (resReceipt.status === 200) {
            console.log('✅✅✅ PARAGON WYSŁANY I ZAAKCEPTOWANY! ✅✅✅');
        } else {
            console.error(`❌ Błąd wysyłania paragonu: ${resReceipt.status}`);
            console.log(resReceipt.body);
        }

    } catch (e) {
        console.error('❌ Błąd krytyczny:', e.message);
    }
}

module.exports = { runPromoTest };
