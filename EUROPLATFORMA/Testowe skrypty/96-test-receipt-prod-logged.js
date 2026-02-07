/**
 * Skrypt do wysłania paragonu przez RadServ
 * PRÓBA 7: Użycie ZALOGOWANEGO MCUID na PROD
 * MCUID: 737883797084000364990010
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    host: '127.0.0.1',
    port: 10443
};

// DANE Z UDANEJ REJESTRACJI (slot 0010)
const DATA = {
    mpuid: '737883797084000364990010',
    token: 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ2ZW5kb3JfY29kZSI6IklOU0ZUIiwiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDEwIiwiZXhwIjoyMDg0NjQwNzMxLCJpYXQiOjE3NjkxMDc5MzEsInRpbWVzdGFtcCI6MTc2OTEwNzkzMTkwMH0._2GEYgR_HiTiTppMSbazesps4_bDSlp3a0rV_79RHhc',
    cryptoKey: '2566C0B942AEEB87BBD4BAF0F3211CB7C7303CA9D1EB10AD71094586BA3BBDC8'
};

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
    console.log('🚀 START: Wysyłka paragonu z ZALOGOWANYM MCUID (PROD)');
    
    const cryptoKey = Buffer.from(DATA.cryptoKey, 'hex').slice(0, 32);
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
            timestampTime: "15:20:00",
            discount: "0.00",
            isPackage: false,
            prodCode: "1",
            prodBarcode: "1",
            price: "5.00",
            prodName: "TEST PRODUKT PROD ZALOGOWANY",
            currency: "PLN",
            position: "1",
            value: "5.00",
            receiptNumber: "200",
            group: "1"
        }],
        receipt: [{
            totalPositions: "1",
            dailyReportNumber: "1",
            timestampDate: "2026.01.25",
            timestampTime: "15:20:00",
            printerId: "TEST_PRINTER",
            printoutNumber: "200",
            currency: "PLN",
            fiscalization: "true",
            value: "5.00",
            cash: "5.00",
            receiptNumber: "200",
            cardNumber: ""
        }]
    };

    const encryptedBody = encryptData(JSON.stringify(receiptData), cryptoKey);
    
    console.log('\n1️⃣ Wysyłanie paragonu do /v2/pos/online/receipts/send_receipt...');
    const result = await request('/v2/pos/online/receipts/send_receipt', encryptedBody, DATA.token, cryptoKey);
    
    console.log(`Status: ${result.status}`);
    console.log('Odpowiedź:', result.body);

    if (result.status === 200) {
        console.log('🎉🎉🎉 SUKCES! PARAGON WYSŁANY NA PROD!');
    } else {
        console.log('❌ Błąd wysyłki (498 = błąd deszyfrowania lub formatu).');
    }
}

run();
