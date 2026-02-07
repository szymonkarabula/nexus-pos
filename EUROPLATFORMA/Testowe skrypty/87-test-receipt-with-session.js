/**
 * Skrypt do wysłania paragonu przez RadServ
 * PRÓBA 4: Użycie sesji (ciasteczek) z menu serwisowego
 * MPUID: 737883797084000364990001
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    password: '202020'
};

const DATA = {
    mpuid: '737883797084000364990001',
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc',
    cryptoKey: '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062'
};

function encryptData(plaintext, key) {
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function request(path, method = 'GET', data = null, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: path,
            method: method,
            headers: {
                'User-Agent': 'PcmPlatform',
                'Accept': '*/*',
                ...headers
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: body
                });
            });
        });

        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

async function run() {
    console.log('🚀 START: Wysyłka paragonu z sesją serwisową');
    
    // 1. Logowanie do menu serwisowego
    console.log('\n1️⃣ Logowanie do /menu/service/login...');
    const loginResult = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`, {
        'Content-Type': 'application/x-www-form-urlencoded'
    });
    let cookies = loginResult.headers['set-cookie'];
    if (!cookies) {
        console.log('❌ Brak ciasteczek sesji.');
        return;
    }
    console.log('✅ Sesja aktywna.');

    // 2. Wysyłka paragonu przez RadServ z ciasteczkami
    console.log('\n2️⃣ Wysyłanie paragonu przez RadServ (z ciasteczkami sesji)...');
    
    const cryptoKey = Buffer.from(DATA.cryptoKey, 'hex').slice(0, 32);
    const receiptData = {
        terminalUniqueNumber: DATA.mpuid,
        radId: DATA.mpuid,
        receiptDetails: [{
            isReturn: false,
            totalPositions: "1",
            isCancelled: false,
            quantity: "1.000",
            timestampDate: "2026.01.21",
            vat: "C",
            timestampTime: "21:39:08",
            discount: "0.00",
            isPackage: false,
            prodCode: "1",
            prodBarcode: "1",
            price: "6.30",
            prodName: "TEST PRODUKT",
            currency: "PLN",
            position: "1",
            value: "6.30",
            receiptNumber: "9",
            group: "16"
        }],
        receipt: [{
            totalPositions: "1",
            dailyReportNumber: "552",
            timestampDate: "2026.01.21",
            timestampTime: "21:39:08",
            printerId: "EBT2101695501",
            printoutNumber: "29976",
            currency: "PLN",
            fiscalization: "true",
            value: "6.30",
            cash: "6.30",
            receiptNumber: "9",
            cardNumber: ""
        }]
    };

    const encryptedBody = encryptData(JSON.stringify(receiptData), cryptoKey);
    
    const receiptResult = await request('/v2/pos/online/receipts/send_receipt', 'POST', encryptedBody, {
        'Content-Type': 'application/text',
        'Authorization': `Bearer ${DATA.token}`,
        'Cookie': cookies.join('; ')
    });

    console.log(`Status wysyłki: ${receiptResult.status}`);
    console.log('Odpowiedź:', receiptResult.body);

    if (receiptResult.status === 200) {
        console.log('✅ SUKCES! Paragon wysłany.');
    } else {
        console.log('❌ Nadal błąd 498 lub inny.');
    }
}

run();
