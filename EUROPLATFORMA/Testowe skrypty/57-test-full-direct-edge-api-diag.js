/**
 * Test pełnej sekwencji bezpośrednio z Edge API (INSFT Vendor, Location 10002)
 * PRÓBA 9: Sprawdzenie /v2/mp/diagnostics po Confirm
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
                console.log(`[${method} ${path}] Status: ${res.statusCode} (CT: ${contentType})`);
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

async function runFullTest() {
    console.log('🚀 START: Pełny test bezpośredni Edge API (Diagnostics Check)');
    
    try {
        const mpuid = '73788379708400031002000' + Math.floor(Math.random() * 10);
        console.log(`\n1️⃣ Rejestracja MPUID: ${mpuid}`);
        const regResult = await request('/v2/auth/registration', {
            mp_vendor_code: 'INSFT',
            mpuid: mpuid,
            location_id: '10002',
            source: 'rad3',
            pin: null
        });
        
        const token = regResult.token;
        const cryptoKey = Buffer.from(regResult.crypto_key, 'hex');
        console.log('✅ Rejestracja OK');

        console.log('\n2️⃣ MCUID Check (zaszyfrowane)...');
        await request('/v2/auth/mcuidcheck', { radId: mpuid }, token, cryptoKey, 'POST', 'application/json');
        console.log('✅ MCUID Check OK');

        console.log('\n3️⃣ Potwierdzenie rejestracji (zaszyfrowane)...');
        await request('/v2/auth/confirm', { mpuid: mpuid }, token, cryptoKey, 'PATCH', 'application/text');
        console.log('✅ Potwierdzenie OK');

        console.log('\n4️⃣ Diagnostics (zaszyfrowane)...');
        // Diagnostics może być wymagane do pełnej aktywacji
        try {
            await request('/v2/mp/diagnostics', { radId: mpuid }, token, cryptoKey, 'POST', 'application/text');
            console.log('✅ Diagnostics OK');
        } catch (e) {
            console.log('⚠️ Diagnostics failed (może wymagać innego CT?):', e.message);
            // Spróbuj z application/json
            await request('/v2/mp/diagnostics', { radId: mpuid }, token, cryptoKey, 'POST', 'application/json');
            console.log('✅ Diagnostics OK (z application/json)');
        }

        console.log('\n5️⃣ Wysyłanie paragonu (zaszyfrowane)...');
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
        const receiptResult = await request('/v2/receipts/send_receipt', receiptData, token, cryptoKey, 'POST', 'application/text');
        console.log('✅ Paragon wysłany OK:', receiptResult);

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

runFullTest();
