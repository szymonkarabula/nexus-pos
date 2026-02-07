const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const agent = new https.Agent({ rejectUnauthorized: false });

const MPUID = '676773000000000364990006';

async function main() {
    console.log('=== REJESTRACJA STANOWISKA 6 ===\n');
    
    // 1. Zapisz PIN
    console.log('[1] Zapisuję PIN...');
    await httpGet('/menu/save_pin?pin=399975');
    console.log('OK\n');
    
    // 2. Rejestracja przez API
    console.log('[2] POST /v2/auth/registration...');
    const regBody = JSON.stringify({
        mp_vendor_code: 'CCI',
        mpuid: MPUID,
        location_id: '36499',
        source: 'rad3',
        pin: '399975'
    });
    
    const regRes = await httpPost('/v2/auth/registration', regBody);
    console.log('Status:', regRes.status);
    
    if (regRes.status !== 201) {
        console.log('Błąd:', regRes.body);
        return;
    }
    
    const json = JSON.parse(regRes.body);
    console.log('Token:', json.token?.substring(0, 50) + '...');
    console.log('Crypto Key:', json.crypto_key);
    
    // Zapisz
    fs.writeFileSync('pos6_token.dat', json.token);
    fs.writeFileSync('pos6_cryptokey.dat', json.crypto_key);
    console.log('Zapisano pliki!\n');
    
    // 3. Test PRZED menu
    console.log('[3] Test PRZED rejestracją przez menu...');
    const testResult1 = await testEncryption(json.token, json.crypto_key);
    console.log('Wynik:', testResult1, '\n');
    
    // 4. Rejestracja przez menu
    console.log('[4] Rejestracja przez menu...');
    const menuRes = await httpGet('/menu/register?location_id=36499&pos_num=6');
    if (menuRes.body.includes('prawidłowo')) {
        console.log('Menu: SUKCES!\n');
    } else if (menuRes.body.includes('494')) {
        console.log('Menu: MPUID już zarejestrowane\n');
    } else {
        console.log('Menu:', menuRes.status, '\n');
    }
    
    // 5. Poczekaj na restart
    console.log('[5] Czekam 5 sekund na restart RadServ...');
    await sleep(5000);
    console.log('OK\n');
    
    // 6. Test PO menu
    console.log('[6] Test PO rejestracji przez menu...');
    const testResult2 = await testEncryption(json.token, json.crypto_key);
    console.log('Wynik:', testResult2, '\n');
    
    // 7. Sprawdź diagnostykę
    console.log('[7] Diagnostyka...');
    const diagRes = await httpGet('/menu/diagnostics');
    const mcuidMatch = diagRes.body.match(/67677300000000036499\d{4}/);
    console.log('MCUID:', mcuidMatch ? mcuidMatch[0] : 'nie znaleziono');
}

async function testEncryption(token, cryptoKeyHex) {
    const key = Buffer.from(cryptoKeyHex, 'hex');
    const payload = JSON.stringify({ radId: MPUID });
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let enc = cipher.update(payload, 'utf8');
    enc = Buffer.concat([enc, cipher.final()]);
    
    const res = await httpPost('/v2/devices/get_events', enc.toString('base64'), {
        'Content-Type': 'application/text',
        'Authorization': 'Bearer ' + token
    });
    
    return res.status === 200 ? 'SUKCES!' : `Błąd ${res.status}`;
}

function httpGet(path) {
    return new Promise((resolve) => {
        https.get({ hostname: 'rad.mparagon.pl', port: 10443, path, agent }, res => {
            let body = '';
            res.on('data', c => body += c);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        }).on('error', e => resolve({ status: 0, body: e.message }));
    });
}

function httpPost(path, body, headers = { 'Content-Type': 'application/json' }) {
    return new Promise((resolve) => {
        const req = https.request({
            hostname: 'rad.mparagon.pl',
            port: 10443,
            path,
            method: 'POST',
            agent,
            headers
        }, res => {
            let data = '';
            res.on('data', c => data += c);
            res.on('end', () => resolve({ status: res.statusCode, body: data }));
        });
        req.on('error', e => resolve({ status: 0, body: e.message }));
        req.write(body);
        req.end();
    });
}

function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

main().catch(console.error);
