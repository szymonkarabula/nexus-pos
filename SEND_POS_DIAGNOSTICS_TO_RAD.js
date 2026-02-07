/**
 * Wysłanie diagnostyki POS do RadServ
 * Aby wypełnić pole "Diagnostyka POS" na stronie diagnostyki
 */
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Dane RadServ - stanowisko 40
const TOKEN_FILE = 'direct_cci_pos40_token.json';
const creds = JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = creds.mpuid;  // 676773000000000364990040
const LOCATION_ID = '36499';

console.log('╔════════════════════════════════════════════════════════╗');
console.log('║  📡 WYSYŁANIE DIAGNOSTYKI POS DO RADSERV              ║');
console.log('╚════════════════════════════════════════════════════════╝\n');
console.log(`📍 MCUID: ${MPUID}`);
console.log(`🔑 Token: ${TOKEN.substring(0, 40)}...`);

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function requestRad(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: path,
            method: method,
            headers: {
                'Content-Type': headers['Content-Type'] || 'application/json',
                'User-Agent': 'PcmPlatform',  // Kluczowe dla RadServ!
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
    // Diagnostyka POS - payload jak z Insoft PC POS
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
        "version": "3.5.2"
    };

    console.log('\n[1/4] Próba /v2/pos/online/diagnostics (zaszyfrowane)...');
    let encrypted = encrypt(JSON.stringify(diagPayload), KEY);
    let res = await requestRad('/v2/pos/online/diagnostics', 'POST', encrypted, {
        'Content-Type': 'application/text'
    });
    console.log(`   Status: ${res.status} - ${res.body.substring(0, 100)}`);

    console.log('\n[2/4] Próba /v2/mp/diagnostics (zaszyfrowane)...');
    res = await requestRad('/v2/mp/diagnostics', 'POST', encrypted, {
        'Content-Type': 'application/text'
    });
    console.log(`   Status: ${res.status} - ${res.body.substring(0, 100)}`);

    console.log('\n[3/4] Próba /v2/pos/online/diagnostics (plain JSON)...');
    res = await requestRad('/v2/pos/online/diagnostics', 'POST', diagPayload);
    console.log(`   Status: ${res.status} - ${res.body.substring(0, 100)}`);

    console.log('\n[4/4] Próba /v2/mp/diagnostics (plain JSON)...');
    res = await requestRad('/v2/mp/diagnostics', 'POST', diagPayload);
    console.log(`   Status: ${res.status} - ${res.body.substring(0, 100)}`);

    // Sprawdź czy diagnostyka została zaktualizowana
    console.log('\n📊 Sprawdzam diagnostykę RadServ...');
    const diagCheck = await requestRad('/menu/diagnostics', 'GET', '');
    
    if (diagCheck.body.includes('niedostępne')) {
        console.log('❌ Diagnostyka POS nadal "niedostępne"');
    } else if (diagCheck.body.includes('Diagnostyka POS')) {
        console.log('✅ Diagnostyka POS zaktualizowana!');
    }
    
    // Wyciągnij vendor z odpowiedzi
    const vendorMatch = diagCheck.body.match(/CCI|Insoft/i);
    if (vendorMatch) {
        console.log(`🏢 Vendor w RadServ: ${vendorMatch[0]}`);
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
