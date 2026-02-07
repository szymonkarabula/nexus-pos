/**
 * Rejestracja RadServ - próba różnych metod z PIN
 */

const https = require('https');

const LOCATION_ID = '36499';
const POS_NUM = '3';
const PIN = '399975';
const MPUID = '737883797084000364990003';

function request(method, endpoint, data) {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(data);
        
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: endpoint,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body)
            },
            rejectUnauthorized: false
        };
        
        console.log(`\n📤 ${method} ${endpoint}`);
        console.log(`   Body: ${body}`);
        
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                console.log(`📥 Response: ${res.statusCode}`);
                if (data) console.log(`   Data: ${data.substring(0, 200)}`);
                resolve({ status: res.statusCode, data });
            });
        });
        
        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

async function main() {
    console.log('╔══════════════════════════════════════════════╗');
    console.log('║   REJESTRACJA Z PIN - RÓŻNE METODY           ║');
    console.log('╚══════════════════════════════════════════════╝');
    console.log(`\nLocation: ${LOCATION_ID}, POS: ${POS_NUM}, PIN: ${PIN}`);
    console.log(`MPUID: ${MPUID}`);
    
    // Metoda 1: PATCH /v2/auth/confirm bezpośrednio
    console.log('\n\n=== METODA 1: PATCH /v2/auth/confirm ===');
    await request('PATCH', '/v2/auth/confirm', {
        location_id: LOCATION_ID,
        pos_num: POS_NUM,
        pin: PIN
    });
    
    // Metoda 2: POST /v2/auth/registration bez mpuid
    console.log('\n\n=== METODA 2: POST /v2/auth/registration (bez mpuid) ===');
    await request('POST', '/v2/auth/registration', {
        location_id: LOCATION_ID,
        pos_num: POS_NUM,
        mp_vendor_code: 'NexusPOS'
    });
    
    // Metoda 3: POST z pin w różnych formatach
    console.log('\n\n=== METODA 3: POST z pin jako number ===');
    await request('POST', '/v2/auth/registration', {
        location_id: LOCATION_ID,
        pos_num: POS_NUM,
        pin: 399975,  // jako number
        mp_vendor_code: 'NexusPOS'
    });
    
    // Sprawdź status
    console.log('\n\n=== SPRAWDZENIE MCUID ===');
    const status = await request('POST', '/v2/mp/status', {});
    
    // Wyciągnij MCUID z extended
    try {
        const statusData = JSON.parse(status.data);
        console.log('\nRadServ version:', statusData.version);
        console.log('Uptime:', statusData.uptime);
    } catch (e) {}
}

main().catch(console.error);
