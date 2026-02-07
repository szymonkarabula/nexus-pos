const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990001',  // Ten sam co w logach!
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

async function main() {
    console.log('🎯 PERFECT PC POS SIMULATION');
    console.log(`📍 MPUID: ${CONFIG.mpuid} (Ten sam co w logach!)`);
    console.log('='.repeat(70));
    
    try {
        // KROK 0: Pobierz token
        console.log('\n[0/3] Pobieranie tokenu...');
        const regData = {
            mp_vendor_code: "INSFT",
            mpuid: CONFIG.mpuid,
            location_id: CONFIG.locationId,
            source: "rad3",
            pin: "399975"
        };
        
        const tokenRes = await request('/v2/auth/registration', 'POST', regData);
        
        if (tokenRes.status === 494) {
            console.log('⚠️ 494 - Stanowisko zajęte (oczekiwane dla 0001)');
            console.log('Próbuję ponownie - może RadServ zwróci istniejący token...');
            // W niektórych przypadkach 494 może zawierać token w body
        }
        
        if (tokenRes.status !== 200 && tokenRes.status !== 201 && tokenRes.status !== 494) {
            throw new Error(`Token failed: ${tokenRes.status}`);
        }
        
        let tokenData;
        if (tokenRes.body && tokenRes.body.trim().length > 0) {
            try {
                tokenData = JSON.parse(tokenRes.body);
                console.log(`✅ Token: ${tokenData.token.substring(0, 30)}...`);
            } catch (e) {
                throw new Error('Brak tokenu w odpowiedzi');
            }
        } else {
            throw new Error('Stanowisko 0001 jest zajęte i nie można pobrać tokenu');
        }
        
        // KROK 1: Calculate2 (DOKŁADNIE jak PC POS)
        console.log('\n[1/3] Calculate2 (jak PC POS)...');
        
        const now = new Date();
        const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
        const timeStr = now.toTimeString().split(' ')[0];
        const receiptNum = "100";
        
        const calculateData = {
            "terminalUniqueNumber": CONFIG.mpuid,
            "radId": CONFIG.mpuid,
            "receiptDetails": [{
                "currency": "PLN",
                "discount": "0.00",
                "group": "16",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "6.30",
                "prodBarcode": "5900001000001",
                "prodCode": "TEST1",
                "prodName": "CHLEB TEST NEXUS 1KG",
                "quantity": "1.000",
                "receiptNumber": receiptNum,
                "timestampDate": dateStr,
                "timestampTime": timeStr,
                "totalPositions": "1",
                "value": "6.30",
                "vat": "C"
            }],
            "receipt": [{
                "cardNumber": "",
                "cash": "0.00",
                "currency": "PLN\t\t2\tkasjer\t\t",
                "dailyReportNumber": "0",
                "printerId": "",
                "printoutNumber": "0",
                "receiptNumber": receiptNum,
                "timestampDate": dateStr,
                "timestampTime": timeStr,
                "totalPositions": "1",
                "value": "6.30"
            }]
        };
        
        const encrypted = encryptData(JSON.stringify(calculateData), tokenData.crypto_key);
        const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', encrypted, {
            'Authorization': `Bearer ${tokenData.token}`
        });
        
        console.log(`   Status: ${calcRes.status}`);
        if (calcRes.status !== 200) {
            console.log(`   Body: ${calcRes.body}`);
            throw new Error('Calculate2 failed');
        }
        
        let onlineRequestId = 1;
        try {
            const calcResponse = JSON.parse(calcRes.body);
            if (calcResponse.onlineRequestId) {
                onlineRequestId = calcResponse.onlineRequestId;
                console.log(`   ✅ onlineRequestId: ${onlineRequestId}`);
            }
        } catch (e) {
            console.log('   ⚠️ Nie można wyciągnąć onlineRequestId, użyję 1');
        }
        
        // KROK 2: Confirm (jak PC POS) - KLUCZOWY ENDPOINT!
        console.log('\n[2/3] Confirm (jak PC POS - KLUCZOWY MOMENT!)...');
        
        const confirmData = {
            "onlineRequestId": onlineRequestId,
            "terminalUniqueNumber": CONFIG.mpuid,
            "radId": CONFIG.mpuid,
            "receiptDetails": [{
                "currency": "PLN",
                "discount": "0.00",
                "group": "16",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "6.30",
                "prodBarcode": "5900001000001",
                "prodCode": "TEST1",
                "prodName": "CHLEB TEST NEXUS 1KG",
                "quantity": "1.000",
                "receiptNumber": receiptNum,
                "timestampDate": dateStr,
                "timestampTime": timeStr,
                "totalPositions": "1",
                "value": "6.30",
                "vat": "C"
            }],
            "receipt": [{
                "cardNumber": "",
                "cash": "6.30",
                "currency": "PLN\t\t2\tkasjer\tPLN 0 6.30\t",
                "dailyReportNumber": "552",
                "fiscalization": "true",
                "printerId": "NEXUS001",
                "printoutNumber": "100",
                "receiptNumber": receiptNum,
                "timestampDate": dateStr,
                "timestampTime": timeStr,
                "totalPositions": "1",
                "value": "6.30"
            }]
        };
        
        const encrypted2 = encryptData(JSON.stringify(confirmData), tokenData.crypto_key);
        const confirmRes = await request('/v2/pos/online/promo/confirm', 'POST', encrypted2, {
            'Authorization': `Bearer ${tokenData.token}`
        });
        
        console.log(`   Status: ${confirmRes.status}`);
        if (confirmRes.status === 200) {
            console.log('\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY JAK PC POS! 🎉🎉🎉');
            console.log(`📋 Paragon #${receiptNum} | 💰 6.30 PLN (CHLEB)`);
            console.log(`📍 Stanowisko 0001 (jak w logach!)`);
            console.log(`\n✅ PERFECT SIMULATION - ENDPOINT: /v2/pos/online/promo/confirm`);
            console.log(`🎊 INTEGRACJA KOMPLETNA!`);
        } else {
            console.log(`   Body: ${confirmRes.body}`);
        }
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        process.exit(1);
    }
}

main();
