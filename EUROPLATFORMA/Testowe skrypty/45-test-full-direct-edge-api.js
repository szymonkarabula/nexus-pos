/**
 * Test pełnej sekwencji bezpośrednio z Edge API
 * Rejestracja -> Confirm -> Diagnostics -> Send Receipt
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    host: 'edge-api-test.europlatform.pl',
    userAgent: 'PcmPlatform'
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
    let body = JSON.stringify(data);
    let contentType = 'application/json';

    if (key) {
        body = encryptData(body, key);
        contentType = 'application/text';
    }

    const options = {
        hostname: CONFIG.host,
        port: 443,
        path: path,
        method: token && path.includes('confirm') ? 'PATCH' : 'POST',
        headers: {
            'Content-Type': contentType,
            'User-Agent': CONFIG.userAgent,
            'Accept': '*/*' // Zmienione na */*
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
                console.log(`[${path}] Status: ${res.statusCode}`);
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
        req.write(body);
        req.end();
    });
}

async function runFullTest() {
    console.log('🚀 START: Pełny test bezpośredni Edge API');
    
    try {
        // 1. Rejestracja
        const mpuid = '67677300000000010000000' + Math.floor(Math.random() * 10);
        console.log(`\n1️⃣ Rejestracja MPUID: ${mpuid}`);
        const regResult = await request('/v2/auth/registration', {
            mp_vendor_code: 'CCI',
            mpuid: mpuid,
            location_id: '10002', // Zmienione na 10002
            source: 'rad3',
            pin: null
        });
        
        const token = regResult.token;
        const cryptoKey = Buffer.from(regResult.crypto_key, 'hex');
        console.log('✅ Rejestracja OK');

        // 2. Potwierdzenie (Confirm) - ZASZYFROWANE
        console.log('\n2️⃣ Potwierdzenie rejestracji (zaszyfrowane)...');
        await request('/v2/auth/confirm', { mpuid: mpuid }, token, cryptoKey);
        console.log('✅ Potwierdzenie OK');

        // 2.1 Mcuid Check
        console.log('\n🔍 Sprawdzanie mcuid...');
        try {
            const mcuidResult = await request('/v2/auth/mcuidcheck', { mpuid: mpuid }, token, cryptoKey);
            console.log('✅ Mcuid Check OK:', mcuidResult);
        } catch (e) {
            console.log('⚠️ Mcuid Check nieudany, kontynuuję...', e.message);
        }

        // 2.5 Re-rejestracja (odnowienie) - opcjonalnie
        console.log('\n🔄 Odświeżanie tokena (PATCH registration)...');
        try {
            const refreshResult = await request('/v2/auth/registration', { mpuid: mpuid }, token, cryptoKey);
            console.log('✅ Odświeżanie OK');
        } catch (e) {
            console.log('⚠️ Odświeżanie nieudane, kontynuuję...', e.message);
        }

        // 3. Diagnostyka (zaszyfrowana)
        console.log('\n3️⃣ Diagnostyka (zaszyfrowana)...');
        try {
            const diagResult = await request('/v2/mp/diagnostics', {
                mpuid: mpuid,
                mp_vendor_code: 'CCI',
                companies: []
            }, token, cryptoKey);
            console.log('✅ Diagnostyka OK:', diagResult);
        } catch (e) {
            console.log('⚠️ Diagnostyka nieudana (może stan tokena), kontynuuję...', e.message);
        }

        // 4. Send Receipt (zaszyfrowany)
        console.log('\n4️⃣ Wysyłanie paragonu (zaszyfrowane)...');
        const receiptData = {
            terminalUniqueNumber: mpuid,
            radId: mpuid,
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
        const receiptResult = await request('/v2/receipts/send_receipt', receiptData, token, cryptoKey);
        console.log('✅ Paragon wysłany OK:', receiptResult);

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

runFullTest();
