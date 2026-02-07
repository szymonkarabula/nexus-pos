/**
 * Skrypt do wstrzyknięcia tokena do RadServ poprzez emulację procesu rejestracji
 * Wykorzystuje nowo zarejestrowane dane (MPUID: 737883797084000364990010)
 * i przesyła je do LOKALNEGO RadServ (127.0.0.1:10443)
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    radServHost: '127.0.0.1',
    radServPort: 10443,
    userAgent: 'PcmPlatform'
};

// DANE Z POPRZEDNIEJ UDANEJ REJESTRACJI (z pliku station_737883797084000364990010.json)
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

async function injectTokenToRadServ() {
    console.log('🚀 ROZPOCZYNAM WSTRZYKIWANIE TOKENA DO RADSERV...');
    
    const cryptoKey = Buffer.from(DATA.cryptoKey, 'hex');

    try {
        // 1. Próba "rejestracji" w RadServ z tymi samymi danymi
        // RadServ powinien to przekazać do Edge API, a Edge API powinno zwrócić ten sam token (lub błąd 494)
        console.log('\n1️⃣ Próba rejestracji w RadServ...');
        try {
            const regResult = await requestRadServ('/v2/auth/registration', {
                mp_vendor_code: 'INSFT',
                mpuid: DATA.mpuid,
                location_id: '36499',
                source: 'rad3',
                pin: '399975'
            });
            console.log('✅ RadServ Registration OK (nowy token otrzymany)');
        } catch (e) {
            console.log('⚠️ RadServ Registration failed (prawdopodobnie już zarejestrowany):', e.message);
        }

        // 2. Potwierdzenie w RadServ
        console.log('\n2️⃣ Potwierdzanie w RadServ (Confirm)...');
        await requestRadServ('/v2/auth/confirm', { mpuid: DATA.mpuid }, DATA.token, cryptoKey, 'PATCH');
        console.log('✅ RadServ Confirm OK');

        // 3. Sprawdzenie statusu RadServ
        console.log('\n3️⃣ Sprawdzanie statusu RadServ...');
        const status = await requestRadServ('/v2/mp/status', {}, DATA.token, cryptoKey);
        console.log('✅ RadServ Status:', JSON.stringify(status, null, 2));

        // 4. Próba wysłania paragonu PRZEZ RadServ
        console.log('\n4️⃣ Wysyłanie paragonu PRZEZ RadServ...');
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
        
        // Wysłanie paragonu do RadServ
        const receiptResult = await requestRadServ('/v2/pos/online/receipts/send_receipt', receiptData, DATA.token, cryptoKey);
        console.log('✅ RadServ Receipt OK:', receiptResult);

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

injectTokenToRadServ();
