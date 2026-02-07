const fs = require('fs');
const crypto = require('crypto');
const https = require('https');
const agent = new https.Agent({ rejectUnauthorized: false });

const raw = fs.readFileSync('C:\\rad\\rad3_cryptokey.dat', 'utf8').trim();
const token = fs.readFileSync('C:\\rad\\rad3_token.dat', 'utf8').trim();
const mpuid = '737883797084000364990001';

console.log('Raw key:', raw.substring(0, 60), '...');
console.log('Length:', raw.length);

// Różne formaty klucza
const formats = {
    // 1. Jako 3-cyfrowe (0-255)
    '3-digit': (() => {
        const bytes = [];
        for (let i = 0; i < raw.length; i += 3) {
            bytes.push(parseInt(raw.substring(i, i + 3), 10));
        }
        return Buffer.from(bytes);
    })(),
    
    // 2. Jako 2-cyfrowe
    '2-digit': (() => {
        const bytes = [];
        for (let i = 0; i < raw.length; i += 2) {
            bytes.push(parseInt(raw.substring(i, i + 2), 10) % 256);
        }
        return Buffer.from(bytes);
    })(),
    
    // 3. Każda cyfra
    '1-digit': Buffer.from(raw.split('').map(c => parseInt(c, 10))),
    
    // 4. ASCII
    'ASCII': Buffer.from(raw, 'ascii'),
};

console.log('\n=== FORMATY KLUCZA ===');
for (const [name, key] of Object.entries(formats)) {
    console.log(`${name}: ${key.length} bajtów, hex: ${key.slice(0, 16).toString('hex')}`);
}

// Test każdego formatu z RadServ
const testPayload = JSON.stringify({ radId: mpuid });

async function testFormat(name, key) {
    return new Promise((resolve) => {
        if (key.length < 16) {
            console.log(`\n${name}: Klucz za krótki`);
            resolve();
            return;
        }
        
        const aesKey = key.slice(0, key.length >= 32 ? 32 : key.length >= 24 ? 24 : 16);
        const iv = Buffer.alloc(16, 0);
        
        let encrypted;
        try {
            const cipher = crypto.createCipheriv(`aes-${aesKey.length * 8}-cbc`, aesKey, iv);
            let enc = cipher.update(testPayload, 'utf8');
            enc = Buffer.concat([enc, cipher.final()]);
            encrypted = enc.toString('base64');
        } catch (e) {
            console.log(`\n${name}: Błąd szyfrowania: ${e.message}`);
            resolve();
            return;
        }
        
        console.log(`\n${name}: Wysyłam do RadServ...`);
        
        const req = https.request({
            hostname: 'rad.mparagon.pl',
            port: 10443,
            path: '/v2/devices/get_events',
            method: 'POST',
            agent,
            headers: {
                'Content-Type': 'application/text',
                'Authorization': 'Bearer ' + token,
                'User-Agent': 'NexusPOS'
            }
        }, res => {
            let data = '';
            res.on('data', c => data += c);
            res.on('end', () => {
                console.log(`${name}: Status ${res.statusCode}`);
                if (res.statusCode === 200) {
                    console.log(`*** ${name}: SUKCES! ***`);
                }
                resolve();
            });
        });
        
        req.on('error', e => {
            console.log(`${name}: Error: ${e.message}`);
            resolve();
        });
        
        req.write(encrypted);
        req.end();
    });
}

(async () => {
    console.log('\n=== TESTOWANIE FORMATÓW Z RADSRV ===');
    for (const [name, key] of Object.entries(formats)) {
        await testFormat(name, key);
        await new Promise(r => setTimeout(r, 500));
    }
})();
