/**
 * Użycie DZIAŁAJĄCYCH credentials z Nexusa - stanowisko 10 INSFT
 */
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj DZIAŁAJĄCE credentials z Nexusa!
const creds = JSON.parse(fs.readFileSync('nexus_working_pos10_creds.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = creds.mpuid;  // 737883797084000364990010 - INSFT!
const LOCATION_ID = creds.location_id;

console.log('╔════════════════════════════════════════════════════════╗');
console.log('║  🎯 UŻYCIE DZIAŁAJĄCYCH CREDENTIALS Z NEXUSA          ║');
console.log('║  Stanowisko 10 - INSFT (737883...)                    ║');
console.log('╚════════════════════════════════════════════════════════╝\n');

console.log(`📍 MPUID: ${MPUID}`);
console.log(`🏢 Vendor: ${creds.vendor}`);
console.log(`🔑 Token: ${TOKEN.substring(0, 50)}...`);
console.log(`🔐 Key: ${KEY.substring(0, 20)}...`);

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
    // KROK 1: Diagnostyka POS z vendor INSFT
    console.log('\n[1/2] Wysyłanie DIAGNOSTYKI POS (INSFT)...');
    
    const diagPayload = {
        "mp_ver": "3.5.2",
        "mp_version": "3.5.2",
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": MPUID,
                    "pos_ver": "3.5.2",
                    "last_receipt_no": "200"
                }],
                "id": LOCATION_ID
            }]
        }],
        "mp_firmware_ver": "3.5",
        "mpuid": MPUID,
        "mp_firmware_sub_ver": "2",
        "time": Math.floor(Date.now() / 1000).toString(),
        "timestamp": new Date().toISOString(),
        "mp_vendor_code": "INSFT",
        "source": "rad3",
        "location_id": LOCATION_ID,
        "version": "3.5.2"
    };
    
    const encryptedDiag = encrypt(JSON.stringify(diagPayload), KEY);
    const diagRes = await requestCloud('/v2/mp/diagnostics', 'POST', encryptedDiag, {
        'Content-Type': 'application/text'
    });
    
    console.log(`   Status: ${diagRes.status}`);
    if (diagRes.status === 200) {
        console.log('   ✅ Diagnostyka wysłana!');
    } else {
        console.log(`   ❌ Błąd: ${diagRes.body}`);
    }
    
    // KROK 2: Paragon
    console.log('\n[2/2] Wysyłanie PARAGONU (max 10 PLN)...');
    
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
            "printerId": "INSFT10",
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
            "prodCode": "INSFT10",
            "prodBarcode": "5900001000010",
            "price": price,
            "prodName": "TEST INSOFT POS10",
            "currency": "PLN",
            "position": "1",
            "value": price,
            "receiptNumber": receiptNo,
            "group": "16"
        }]
    };
    
    const encrypted = encrypt(JSON.stringify(receiptPayload), KEY);
    const receiptRes = await requestCloud('/v2/receipts/send_receipt', 'POST', encrypted, {
        'Content-Type': 'application/text'
    });
    
    console.log(`   Status: ${receiptRes.status}`);
    
    if (receiptRes.status === 200) {
        console.log('\n╔════════════════════════════════════════════════════════╗');
        console.log('║  🎉 SUKCES! PARAGON WYSŁANY NA STANOWISKO 10 INSFT!   ║');
        console.log('╚════════════════════════════════════════════════════════╝');
        console.log(`\n📋 Paragon #${receiptNo}`);
        console.log(`💰 Kwota: ${price} PLN`);
        console.log(`📍 MPUID: ${MPUID}`);
        console.log(`🏢 Vendor: INSFT (Insoft PC POS)`);
        console.log(`\n🎯 Sprawdź portal EuroPlatform - stanowisko 10!`);
    } else {
        console.log(`   ❌ ${receiptRes.body}`);
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
