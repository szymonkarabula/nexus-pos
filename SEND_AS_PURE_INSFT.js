const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Token INSFT stanowiska 11!
const creds = JSON.parse(fs.readFileSync('direct_insft_pos11_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = creds.mpuid;  // 737883797084000364990011 - INSFT!
const LOCATION_ID = '36499';

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function requestCloud(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
        const options = {
            hostname: 'edge-api.europlatform.pl',
            port: 443,
            path: path,
            method: method,
            headers: {
                'Content-Type': headers['Content-Type'] || 'application/json',
                'Authorization': `Bearer ${TOKEN}`,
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
    console.log('╔════════════════════════════════════════════════════════╗');
    console.log('║  🎯 PURE INSFT - STANOWISKO 11 (737883...)            ║');
    console.log('╚════════════════════════════════════════════════════════╝');
    console.log(`\n📍 MPUID: ${MPUID}`);
    console.log(`🏢 Vendor: INSFT (Insoft PC POS)`);
    console.log(`🔑 Token: ${TOKEN.substring(0, 40)}...\n`);
    
    // KROK 1: Diagnostyka INSFT
    console.log('[1/2] Wysyłanie DIAGNOSTYKI INSFT...');
    
    const diagPayload = {
        "mp_ver": "3.5.2",
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": MPUID,
                    "pos_ver": "3.5.2",
                    "last_receipt_no": "0"
                }],
                "id": LOCATION_ID
            }]
        }],
        "mp_firmware_ver": "3.5",
        "mpuid": MPUID,
        "mp_firmware_sub_ver": "2",
        "time": Math.floor(Date.now() / 1000).toString(),
        "mp_vendor_code": "INSFT"
    };
    
    const encryptedDiag = encrypt(JSON.stringify(diagPayload), KEY);
    const diagRes = await requestCloud('/v2/mp/diagnostics', 'POST', encryptedDiag, {
        'Content-Type': 'application/text'
    });
    
    console.log(`   Status: ${diagRes.status}`);
    if (diagRes.status === 200) {
        console.log('   ✅ Diagnostyka INSFT wysłana!');
    }
    
    // KROK 2: Paragon INSFT
    console.log('\n[2/2] Wysyłanie PARAGONU INSFT...');
    
    const now = new Date();
    const price = (Math.random() * 8 + 1).toFixed(2);
    const receiptNo = Math.floor(Date.now() / 1000).toString();
    
    const receiptPayload = {
        "radId": MPUID,
        "terminalUniqueNumber": MPUID,
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "1",
            "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
            "timestampTime": now.toTimeString().slice(0, 8),
            "printerId": "INSFT11",
            "printoutNumber": receiptNo,
            "currency": "PLN",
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
            "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
            "vat": "C",
            "timestampTime": now.toTimeString().slice(0, 8),
            "discount": "0.00",
            "isPackage": false,
            "prodCode": "INSFT11",
            "prodBarcode": "5900001000011",
            "price": price,
            "prodName": "TEST INSOFT POS11",
            "currency": "PLN",
            "position": "1",
            "value": price,
            "receiptNumber": receiptNo,
            "group": "16"
        }]
    };
    
    const encrypted = encrypt(JSON.stringify(receiptPayload), KEY);
    const receiptRes = await requestCloud('/receipts/send_receipt', 'POST', encrypted, {
        'Content-Type': 'application/text'
    });
    
    console.log(`   Status: ${receiptRes.status}`);
    
    if (receiptRes.status === 200) {
        console.log('\n╔════════════════════════════════════════════════════════╗');
        console.log('║  🎉 SUKCES! PARAGON WYSŁANY JAKO INSFT!               ║');
        console.log('╚════════════════════════════════════════════════════════╝');
        console.log(`\n📋 Paragon #${receiptNo}`);
        console.log(`💰 Kwota: ${price} PLN`);
        console.log(`📍 MPUID: ${MPUID}`);
        console.log(`🏢 Vendor: INSFT (Insoft PC POS)`);
        console.log(`\n🎯 Sprawdź portal EuroPlatform!`);
        console.log(`   Stanowisko 11 powinno być jako "Insoft PC POS"!`);
    } else {
        console.log(`   ❌ ${receiptRes.body}`);
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
