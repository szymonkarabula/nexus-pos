/**
 * Skrypt do logowania do menu serwisowego RadServ
 * PRÓBA 4: Wejście w /menu/service i szukanie opcji rejestracji
 */

const https = require('https');

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    password: '654321'
};

async function request(path, method = 'GET', data = null, cookies = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: path,
            method: method,
            headers: {
                'User-Agent': 'PcmPlatform',
                'Accept': '*/*'
            },
            rejectUnauthorized: false
        };

        if (data) {
            options.headers['Content-Type'] = 'application/x-www-form-urlencoded';
            options.headers['Content-Length'] = data.length;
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
    console.log('🚀 START: Logowanie do RadServ Menu (Próba 4)');
    
    // 1. Logowanie
    const loginResult = await request('/menu/switch/login', 'POST', `password=${CONFIG.password}`);
    let cookies = loginResult.headers['set-cookie'];
    if (!cookies) return;

    // 2. Wejście do /menu/service
    console.log('\n1️⃣ Wejście do /menu/service...');
    const serviceResult = await request('/menu/service', 'GET', null, cookies);
    console.log(`Status: ${serviceResult.status}`);
    
    // Wyświetl fragment menu serwisowego
    console.log('\nFragment Menu Serwisowego:');
    console.log(serviceResult.body.substring(serviceResult.body.indexOf('<body'), serviceResult.body.indexOf('<body') + 1000));

    // 3. Szukanie linku do rejestracji
    if (serviceResult.body.includes('rejestracja') || serviceResult.body.includes('registration') || serviceResult.body.includes('register')) {
        console.log('✅ Znaleziono opcję rejestracji w menu serwisowym!');
        // Spróbujmy znaleźć dokładny link
        const regLink = serviceResult.body.match(/href="([^"]*?reg[^"]*?)"/i);
        if (regLink) {
            console.log(`🔗 Link do rejestracji: ${regLink[1]}`);
            
            // 4. Wejście w menu rejestracji
            console.log(`\n2️⃣ Wejście do ${regLink[1]}...`);
            const regPage = await request(regLink[1], 'GET', null, cookies);
            console.log(`Status: ${regPage.status}`);
            console.log('\nFragment strony rejestracji:');
            console.log(regPage.body.substring(regPage.body.indexOf('<body'), regPage.body.indexOf('<body') + 1000));
        }
    } else {
        console.log('⚠️ Nie znaleziono opcji rejestracji w /menu/service.');
    }
}

run();
