/**
 * Skrypt do logowania do menu serwisowego RadServ
 * i wyboru środowiska EP/TEST (zamiast PROD)
 * aby sprawdzić czy MCUID się aktywuje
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
    console.log('🚀 START: Wybór środowiska EP/TEST w RadServ');
    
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

        // 2. Wybór środowiska EP/TEST
        console.log('\n2️⃣ Wybieranie środowiska EP/TEST...');
        const selectResult = await request('/menu/service/environment_ep_test', 'GET', null, cookies);
        console.log(`Status wyboru: ${selectResult.status}`);

        // 3. Restart
        console.log('\n3️⃣ Wywoływanie restartu RadServ...');
        try {
            await request('/menu/service/restart', 'GET', null, cookies);
        } catch (e) {
            console.log('✅ Restart w toku (połączenie przerwane).');
        }
        
        console.log('⏳ Czekam 10 sekund na restart...');
        await new Promise(r => setTimeout(r, 10000));

        // 4. Ponowne logowanie i sprawdzenie MCUID
        console.log('\n4️⃣ Ponowne sprawdzanie MCUID...');
        const loginResult2 = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`);
        const cookies2 = loginResult2.headers['set-cookie'];
        const diagResult = await request('/menu/diagnostics', 'GET', null, cookies2);
        const mcuidMatch = diagResult.body.match(/<h2>MCUID<\/h2>\s*<p>(.*?)<p>/i);
        console.log(`\n🔍 AKTUALNY MCUID: ${mcuidMatch ? mcuidMatch[1] : 'NIE ZNALEZIONO'}`);

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

run();
