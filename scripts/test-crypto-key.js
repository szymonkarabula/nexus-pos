const crypto = require('crypto');
const https = require('https');
const fs = require('fs');
const agent = new https.Agent({ rejectUnauthorized: false });

// Dane z Edge API
const tokenData = JSON.parse(fs.readFileSync('edge-token.json'));
const cryptoKeyHex = tokenData.crypto_key;
const key = Buffer.from(cryptoKeyHex, 'hex');

const mpuid = '676773000000000364990008';

console.log('Crypto Key (hex):', cryptoKeyHex);
console.log('Key length:', key.length, 'bytes');
console.log('MPUID:', mpuid);

// Generowanie tokena
function base64url(data) {
    return Buffer.from(data).toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

// Użyj DOKŁADNIE tego samego formatu co token z Edge API
const header = { typ: 'JWT', alg: 'HS256' };
const now = Math.floor(Date.now() / 1000);
const payload = {
    vendor_code: 'CCI',
    iss: 'comp-ci',
    mpuid: mpuid,
    exp: 2084554313,  // Taka sama data jak w oryginalnym tokenie
    iat: 1769021513   // Taka sama data jak w oryginalnym tokenie
};

const headerEnc = base64url(JSON.stringify(header));
const payloadEnc = base64url(JSON.stringify(payload));
const signatureInput = headerEnc + '.' + payloadEnc;

const signature = crypto.createHmac('sha256', key).update(signatureInput).digest();
const signatureEnc = signature.toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

const myToken = headerEnc + '.' + payloadEnc + '.' + signatureEnc;
const edgeToken = tokenData.token;

console.log('\n=== Porównanie tokenów ===');
console.log('Mój token:  ', myToken);
console.log('Edge token: ', edgeToken);
console.log('Są takie same?', myToken === edgeToken);

// Dekoduj oba tokeny żeby porównać
const myParts = myToken.split('.');
const edgeParts = edgeToken.split('.');

console.log('\n=== Porównanie części ===');
console.log('Header - mój:', myParts[0]);
console.log('Header - edge:', edgeParts[0]);
console.log('Payload - mój:', myParts[1]);
console.log('Payload - edge:', edgeParts[1]);
console.log('Signature - mój:', myParts[2]);
console.log('Signature - edge:', edgeParts[2]);

// Test mojego tokena
console.log('\n=== Test mojego tokena ===');

const body = JSON.stringify({
    radId: mpuid,
    receipt: [{
        cardNumber: '',
        cash: '0.00',
        currency: 'PLN',
        dailyReportNumber: '0',
        printerId: '',
        printoutNumber: '0',
        receiptNumber: '800',
        timestampDate: '2026.01.21',
        timestampTime: '20:15:00',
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
        prodName: 'TEST',
        quantity: '1.000',
        receiptNumber: '800',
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
        'Authorization': 'Bearer ' + myToken
    }
}, res => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', () => {
        console.log('Status:', res.statusCode);
        if (res.statusCode === 200) {
            console.log('✅ SUKCES!');
        }
    });
});

req.on('error', e => console.error('Błąd:', e.message));
req.write(body);
req.end();
