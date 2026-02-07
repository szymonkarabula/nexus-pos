const https = require('https');
const config = require('./config');

/**
 * SKRYPT 3: Restart Usługi RadServ (Wymagany po zmianie konfiguracji)
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function request(path, method, headers = {}) {
    const options = {
        hostname: config.host,
        port: config.port,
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
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
        });
        req.on('error', reject);
        req.end();
    });
}

async function requestPost(path, data, headers = {}) {
    const options = {
        hostname: config.host,
        port: config.port,
        path: path,
        method: 'POST',
        headers: {
            'User-Agent': 'PcmPlatform',
            'Content-Type': 'application/x-www-form-urlencoded',
            'Content-Length': Buffer.byteLength(data),
            ...headers
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function restart() {
    console.log(`🔄 [3/5] Restartowanie RadServ...`);
    
    try {
        // 1. Pobierz ciasteczko sesji
        const initial = await request('/menu/login', 'GET');
        let cookies = initial.headers['set-cookie'] || [];
        
        // 2. Zaloguj się do menu serwisowego
        const loginRes = await requestPost('/menu/service/login', `password=${config.servicePassword}`, {
            'Cookie': cookies
        });
        
        if (loginRes.headers['set-cookie']) {
            cookies = cookies.concat(loginRes.headers['set-cookie']);
        }
        const cookieHeader = cookies.map(c => c.split(';')[0]).join('; ');

        // 3. Wyślij komendę restartu
        // Restart zrywa połączenie, więc ignorujemy błąd połączenia
        request('/menu/service/restart', 'GET', { 'Cookie': cookieHeader }).catch(() => {});
        
        console.log('✅ Komenda restartu wysłana. Czekam 20 sekund na podniesienie się usługi...');
        await new Promise(r => setTimeout(r, 20000));
        console.log('✅ RadServ powinien być gotowy.');
        return true;

    } catch (e) {
        console.error('❌ Błąd restartu:', e.message);
        return false;
    }
}

if (require.main === module) {
    restart();
}

module.exports = restart;
