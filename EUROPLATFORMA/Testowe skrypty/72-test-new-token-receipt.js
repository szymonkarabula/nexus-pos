/**
 * Test wysyłki paragonu z NOWO OTRZYMANYM TOKENEM
 * MPUID: 737883797084000364990010
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    host: 'edge-api.europlatform.pl',
    userAgent: 'PcmPlatform'
};

// DANE Z POPRZEDNIEGO KROKU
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

async function request(path, data, token = null, key = null, method = 'POST', forceContentType = null) {
    let body = data ? JSON.stringify(data) : '';
    let contentType = 'application/json';

    if (key && body) {
        body = encryptData(body, key);
        contentType = forceContentType || 'application/text';
    }

    const options = {
        hostname: CONFIG.host,
        port: 443,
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
                console.log(`[${method} ${path}] Status: ${res.statusCode}`);
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    try {
                        resolve(JSON.parse(responseData));
                    } catch (e) {
                        resolve(responseData);
                    }
                } else {
                    reject(new Error(`API error: ${res.statusCode} - ${responseData}`));
                }
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function testSendReceipt() {
    console.log('🚀 TEST WYSYŁKI PARAGONU Z NOWYM TOKENEM...');
    
    const cryptoKey = Buffer.from(DATA.cryptoKey, 'hex');

    try {
        // 1. Calculate2 (opcjonalne, ale zalecane)
        console.log('\n1️⃣ Kalkulacja promocji (Calculate2)...');
        const receiptData = {
            terminalUniqueNumber: DATA.mpuid,
            radId: DATA.mpuid,
            receiptDetails: [{
                isReturn: false,
                totalPositions: "1",
                isCancelled: false,
                quantity: "1.0000",
                timestampDate: "2026.01.25",
                vat: "A",
                timestampTime: "14:30:00",
                discount: "0.00",
                isPackage: false,
                prodCode: "TEST",
                prodBarcode: "TEST",
                price: "1.00",
                prodName: "TEST PRODUKT",
                currency: "PLN",
                position: "1",
                value: "1.00",
                receiptNumber: "1",
                group: "1"
            }],
            receipt: [{
                totalPositions: "1",
                dailyReportNumber: "1",
                timestampDate: "2026.01.25",
                timestampTime: "14:30:00",
                printerId: "TEST_PRINTER",
                printoutNumber: "1",
                currency: "PLN",
                fiscalization: "true",
                value: "1.00",
                cash: "1.00",
                receiptNumber: "1",
                cardNumber: ""
            }]
        };

        // Próba calculate2 - jeśli nie zadziała, idziemy dalej
        try {
            await request('/v2/receipts/calculate2', receiptData, DATA.token, cryptoKey, 'POST', 'application/text');
            console.log('✅ Calculate2 OK');
        } catch (e) {
            console.log('⚠️ Calculate2 failed (może brak endpointu):', e.message);
        }

        // 2. Send Receipt
        console.log('\n2️⃣ Wysyłanie paragonu (Send Receipt)...');
        const result = await request('/v2/receipts/send_receipt', receiptData, DATA.token, cryptoKey, 'POST', 'application/text');
        console.log('✅ SUKCES! Paragon wysłany:', result);

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

testSendReceipt();
