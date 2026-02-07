/**
 * Skrypt do logowania do menu serwisowego RadServ
 * PRÓBA 8: Sprawdzanie środowiska i próba rejestracji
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
    console.log('🚀 START: Sprawdzanie środowiska RadServ (Próba 8)');
    
    // 1. Logowanie
    const loginResult = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`);
    let cookies = loginResult.headers['set-cookie'];
    if (!cookies) return;

    // 2. Wejście w menu środowiska
    console.log('\n1️⃣ Wejście do /menu/service/environment_menu...');
    const envMenu = await request('/menu/service/environment_menu', 'GET', null, cookies);
    console.log(`Status: ${envMenu.status}`);
    
    console.log('\nFragment Menu Środowiska:');
    console.log(envMenu.body.substring(envMenu.body.indexOf('<body'), envMenu.body.indexOf('<body') + 1500));

    // 3. Sprawdźmy czy jest link do rejestracji w /menu/switch
    console.log('\n2️⃣ Sprawdzanie /menu/switch...');
    const switchMenu = await request('/menu/switch', 'GET', null, cookies);
    console.log(`Status: ${switchMenu.status}`);
    console.log('\nFragment Menu Switch:');
    console.log(switchMenu.body.substring(switchMenu.body.indexOf('<body'), switchMenu.body.indexOf('<body') + 1000));

    // 4. Próba rejestracji bezpośrednio przez endpointy API (skoro menu HTML nie pokazuje linku)
    // Używamy danych od użytkownika: Loc 36499, PIN 399975
    const MPUID = '737883797084000364990011'; // Nowy slot
    console.log(`\n3️⃣ Próba rejestracji MPUID: ${MPUID} przez API RadServ...`);
    const regResult = await request('/v2/auth/registration', 'POST', JSON.stringify({
        mp_vendor_code: 'INSFT',
        mpuid: MPUID,
        location_id: '36499',
        source: 'rad3',
        pin: '399975'
    }), cookies); // Przesyłamy ciasteczka sesji
    
    console.log(`Status rejestracji: ${regResult.status}`);
    console.log('Odpowiedź:', regResult.body);

    if (regResult.status === 201) {
        const regData = JSON.parse(regResult.body);
        const token = regData.token;
        const cryptoKey = Buffer.from(regData.crypto_key, 'hex');

        console.log('✅ Rejestracja OK. Potwierdzanie...');
        const confResult = await request('/v2/auth/confirm', 'PATCH', JSON.stringify({ mpuid: MPUID }), cookies);
        console.log(`Status potwierdzenia: ${confResult.status}`);
        
        // Sprawdźmy diagnostykę ponownie
        const diagResult = await request('/menu/diagnostics', 'GET', null, cookies);
        const mcuidMatch = diagResult.body.match(/<h2>MCUID<\/h2>\s*<p>(.*?)<p>/i);
        console.log(`🔍 MCUID po rejestracji: ${mcuidMatch ? mcuidMatch[1] : 'NIE ZNALEZIONO'}`);
    }
}

run();
