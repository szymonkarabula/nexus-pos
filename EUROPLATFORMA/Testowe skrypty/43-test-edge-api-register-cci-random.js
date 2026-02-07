/**
 * Test bezpośredniego połączenia z Edge API EuroPlatform (v2/auth/registration)
 * PRÓBA 6: CCI vendor code + Random MPUID
 */

const https = require('https');

async function testEdgeApi() {
    console.log('🧪 TEST: Edge API /v2/auth/registration (CCI, Random MPUID)');
    
    const randomSuffix = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
    const requestData = {
        mp_vendor_code: 'CCI',
        mpuid: '6767730000000001' + randomSuffix,
        location_id: '10000',
        source: 'rad3',
        pin: null
    };

    console.log(`Używam MPUID: ${requestData.mpuid}`);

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
