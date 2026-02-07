const https = require('https');
const crypto = require('crypto');

/**
 * SKRYPT: Wysyłanie paragonu na stanowisko 99 (PO RESTRARCIE I ODŚWIEŻENIU TOKENU)
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990099',
    // Nowe dane pobrane przed chwilą
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ2NDA3MzMsImlhdCI6MTc3MDAzOTk1MywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDk5In0.tOII9O0i_UL_FuJnhb9C0KDzNZ4ubHQexfl6KK-B0SU',
    crypto_key: '2A547DD516CA6A12328C6F47209C3340EEA6CD50BABB08C39BD2BDEBBA0D96D1'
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
    console.log(`🚀 START: Wysyłanie paragonu FINALNEGO dla ${CONFIG.mpuid}`);
    
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNum = Math.floor(Math.random() * 9000) + 1000;

    // 1. Calculate2
    console.log('\n1️⃣ Calculate2...');
    const calcData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "1",
            "printerId": "NEXUS-FINAL-99",
            "printoutNumber": "1",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "15.99"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "15.99",
            "prodBarcode": "5900000000099",
            "prodCode": "EP-FINAL-99",
            "prodName": "EUROPLATFORMA-OK-99",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "15.99",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    try {
        const calcRes = await request('/v2/pos/online/promo/calculate2', calcData, CONFIG.token, CONFIG.crypto_key);
        console.log(`Status: ${calcRes.status}`);
        console.log(`Body: ${calcRes.body}`);
    } catch (e) { console.log('Błąd Calculate2:', e.message); }

    // 2. Send Receipt
    console.log('\n2️⃣ Send Receipt...');
    const receiptData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "15.99",
            "currency": "PLN\t2\tkasjer\tPLN 0 15.99\t",
            "dailyReportNumber": "1",
            "fiscalization": "true",
            "printerId": "NEXUS-FINAL-99",
            "printoutNumber": receiptNum.toString(),
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "15.99"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "15.99",
            "prodBarcode": "5900000000099",
            "prodCode": "EP-FINAL-99",
            "prodName": "EUROPLATFORMA-OK-99",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "15.99",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    try {
        const receiptRes = await request('/v2/pos/online/receipts/send_receipt', receiptData, CONFIG.token, CONFIG.crypto_key);
        console.log(`Status: ${receiptRes.status}`);
        console.log(`Body: ${receiptRes.body}`);
        
        if (receiptRes.status === 200) {
            console.log('\n✅✅✅ SUKCES! PARAGON WYSŁANY! ✅✅✅');
            console.log(`Numer: ${receiptNum}, Produkt: EUROPLATFORMA-OK-99`);
        }
    } catch (e) { console.log('Błąd Send Receipt:', e.message); }
}

run();
