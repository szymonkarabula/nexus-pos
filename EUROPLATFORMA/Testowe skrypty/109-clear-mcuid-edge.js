const https = require('https');
const fs = require('fs');
const path = require('path');

/**
 * SKRYPT 109: Czyszczenie MCUID na Edge API i ponowna rejestracja przez RadServ
 */

const CONFIG = {
    edgeHost: 'edge-api.europlatform.pl',
    radHost: '127.0.0.1',
    radPort: 10443,
    mpuid: '737883797084000364990010',
    locationId: '36499',
    pin: '399975',
    vendor: 'INSFT'
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

async function requestEdge(path, method, data) {
    const options = {
        hostname: CONFIG.edgeHost,
        port: 443,
        path: path,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform'
        }
    };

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

async function requestRad(path, method, data) {
    const options = {
        hostname: CONFIG.radHost,
        port: CONFIG.radPort,
        path: path,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform'
        }
    };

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

async function run() {
    console.log(`🚀 START: Próba naprawy sytuacji dla ${CONFIG.mpuid}`);

    // 1. Clear MCUID on Edge API (Direct)
    console.log('\n1️⃣ Czyszczenie MCUID na Edge API...');
    const clearData = JSON.stringify({
        "mp_vendor_code": CONFIG.vendor,
        "mpuid": CONFIG.mpuid,
        "location_id": CONFIG.locationId,
        "source": "rad3"
    });
    
    // Endpoint mcuidclear might require token? Docs say POST /v2/auth/mcuidclear
    // Usually auth endpoints are open or use basic auth/pin.
    // Let's try plain.
    const clearRes = await requestEdge('/v2/auth/mcuidclear', 'POST', clearData);
    console.log(`   Status: ${clearRes.status}`);
    console.log(`   Body: ${clearRes.body}`);

    // 2. Register via RadServ
    console.log('\n2️⃣ Rejestracja przez RadServ...');
    const regData = JSON.stringify({
        "mp_vendor_code": CONFIG.vendor,
        "mpuid": CONFIG.mpuid,
        "location_id": CONFIG.locationId,
        "source": "rad3",
        "pin": CONFIG.pin
    });

    const regRes = await requestRad('/v2/auth/registration', 'POST', regData);
    console.log(`   Status: ${regRes.status}`);
    console.log(`   Body: ${regRes.body}`);

    if (regRes.status === 201) {
        console.log('✅ SUKCES! RadServ przyjął rejestrację.');
        
        // 3. Confirm via RadServ
        console.log('\n3️⃣ Potwierdzanie przez RadServ...');
        const confirmRes = await requestRad('/v2/auth/confirm', 'PATCH', regData);
        console.log(`   Status: ${confirmRes.status}`);
        
        if (confirmRes.status === 200) {
            console.log('🎉 PEŁNY SUKCES! Restartuję RadServ...');
            // Trigger restart via menu if possible, or wait for auto-restart
            // RadServ usually restarts automatically after confirm.
        }
    } else {
        console.log('❌ Rejestracja przez RadServ nieudana.');
    }
}

run();
