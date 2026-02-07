/**
 * Skrypt do logowania do menu serwisowego RadServ
 * PRÓBA 5: Logowanie na /menu/service/login (zamiast /menu/switch/login)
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
    console.log('🚀 START: Logowanie do RadServ Menu (Próba 5)');
    
    // 1. Logowanie do /menu/service/login
    console.log('\n1️⃣ Logowanie do /menu/service/login...');
    const loginResult = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`);
    console.log(`Status: ${loginResult.status}`);
    
    let cookies = loginResult.headers['set-cookie'];
    if (!cookies) {
        console.log('❌ Brak ciasteczek po logowaniu do /menu/service/login.');
        // Spróbujmy jeszcze /menu/login
        console.log('⚠️ Próba /menu/login...');
        const loginResult2 = await request('/menu/login', 'POST', `password=${CONFIG.password}`);
        cookies = loginResult2.headers['set-cookie'];
        if (!cookies) return;
    }
    console.log('✅ Ciasteczka otrzymane.');

    // 2. Wejście do /menu/service
    console.log('\n2️⃣ Wejście do /menu/service...');
    const serviceResult = await request('/menu/service', 'GET', null, cookies);
    console.log(`Status: ${serviceResult.status}`);
    
    if (serviceResult.status === 200) {
        console.log('\nFragment Menu Serwisowego:');
        console.log(serviceResult.body.substring(serviceResult.body.indexOf('<body'), serviceResult.body.indexOf('<body') + 1500));
        
        // Szukanie linku do rejestracji
        const regLink = serviceResult.body.match(/href="([^"]*?reg[^"]*?)"/i);
        if (regLink) {
            console.log(`\n✅ Znaleziono link do rejestracji: ${regLink[1]}`);
            const regPage = await request(regLink[1], 'GET', null, cookies);
            console.log(`Status: ${regPage.status}`);
            console.log('\nFragment strony rejestracji:');
            console.log(regPage.body.substring(regPage.body.indexOf('<body'), regPage.body.indexOf('<body') + 1000));
        }
    } else {
        console.log(`❌ Nie udało się wejść do /menu/service (Status: ${serviceResult.status})`);
    }
}

run();
