/**
 * Skrypt do logowania do menu serwisowego RadServ
 * PRÓBA 2: Logowanie na /menu/login i obsługa ciasteczek
 */

const https = require('https');

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    passwords: ['654321', '202020']
};

async function postRequest(path, postData, cookies = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: path,
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Content-Length': postData.length,
                'User-Agent': 'PcmPlatform',
                'Accept': '*/*'
            },
            rejectUnauthorized: false
        };

        if (cookies) {
            options.headers['Cookie'] = cookies.join('; ');
        }

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: data
                });
            });
        });

        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

async function getRequest(path, cookies = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: path,
            method: 'GET',
            headers: {
                'User-Agent': 'PcmPlatform',
                'Accept': '*/*'
            },
            rejectUnauthorized: false
        };

        if (cookies) {
            options.headers['Cookie'] = cookies.join('; ');
        }

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: data
                });
            });
        });

        req.on('error', reject);
        req.end();
    });
}

async function run() {
    console.log('🚀 START: Logowanie do RadServ Menu (Próba 2)');
    
    // 1. Sprawdźmy /menu/login (często tam jest główne logowanie)
    console.log('\n1️⃣ Próba logowania na /menu/login...');
    const loginResult = await postRequest('/menu/login', 'password=654321');
    console.log(`[POST /menu/login] Status: ${loginResult.status}`);
    
    let cookies = loginResult.headers['set-cookie'];
    if (cookies) {
        console.log('✅ Otrzymano ciasteczka:', cookies);
    } else {
        console.log('⚠️ Brak ciasteczek z /menu/login. Próbuję /menu/switch/login...');
        const switchLoginResult = await postRequest('/menu/switch/login', 'password=654321');
        console.log(`[POST /menu/switch/login] Status: ${switchLoginResult.status}`);
        cookies = switchLoginResult.headers['set-cookie'];
    }

    if (cookies) {
        // 2. Sprawdźmy diagnostykę z ciasteczkami
        console.log('\n2️⃣ Sprawdzanie /menu/diagnostics z ciasteczkami...');
        const diagResult = await getRequest('/menu/diagnostics', cookies);
        console.log(`[GET /menu/diagnostics] Status: ${diagResult.status}`);
        
        const isLogged = diagResult.body.includes('Zalogowany') || 
                         diagResult.body.includes('Logged') || 
                         diagResult.body.includes('mcuid') ||
                         diagResult.body.includes('737883797084000');
        
        console.log('Czy zalogowany (w HTML):', isLogged);
        
        // Szukamy specyficznych fraz świadczących o sukcesie
        if (diagResult.body.includes('Wyloguj') || diagResult.body.includes('Logout')) {
            console.log('✅ Widzę przycisk "Wyloguj" - JESTEŚMY ZALOGOWANI!');
        }

        // 3. Jeśli nie jesteśmy zalogowani, spróbujmy zapisać PIN (zgodnie z raportem /menu/save_pin)
        if (!isLogged) {
            console.log('\n3️⃣ Próba zapisu PIN (save_pin)...');
            const pinResult = await postRequest('/menu/save_pin', 'pin=399975', cookies);
            console.log(`[POST /menu/save_pin] Status: ${pinResult.status}`);
            
            // Ponowne sprawdzenie diagnostyki
            const diagResult2 = await getRequest('/menu/diagnostics', cookies);
            console.log('Czy zalogowany po save_pin:', diagResult2.body.includes('737883797084000'));
        }
        
        // Wyświetl fragment body dla pewności
        console.log('\nFragment HTML (diagnostics):');
        console.log(diagResult.body.substring(diagResult.body.indexOf('<body'), diagResult.body.indexOf('<body') + 1000));
    } else {
        console.log('\n❌ Nie udało się uzyskać sesji (brak ciasteczek).');
    }
}

run();
