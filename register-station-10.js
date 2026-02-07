const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990010', // Station 10
    locationId: '36499',
    vendorCode: 'INSFT',
    pin: '399975' // From documentation
};

// === HELPERS ===
function request(endpoint, method, data, headers = {}) {
    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: endpoint,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            ...headers
        }
    };

    if (data) {
        options.headers['Content-Length'] = Buffer.byteLength(data);
    }

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

function encrypt(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

// === MAIN FLOW ===
async function runRegistration() {
    console.log('🚀 Rozpoczynam rejestrację stanowiska 10...');

    // 1. Rejestracja
    console.log('\n1️⃣ POST /v2/auth/registration');
    const regData = JSON.stringify({
        mp_vendor_code: CONFIG.vendorCode,
        mpuid: CONFIG.mpuid,
        location_id: CONFIG.locationId,
        source: 'rad3',
        pin: CONFIG.pin
    });

    const regRes = await request('/v2/auth/registration', 'POST', regData);
    console.log(`Status: ${regRes.status}`);
    console.log(`Body: ${regRes.body}`);

    if (regRes.status !== 201 && regRes.status !== 200) {
        console.error('❌ Błąd rejestracji. Przerywam.');
        return;
    }

    const regResult = JSON.parse(regRes.body);
    const token = regResult.token;
    const cryptoKey = regResult.crypto_key;

    if (!token || !cryptoKey) {
        console.error('❌ Brak tokenu lub klucza w odpowiedzi.');
        return;
    }

    console.log('✅ Otrzymano token i klucz!');

    // 2. Potwierdzenie
    console.log('\n2️⃣ PATCH /v2/auth/confirm');
    const confirmPayload = JSON.stringify({
        mp_vendor_code: CONFIG.vendorCode,
        mpuid: CONFIG.mpuid,
        location_id: CONFIG.locationId,
        source: 'rad3'
    });

    const encryptedConfirm = encrypt(confirmPayload, cryptoKey);

    const confirmRes = await request('/v2/auth/confirm', 'PATCH', encryptedConfirm, {
        'Authorization': `Bearer ${token}`
    });

    console.log(`Status: ${confirmRes.status}`);
    console.log(`Body: ${confirmRes.body}`);

    if (confirmRes.status === 200) {
        console.log('✅ Rejestracja potwierdzona!');
        
        // 3. Zapisz nowe dane do pliku konfiguracyjnego
        const fs = require('fs');
        const path = require('path');
        const appData = process.env.USERPROFILE || process.env.HOME;
        const configPath = path.join(appData, 'AppData', 'Roaming', 'nexus-pos', 'europlatform-config.json');
        
        let config = {};
        if (fs.existsSync(configPath)) {
            config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        }

        config.station = config.station || {};
        config.station.mpuid = CONFIG.mpuid;
        config.station.posNum = '10';
        
        config.credentials = config.credentials || {};
        config.credentials.token = token;
        config.credentials.cryptoKey = cryptoKey;
        config.generatedAt = new Date().toISOString();

        fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
        console.log(`💾 Zapisano nową konfigurację do: ${configPath}`);

        console.log('⚠️ WAŻNE: Teraz zrestartuj usługę RadServ (lub zrób to ręcznie w usługach Windows) i przeładuj Nexusa.');
    } else {
        console.error('❌ Błąd potwierdzenia.');
    }
}

runRegistration();
