const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990146'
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
            }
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
        location_id: "36499",
        source: "rad3"
    };
    
    const result = await request('/v2/auth/registration', 'POST', data);
    if (result.status === 200 || result.status === 201) {
        return JSON.parse(result.body);
    } else {
        throw new Error(`Registration failed: ${result.status} - ${result.body}`);
    }
}

async function sendViaConfirm(mpuid, token, cryptoKey) {
    console.log('📤 HAKERSKA METODA: Wysyłka przez /v2/pos/online/promo/confirm...');
    
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNum = Math.floor(Math.random() * 9000) + 1000;

    // Dane paragonu do Confirm (łączy Calculate2 + Send Receipt)
    const confirmData = {
        "onlineRequestId": 1,
        "radId": mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "50.00",
            "currency": "PLN\t2\tkasjer\tPLN 0 50.00\t",
            "dailyReportNumber": "1",
            "fiscalization": "true",
            "printerId": "NEXUS-HACKER-146",
            "printoutNumber": receiptNum.toString(),
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "50.00"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "50.00",
            "prodBarcode": "5900146777777",
            "prodCode": "HACKER-METHOD",
            "prodName": "EUROPLATFORMA HAKERSKA METODA 146",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "50.00",
            "vat": "A"
        }],
        "terminalUniqueNumber": mpuid
    };

    const plaintext = JSON.stringify(confirmData);
    const encryptedBody = encryptData(plaintext, cryptoKey);

    const result = await request('/v2/pos/online/promo/confirm', 'POST', encryptedBody, {
        'Authorization': `Bearer ${token}`
    });

    console.log(`   Status: ${result.status}`);
    console.log(`   Body: ${result.body}`);
    
    if (result.status === 200) {
        console.log('\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY HAKERSKĄ METODĄ! 🎉🎉🎉');
        console.log(`📋 Numer paragonu: ${receiptNum}`);
        console.log(`🛒 Produkt: EUROPLATFORMA HAKERSKA METODA 146`);
        console.log(`💰 Wartość: 50.00 PLN`);
        console.log(`📍 MPUID: ${mpuid}`);
        console.log(`🔥 Endpoint: /v2/pos/online/promo/confirm`);
        return true;
    } else {
        return false;
    }
}

async function main() {
    console.log('🔥 HAKERSKA METODA - Wysyłka przez Confirm');
    console.log(`📍 MPUID: ${CONFIG.mpuid}`);
    console.log('='.repeat(70));
    
    try {
        console.log('\n[1/3] 📡 Pobieranie tokenu...');
        const tokenData = await getToken(CONFIG.mpuid);
        console.log(`✅ Token: ${tokenData.token.substring(0, 30)}...`);
        console.log(`✅ Crypto Key: ${tokenData.crypto_key}`);
        
        console.log('\n[2/3] 📤 Próba wysyłki hakerską metodą...');
        let success = false;
        for (let attempt = 1; attempt <= 3; attempt++) {
            console.log(`\n--- PRÓBA ${attempt}/3 ---`);
            success = await sendViaConfirm(CONFIG.mpuid, tokenData.token, tokenData.crypto_key);
            if (success) {
                break;
            }
            
            if (attempt < 3) {
                console.log(`⏳ Czekam 3 sekundy...`);
                await new Promise(r => setTimeout(r, 3000));
            }
        }
        
        if (!success) {
            console.log('\n❌ Hakerska metoda nie zadziałała.');
            console.log('💡 To może oznaczać, że RadServ wymaga pełnej rejestracji przez API v2 (registration + confirm + restart).');
            process.exit(1);
        }
        
        console.log('\n[3/3] ✅ SUKCES!');
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        process.exit(1);
    }
}

main();
