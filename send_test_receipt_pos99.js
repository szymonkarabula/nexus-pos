const https = require('https');
const crypto = require('crypto');

/**
 * SKRYPT: Wysyłanie paragonu na stanowisko 99
 * Dane pochodzą z udanej rejestracji.
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990099',
    // Token i Crypto Key z sesji rejestracji stanowiska 99
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ2NDA3MzMsImlhdCI6MTc3MDAzOTU4NSwiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDk5In0.i6qRzeDRaBZhe05esIjRVA7FP5HEhvJ-MslobtWPPd0',
    crypto_key: '1B8E844B884604D1B299ADEF04BC9FFB049E7C8893D2B38DB6E237627711BA31'
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function encryptData(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function request(endpoint, data, token, keyHex) {
    const plaintext = JSON.stringify(data);
    const encryptedBody = encryptData(plaintext, keyHex);

    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: endpoint,
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${token}`,
            'Content-Length': Buffer.byteLength(encryptedBody)
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let responseBody = '';
            res.on('data', chunk => responseBody += chunk);
            res.on('end', () => {
                resolve({ status: res.statusCode, body: responseBody });
            });
        });
        req.on('error', reject);
        req.write(encryptedBody);
        req.end();
    });
}

async function run() {
    console.log(`🚀 START: Wysyłanie paragonu TESTOWEGO dla ${CONFIG.mpuid}`);
    
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNum = Math.floor(Math.random() * 9000) + 1000;

    // 1. Calculate2 (Trigger promocji)
    console.log('\n1️⃣ Calculate2 (Inicjacja)...');
    const calcData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "1",
            "printerId": "NEXUS-TEST-01",
            "printoutNumber": "1",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "12.50"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "12.50",
            "prodBarcode": "5901234567890",
            "prodCode": "TEST-ITEM-99",
            "prodName": "HACKER-DRINK-99",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "12.50",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    try {
        const calcRes = await request('/v2/pos/online/promo/calculate2', calcData, CONFIG.token, CONFIG.crypto_key);
        console.log(`Status: ${calcRes.status}`);
        console.log(`Body: ${calcRes.body}`);
    } catch (e) { console.log('Błąd Calculate2:', e.message); }

    // 2. Send Receipt (Finalizacja)
    console.log('\n2️⃣ Send Receipt (Finalizacja)...');
    const receiptData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "12.50",
            "currency": "PLN\t2\tkasjer\tPLN 0 12.50\t",
            "dailyReportNumber": "1",
            "fiscalization": "true",
            "printerId": "NEXUS-TEST-01",
            "printoutNumber": receiptNum.toString(),
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "12.50"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "12.50",
            "prodBarcode": "5901234567890",
            "prodCode": "TEST-ITEM-99",
            "prodName": "HACKER-DRINK-99",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "12.50",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    try {
        const receiptRes = await request('/v2/pos/online/receipts/send_receipt', receiptData, CONFIG.token, CONFIG.crypto_key);
        console.log(`Status: ${receiptRes.status}`);
        console.log(`Body: ${receiptRes.body}`);
        
        if (receiptRes.status === 200) {
            console.log('\n✅✅✅ SUKCES! PARAGON WYSŁANY DO EUROPLATFORMY! ✅✅✅');
            console.log(`Numer paragonu: ${receiptNum}`);
            console.log(`Produkt: HACKER-DRINK-99`);
        } else {
            console.log('❌ Coś poszło nie tak przy wysyłaniu paragonu.');
        }
    } catch (e) { console.log('Błąd Send Receipt:', e.message); }
}

run();
