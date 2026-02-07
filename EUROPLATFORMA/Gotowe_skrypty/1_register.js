const https = require('https');
const fs = require('fs');
const config = require('./config');

/**
 * SKRYPT 1: Rejestracja i Przechwycenie Tokenu
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// Upewnij się, że katalog na tokeny istnieje
if (!fs.existsSync(config.tokenDir)) {
    fs.mkdirSync(config.tokenDir, { recursive: true });
}

function request(path, method, data) {
    const options = {
        hostname: config.host,
        port: config.port,
        path: path,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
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

async function register() {
    console.log(`📝 [1/5] Rejestracja stanowiska: ${config.mpuid}`);
    
    // Sprawdź czy token już istnieje
    if (fs.existsSync(config.getTokenPath())) {
        console.log('⚠️ Token już istnieje lokalnie. Pomijam rejestrację.');
        return true;
    }
    
    const payload = JSON.stringify({
        "mp_vendor_code": config.vendor,
        "mpuid": config.mpuid,
        "location_id": config.locationId,
        "source": "rad3",
        "pin": config.pin
    });

    try {
        const res = await request('/v2/auth/registration', 'POST', payload);
        console.log(`   Status: ${res.status}`);
        
        if (res.status === 201) {
            const data = JSON.parse(res.body);
            console.log('✅ Rejestracja udana!');
            
            // Zapisanie tokenu (Przechwytywanie)
            const tokenData = {
                mpuid: config.mpuid,
                token: data.token,
                crypto_key: data.crypto_key,
                timestamp: new Date().toISOString()
            };
            
            fs.writeFileSync(config.getTokenPath(), JSON.stringify(tokenData, null, 2));
            console.log(`💾 Token i klucz zapisane w: ${config.getTokenPath()}`);
            return true;
        } else {
            console.error('❌ Błąd rejestracji:', res.body);
            return false;
        }
    } catch (e) {
        console.error('❌ Błąd połączenia:', e.message);
        return false;
    }
}

if (require.main === module) {
    register();
}

module.exports = register;
