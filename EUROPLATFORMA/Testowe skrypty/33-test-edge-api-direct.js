/**
 * Test bezpośredniego połączenia z Edge API EuroPlatform
 * Zgodnie z odkryciami z "Ogólne odkrycia dotyczące europlatoformy cz1.md"
 */

const https = require('https');
const crypto = require('crypto');

// Dane z skryptu Python 18
const TEST_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';
const MPUID = '737883797084000364990001';

async function testEdgeApi() {
    console.log('🧪 TEST: Bezpośrednie połączenie z Edge API (bez szyfrowania body)');
    
    const requestData = {
        mpuid: MPUID,
        mp_vendor_code: 'INSFT',
        companies: []
    };

    const options = {
        hostname: 'edge-api-test.europlatform.pl',
        port: 443,
        path: '/v2/mp/diagnostics',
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
        req.write(JSON.stringify(requestData));
        req.end();
    });
}

testEdgeApi().catch(console.error);
