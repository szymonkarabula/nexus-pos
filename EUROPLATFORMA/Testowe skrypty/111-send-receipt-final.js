const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * SKRYPT 111: Ostateczna próba wysłania paragonu
 * Cel: Wysłanie paragonu do RadServ używając tokenu, który RadServ otrzymał podczas rejestracji.
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990010',
    tokenFile: 'registered_tokens/station_737883797084000364990010_radserv.json'
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function loadTokenData() {
    try {
        const content = fs.readFileSync(path.join(__dirname, CONFIG.tokenFile), 'utf8');
        return JSON.parse(content);
    } catch (e) {
        console.error('❌ Nie można wczytać pliku tokenu:', e.message);
        process.exit(1);
    }
}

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
    console.log(`🚀 START: Wysyłanie paragonu dla ${CONFIG.mpuid}`);
    const tokenData = loadTokenData();
    
    // 1. Calculate2 (Trigger)
    console.log('\n1️⃣ Calculate2...');
    const calcData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "0",
            "printerId": "",
            "printoutNumber": "0",
            "receiptNumber": "101",
            "timestampDate": "2026.01.25",
            "timestampTime": "12:00:00",
            "totalPositions": "1",
            "value": "1.00"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "1.00",
            "prodBarcode": "123",
            "prodCode": "123",
            "prodName": "TEST PRODUCT",
            "quantity": "1.000",
            "receiptNumber": "101",
            "timestampDate": "2026.01.25",
            "timestampTime": "12:00:00",
            "totalPositions": "1",
            "value": "1.00",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    try {
        const calcRes = await request('/v2/pos/online/promo/calculate2', calcData, tokenData.token, tokenData.crypto_key);
        console.log(`Status: ${calcRes.status}`);
        console.log(`Body: ${calcRes.body}`);
    } catch (e) { console.log(e.message); }

    // 2. Send Receipt
    console.log('\n2️⃣ Send Receipt...');
    const receiptData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "1.00",
            "currency": "PLN\t2\tkasjer\tPLN 0 1.00\t",
            "dailyReportNumber": "552",
            "fiscalization": "true",
            "printerId": "EBT2101695501",
            "printoutNumber": "29980",
            "receiptNumber": "101",
            "timestampDate": "2026.01.25",
            "timestampTime": "12:01:00",
            "totalPositions": "1",
            "value": "1.00"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "1.00",
            "prodBarcode": "123",
            "prodCode": "123",
            "prodName": "TEST PRODUCT",
            "quantity": "1.000",
            "receiptNumber": "101",
            "timestampDate": "2026.01.25",
            "timestampTime": "12:01:00",
            "totalPositions": "1",
            "value": "1.00",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    try {
        const receiptRes = await request('/v2/pos/online/receipts/send_receipt', receiptData, tokenData.token, tokenData.crypto_key);
        console.log(`Status: ${receiptRes.status}`);
        console.log(`Body: ${receiptRes.body}`);
        
        if (receiptRes.status === 200) {
            console.log('✅✅✅ SUKCES! PARAGON WYSŁANY! ✅✅✅');
        }
    } catch (e) { console.log(e.message); }
}

run();
