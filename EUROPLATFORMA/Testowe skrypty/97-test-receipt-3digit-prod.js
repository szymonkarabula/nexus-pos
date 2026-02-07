/**
 * Skrypt do wysłania paragonu przez RadServ
 * PRÓBA 8: Użycie klucza 3-cyfrowego z ZALOGOWANYM MCUID na PROD
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    host: '127.0.0.1',
    port: 10443
};

const DATA = {
    mpuid: '737883797084000364990010',
    token: 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ2ZW5kb3JfY29kZSI6IklOU0ZUIiwiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDEwIiwiZXhwIjoyMDg0NjQwNzMxLCJpYXQiOjE3NjkxMDc5MzEsInRpbWVzdGFtcCI6MTc2OTEwNzkzMTkwMH0._2GEYgR_HiTiTppMSbazesps4_bDSlp3a0rV_79RHhc',
    cryptoKey: '2566C0B942AEEB87BBD4BAF0F3211CB7C7303CA9D1EB10AD71094586BA3BBDC8'
};

function convert3DigitKeyToBytes(rawKeyString) {
    const bytes = [];
    for (let i = 0; i < rawKeyString.length && bytes.length < 32; i += 3) {
        const byte = parseInt(rawKeyString.substr(i, 3));
        bytes.push(byte % 256);
    }
    return Buffer.from(bytes);
}

function encryptData(plaintext, key) {
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function request(path, data, token = null, key = null) {
    let body = data;
    let contentType = 'application/text';

    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: path,
        method: 'POST',
        headers: {
            'Content-Type': contentType,
            'User-Agent': 'PcmPlatform',
            'Accept': '*/*'
        },
        rejectUnauthorized: false
    };

    if (token) {
        options.headers['Authorization'] = `Bearer ${token}`;
    }

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let resBody = '';
            res.on('data', (chunk) => resBody += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: resBody }));
        });
        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

async function run() {
    console.log('🚀 START: Wysyłka paragonu z kluczem 3-cyfrowym (PROD)');
    
    // Klucz 3-cyfrowy
    const cryptoKey = convert3DigitKeyToBytes(DATA.cryptoKey);
    console.log(`Klucz (hex): ${cryptoKey.toString('hex')}`);

    const receiptData = {
        terminalUniqueNumber: DATA.mpuid,
        radId: DATA.mpuid,
        receiptDetails: [{
            isReturn: false,
            totalPositions: "1",
            isCancelled: false,
            quantity: "1.000",
            timestampDate: "2026.01.25",
            vat: "C",
            timestampTime: "15:25:00",
            discount: "0.00",
            isPackage: false,
            prodCode: "1",
            prodBarcode: "1",
            price: "5.00",
            prodName: "TEST 3DIGIT PROD",
            currency: "PLN",
            position: "1",
            value: "5.00",
            receiptNumber: "201",
            group: "1"
        }],
        receipt: [{
            totalPositions: "1",
            dailyReportNumber: "1",
            timestampDate: "2026.01.25",
            timestampTime: "15:25:00",
            printerId: "TEST_PRINTER",
            printoutNumber: "201",
            currency: "PLN",
            fiscalization: "true",
            value: "5.00",
            cash: "5.00",
            receiptNumber: "201",
            cardNumber: ""
        }]
    };

    const encryptedBody = encryptData(JSON.stringify(receiptData), cryptoKey);
    
    console.log('\n1️⃣ Wysyłanie paragonu...');
    const result = await request('/v2/pos/online/receipts/send_receipt', encryptedBody, DATA.token, cryptoKey);
    
    console.log(`Status: ${result.status}`);
    if (result.status === 200) {
        console.log('🎉 SUKCES!');
    } else {
        console.log('❌ Błąd 498.');
    }
}

run();
