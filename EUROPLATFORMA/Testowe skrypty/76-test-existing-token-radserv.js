/**
 * Skrypt do wysłania paragonu przez RadServ przy użyciu ISTNIEJĄCEGO tokena
 * MPUID: 737883797084000364990001 (z rad3_token.dat)
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    radServHost: '127.0.0.1',
    radServPort: 10443,
    userAgent: 'PcmPlatform'
};

// DANE Z rad3_token.dat i rad3_cryptokey.dat (z raportu)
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

async function requestRadServ(path, data, token = null, key = null, method = 'POST') {
    let body = data ? JSON.stringify(data) : '';
    let contentType = 'application/json';

    if (key && body) {
        body = encryptData(body, key);
        contentType = 'application/text';
    }

    const options = {
        hostname: CONFIG.radServHost,
        port: CONFIG.radServPort,
        path: path,
        method: method,
        headers: {
            'Content-Type': contentType,
            'User-Agent': CONFIG.userAgent,
            'Accept': '*/*'
        },
        rejectUnauthorized: false
    };

    if (token) {
        options.headers['Authorization'] = `Bearer ${token}`;
    }

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let responseData = '';
            res.on('data', (chunk) => responseData += chunk);
            res.on('end', () => {
                console.log(`[RadServ ${method} ${path}] Status: ${res.statusCode}`);
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    try {
                        resolve(JSON.parse(responseData));
                    } catch (e) {
                        resolve(responseData);
                    }
                } else {
                    reject(new Error(`RadServ error: ${res.statusCode} - ${responseData}`));
                }
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function testExistingTokenViaRadServ() {
    console.log('🚀 TEST ISTNIEJĄCEGO TOKENA PRZEZ RADSERV...');
    
    // Klucz HEX (pierwsze 32 bajty)
    const cryptoKey = Buffer.from(DATA.cryptoKey, 'hex').slice(0, 32);

    try {
        // 1. Sprawdzenie statusu
        console.log('\n1️⃣ Sprawdzanie statusu RadServ...');
        const status = await requestRadServ('/v2/mp/status', {}, DATA.token, cryptoKey);
        console.log('✅ Status:', JSON.stringify(status, null, 2));

        // 2. Wysyłka paragonu
        console.log('\n2️⃣ Wysyłanie paragonu przez RadServ...');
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
        
        const receiptResult = await requestRadServ('/v2/pos/online/receipts/send_receipt', receiptData, DATA.token, cryptoKey);
        console.log('✅ SUKCES! Paragon wysłany przez RadServ:', receiptResult);

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

testExistingTokenViaRadServ();
