const crypto = require('crypto');
const https = require('https');
const fs = require('fs');
const agent = new https.Agent({ rejectUnauthorized: false });

// Klucz z RadServ
const keyHex = '0B014A4F415785AD2AC24C237229247DFDAFFE7DC4E302BB3AF029986D98E8BF';
const key = Buffer.from(keyHex, 'hex');

// MCUID zarejestrowanego stanowiska
const mpuid = '676773000000000364990004';

// Generowanie tokena JWT HS256
function base64url(data) {
    return Buffer.from(data).toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

const header = { alg: 'HS256', typ: 'JWT' };
const now = Math.floor(Date.now() / 1000);
const payload = {
    vendor_code: 'CCI',
    iss: 'comp-ci',
    mpuid: mpuid,
    exp: now + 86400 * 365 * 10, // 10 lat
    iat: now
};

const headerEnc = base64url(JSON.stringify(header));
const payloadEnc = base64url(JSON.stringify(payload));
const signatureInput = headerEnc + '.' + payloadEnc;

const signature = crypto.createHmac('sha256', key).update(signatureInput).digest();
const signatureEnc = signature.toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

const token = headerEnc + '.' + payloadEnc + '.' + signatureEnc;

console.log('=== Wygenerowany Token JWT ===');
console.log('Token:', token.substring(0, 80) + '...');
console.log('MPUID:', mpuid);

// Test tokena
console.log('\n=== Test tokena na /v2/mp/status ===');

const req = https.request({
    hostname: 'rad.mparagon.pl',
    port: 10443,
    path: '/v2/mp/status',
    method: 'POST',
    agent,
    headers: { 
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
    }
}, res => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', () => {
        console.log('Status:', res.statusCode);
        if (res.statusCode === 200) {
            console.log('✅ TOKEN DZIAŁA!');
            console.log('Response:', data.substring(0, 200));
            
            // Zapisz token
            fs.writeFileSync('generated-token.txt', token);
            fs.writeFileSync('europlatform-token.json', JSON.stringify({
                token: token,
                mcuid: mpuid,
                generated: new Date().toISOString()
            }, null, 2));
            console.log('\nToken zapisany do europlatform-token.json');
        } else {
            console.log('Response:', data || '(pusta)');
        }
    });
});

req.on('error', e => console.error('Błąd:', e.message));
req.write('{}');
req.end();
