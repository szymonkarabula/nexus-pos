/**
 * Test pełnej sekwencji bezpośrednio z Edge API (PROD Environment)
 * PRÓBA 17: Użycie PIN: 399975 i Loc: 36499 (zgodnie z instrukcją użytkownika)
 * Z odświeżeniem tokena (PATCH registration) zamiast nowej rejestracji
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    host: 'edge-api.europlatform.pl',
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
    console.log('🚀 START: Pełny test bezpośredni Edge API (PROD, Loc 36499, Token Refresh)');
    
    // Używamy tokena i klucza z rad3_token.dat i rad3_cryptokey.dat (z logów)
    const EXISTING_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';
    const EXISTING_KEY_RAW = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062';
    const MPUID = '737883797084000364990001';

    const cryptoKey = Buffer.from(EXISTING_KEY_RAW, 'hex').slice(0, 32);

    try {
        console.log(`\n1️⃣ Odświeżanie tokena dla MPUID: ${MPUID}`);
        // PATCH /v2/auth/registration z istniejącym tokenem
        const refreshResult = await request('/v2/auth/registration', { mpuid: MPUID }, EXISTING_TOKEN, cryptoKey, 'PATCH', 'application/text');
        
        const newToken = refreshResult.token;
        console.log('✅ Token odświeżony OK');

        console.log('\n2️⃣ Wysyłanie paragonu (zaszyfrowane)...');
        const receiptData = {
            terminalUniqueNumber: MPUID,
            radId: MPUID,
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
        const receiptResult = await request('/v2/receipts/send_receipt', receiptData, newToken, cryptoKey, 'POST', 'application/text');
        console.log('✅ Paragon wysłany OK:', receiptResult);

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

runFullTest();
