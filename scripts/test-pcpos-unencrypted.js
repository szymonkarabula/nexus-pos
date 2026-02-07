/**
 * Test bez szyfrowania - może RadServ sam szyfruje?
 */

const https = require('https');

const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';
const MPUID = '737883797084000364990001';

function sendRequest(endpoint, data, contentType = 'application/json') {
    return new Promise((resolve, reject) => {
        const body = typeof data === 'string' ? data : JSON.stringify(data);
        
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: endpoint,
            method: 'POST',
            headers: {
                'Content-Type': contentType,
                'Authorization': `Bearer ${TOKEN}`,
                'User-Agent': 'NexusPOS-Test'
            },
            rejectUnauthorized: false
        };
        
        console.log(`\n📤 POST ${endpoint} (${contentType})`);
        
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                console.log(`📥 Response: ${res.statusCode}`);
                console.log(`   Body: ${data.substring(0, 300)}`);
                resolve({ status: res.statusCode, data });
            });
        });
        
        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

async function main() {
    console.log('=== TEST BEZ SZYFROWANIA ===\n');
    
    // Test 1: get_events z JSON
    console.log('\n--- Test 1: get_events (application/json) ---');
    await sendRequest('/v2/devices/get_events', { radId: MPUID }, 'application/json');
    
    // Test 2: get_events z text (niezaszyfrowany JSON)
    console.log('\n--- Test 2: get_events (application/text, niezaszyfrowany JSON) ---');
    await sendRequest('/v2/devices/get_events', JSON.stringify({ radId: MPUID }), 'application/text');
    
    // Test 3: calculate z JSON
    console.log('\n--- Test 3: calculate (application/json) ---');
    const calcData = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        items: [{ ean: 'TEST', quantity: 1, price: 9.99 }]
    };
    await sendRequest('/v2/pos/online/promo/calculate', calcData, 'application/json');
    
    // Test 4: calculate2 z JSON
    console.log('\n--- Test 4: calculate2 (application/json) ---');
    await sendRequest('/v2/pos/online/promo/calculate2', calcData, 'application/json');
    
    console.log('\n=== KONIEC ===');
}

main().catch(console.error);
