const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * SKRYPT 2: Potwierdzenie Rejestracji (Logowanie do systemu)
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function loadToken() {
    const path = config.getTokenPath();
    if (!fs.existsSync(path)) {
        throw new Error(`Brak pliku tokenu: ${path}. Uruchom najpierw 1_register.js`);
    }
    return JSON.parse(fs.readFileSync(path, 'utf8'));
}

function request(path, method, data, token) {
    const options = {
        hostname: config.host,
        port: config.port,
        path: path,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${token}`,
            'Content-Length': Buffer.byteLength(data)
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function confirm() {
    console.log(`🔐 [2/5] Potwierdzanie rejestracji dla: ${config.mpuid}`);
    
    try {
        const tokenData = loadToken();
        
        const payload = JSON.stringify({
            "mp_vendor_code": config.vendor,
            "mpuid": config.mpuid,
            "location_id": config.locationId,
            "source": "rad3",
            "pin": config.pin
        });

        // Szyfrowanie body
        const encryptedBody = encryption.encrypt(payload, tokenData.crypto_key);

        const res = await request('/v2/auth/confirm', 'PATCH', encryptedBody, tokenData.token);
        console.log(`   Status: ${res.status}`);
        
        if (res.status === 200) {
            console.log('✅ Rejestracja potwierdzona!');
            return true;
        } else if (res.status === 496) {
            console.log('⚠️ Token już potwierdzony (496). Kontynuuję.');
            return true;
        } else {
            console.error('❌ Błąd potwierdzenia:', res.body);
            return false;
        }
    } catch (e) {
        console.error('❌ Błąd:', e.message);
        return false;
    }
}

if (require.main === module) {
    confirm();
}

module.exports = confirm;
