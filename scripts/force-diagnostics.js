const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj token z pliku
const creds = JSON.parse(fs.readFileSync('pos21_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = "676773000000000364990022";
const LOCATION_ID = "36499";

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function request(path, method, body) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: path,
            method: method,
            headers: { 
                'Content-Type': 'application/text',
                'Authorization': `Bearer ${TOKEN}`
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                resolve({ statusCode: res.statusCode, body: data });
            });
        });

        req.on('error', (e) => reject(e));
        req.write(body);
        req.end();
    });
}

async function main() {
    console.log("🎭 FORCE DIAGNOSTICS (Direct Override)...");
    
    // Dane identyczne jak w PC POS
    const diagPayload = {
        "mp_ver": "7.9.66.158",
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": MPUID,
                    "pos_ver": "7.9.66.158",
                    "last_receipt_no": "0"
                }],
                "id": LOCATION_ID
            }]
        }],
        "mp_firmware_ver": "7.9.66",
        "mpuid": MPUID,
        "mp_firmware_sub_ver": "158",
        "time": Math.floor(Date.now() / 1000).toString(),
        "mp_vendor_code": "INSFT" // <--- To jest kluczowe!
    };

    const encryptedDiag = encrypt(JSON.stringify(diagPayload), KEY);
    
    // Wysyłamy do RadServ, który przekaże to do chmury
    const res = await request('/v2/mp/diagnostics', 'POST', encryptedDiag);
    
    console.log(`Status: ${res.statusCode}`);
    if (res.statusCode === 200) {
        console.log("✅ Wymuszona diagnostyka wysłana!");
        console.log("   Sprawdź w dashboardzie czy Vendor zmienił się na 'Insoft PC POS'.");
    } else {
        console.log(`❌ Błąd: ${res.body}`);
    }
}

main().catch(console.error);
