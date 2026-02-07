const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const agent = new https.Agent({ rejectUnauthorized: false });

const token = fs.readFileSync('C:\\rad\\rad3_token.dat', 'utf8').trim();
const cryptoKeyRaw = fs.readFileSync('C:\\rad\\rad3_cryptokey.dat', 'utf8').trim();
const mpuid = '737883797084000364990001';

console.log('=== TEST KOMUNIKACJI Z RADSRV ===');
console.log('MCUID:', mpuid);
console.log('Token (50 chars):', token.substring(0, 50) + '...');
console.log('CryptoKey length:', cryptoKeyRaw.length);
console.log('');

// Konwersja crypto key - to są bajty 0-255 zapisane jako cyfry
// Format: "240196219..." = [240, 196, 219, ...]
function parseCryptoKey(raw) {
    // Podziel na 3-cyfrowe grupy (0-255)
    const bytes = [];
    for (let i = 0; i < raw.length; i += 3) {
        const num = parseInt(raw.substring(i, i + 3), 10);
        if (num <= 255) {
            bytes.push(num);
        }
    }
    return Buffer.from(bytes);
}

const cryptoKey = parseCryptoKey(cryptoKeyRaw);
console.log('Parsed key length:', cryptoKey.length, 'bytes');

// Dane paragonu
const body = JSON.stringify({
    radId: mpuid,
    receipt: [{
        cardNumber: '',
        cash: '0.00',
        currency: 'PLN',
        dailyReportNumber: '0',
        printerId: '',
        printoutNumber: '0',
        receiptNumber: '1',
        timestampDate: '2026.01.21',
        timestampTime: '21:50:00',
        totalPositions: '1',
        value: '5.00'
    }],
    receiptDetails: [{
        currency: 'PLN',
        discount: '0.00',
        group: '21',
        isCancelled: false,
        isPackage: false,
        isReturn: false,
        position: '1',
        price: '5.00',
        prodBarcode: '5901234123457',
        prodCode: 'TEST',
        prodName: 'NEXUS TEST',
        quantity: '1.000',
        receiptNumber: '1',
        value: '5.00',
        vat: 'A'
    }],
    terminalUniqueNumber: mpuid
});

console.log('\n=== TEST 1: Bez tokena, czysty JSON ===');
testRequest({}, body);

console.log('\n=== TEST 2: Z tokenem, czysty JSON ===');
testRequest({ 'Authorization': 'Bearer ' + token }, body);

// Test 3: Z tokenem, zaszyfrowany body (AES-256-CBC)
setTimeout(() => {
    console.log('\n=== TEST 3: Z tokenem, zaszyfrowany body (AES) ===');
    
    try {
        // Klucz musi mieć 32 bajty dla AES-256
        const key = cryptoKey.length >= 32 ? cryptoKey.slice(0, 32) : Buffer.concat([cryptoKey, Buffer.alloc(32 - cryptoKey.length)]);
        const iv = crypto.randomBytes(16);
        
        const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
        let encrypted = cipher.update(body, 'utf8');
        encrypted = Buffer.concat([encrypted, cipher.final()]);
        
        // Format: iv + encrypted jako base64
        const encryptedWithIv = Buffer.concat([iv, encrypted]);
        const encryptedBase64 = encryptedWithIv.toString('base64');
        
        console.log('Encrypted length:', encryptedBase64.length);
        testRequest({ 'Authorization': 'Bearer ' + token }, encryptedBase64);
    } catch (e) {
        console.error('Szyfrowanie nie powiodło się:', e.message);
    }
}, 2000);

function testRequest(extraHeaders, bodyData) {
    const req = https.request({
        hostname: 'rad.mparagon.pl',
        port: 10443,
        path: '/v2/pos/online/promo/calculate2',
        method: 'POST',
        agent,
        headers: {
            'Content-Type': 'application/json',
            ...extraHeaders
        }
    }, res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
            console.log('Status:', res.statusCode);
            if (res.statusCode === 200) {
                console.log('*** SUKCES! ***');
                console.log('Response:', data.substring(0, 300));
            } else {
                console.log('Błąd');
            }
        });
    });
    req.on('error', e => console.error('Error:', e.message));
    req.write(bodyData);
    req.end();
}
