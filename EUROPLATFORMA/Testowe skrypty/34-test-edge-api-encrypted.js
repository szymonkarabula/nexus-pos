/**
 * Test bezpośredniego połączenia z Edge API EuroPlatform z szyfrowaniem
 */

const https = require('https');
const crypto = require('crypto');

// Dane z skryptu Python 18
const TEST_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';
const TEST_CRYPTO_KEY_RAW = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062';
const MPUID = '737883797084000364990001';

function encryptData(plaintext, key) {
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function testEdgeApi() {
    console.log('🧪 TEST: Bezpośrednie połączenie z Edge API z SZYFROWANIEM');
    
    const requestData = {
        mpuid: MPUID,
        mp_vendor_code: 'INSFT',
        companies: []
    };

    const key = Buffer.from(TEST_CRYPTO_KEY_RAW, 'hex').slice(0, 32);
    const encryptedBody = encryptData(JSON.stringify(requestData), key);

    const options = {
        hostname: 'edge-api-test.europlatform.pl',
        port: 443,
        path: '/v2/mp/diagnostics',
        method: 'POST',
        headers: {
            'Content-Type': 'application/text',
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
        req.write(encryptedBody);
        req.end();
    });
}

testEdgeApi().catch(console.error);
