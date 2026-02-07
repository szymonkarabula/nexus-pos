/**
 * Skrypt do pełnej rejestracji i aktywacji MCUID przez RadServ
 * Na podstawie "Ogólnych odkryć":
 * 1. Rejestracja (POST /v2/auth/registration)
 * 2. Potwierdzenie (PATCH /v2/auth/confirm)
 * 3. Restart RadServ (wymagany po confirm wg logów)
 * 4. MCUID Check (POST /v2/auth/mcuidcheck)
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    locationId: '36499',
    pin: '399975',
    vendorCode: 'INSFT'
};

function encryptData(plaintext, key) {
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function request(path, method, data, token = null, key = null) {
    let body = data ? JSON.stringify(data) : '';
    let contentType = 'application/json';

    if (key && body && path !== '/v2/auth/registration') {
        body = encryptData(body, key);
        contentType = 'application/text';
    }

    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: path,
            method: method,
            headers: {
                'Content-Type': contentType,
                'User-Agent': 'PcmPlatform',
                'Accept': '*/*'
            },
            rejectUnauthorized: false
        };

        if (token) {
            options.headers['Authorization'] = `Bearer ${token}`;
        }

        const req = https.request(options, (res) => {
            let resData = '';
            res.on('data', (chunk) => resData += chunk);
            res.on('end', () => {
                console.log(`[${method} ${path}] Status: ${res.statusCode}`);
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    try { resolve(JSON.parse(resData)); } catch (e) { resolve(resData); }
                } else {
                    reject(new Error(`API error: ${res.statusCode} - ${resData}`));
                }
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function run() {
    console.log('🚀 START: Pełna aktywacja MCUID');
    
    try {
        // Generujemy unikalny MPUID
        const mpuid = '73788379708400036499' + Math.floor(Math.random() * 8999 + 1000);
        console.log(`\n1️⃣ Rejestracja MPUID: ${mpuid}`);
        
        const regResult = await request('/v2/auth/registration', 'POST', {
            mp_vendor_code: CONFIG.vendorCode,
            mpuid: mpuid,
            location_id: CONFIG.locationId,
            source: 'rad3',
            pin: CONFIG.pin
        });
        
        const token = regResult.token;
        const cryptoKey = Buffer.from(regResult.crypto_key, 'hex');
        console.log('✅ Rejestracja OK. Token otrzymany.');

        console.log('\n2️⃣ Potwierdzenie (Confirm)...');
        await request('/v2/auth/confirm', 'PATCH', { mpuid: mpuid }, token, cryptoKey);
        console.log('✅ Potwierdzenie OK.');

        console.log('\n⏳ Czekam 3 sekundy na przetworzenie przez RadServ...');
        await new Promise(r => setTimeout(resolve, 3000));

        console.log('\n3️⃣ MCUID Check (Aktywacja)...');
        // MCUID Check często aktywuje stan "Zalogowany"
        await request('/v2/auth/mcuidcheck', 'POST', { radId: mpuid }, token, cryptoKey);
        console.log('✅ MCUID Check OK.');

        console.log('\n4️⃣ Sprawdzanie statusu w menu...');
        // Symulujemy sesję przeglądarki
        const loginResult = await request('/menu/service/login', 'POST', 'password=202020');
        const cookies = loginResult.headers ? loginResult.headers['set-cookie'] : null;
        
        const diagResult = await new Promise((resolve, reject) => {
            const options = {
                hostname: CONFIG.host, port: CONFIG.port, path: '/menu/diagnostics', method: 'GET',
                headers: { 'Cookie': cookies ? cookies.join('; ') : '' },
                rejectUnauthorized: false
            };
            https.get(options, (res) => {
                let d = ''; res.on('data', (c) => d += c);
                res.on('end', () => resolve(d));
            }).on('error', reject);
        });

        const mcuidMatch = diagResult.match(/<h2>MCUID<\/h2>\s*<p>(.*?)<p>/i);
        console.log(`\n🔍 WYNIK KOŃCOWY - MCUID w menu: ${mcuidMatch ? mcuidMatch[1] : 'NIE ZNALEZIONO'}`);
        
        if (mcuidMatch && !mcuidMatch[1].startsWith('0000')) {
            console.log('🎉 SUKCES! MCUID ZALOGOWANY.');
        } else {
            console.log('❌ Nadal brak aktywacji MCUID.');
        }

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

run();
