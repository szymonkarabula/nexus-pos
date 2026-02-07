/**
 * REJESTRACJA BEZPOŚREDNIO PRZEZ EDGE API
 */

const https = require('https');

const LOCATION_ID = '36499';
const POS_NUM = '99';  // Nowy numer
const PIN = '399975';
const MPUID = '737883797084000364990099';  // Nowy MPUID dla stanowiska 99

const EDGE_API = 'edge-api.europlatform.pl';

function post(endpoint, data) {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(data);
        
        console.log(`\n📤 POST https://${EDGE_API}${endpoint}`);
        console.log(`   Body: ${body}`);
        
        const options = {
            hostname: EDGE_API,
            port: 443,
            path: endpoint,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'NexusPOS/1.0'
            },
            rejectUnauthorized: false
        };
        
        const req = https.request(options, (res) => {
            let responseBody = '';
            res.on('data', chunk => responseBody += chunk);
            res.on('end', () => {
                console.log(`📥 Response: ${res.statusCode}`);
                console.log(`   Body: ${responseBody}`);
                resolve({ status: res.statusCode, body: responseBody });
            });
        });
        
        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

async function main() {
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║  📝 REJESTRACJA PRZEZ EDGE API                            ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    
    console.log(`\nLocation: ${LOCATION_ID}`);
    console.log(`POS: ${POS_NUM}`);
    console.log(`PIN: ${PIN}`);
    console.log(`MPUID: ${MPUID}`);
    
    // Próba 1: /v2/auth/registration
    console.log('\n\n=== PRÓBA 1: /v2/auth/registration ===');
    await post('/v2/auth/registration', {
        location_id: LOCATION_ID,
        pos_num: POS_NUM,
        pin: PIN,
        mpuid: MPUID,
        mp_vendor_code: 'NexusPOS'
    });
    
    // Próba 2: /api/v2/auth/registration  
    console.log('\n\n=== PRÓBA 2: /api/v2/auth/registration ===');
    await post('/api/v2/auth/registration', {
        location_id: LOCATION_ID,
        pos_num: POS_NUM,
        pin: PIN,
        mpuid: MPUID,
        mp_vendor_code: 'NexusPOS'
    });
    
    // Próba 3: /v2/devices/registration
    console.log('\n\n=== PRÓBA 3: /v2/devices/registration ===');
    await post('/v2/devices/registration', {
        location_id: LOCATION_ID,
        pos_num: POS_NUM,
        pin: PIN,
        mpuid: MPUID,
        mp_vendor_code: 'NexusPOS'
    });
}

main().catch(console.error);
