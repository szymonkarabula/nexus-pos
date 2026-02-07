/**
 * Skrypt do logowania do menu serwisowego RadServ
 * i wyboru środowiska EP/PROD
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
    console.log('🚀 START: Powrót do EP/PROD i próba rejestracji');
    
    try {
        // 1. Logowanie
        const loginResult = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`);
        let cookies = loginResult.headers['set-cookie'];
        if (!cookies) return;

        // 2. Wybór EP/PROD
        console.log('\n1️⃣ Wybieranie środowiska EP/PROD...');
        await request('/menu/service/environment_ep_prod', 'GET', null, cookies);

        // 3. Restart
        console.log('2️⃣ Restart RadServ...');
        try { await request('/menu/service/restart', 'GET', null, cookies); } catch (e) {}
        console.log('⏳ Czekam 10 sekund...');
        await new Promise(r => setTimeout(r, 10000));

        // 4. Ponowne logowanie
        const loginResult2 = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`);
        const cookies2 = loginResult2.headers['set-cookie'];

        // 5. Rejestracja na PROD (Slot 0012)
        const MPUID = '737883797084000364990012';
        console.log(`\n3️⃣ Rejestracja na PROD MPUID: ${MPUID}...`);
        const regResult = await request('/v2/auth/registration', 'POST', JSON.stringify({
            mp_vendor_code: 'INSFT',
            mpuid: MPUID,
            location_id: '36499',
            source: 'rad3',
            pin: '399975'
        }), cookies2);
        
        console.log(`Status: ${regResult.status}`);
        if (regResult.status === 201) {
            const regData = JSON.parse(regResult.body);
            console.log('✅ Rejestracja OK. Potwierdzanie...');
            await request('/v2/auth/confirm', 'PATCH', JSON.stringify({ mpuid: MPUID }), cookies2);
            
            console.log('4️⃣ Sprawdzanie MCUID...');
            const diagResult = await request('/menu/diagnostics', 'GET', null, cookies2);
            const mcuidMatch = diagResult.body.match(/<h2>MCUID<\/h2>\s*<p>(.*?)<p>/i);
            console.log(`\n🔍 FINALNY MCUID: ${mcuidMatch ? mcuidMatch[1] : 'NIE ZNALEZIONO'}`);
        }

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

run();
