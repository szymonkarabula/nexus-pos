/**
 * Skrypt do logowania do menu serwisowego RadServ
 * PRÓBA 3: Logowanie na /menu/switch/login i przejście do /menu/diagnostics
 * Sprawdzanie czy MCUID zmienia się z 000... na unikalny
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
    console.log('🚀 START: Logowanie do RadServ Menu (Próba 3)');
    
    // 1. Logowanie
    console.log('\n1️⃣ Logowanie do /menu/switch/login...');
    const loginResult = await request('/menu/switch/login', 'POST', `password=${CONFIG.password}`);
    console.log(`Status: ${loginResult.status}`);
    
    let cookies = loginResult.headers['set-cookie'];
    if (!cookies) {
        console.log('❌ Brak ciasteczek po logowaniu.');
        return;
    }
    console.log('✅ Ciasteczka otrzymane.');

    // 2. Wejście do /menu/switch (to może być wymagane do aktywacji sesji)
    console.log('\n2️⃣ Wejście do /menu/switch...');
    const switchResult = await request('/menu/switch', 'GET', null, cookies);
    console.log(`Status: ${switchResult.status}`);

    // 3. Sprawdzanie diagnostyki
    console.log('\n3️⃣ Sprawdzanie /menu/diagnostics...');
    const diagResult = await request('/menu/diagnostics', 'GET', null, cookies);
    console.log(`Status: ${diagResult.status}`);
    
    const mcuidMatch = diagResult.body.match(/<h2>MCUID<\/h2>\s*<p>(.*?)<p>/i);
    const mcuid = mcuidMatch ? mcuidMatch[1] : 'NIE ZNALEZIONO';
    console.log(`\n🔍 AKTUALNY MCUID: ${mcuid}`);

    if (mcuid.startsWith('000000')) {
        console.log('❌ NADAL NIEZAREJESTROWANY (MCUID same zera).');
        
        // 4. Próba wejścia w menu rejestracji (jeśli istnieje)
        console.log('\n4️⃣ Szukanie opcji rejestracji w /menu...');
        const menuResult = await request('/menu', 'GET', null, cookies);
        if (menuResult.body.includes('rejestracja') || menuResult.body.includes('registration')) {
            console.log('✅ Znaleziono link do rejestracji!');
        } else {
            console.log('⚠️ Nie znaleziono linku do rejestracji w menu głównym.');
        }
    } else {
        console.log('✅ ZAREJESTROWANY! MCUID jest unikalny.');
    }

    // Wyświetl fragment menu głównego
    console.log('\nFragment Menu Głównego:');
    const menuBody = await request('/menu', 'GET', null, cookies);
    console.log(menuBody.body.substring(menuBody.body.indexOf('<body'), menuBody.body.indexOf('<body') + 1000));
}

run();
