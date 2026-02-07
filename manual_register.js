const https = require('https');
const fs = require('fs');
const path = require('path');

// TEST POS 10 (TEN KTÓRY DZIAŁA/JEST ZAREJESTROWANY)
const LOCATION_ID = '36499';
const PIN = '399975';
const POS_NUM = '10'; 
// STARY MPUID (NIE LOSOWY)
const MPUID = '737883797084000364990010';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function request(options, data = null) {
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
    console.log(`TEST DIAGNOSTYCZNY: POS ${POS_NUM}, MPUID: ${MPUID}`);
    
    const payload = JSON.stringify({
        mp_vendor_code: 'INSFT',
        mpuid: MPUID,
        location_id: LOCATION_ID,
        source: 'rad3',
        pin: PIN
    });

    console.log('Wysyłam request...');
    try {
        const res = await request({
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/auth/registration',
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
        }, payload);

        console.log(`STATUS: ${res.status}`);
        console.log(`BODY: ${res.body}`);
        
        if (res.status === 409) {
            console.log("WNIOSEK: PIN i LOKACJA SĄ OK! (Błąd 409 oznacza 'Zajęte', czyli autoryzacja przeszła).");
        } else if (res.status === 493) {
            console.log("WNIOSEK: PIN LUB LOKACJA SĄ BŁĘDNE! (Błąd 493 to brak autoryzacji).");
        } else if (res.status === 201) {
            console.log("WNIOSEK: O DZIWO PRZESZŁO! (Mamy token).");
        }

    } catch (e) {
        console.error(e);
    }
}

run();