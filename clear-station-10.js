const https = require('https');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: 'edge-api.europlatform.pl', // DIRECT TO EDGE
    port: 443,
    mpuid: '737883797084000364990010', // Station 10
    locationId: '36499',
    vendorCode: 'INSFT',
    pin: '399975'
};

function request(endpoint, method, data) {
    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: endpoint,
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

async function runClear() {
    console.log('🚀 Rozpoczynam czyszczenie MCUID dla stanowiska 10 (EDGE API)...');

    const data = JSON.stringify({
        mpuid: CONFIG.mpuid,
        location_id: CONFIG.locationId,
        source: 'rad3',
        pin: CONFIG.pin
    });

    console.log('📤 POST /v2/auth/mcuidclear');
    const res = await request('/v2/auth/mcuidclear', 'POST', data);
    
    console.log(`Status: ${res.status}`);
    console.log(`Body: ${res.body}`);

    if (res.status === 200 || res.status === 204) {
        console.log('✅ MCUID wyczyszczone! Teraz możesz spróbować rejestracji.');
    } else {
        console.error('❌ Błąd czyszczenia.');
    }
}

runClear();
