const https = require('https');

/**
 * SKRYPT 108: Poszukiwanie endpointu rejestracji
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    password: '202020'
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

async function request(path, method = 'GET', data = null, headers = {}) {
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

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        req.end();
    });
}

async function login() {
    console.log('🔑 Logowanie...');
    const initial = await request('/menu/login', 'GET', null, {}, true);
    let cookies = initial.headers?.['set-cookie'] || [];
    
    // Uproszczone logowanie (zakładamy że 107 zostawiło sesję lub nowa)
    // W 107 używaliśmy request z pełną obsługą, tu skrótowo
    // Ale musimy zdobyć ciastko.
    
    // Wróćmy do pełnej implementacji request z 107 żeby działało
    return []; // Placeholder, w run() użyjemy lepszej funkcji
}

// Kopiujemy funkcję request z 107 dla obsługi ciastek
async function requestFull(path, method = 'GET', data = null, headers = {}, returnHeaders = false) {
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

async function run() {
    try {
        // Login
        const initial = await requestFull('/menu/login', 'GET', null, {}, true);
        let cookies = initial.headers['set-cookie'] || [];
        const loginRes = await requestFull('/menu/service/login', 'POST', `password=${CONFIG.password}`, { 'Cookie': cookies }, true);
        if (loginRes.headers['set-cookie']) cookies = cookies.concat(loginRes.headers['set-cookie']);
        const cookieHeader = cookies.map(c => c.split(';')[0]).join('; ');

        console.log('🔍 Sprawdzanie /menu...');
        const menuRes = await requestFull('/menu', 'GET', null, { 'Cookie': cookieHeader });
        console.log('Status /menu:', menuRes.status);
        if (menuRes.body.includes('Rejestracja') || menuRes.body.includes('register')) {
            console.log('✅ Znaleziono Rejestracja w /menu!');
            console.log(menuRes.body);
        }

        console.log('🔍 Sprawdzanie /menu/service/register...');
        const regRes = await requestFull('/menu/service/register', 'GET', null, { 'Cookie': cookieHeader });
        console.log('Status /menu/service/register:', regRes.status);
        
        console.log('🔍 Sprawdzanie /menu/service/registration...');
        const regRes2 = await requestFull('/menu/service/registration', 'GET', null, { 'Cookie': cookieHeader });
        console.log('Status /menu/service/registration:', regRes2.status);

        console.log('🔍 Sprawdzanie /menu/registration...');
        const regRes3 = await requestFull('/menu/registration', 'GET', null, { 'Cookie': cookieHeader });
        console.log('Status /menu/registration:', regRes3.status);

    } catch (e) {
        console.error(e);
    }
}

run();
