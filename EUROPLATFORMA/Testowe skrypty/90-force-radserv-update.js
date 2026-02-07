/**
 * Skrypt do logowania do menu serwisowego RadServ
 * i wywołania endpointu /menu/service/update_config
 * co powinno wymusić przeładowanie tokenów i aktywację MCUID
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
    console.log('🚀 START: Wymuszanie aktualizacji konfiguracji RadServ');
    
    try {
        // 1. Logowanie
        console.log('\n1️⃣ Logowanie do /menu/service/login...');
        const loginResult = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`);
        let cookies = loginResult.headers['set-cookie'];
        if (!cookies) {
            console.log('❌ Logowanie nieudane.');
            return;
        }
        console.log('✅ Zalogowano.');

        // 2. Wymuszenie aktualizacji konfiguracji
        console.log('\n2️⃣ Wywoływanie /menu/service/update_config...');
        const updateResult = await request('/menu/service/update_config', 'GET', null, cookies);
        console.log(`Status: ${updateResult.status}`);
        
        // 3. Wymuszenie aktualizacji zdarzeń
        console.log('\n3️⃣ Wywoływanie /menu/service/fetch_unprocessed_events...');
        const fetchResult = await request('/menu/service/fetch_unprocessed_events', 'GET', null, cookies);
        console.log(`Status: ${fetchResult.status}`);

        // 4. Sprawdzenie MCUID
        console.log('\n4️⃣ Sprawdzanie MCUID w /menu/diagnostics...');
        const diagResult = await request('/menu/diagnostics', 'GET', null, cookies);
        const mcuidMatch = diagResult.body.match(/<h2>MCUID<\/h2>\s*<p>(.*?)<p>/i);
        const mcuid = mcuidMatch ? mcuidMatch[1] : 'NIE ZNALEZIONO';
        console.log(`🔍 AKTUALNY MCUID: ${mcuid}`);

        if (mcuid && !mcuid.startsWith('0000')) {
            console.log('🎉 SUKCES! MCUID został aktywowany.');
        } else {
            console.log('❌ MCUID nadal nieaktywny (same zera).');
            console.log('⚠️ Sugestia: Spróbuj wejść w /menu/service/environment_menu i upewnij się, że wybrano EP/PROD.');
        }

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

run();
