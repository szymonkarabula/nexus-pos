/**
 * Skrypt do logowania do menu serwisowego RadServ
 * i sprawdzenia MCUID na PROD
 */

const https = require('https');

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    password: '202020'
};

async function request(path, method = 'GET', data = null, cookies = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: path,
            method: method,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': '*/*'
            },
            rejectUnauthorized: false
        };

        if (data) {
            options.headers['Content-Type'] = 'application/x-www-form-urlencoded';
            options.headers['Content-Length'] = Buffer.byteLength(data);
        }

        if (cookies) {
            options.headers['Cookie'] = cookies.join('; ');
        }

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: body
                });
            });
        });

        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

async function run() {
    console.log('🚀 START: Sprawdzanie MCUID na PROD');
    
    try {
        // 1. Logowanie
        const loginResult = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`);
        let cookies = loginResult.headers['set-cookie'];
        if (!cookies) return;

        // 2. Sprawdzenie MCUID
        const diagResult = await request('/menu/diagnostics', 'GET', null, cookies);
        const mcuidMatch = diagResult.body.match(/<h2>MCUID<\/h2>\s*<p>(.*?)<p>/i);
        const mcuid = mcuidMatch ? mcuidMatch[1] : 'NIE ZNALEZIONO';
        console.log(`\n🔍 AKTUALNY MCUID: ${mcuid}`);

        if (mcuid.startsWith('0000')) {
            console.log('❌ MCUID nadal same zera na PROD.');
            
            // 3. Próba rejestracji na slocie 0001 (może ten jest wolny?)
            const MPUID = '737883797084000364990001';
            console.log(`\nPróba rejestracji MPUID: ${MPUID}...`);
            const regResult = await request('/v2/auth/registration', 'POST', JSON.stringify({
                mp_vendor_code: 'INSFT',
                mpuid: MPUID,
                location_id: '36499',
                source: 'rad3',
                pin: '399975'
            }), cookies);
            console.log(`Status: ${regResult.status}`);
            console.log('Body:', regResult.body);
        } else {
            console.log('✅ MCUID ZALOGOWANY NA PROD!');
        }

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

run();
