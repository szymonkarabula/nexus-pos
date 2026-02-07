const crypto = require('crypto');
const https = require('https');
const fs = require('fs');
const agent = new https.Agent({ rejectUnauthorized: false });

// Dane z Edge API
const tokenData = JSON.parse(fs.readFileSync('edge-token.json'));
const cryptoKeyHex = tokenData.crypto_key;
const key = Buffer.from(cryptoKeyHex, 'hex');

console.log('Crypto Key (hex):', cryptoKeyHex);
console.log('Key length:', key.length, 'bytes');

// Generowanie tokena
function base64url(data) {
    return Buffer.from(data).toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

// MPUID stanowiska 4 (lokalny RadServ)
const mpuid = '676773000000000364990004';

const header = { typ: 'JWT', alg: 'HS256' };
const now = Math.floor(Date.now() / 1000);
const payload = {
    vendor_code: 'CCI',
    iss: 'comp-ci',
    mpuid: mpuid,
    exp: now + 86400 * 365 * 10,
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

console.log('\n=== Token wygenerowany z crypto_key z Edge API ===');
console.log('Token:', token.substring(0, 80) + '...');
console.log('MPUID:', mpuid);

// Zapisz
fs.writeFileSync('nexus-token.json', JSON.stringify({
    token: token,
    mpuid: mpuid,
    crypto_key: cryptoKeyHex
}, null, 2));
console.log('\nZapisano do nexus-token.json');

// Test tokena na RadServ
console.log('\n=== Test tokena na RadServ ===');

const body = JSON.stringify({
    radId: mpuid,
    receipt: [{
        cardNumber: '',
        cash: '0.00',
        currency: 'PLN',
        dailyReportNumber: '0',
        printerId: '',
        printoutNumber: '0',
        receiptNumber: '400',
        timestampDate: '2026.01.21',
        timestampTime: '19:55:00',
        totalPositions: '1',
        value: '5.99'
    }],
    receiptDetails: [{
        currency: 'PLN',
        discount: '0.00',
        group: '21',
        isCancelled: false,
        isPackage: false,
        isReturn: false,
        position: '1',
        price: '5.99',
        prodBarcode: '5901234123457',
        prodCode: '5901234123457',
        prodName: 'TEST NEXUS TOKEN',
        quantity: '1.000',
        receiptNumber: '400',
        value: '5.99',
        vat: 'A'
    }],
    terminalUniqueNumber: mpuid
});

const req = https.request({
    hostname: 'rad.mparagon.pl',
    port: 10443,
    path: '/v2/pos/online/promo/calculate2',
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
            console.log('\n✅ SUKCES! TOKEN DZIAŁA!');
            console.log('Response:', data.substring(0, 200));
        } else {
            console.log('❌ Nie zadziałał');
            console.log('Response:', data || '(puste)');
        }
    });
});

req.on('error', e => console.error('Błąd:', e.message));
req.write(body);
req.end();
