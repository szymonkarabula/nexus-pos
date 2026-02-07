/**
 * Test pełnej sekwencji bezpośrednio z Edge API (INSFT Vendor, Location 10002)
 * PRÓBA 3: Z diagnostyką przed Confirm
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
    console.log('🚀 START: Pełny test bezpośredni Edge API (INSFT, Loc 10002)');
    
    try {
        // 1. Rejestracja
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

        // 2. Diagnostyka (zaszyfrowana) PRZED Confirm
        console.log('\n2️⃣ Diagnostyka (zaszyfrowana) przed Confirm...');
        try {
            const diagResult = await request('/v2/mp/diagnostics', {
                mpuid: mpuid,
                mp_vendor_code: 'INSFT',
                companies: []
            }, token, cryptoKey);
            console.log('✅ Diagnostyka OK:', diagResult);
        } catch (e) {
            console.log('⚠️ Diagnostyka nieudana, kontynuuję...', e.message);
        }

        // 3. Potwierdzenie (Confirm) - ZASZYFROWANE
        console.log('\n3️⃣ Potwierdzenie rejestracji (zaszyfrowane)...');
        await request('/v2/auth/confirm', { mpuid: mpuid }, token, cryptoKey);
        console.log('✅ Potwierdzenie OK');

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
