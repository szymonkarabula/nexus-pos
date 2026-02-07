const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Token stanowiska 40 (RadServ jest na tym stanowisku!)
const creds = JSON.parse(fs.readFileSync('direct_cci_pos40_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = creds.mpuid;  // 676773000000000364990040 - stanowisko 40!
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
    console.log('║  🎯 PEŁNA DIAGNOSTYKA + PARAGON DLA STANOWISKA 40     ║');
    console.log('║  Z VENDOR_CODE: INSFT                                  ║');
    console.log('╚════════════════════════════════════════════════════════╝');
    console.log(`\n📍 MCUID: ${MPUID} (stanowisko 40 - to samo co RadServ!)`);
    console.log(`🎯 Wymuszam vendor: INSFT\n`);
    
    // KROK 1: Pełna diagnostyka POS z vendor INSFT
    console.log('[1/2] Wysyłanie PEŁNEJ DIAGNOSTYKI POS z vendor INSFT...');
    
    const diagPayload = {
        "mp_ver": "3.5.2",
        "mp_version": "3.5.2",
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": MPUID,
                    "pos_ver": "3.5.2",
                    "last_receipt_no": "100"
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
        "current_scripts_version": "3.0.1",
        "embedded_scripts_version": "3.0.1",
        "version": "3.5.2"
    };
    
    const encryptedDiag = encrypt(JSON.stringify(diagPayload), KEY);
    
    // Próba 1: /v2/mp/diagnostics
    const diagRes1 = await requestCloud('/v2/mp/diagnostics', 'POST', encryptedDiag, {
        'Content-Type': 'application/text'
    });
    console.log(`   /v2/mp/diagnostics: ${diagRes1.status}`);
    
    // Próba 2: /v2/pos/online/diagnostics
    const diagRes2 = await requestCloud('/v2/pos/online/diagnostics', 'POST', encryptedDiag, {
        'Content-Type': 'application/text'
    });
    console.log(`   /v2/pos/online/diagnostics: ${diagRes2.status}`);
    
    // Próba 3: Niezaszyfrowana diagnostyka
    const diagRes3 = await requestCloud('/v2/mp/diagnostics', 'POST', diagPayload);
    console.log(`   /v2/mp/diagnostics (plain): ${diagRes3.status}`);
    
    if (diagRes1.status === 200 || diagRes2.status === 200 || diagRes3.status === 200) {
        console.log('   ✅ Diagnostyka wysłana!');
    } else {
        console.log(`   ⚠️ Diagnostyka może nie przejść, kontynuuję...`);
    }
    
    // KROK 2: Paragon z vendor INSFT
    console.log('\n[2/2] Wysyłanie PARAGONU z vendor INSFT...');
    
    const now = new Date();
    const price = (Math.random() * 8 + 1).toFixed(2);
    const receiptNo = Math.floor(Date.now() / 1000).toString();
    
    const receiptPayload = {
        "radId": MPUID,
        "terminalUniqueNumber": MPUID,
        "mp_vendor_code": "INSFT",
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "1",
            "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
            "timestampTime": now.toTimeString().slice(0, 8),
            "printerId": "INSFT40",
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
            "prodCode": "INSFT40",
            "prodBarcode": "5900001000040",
            "price": price,
            "prodName": "TEST INSOFT POS40",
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
        console.log('║  🎉 WYSŁANO DLA STANOWISKA 40 Z VENDOR INSFT!         ║');
        console.log('╚════════════════════════════════════════════════════════╝');
        console.log(`\n📋 Paragon #${receiptNo}`);
        console.log(`💰 Kwota: ${price} PLN`);
        console.log(`📍 MCUID: ${MPUID} (stanowisko 40)`);
        console.log(`🏢 Wymuszony vendor: INSFT`);
        console.log(`\n🎯 Sprawdź portal EuroPlatform!`);
        console.log(`   Czy stanowisko 40 pokazuje teraz "Insoft PC POS"?`);
    } else {
        console.log(`   ❌ ${receiptRes.body}`);
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
