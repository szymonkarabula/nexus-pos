/**
 * Test komunikacji z RadServ używając zaszyfrowanego body
 */

const crypto = require('crypto');
const https = require('https');
const fs = require('fs');

const agent = new https.Agent({ rejectUnauthorized: false });

// Załaduj klucz i token
const cryptoKeyRaw = fs.readFileSync('C:\\rad\\rad3_cryptokey.dat', 'utf8').trim();
const token = fs.readFileSync('C:\\rad\\rad3_token.dat', 'utf8').trim();
const mpuid = '737883797084000364990001';

// Parsuj klucz (3-cyfrowe liczby)
function parseKey(raw) {
    const bytes = [];
    for (let i = 0; i < raw.length; i += 3) {
        const num = parseInt(raw.substring(i, i + 3), 10);
        if (num >= 0 && num <= 255) {
            bytes.push(num);
        }
    }
    return Buffer.from(bytes);
}

// Szyfruj AES/CBC/PKCS5
function encrypt(plaintext, key) {
    const aesKey = key.slice(0, 32); // AES-256
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', aesKey, iv);
    let encrypted = cipher.update(plaintext, 'utf8');
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    return encrypted.toString('base64');
}

const cryptoKey = parseKey(cryptoKeyRaw);
console.log('=== TEST ZASZYFROWANEJ KOMUNIKACJI Z RADSRV ===\n');
console.log('Token:', token.substring(0, 50) + '...');
console.log('Klucz (32 bajty hex):', cryptoKey.slice(0, 32).toString('hex'));
console.log('MPUID:', mpuid);

// Payload do zaszyfrowania
const payload = JSON.stringify({
    radId: mpuid,
    receipt: [{
        cardNumber: '',
        cash: '0.00',
        currency: 'PLN',
        dailyReportNumber: '0',
        printerId: '',
        printoutNumber: '0',
        receiptNumber: '9999',
        timestampDate: '2026.01.21',
        timestampTime: '21:00:00',
        totalPositions: '1',
        value: '9.99'
    }],
    receiptDetails: [{
        currency: 'PLN',
        discount: '0.00',
        group: '21',
        isCancelled: false,
        isPackage: false,
        isReturn: false,
        position: '1',
        price: '9.99',
        prodBarcode: '5901234123457',
        prodCode: 'NEXUS-001',
        prodName: 'NEXUS POS SUKCES!!!',
        quantity: '1.000',
        receiptNumber: '9999',
        value: '9.99',
        vat: 'A'
    }],
    terminalUniqueNumber: mpuid
});

console.log('\nPayload (plaintext):', payload.substring(0, 100) + '...');

const encryptedPayload = encrypt(payload, cryptoKey);
console.log('Payload (encrypted):', encryptedPayload.substring(0, 60) + '...');

console.log('\n--- Wysyłam do RadServ ---');
console.log('Endpoint: /v2/pos/online/promo/calculate2');
console.log('Content-Type: application/text');
console.log('Authorization: Bearer <token>');

const req = https.request({
    hostname: 'rad.mparagon.pl',
    port: 10443,
    path: '/v2/pos/online/promo/calculate2',
    method: 'POST',
    agent,
    headers: {
        'Content-Type': 'application/text', // Jak PC POS
        'Authorization': 'Bearer ' + token,
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
        'User-Agent': 'NexusPOS'
    }
}, res => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', () => {
        console.log('\n=== ODPOWIEDŹ ===');
        console.log('Status:', res.statusCode);
        
        if (res.statusCode === 200) {
            console.log('\n🎉🎉🎉 SUKCES!!! 🎉🎉🎉');
            console.log('\nResponse (encrypted):', data.substring(0, 100));
            
            // Spróbuj odszyfrować odpowiedź
            try {
                const aesKey = cryptoKey.slice(0, 32);
                const iv = Buffer.alloc(16, 0);
                const decipher = crypto.createDecipheriv('aes-256-cbc', aesKey, iv);
                let decrypted = decipher.update(data, 'base64');
                decrypted = Buffer.concat([decrypted, decipher.final()]);
                console.log('\nResponse (decrypted):', decrypted.toString('utf8').substring(0, 300));
            } catch (e) {
                console.log('\nNie udało się odszyfrować odpowiedzi:', e.message);
                console.log('Raw response:', data);
            }
        } else {
            console.log('Błąd:', data || '(puste)');
        }
    });
});

req.on('error', e => console.error('Error:', e.message));
req.write(encryptedPayload);
req.end();
