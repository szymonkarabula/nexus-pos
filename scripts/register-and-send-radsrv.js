const https = require('https');
const crypto = require('crypto');

// KONFIGURACJA
const LOCATION_ID = "36499";
const PIN = "399975";
const POS_NUM = "0015";
const MPUID = `676773000000000${LOCATION_ID}${POS_NUM}`; // CCI Prefix

// Funkcje pomocnicze
function request(path, method, body, token = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
            },
            rejectUnauthorized: false
        };

        if (token) {
            options.headers['Authorization'] = `Bearer ${token}`;
        }
        
        if (body && typeof body !== 'string') {
             // Jeśli to nie string (np. Buffer), to Content-Type musi być application/text
             if (Buffer.isBuffer(body)) {
                 options.headers['Content-Type'] = 'application/text';
             } else {
                 body = JSON.stringify(body);
             }
        }

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                resolve({ statusCode: res.statusCode, body: data });
            });
        });

        req.on('error', (e) => reject(e));
        
        if (body) req.write(body);
        req.end();
    });
}

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function main() {
    console.log(`🚀 Rejestracja POS ${POS_NUM} przez lokalny RadServ...`);
    console.log(`   MPUID: ${MPUID}`);

    // 1. REJESTRACJA
    const regPayload = {
        "mp_vendor_code": "CCI",
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };

    try {
        const regRes = await request('/v2/auth/registration', 'POST', regPayload);
        console.log(`   Status rejestracji: ${regRes.statusCode}`);
        
        if (regRes.statusCode !== 200 && regRes.statusCode !== 201) {
            console.error(`❌ Błąd rejestracji: ${regRes.body}`);
            return;
        }

        const regData = JSON.parse(regRes.body);
        const token = regData.token;
        const key = regData.crypto_key;
        console.log(`✅ Zarejestrowano!`);
        console.log(`   Token: ${token.substring(0, 20)}...`);
        console.log(`   Key: ${key}`);

        // 2. POTWIERDZENIE (PATCH)
        // RadServ wymaga, aby body było zaszyfrowane?
        // Sprawdźmy. W direct fix wysyłaliśmy zaszyfrowane do chmury.
        // RadServ lokalnie też może wymagać szyfrowania dla /v2/auth/confirm?
        // Spróbujmy najpierw JSON (jak w dokumentacji API RadServ, jeśli taka jest), a jak nie to szyfrowane.
        // Ale zaraz, PC POS wysyła PATCH /v2/auth/confirm.
        
        console.log(`🔐 Potwierdzanie rejestracji...`);
        // Szyfrujemy payload potwierdzenia (taki sam jak rejestracji)
        const confirmPayload = JSON.stringify(regPayload);
        const encryptedConfirm = encrypt(confirmPayload, key);
        
        // Wysyłamy jako application/text (bo zaszyfrowane)
        // Ale uwaga: request() helper musi obsłużyć Buffer/String poprawnie.
        // encrypt zwraca base64 string.
        
        const confirmRes = await request('/v2/auth/registration', 'PATCH', encryptedConfirm, token);
        console.log(`   Status potwierdzenia: ${confirmRes.statusCode}`);
        
        // 3. WYSYŁKA PARAGONU
        console.log(`🧾 Wysyłanie paragonu...`);
        const now = new Date();
        const receiptNo = Math.floor(Date.now() / 1000).toString();
        
        const receiptData = {
            "terminalUniqueNumber": MPUID,
            "radId": MPUID,
            "receiptDetails": [{
                "isReturn": false,
                "totalPositions": "1",
                "isCancelled": false,
                "quantity": "1.0000",
                "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
                "vat": "A",
                "timestampTime": now.toTimeString().slice(0, 8),
                "discount": "0.00",
                "isPackage": false,
                "prodCode": "TEST_RADSERV_15",
                "prodBarcode": "5900000000015",
                "price": "15.00",
                "prodName": "TEST RADSERV POS 15",
                "currency": "PLN",
                "position": "1",
                "value": "15.00",
                "receiptNumber": receiptNo,
                "group": "1"
            }],
            "receipt": [{
                "totalPositions": "1",
                "dailyReportNumber": "1",
                "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
                "timestampTime": now.toTimeString().slice(0, 8),
                "printerId": "NEXUS-POS-15",
                "printoutNumber": receiptNo,
                "currency": "PLN",
                "fiscalization": "true",
                "value": "15.00",
                "cash": "15.00",
                "receiptNumber": receiptNo,
                "cardNumber": ""
            }]
        };

        const encryptedReceipt = encrypt(JSON.stringify(receiptData), key);
        
        // Używamy endpointu RadServ: /v2/pos/online/promo/confirm
        const receiptRes = await request('/v2/pos/online/promo/confirm', 'POST', encryptedReceipt, token);
        console.log(`   Status paragonu: ${receiptRes.statusCode}`);
        console.log(`   Odpowiedź: ${receiptRes.body}`);

        if (receiptRes.statusCode === 200) {
            console.log(`✅ SUKCES! Paragon wysłany przez RadServ.`);
        } else {
            console.log(`❌ Błąd wysyłania paragonu.`);
        }

    } catch (e) {
        console.error(`❌ Wyjątek: ${e.message}`);
    }
}

main();
