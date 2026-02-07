const crypto = require('crypto');
const https = require('https');
const fs = require('fs');
const agent = new https.Agent({ rejectUnauthorized: false });

// Klucz z PC POS - ciąg 3-cyfrowych liczb
const cryptoKeyStr = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062';

// Parsuj jako 3-cyfrowe bajty
const bytes = [];
for (let i = 0; i < cryptoKeyStr.length; i += 3) {
    bytes.push(parseInt(cryptoKeyStr.substr(i, 3), 10));
}
const key = Buffer.from(bytes);

console.log('Klucz (hex):', key.toString('hex'));
console.log('Klucz długość:', key.length, 'bajtów');

// MCUID lokalnego RadServ (stanowisko 4)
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
    exp: now + 86400 * 365 * 10, // 10 lat
    iat: now,
    iss: 'comp-ci',
    mpuid: mpuid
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

console.log('\n=== Token wygenerowany z kluczem PC POS ===');
console.log('Token:', token.substring(0, 80) + '...');

// Test na calculate2
console.log('\n=== Test na /v2/pos/online/promo/calculate2 ===');

const body = JSON.stringify({
    radId: mpuid,
    receipt: [{
        cardNumber: '',
        cash: '0.00',
        currency: 'PLN',
        dailyReportNumber: '0',
        printerId: '',
        printoutNumber: '0',
        receiptNumber: '200',
        timestampDate: '2026.01.21',
        timestampTime: '20:00:00',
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
        prodName: 'Test z kluczem PC POS',
        quantity: '1.000',
        receiptNumber: '200',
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
            console.log('✅ SUKCES! Response:', data.substring(0, 300));
            
            // Zapisz działający token
            fs.writeFileSync('pcpos-working-token.json', JSON.stringify({
                token: token,
                mcuid: mpuid,
                key_hex: key.toString('hex'),
                generated: new Date().toISOString()
            }, null, 2));
            console.log('\nToken zapisany do pcpos-working-token.json');
        } else {
            console.log('Nie zadziałało - klucz PC POS jest specyficzny dla tamtego RadServ');
        }
    });
});

req.on('error', e => console.error('Błąd:', e.message));
req.write(body);
req.end();
