const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990010',  // Działające stanowisko!
    locationId: '36499'
};

function encryptData(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function request(endpoint, method, data, headers = {}) {
    return new Promise((resolve, reject) => {
        const isJson = typeof data === 'object' && data !== null;
        const body = isJson ? JSON.stringify(data) : data;
        
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: endpoint,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                ...headers,
                ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let responseBody = '';
            res.on('data', chunk => responseBody += chunk);
            res.on('end', () => {
                resolve({ status: res.statusCode, body: responseBody });
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function getToken(mpuid) {
    const data = {
        mp_vendor_code: "INSFT",
        mpuid: mpuid,
        location_id: CONFIG.locationId,
        source: "rad3"
    };
    
    const result = await request('/v2/auth/registration', 'POST', data);
    if (result.status === 200 || result.status === 201) {
        return JSON.parse(result.body);
    } else {
        throw new Error(`Failed to get token: ${result.status} - ${result.body}`);
    }
}

async function sendReceipt(token, cryptoKey) {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNum = Math.floor(Math.random() * 9000) + 1000;

    // Calculate2
    console.log('📊 Calculate2...');
    const calcData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "1",
            "printerId": "NEXUS-POS-010",
            "printoutNumber": "1",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "88.88"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "88.88",
            "prodBarcode": "5900010000001",
            "prodCode": "NEXUS-FINAL",
            "prodName": "Test EuroPlatform Nexus POS",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "88.88",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    const encryptedCalc = encryptData(JSON.stringify(calcData), cryptoKey);
    const calcResult = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedCalc, {
        'Authorization': `Bearer ${token}`
    });
    
    console.log(`   Status: ${calcResult.status}`);
    if (calcResult.status !== 200) {
        console.log(`   Body: ${calcResult.body}`);
        return false;
    }
    console.log('   ✅ OK');

    // Send Receipt
    console.log('📤 Send Receipt...');
    const receiptData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "88.88",
            "currency": "PLN\t2\tkasjer\tPLN 0 88.88\t",
            "dailyReportNumber": "1",
            "fiscalization": "true",
            "printerId": "NEXUS-POS-010",
            "printoutNumber": receiptNum.toString(),
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "88.88"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "88.88",
            "prodBarcode": "5900010000001",
            "prodCode": "NEXUS-FINAL",
            "prodName": "Test EuroPlatform Nexus POS",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "88.88",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    const encryptedReceipt = encryptData(JSON.stringify(receiptData), cryptoKey);
    const receiptResult = await request('/v2/pos/online/receipts/send_receipt', 'POST', encryptedReceipt, {
        'Authorization': `Bearer ${token}`
    });

    console.log(`   Status: ${receiptResult.status}`);
    if (receiptResult.status === 200) {
        console.log('\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY! 🎉🎉🎉');
        console.log(`📋 Paragon: ${receiptNum}`);
        console.log(`💰 Wartość: 88.88 PLN`);
        console.log(`📍 MPUID: ${CONFIG.mpuid}`);
        return true;
    } else {
        console.log(`   Body: ${receiptResult.body}`);
        return false;
    }
}

async function main() {
    console.log('🚀 WYSYŁKA PARAGONU - STANOWISKO 0010 (WORKING)');
    console.log(`📍 MPUID: ${CONFIG.mpuid}`);
    console.log('='.repeat(70));
    
    try {
        console.log('\n[1/2] Pobieranie tokenu...');
        const tokenData = await getToken(CONFIG.mpuid);
        console.log(`✅ Token: ${tokenData.token.substring(0, 40)}...`);
        console.log(`✅ Crypto Key: ${tokenData.crypto_key}`);
        
        console.log('\n[2/2] Wysyłanie paragonu...');
        const success = await sendReceipt(tokenData.token, tokenData.crypto_key);
        
        if (success) {
            console.log('\n✅ GOTOWE! Nexus POS → RadServ → EuroPlatform ✓');
            console.log('\n📋 PODSUMOWANIE:');
            console.log('   • Używamy SSL/TLS (HTTPS)');
            console.log('   • Szyfrowanie AES-256-CBC');
            console.log('   • Token JWT z RadServ');
            console.log('   • Stanowisko: 0010 (działające)');
            console.log('\n🎊 INTEGRACJA KOMPLETNA!');
        } else {
            console.log('\n❌ Nie udało się wysłać paragonu');
        }
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        process.exit(1);
    }
}

main();
