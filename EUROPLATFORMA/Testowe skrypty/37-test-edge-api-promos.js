/**
 * Test bezpośredniego połączenia z Edge API EuroPlatform (v2/promos/get_promos)
 */

const https = require('https');

// Dane z skryptu Python 18
const TEST_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';

async function testEdgeApi() {
    console.log('🧪 TEST: Edge API /v2/promos/get_promos');
    
    const options = {
        hostname: 'edge-api-test.europlatform.pl',
        port: 443,
        path: '/v2/promos/get_promos',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${TEST_TOKEN}`,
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
        req.write('{}');
        req.end();
    });
}

testEdgeApi().catch(console.error);
