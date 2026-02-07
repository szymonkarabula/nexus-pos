const https = require('https');
const fs = require('fs');
const path = require('path');

/**
 * SKRYPT 103: Wymuszenie lokalnej aktywacji (Unreg -> Restart -> Inject POS Info)
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    password: '202020', // Hasło serwisowe
    mpuid: '737883797084000364990010' // Nasz zarejestrowany i potwierdzony MPUID
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

async function request(path, method = 'GET', data = null, headers = {}, returnHeaders = false) {
    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: path,
        method: method,
        headers: {
            'User-Agent': 'PcmPlatform',
            ...headers
        }
    };

    if (data) {
        options.headers['Content-Type'] = 'application/x-www-form-urlencoded';
        options.headers['Content-Length'] = Buffer.byteLength(data);
    }

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                if (returnHeaders) {
                    resolve({ status: res.statusCode, headers: res.headers, body: body });
                } else {
                    resolve({ status: res.statusCode, body: body });
                }
            });
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

async function login() {
    console.log('🔑 Logowanie do menu serwisowego...');
    // 1. Pobierz ciasteczko
    const initial = await request('/menu/login', 'GET', null, {}, true);
    let cookies = initial.headers['set-cookie'] || [];
    
    // 2. Zaloguj
    const loginRes = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`, {
        'Cookie': cookies
    }, true);
    
    if (loginRes.status === 302 || loginRes.status === 200) {
        if (loginRes.headers['set-cookie']) {
            cookies = cookies.concat(loginRes.headers['set-cookie']);
        }
        console.log('✅ Zalogowano.');
        return cookies;
    } else {
        throw new Error(`Błąd logowania: ${loginRes.status}`);
    }
}

async function sendPosDiagnostics(mpuid) {
    console.log(`💉 Wstrzykiwanie diagnostyki POS dla MPUID: ${mpuid}...`);
    
    const diagData = {
        "header": {
            "company_id": "36499",
            "mp_id": mpuid,
            "version": "1.0",
            "timestamp": new Date().toISOString()
        },
        "pos_data": {
            "vendor": "INSFT",
            "model": "PC POS",
            "version": "3.5.2",
            "os": "Windows 10",
            "kernel": "10.0.19045"
        }
    };

    const json = JSON.stringify(diagData);
    
    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: '/v2/mp/diagnostics', // Endpoint do którego POS wysyła info
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(json),
            'User-Agent': 'PcmPlatform'
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        req.write(json);
        req.end();
    });
}

async function run() {
    try {
        const cookies = await login();
        const cookieHeader = cookies.map(c => c.split(';')[0]).join('; ');

        // 1. UNREGISTER
        console.log('🗑️  Wyczyszczenie rejestracji (UNREG)...');
        await request('/menu/service/unreg', 'GET', null, { 'Cookie': cookieHeader });
        console.log('✅ Wyczyszczono.');

        // 2. RESTART
        console.log('🔄 Restartowanie RadServ...');
        // Restart często nie zwraca odpowiedzi bo zrywa połączenie
        request('/menu/service/restart', 'GET', null, { 'Cookie': cookieHeader }).catch(() => {});
        
        console.log('⏳ Czekam 20 sekund na podniesienie się usługi...');
        await new Promise(r => setTimeout(r, 20000));

        // 3. INJECT DIAGNOSTICS (To make RadServ aware of the POS)
        // Wysyłamy to kilka razy, żeby RadServ "zauważył"
        for (let i = 0; i < 3; i++) {
            const res = await sendPosDiagnostics(CONFIG.mpuid);
            console.log(`   Próba ${i+1}: Status ${res.status}`);
            await new Promise(r => setTimeout(r, 2000));
        }

        // 4. CHECK STATUS
        console.log('🔍 Sprawdzanie statusu w menu...');
        // Musimy się zalogować ponownie po restarcie
        const newCookies = await login();
        const newCookieHeader = newCookies.map(c => c.split(';')[0]).join('; ');
        
        const diagRes = await request('/menu/diagnostics', 'GET', null, { 'Cookie': newCookieHeader });
        
        if (diagRes.body.includes(CONFIG.mpuid)) {
            console.log(`🎉 SUKCES! MCUID ${CONFIG.mpuid} jest widoczny w diagnostyce!`);
        } else {
            console.log('⚠️ Ostrzeżenie: MCUID w diagnostyce nadal może być nieprawidłowy. Sprawdź ręcznie.');
            // Wypisz fragment body z MCUID
            const match = diagRes.body.match(/MCUID<\/h2>\s*<p>([^<]+)<\/p>/) || diagRes.body.match(/MCUID\s*([0-9]+)/);
            if (match) console.log('Widoczny MCUID:', match[1] || match[0]);
        }

    } catch (e) {
        console.error('❌ Błąd:', e.message);
    }
}

run();
