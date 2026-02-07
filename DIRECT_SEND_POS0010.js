const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990010',  // Stanowisko 0010 - ma aktywne paragony
    locationId: '36499',
    pin: '399975'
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
    console.log('🎯 DIRECT - Stanowisko 0010 (ma aktywne paragony)');
    console.log(`📍 MPUID: ${CONFIG.mpuid}`);
    console.log('='.repeat(70));
    
    try {
        console.log('\n[1/2] Próba pobrania tokenu dla 0010...');
        const regData = {
            mp_vendor_code: "INSFT",
            mpuid: CONFIG.mpuid,
            location_id: CONFIG.locationId,
            source: "rad3",
            pin: CONFIG.pin
        };
        
        const tokenRes = await request('/v2/auth/registration', 'POST', regData);
        console.log(`Status: ${tokenRes.status}`);
        
        if (tokenRes.status === 494) {
            console.log('⚠️ 494 - Stanowisko zajęte (oczekiwane)');
            console.log('Body:', tokenRes.body || '(puste)');
            console.log('\n❌ Nie można pobrać tokena dla zajętego stanowiska.');
            console.log('💡 WNIOSEK: Muszę użyć stanowiska, które nie jest zajęte w chmurze.');
            return;
        } else if (tokenRes.status === 493) {
            console.log('⚠️ 493 - Brak uprawnień lub slot niedostępny');
            console.log('\n❌ Stanowisko nie jest dostępne.');
            return;
        } else if (tokenRes.status === 200 || tokenRes.status === 201) {
            const tokenData = JSON.parse(tokenRes.body);
            console.log(`✅ Token: ${tokenData.token.substring(0, 30)}...`);
            
            console.log('\n[2/2] Wysyłanie paragonu (5 PLN)...');
            
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
            const timeStr = now.toTimeString().split(' ')[0];
            const receiptNum = Math.floor(Math.random() * 9000) + 1000;

            const calcData = {
                "radId": CONFIG.mpuid,
                "receipt": [{
                    "cardNumber": "",
                    "cash": "0.00",
                    "currency": "PLN\t\t2\tkasjer\t\t",
                    "dailyReportNumber": "1",
                    "printerId": "NEXUS10",
                    "printoutNumber": "1",
                    "receiptNumber": receiptNum.toString(),
                    "timestampDate": dateStr,
                    "timestampTime": timeStr,
                    "totalPositions": "1",
                    "value": "5.00"
                }],
                "receiptDetails": [{
                    "currency": "PLN",
                    "discount": "0.00",
                    "group": "1",
                    "isCancelled": false,
                    "isPackage": false,
                    "isReturn": false,
                    "position": "1",
                    "price": "5.00",
                    "prodBarcode": "5900001000010",
                    "prodCode": "TEST10",
                    "prodName": "Test Nexus 10",
                    "quantity": "1.000",
                    "receiptNumber": receiptNum.toString(),
                    "timestampDate": dateStr,
                    "timestampTime": timeStr,
                    "totalPositions": "1",
                    "value": "5.00",
                    "vat": "A"
                }],
                "terminalUniqueNumber": CONFIG.mpuid
            };

            console.log('   Calculate2...');
            const encrypted = encryptData(JSON.stringify(calcData), tokenData.crypto_key);
            const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', encrypted, {
                'Authorization': `Bearer ${tokenData.token}`
            });
            
            console.log(`      Status: ${calcRes.status}`);
            if (calcRes.status !== 200) {
                console.log(`      Body: ${calcRes.body}`);
                return;
            }

            console.log('   Send Receipt...');
            const receiptData = { ...calcData };
            receiptData.receipt[0].cash = "5.00";
            receiptData.receipt[0].currency = "PLN\t2\tkasjer\tPLN 0 5.00\t";
            receiptData.receipt[0].fiscalization = "true";

            const encrypted2 = encryptData(JSON.stringify(receiptData), tokenData.crypto_key);
            const receiptRes = await request('/v2/pos/online/receipts/send_receipt', 'POST', encrypted2, {
                'Authorization': `Bearer ${tokenData.token}`
            });

            console.log(`      Status: ${receiptRes.status}`);
            if (receiptRes.status === 200) {
                console.log('\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY! 🎉🎉🎉');
                console.log(`📋 #${receiptNum} | 💰 5.00 PLN`);
                console.log(`📍 Stanowisko 0010 (INSFT)`);
                console.log(`\n✅ SSL/TLS | VENDOR: INSFT | EUROPLATFORMA`);
                console.log(`🎊 INTEGRACJA KOMPLETNA!`);
            } else {
                console.log(`      Body: ${receiptRes.body}`);
            }
        }
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

main();
