const https = require('https');
const fs = require('fs');
const path = require('path');

/**
 * SKRYPT 113: Potwierdzenie rejestracji przez RadServ Z TOKENEM
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990010',
    tokenFile: 'registered_tokens/station_737883797084000364990010_radserv.json',
    locationId: '36499',
    pin: '399975',
    vendor: 'INSFT'
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function loadTokenData() {
    try {
        const content = fs.readFileSync(path.join(__dirname, CONFIG.tokenFile), 'utf8');
        return JSON.parse(content);
    } catch (e) {
        console.error('❌ Nie można wczytać pliku tokenu:', e.message);
        process.exit(1);
    }
}

const crypto = require('crypto');

function encryptData(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function request(endpoint, method, data, token, keyHex) {
    const encryptedBody = encryptData(data, keyHex);
    
    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: endpoint,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${token}`,
            'Content-Length': Buffer.byteLength(encryptedBody)
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        req.write(encryptedBody);
        req.end();
    });
}

async function run() {
    console.log(`🚀 START: Potwierdzanie przez RadServ (z tokenem i szyfrowaniem)...`);
    const tokenData = loadTokenData();
    
    const confirmData = JSON.stringify({
        "mp_vendor_code": CONFIG.vendor,
        "mpuid": CONFIG.mpuid,
        "location_id": CONFIG.locationId,
        "source": "rad3",
        "pin": CONFIG.pin
    });

    const res = await request('/v2/auth/confirm', 'PATCH', confirmData, tokenData.token, tokenData.crypto_key);
    console.log(`   Status: ${res.status}`);
    console.log(`   Body: ${res.body}`);
    
    if (res.status === 200) {
        console.log('✅ Potwierdzono! Restartuję RadServ...');
        // Trigger restart
        // (We assume RadServ restarts itself or we trigger it via menu)
    }
}

run();
