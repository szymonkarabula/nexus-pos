const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    posNum: 13,
    locationId: '36499',
    pin: '399975',
    eahPrefix: '737883797084000'  // Insoft PC POS
};

const MPUID = `${CONFIG.eahPrefix}${CONFIG.locationId}${CONFIG.posNum.toString().padStart(4, '0')}`;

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

async function restartRadServ() {
    console.log('\n🔄 Restartowanie RadServ...');
    await new Promise(resolve => {
        const req = https.request({
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: '/menu/service/restart',
            method: 'GET',
            rejectUnauthorized: false
        }, (res) => {
            res.on('data', () => {});
            res.on('end', resolve);
        });
        req.on('error', resolve);
        req.end();
    });
    console.log('⏳ Czekam 20 sekund na restart...');
    await new Promise(r => setTimeout(r, 20000));
}

async function main() {
    console.log('🎯 PEŁNA REJESTRACJA INSFT - Stanowisko 13');
    console.log(`📍 MPUID: ${MPUID}`);
    console.log(`🏢 Vendor: INSFT (Insoft PC POS)`);
    console.log('='.repeat(70));
    
    try {
        // KROK 1: Registration (API v2 z vendor INSFT)
        console.log('\n[1/5] POST /v2/auth/registration (vendor: INSFT)...');
        const regData = {
            mp_vendor_code: "INSFT",
            mpuid: MPUID,
            location_id: CONFIG.locationId,
            source: "rad3",
            pin: CONFIG.pin
        };
        
        const regRes = await request('/v2/auth/registration', 'POST', regData);
        console.log(`   Status: ${regRes.status}`);
        
        if (regRes.status !== 200 && regRes.status !== 201) {
            console.log(`   Body: ${regRes.body}`);
            throw new Error(`Registration failed: ${regRes.status}`);
        }
        
        const regToken = JSON.parse(regRes.body);
        console.log(`   ✅ Token: ${regToken.token.substring(0, 30)}...`);
        console.log(`   ✅ Crypto: ${regToken.crypto_key}`);
        
        // KROK 2: Confirm (PATCH)
        console.log('\n[2/5] PATCH /v2/auth/confirm...');
        const confirmData = {
            mp_vendor_code: "INSFT",
            mpuid: MPUID,
            location_id: CONFIG.locationId,
            source: "rad3"
        };
        
        const confirmRes = await request('/v2/auth/confirm', 'PATCH', confirmData, {
            'Authorization': `Bearer ${regToken.token}`
        });
        console.log(`   Status: ${confirmRes.status}`);
        
        if (confirmRes.status === 500) {
            console.log('   ⚠️ 500 - RadServ wymaga restartu (NORMALNE)');
            await restartRadServ();
        } else if (confirmRes.status === 200) {
            console.log('   ✅ Confirm OK');
            await restartRadServ();  // Restart mimo 200 dla pewności
        } else {
            console.log(`   Body: ${confirmRes.body}`);
        }
        
        // KROK 3: Pobranie świeżego tokenu
        console.log('\n[3/5] Pobieranie świeżego tokenu po restarcie...');
        const tokenRes = await request('/v2/auth/registration', 'POST', regData);
        
        if (tokenRes.status !== 200 && tokenRes.status !== 201) {
            console.log(`   Status: ${tokenRes.status}`);
            console.log(`   Body: ${tokenRes.body}`);
            throw new Error('Nie można pobrać tokenu po restarcie');
        }
        
        const tokenData = JSON.parse(tokenRes.body);
        console.log(`   ✅ Token: ${tokenData.token.substring(0, 30)}...`);
        console.log(`   ✅ Crypto: ${tokenData.crypto_key}`);
        
        // KROK 4: Wysłanie diagnostyki POS (KLUCZOWE!)
        console.log('\n[4/5] Wysyłanie diagnostyki POS (vendor: INSFT, ver: 3.5.2)...');
        const diagData = {
            "mp_vendor_code": "INSFT",
            "mp_version": "3.5.2",
            "mpuid": MPUID,
            "location_id": CONFIG.locationId,
            "source": "rad3",
            "timestamp": new Date().toISOString()
        };
        
        const diagRes = await request('/v2/mp/status', 'POST', diagData, {
            'Authorization': `Bearer ${tokenData.token}`
        });
        
        console.log(`   Status: ${diagRes.status}`);
        if (diagRes.status === 200) {
            console.log('   ✅ Diagnostyka POS wysłana!');
            console.log('   💡 Sprawdź: https://127.0.0.1:10443/menu/diagnostics');
        }
        
        // KROK 5: Wysłanie paragonu (Calculate2 + Confirm)
        console.log('\n[5/5] Wysyłanie paragonu (6.30 PLN)...');
        
        const now = new Date();
        const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
        const timeStr = now.toTimeString().split(' ')[0];
        const receiptNum = "100";
        
        // Calculate2
        console.log('   [a] Calculate2...');
        const calculateData = {
            "terminalUniqueNumber": MPUID,
            "radId": MPUID,
            "receiptDetails": [{
                "currency": "PLN",
                "discount": "0.00",
                "group": "16",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "6.30",
                "prodBarcode": "5900001000013",
                "prodCode": "TEST13",
                "prodName": "CHLEB TEST NEXUS POS13",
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
        
        console.log(`      Status: ${calcRes.status}`);
        if (calcRes.status !== 200) {
            console.log(`      Body: ${calcRes.body}`);
            throw new Error('Calculate2 failed');
        }
        
        console.log('      ✅ Calculate2 OK');
        
        // Confirm
        console.log('   [b] Confirm...');
        const confirmReceiptData = {
            "onlineRequestId": 1,
            "terminalUniqueNumber": MPUID,
            "radId": MPUID,
            "receiptDetails": calculateData.receiptDetails,
            "receipt": [{
                "cardNumber": "",
                "cash": "6.30",
                "currency": "PLN\t\t2\tkasjer\tPLN 0 6.30\t",
                "dailyReportNumber": "552",
                "fiscalization": "true",
                "printerId": "NEXUS13",
                "printoutNumber": "100",
                "receiptNumber": receiptNum,
                "timestampDate": dateStr,
                "timestampTime": timeStr,
                "totalPositions": "1",
                "value": "6.30"
            }]
        };
        
        const encrypted2 = encryptData(JSON.stringify(confirmReceiptData), tokenData.crypto_key);
        const confirmReceiptRes = await request('/v2/pos/online/promo/confirm', 'POST', encrypted2, {
            'Authorization': `Bearer ${tokenData.token}`
        });
        
        console.log(`      Status: ${confirmReceiptRes.status}`);
        if (confirmReceiptRes.status === 200) {
            console.log('\n🎉🎉🎉 SUKCES TOTALNY! 🎉🎉🎉');
            console.log(`📋 Paragon #${receiptNum} | 💰 6.30 PLN (CHLEB)`);
            console.log(`📍 Stanowisko 13 (MPUID: ${MPUID})`);
            console.log(`\n✅ Vendor: INSFT (Insoft PC POS 3.5.2)`);
            console.log(`✅ Diagnostyka POS wysłana`);
            console.log(`✅ Paragon wysłany (Calculate2 + Confirm)`);
            console.log(`\n🎊 INTEGRACJA NEXUS ↔ EUROPLATFORMA KOMPLETNA!`);
            console.log(`\n💡 Sprawdź portal EuroPlatform - powinien być widoczny jako INSFT!`);
        } else {
            console.log(`      Body: ${confirmReceiptRes.body}`);
        }
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        process.exit(1);
    }
}

main();
