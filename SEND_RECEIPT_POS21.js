const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// MCUID z RadServ diagnostyki
const MCUID = '676773000000000364990021';
const LOCATION_ID = '36499';
const PIN = '399975';

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function request(host, port, path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
        const options = {
            hostname: host,
            port: port,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                ...headers,
                'Content-Length': Buffer.byteLength(bodyStr)
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: data }));
        });
        req.on('error', reject);
        req.write(bodyStr);
        req.end();
    });
}

async function main() {
    console.log('╔════════════════════════════════════════════════════╗');
    console.log('║  🚀 WYSYŁKA PARAGONU - STANOWISKO 21              ║');
    console.log('╚════════════════════════════════════════════════════╝');
    console.log(`\n📍 MCUID: ${MCUID}`);
    console.log(`🏢 Lokacja: ${LOCATION_ID}`);
    
    // KROK 1: Pobierz token z RadServ
    console.log('\n[1/2] Pobieranie tokenu...');
    
    const regRes = await request('127.0.0.1', 10443, '/v2/auth/registration', 'POST', {
        mp_vendor_code: "CCI",
        mpuid: MCUID,
        location_id: LOCATION_ID,
        source: "rad3",
        pin: PIN
    });
    
    console.log(`   Status: ${regRes.status}`);
    
    if (regRes.status !== 200 && regRes.status !== 201) {
        console.log(`   Body: ${regRes.body}`);
        throw new Error(`Nie można pobrać tokenu: ${regRes.status}`);
    }
    
    const tokenData = JSON.parse(regRes.body);
    console.log(`   ✅ Token: ${tokenData.token.substring(0, 35)}...`);
    console.log(`   ✅ Crypto: ${tokenData.crypto_key.substring(0, 20)}...`);
    
    // KROK 2: Wyślij paragon
    console.log('\n[2/2] Wysyłanie paragonu (max 10 PLN)...');
    
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNo = Math.floor(Date.now() / 1000).toString();
    const price = (Math.random() * 8 + 1).toFixed(2);  // 1-9 PLN
    
    const receiptPayload = {
        "radId": MCUID,
        "terminalUniqueNumber": MCUID,
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "1",
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "printerId": "NEXUS21",
            "printoutNumber": receiptNo,
            "currency": "PLN\t\t2\tkasjer\t\t",
            "fiscalization": "true",
            "value": price,
            "cash": price,
            "receiptNumber": receiptNo,
            "cardNumber": ""
        }],
        "receiptDetails": [{
            "isReturn": false,
            "totalPositions": "1",
            "isCancelled": false,
            "quantity": "1.000",
            "timestampDate": dateStr,
            "vat": "C",
            "timestampTime": timeStr,
            "discount": "0.00",
            "isPackage": false,
            "prodCode": "TEST21",
            "prodBarcode": "5900001000021",
            "price": price,
            "prodName": "TEST NEXUS POS21",
            "currency": "PLN",
            "position": "1",
            "value": price,
            "receiptNumber": receiptNo,
            "group": "16"
        }]
    };
    
    // Szyfruj i wyślij przez RadServ
    const encrypted = encrypt(JSON.stringify(receiptPayload), tokenData.crypto_key);
    
    const calcRes = await request('127.0.0.1', 10443, '/v2/pos/online/promo/calculate2', 'POST', encrypted, {
        'Authorization': `Bearer ${tokenData.token}`
    });
    
    console.log(`   Calculate2 Status: ${calcRes.status}`);
    
    if (calcRes.status === 200) {
        // Confirm
        const confirmRes = await request('127.0.0.1', 10443, '/v2/pos/online/promo/confirm', 'POST', encrypted, {
            'Authorization': `Bearer ${tokenData.token}`
        });
        
        console.log(`   Confirm Status: ${confirmRes.status}`);
        
        if (confirmRes.status === 200) {
            console.log('\n╔════════════════════════════════════════════════════╗');
            console.log('║  🎉 SUKCES! PARAGON WYSŁANY!                       ║');
            console.log('╚════════════════════════════════════════════════════╝');
            console.log(`\n📋 Paragon #${receiptNo}`);
            console.log(`💰 Kwota: ${price} PLN`);
            console.log(`📍 MCUID: ${MCUID}`);
            console.log(`\n✅ Sprawdź portal EuroPlatform!`);
        } else {
            console.log(`   ❌ Confirm failed: ${confirmRes.body}`);
        }
    } else {
        console.log(`   ❌ Calculate2 failed: ${calcRes.body}`);
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
