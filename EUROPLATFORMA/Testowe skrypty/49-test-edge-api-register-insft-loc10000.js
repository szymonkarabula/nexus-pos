/**
 * Test bezpośredniego połączenia z Edge API EuroPlatform (v2/auth/registration)
 * PRÓBA 10: Insoft vendor code + Location 10000
 */

const https = require('https');

async function testEdgeApi() {
    console.log('🧪 TEST: Edge API /v2/auth/registration (INSFT, Location 10000)');
    
    const requestData = {
        mp_vendor_code: 'INSFT',
        mpuid: '737883797084000310000001',
        location_id: '10000',
        source: 'rad3',
        pin: null
    };

    const options = {
        hostname: 'edge-api-test.europlatform.pl',
        port: 443,
        path: '/v2/auth/registration',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform'
        },
        rejectUnauthorized: false
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                console.log(`Status: ${res.statusCode}`);
                console.log(`Headers:`, res.headers);
                console.log(`Body:`, data);
                resolve(data);
            });
        });

        req.on('error', reject);
        req.write(JSON.stringify(requestData));
        req.end();
    });
}

testEdgeApi().catch(console.error);
