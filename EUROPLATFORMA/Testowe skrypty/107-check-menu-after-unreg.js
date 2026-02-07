const https = require('https');

/**
 * SKRYPT 107: Sprawdzenie menu serwisowego po Unreg
 * Cel: Sprawdzić czy po wyczyszczeniu danych pojawi się opcja "Rejestracja" w menu.
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    password: '202020'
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
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                if (returnHeaders) {
                    resolve({ status: res.statusCode, headers: res.headers, body });
                } else {
                    resolve({ status: res.statusCode, body });
                }
            });
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

async function login() {
    console.log('🔑 Logowanie...');
    const initial = await request('/menu/login', 'GET', null, {}, true);
    let cookies = initial.headers['set-cookie'] || [];
    
    const loginRes = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`, {
        'Cookie': cookies
    }, true);
    
    if (loginRes.status === 302 || loginRes.status === 200) {
        if (loginRes.headers['set-cookie']) {
            cookies = cookies.concat(loginRes.headers['set-cookie']);
        }
        return cookies;
    }
    throw new Error('Błąd logowania');
}

async function run() {
    try {
        let cookies = await login();
        let cookieHeader = cookies.map(c => c.split(';')[0]).join('; ');

        // 1. UNREG
        console.log('🗑️  Unreg...');
        await request('/menu/service/unreg', 'GET', null, { 'Cookie': cookieHeader });
        
        // 2. RESTART
        console.log('🔄 Restart...');
        request('/menu/service/restart', 'GET', null, { 'Cookie': cookieHeader }).catch(() => {});
        await new Promise(r => setTimeout(r, 15000));

        // 3. LOGIN AGAIN
        console.log('🔑 Ponowne logowanie...');
        cookies = await login();
        cookieHeader = cookies.map(c => c.split(';')[0]).join('; ');

        // 4. CHECK MENU
        console.log('🔍 Pobieranie menu serwisowego...');
        const menuRes = await request('/menu/service', 'GET', null, { 'Cookie': cookieHeader });
        
        console.log('\n--- ZAWARTOŚĆ MENU ---');
        console.log(menuRes.body);
        console.log('----------------------\n');

        if (menuRes.body.includes('register') || menuRes.body.includes('Rejestracja')) {
            console.log('✅ ZNALEZIONO OPCJĘ REJESTRACJI!');
            // Extract link
            const match = menuRes.body.match(/href="([^"]*register[^"]*)"/);
            if (match) console.log('Link:', match[1]);
        } else {
            console.log('❌ Brak opcji rejestracji w menu.');
        }

    } catch (e) {
        console.error('Błąd:', e.message);
    }
}

run();
