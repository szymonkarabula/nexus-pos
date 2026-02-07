/**
 * Skrypt do wysłania paragonu przez RadServ
 * PRÓBA 5: Użycie MPUID z diagnostyki (676773000000000364990022)
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    host: '127.0.0.1',
    port: 10443
};

// DANE Z DIAGNOSTYKI
const DATA = {
    mpuid: '676773000000000364990022',
    // Używamy tokena i klucza z raportu (może zadziałają z tym MPUID?)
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
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: body }));
        });
        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

async function run() {
    console.log('🚀 START: Wysyłka paragonu z MPUID z diagnostyki');
    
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
    
    const result = await request('/v2/pos/online/receipts/send_receipt', encryptedBody, DATA.token, cryptoKey);
    console.log(`Status: ${result.status}`);
    console.log('Odpowiedź:', result.body);
}

run();
