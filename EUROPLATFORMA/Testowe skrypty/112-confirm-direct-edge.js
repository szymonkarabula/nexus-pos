const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * SKRYPT 112: Potwierdzenie tokenu bezpośrednio w Edge API
 */

const CONFIG = {
    host: 'edge-api.europlatform.pl',
    mpuid: '737883797084000364990010',
    tokenFile: 'registered_tokens/station_737883797084000364990010_radserv.json'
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
    // Confirm request body usually contains mpuid or is empty?
    // In 45-test-full... it was: { "mpuid": ... }
    // Encrypted.
    
    const plaintext = JSON.stringify(data);
    console.log('Plaintext:', plaintext);
    const encryptedBody = encryptData(plaintext, keyHex);

    const options = {
        hostname: CONFIG.host,
        port: 443,
        path: endpoint,
        method: method,
        headers: {
            'Content-Type': 'application/text', // Edge API expects text for encrypted
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${token}`,
            'Content-Length': Buffer.byteLength(encryptedBody)
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let responseBody = '';
            res.on('data', chunk => responseBody += chunk);
            res.on('end', () => {
                resolve({ status: res.statusCode, body: responseBody });
            });
        });
        req.on('error', reject);
        req.write(encryptedBody);
        req.end();
    });
}

async function run() {
    console.log(`🚀 START: Potwierdzanie tokenu dla ${CONFIG.mpuid} na Edge API`);
    const tokenData = loadTokenData();
    
    const confirmData = {
        "mp_vendor_code": "INSFT",
        "mpuid": CONFIG.mpuid,
        "location_id": "36499",
        "source": "rad3",
        "pin": "399975" // Include PIN just in case
    };

    try {
        const res = await request('/v2/auth/confirm', 'PATCH', confirmData, tokenData.token, tokenData.crypto_key);
        console.log(`Status: ${res.status}`);
        console.log(`Body: ${res.body}`);
        
        if (res.status === 200) {
            console.log('✅ Token potwierdzony na Edge API!');
        } else {
            console.log('❌ Błąd potwierdzania.');
        }
    } catch (e) {
        console.error(e.message);
    }
}

run();
