/**
 * Test bezpośredniego połączenia z Edge API EuroPlatform (v2/auth/registration)
 * PRÓBA 5: CCI vendor code + EP/TEST host
 */

const https = require('https');

async function testEdgeApi() {
    console.log('🧪 TEST: Edge API /v2/auth/registration (CCI Vendor, EP/TEST)');
    
    const requestData = {
        mp_vendor_code: 'CCI',
        mpuid: '676773000000000100000003', // Nowy MPUID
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
