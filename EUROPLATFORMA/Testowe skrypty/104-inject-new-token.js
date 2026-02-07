const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * SKRYPT 104: Wstrzyknięcie nowego tokenu do RadServ (Wersja 3-digit key)
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990010',
    tokenFile: 'registered_tokens/station_737883797084000364990010.json'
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

function convert3DigitKeyToBytes(rawKeyString) {
    // Implementacja z 77-test-3digit-key-radserv.js
    const bytes = [];
    // Ensure we have enough digits. 32 bytes * 3 digits = 96 chars.
    // If rawKeyString is HEX, we need to convert it to 3-digit string first?
    // NO! The key in the file IS the raw string.
    // But my saved key in JSON is HEX (from python script).
    // So I need to convert HEX to Bytes directly.
    
    // Wait, if the key is already HEX in the JSON, then `Buffer.from(key, 'hex')` IS correct.
    // The 3-digit logic applies if the SOURCE file was 3-digit.
    // My `71` script saved the key as HEX string.
    // So I should stick to HEX.
    
    // BUT, maybe RadServ expects the key to be padded differently?
    // Let's try sending PLAIN JSON to calculate2? (RadServ might accept it locally?)
    return Buffer.from(rawKeyString, 'hex');
}

function encryptDataBytes(plaintext, key) {
    const iv = Buffer.alloc(16, 0);
    // Ensure key is 32 bytes
    const key32 = Buffer.alloc(32);
    key.copy(key32);
    
    const cipher = crypto.createCipheriv('aes-256-cbc', key32, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function request(endpoint, data, token, keyHex = null) {
    let body = JSON.stringify(data);
    let contentType = 'application/json';

    if (keyHex) {
        // Używamy HEX, bo taki mamy w JSONie.
        const keyBytes = Buffer.from(keyHex, 'hex');
        body = encryptDataBytes(body, keyBytes);
    }

    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: endpoint,
        method: 'POST',
        headers: {
            'Content-Type': contentType,
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${token}`,
            'Content-Length': Buffer.byteLength(body)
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
        req.write(body);
        req.end();
    });
}

async function run() {
    console.log(`🚀 START: Wstrzykiwanie tokenu dla ${CONFIG.mpuid}`);
    const tokenData = loadTokenData();
    console.log('✅ Dane tokenu wczytane.');

    // 1. Send Diagnostics (Authenticated)
    console.log('\n1️⃣ Wysyłanie /v2/mp/diagnostics (z tokenem)...');
    const diagData = {
        "header": {
            "company_id": "36499",
            "mp_id": CONFIG.mpuid,
            "version": "1.0",
            "timestamp": new Date().toISOString()
        },
        "pos_data": {
            "vendor": "INSFT",
            "model": "PC POS",
            "version": "3.5.2",
            "os": "Windows 10",
            "kernel": "10.0.19045"
        }
    };
    
    try {
        const diagRes = await request('/v2/mp/diagnostics', diagData, tokenData.token);
        console.log(`Status: ${diagRes.status}`);
        console.log(`Body: ${diagRes.body}`);
    } catch (e) {
        console.log('Błąd:', e.message);
    }

    // 2. Send Calculate2 (Encrypted & Authenticated)
    console.log('\n2️⃣ Wysyłanie /v2/pos/online/promo/calculate2 (zaszyfrowane)...');
    const calcData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "0",
            "printerId": "",
            "printoutNumber": "0",
            "receiptNumber": "100",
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
            "receiptNumber": "100",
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
    } catch (e) {
        console.log('Błąd:', e.message);
    }
}

run();
