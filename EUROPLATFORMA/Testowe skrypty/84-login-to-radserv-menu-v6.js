/**
 * Skrypt do logowania do menu serwisowego RadServ
 * PRÓBA 6: Logowanie na /menu/login i obsługa przekierowań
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
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
                'Accept-Language': 'pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7'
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
    console.log('🚀 START: Logowanie do RadServ Menu (Próba 6)');
    
    // 1. Pobierz stronę logowania, aby dostać pierwsze ciasteczko (jeśli jest)
    console.log('\n1️⃣ Pobieranie strony /menu/login...');
    const initResult = await request('/menu/login');
    let cookies = initResult.headers['set-cookie'] || [];
    console.log(`Status: ${initResult.status}, Cookies: ${cookies.length}`);

    // 2. Logowanie
    console.log('\n2️⃣ Logowanie do /menu/login...');
    const loginResult = await request('/menu/login', 'POST', `password=${CONFIG.password}`, cookies);
    console.log(`Status: ${loginResult.status}`);
    if (loginResult.headers['set-cookie']) {
        cookies = [...cookies, ...loginResult.headers['set-cookie']];
    }
    console.log(`Cookies po logowaniu: ${cookies.length}`);

    // 3. Wejście do /menu
    console.log('\n3️⃣ Wejście do /menu...');
    const menuResult = await request('/menu', 'GET', null, cookies);
    console.log(`Status: ${menuResult.status}`);
    
    if (menuResult.status === 200) {
        console.log('✅ Jesteśmy w menu głównym!');
        
        // 4. Wejście do /menu/service
        console.log('\n4️⃣ Wejście do /menu/service...');
        const serviceResult = await request('/menu/service', 'GET', null, cookies);
        console.log(`Status: ${serviceResult.status}`);
        
        if (serviceResult.status === 200) {
            console.log('✅ Jesteśmy w menu serwisowym!');
            console.log('\nFragment Menu Serwisowego:');
            console.log(serviceResult.body.substring(serviceResult.body.indexOf('<body'), serviceResult.body.indexOf('<body') + 1500));
        } else if (serviceResult.status === 302) {
            console.log('⚠️ Przekierowanie z /menu/service. Próba logowania serwisowego...');
            const serviceLoginResult = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`, cookies);
            console.log(`Status /menu/service/login: ${serviceLoginResult.status}`);
            if (serviceLoginResult.headers['set-cookie']) {
                cookies = [...cookies, ...serviceLoginResult.headers['set-cookie']];
            }
            const serviceResult2 = await request('/menu/service', 'GET', null, cookies);
            console.log(`Status /menu/service (2 próba): ${serviceResult2.status}`);
            if (serviceResult2.status === 200) {
                console.log('✅ SUKCES! Jesteśmy w menu serwisowym.');
                console.log('\nFragment Menu Serwisowego:');
                console.log(serviceResult2.body.substring(serviceResult2.body.indexOf('<body'), serviceResult2.body.indexOf('<body') + 1500));
            }
        }
    } else {
        console.log(`❌ Nie udało się zalogować (Status: ${menuResult.status})`);
    }
}

run();
