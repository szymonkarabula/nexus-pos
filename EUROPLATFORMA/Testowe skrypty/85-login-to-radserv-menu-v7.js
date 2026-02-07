/**
 * Skrypt do logowania do menu serwisowego RadServ
 * PRÓBA 7: Logowanie na /menu/service/login z hasłem 202020
 */

const https = require('https');

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    passwords: ['202020', '654321']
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
    console.log('🚀 START: Logowanie do RadServ Menu (Próba 7)');
    
    let cookies = [];

    for (const pwd of CONFIG.passwords) {
        console.log(`\n🔑 Próba logowania hasłem: ${pwd} na /menu/service/login...`);
        const loginResult = await request('/menu/service/login', 'POST', `password=${pwd}`);
        console.log(`Status: ${loginResult.status}`);
        
        if (loginResult.headers['set-cookie']) {
            cookies = loginResult.headers['set-cookie'];
            console.log('✅ Ciasteczka otrzymane.');
            
            // Sprawdź czy to nie przekierowanie na błąd
            if (loginResult.headers['location'] && loginResult.headers['location'].includes('failed')) {
                console.log('❌ Logowanie nieudane (przekierowanie na failed).');
                continue;
            }

            // Wejście do /menu/service
            console.log('2️⃣ Wejście do /menu/service...');
            const serviceResult = await request('/menu/service', 'GET', null, cookies);
            console.log(`Status: ${serviceResult.status}`);
            
            if (serviceResult.status === 200) {
                console.log('✅ SUKCES! Jesteśmy w menu serwisowym.');
                console.log('\nFragment Menu Serwisowego:');
                console.log(serviceResult.body.substring(serviceResult.body.indexOf('<body'), serviceResult.body.indexOf('<body') + 1500));
                
                // Sprawdźmy też diagnostykę
                console.log('\n3️⃣ Sprawdzanie /menu/diagnostics...');
                const diagResult = await request('/menu/diagnostics', 'GET', null, cookies);
                console.log(`Status: ${diagResult.status}`);
                const mcuidMatch = diagResult.body.match(/<h2>MCUID<\/h2>\s*<p>(.*?)<p>/i);
                console.log(`🔍 AKTUALNY MCUID: ${mcuidMatch ? mcuidMatch[1] : 'NIE ZNALEZIONO'}`);
                
                break;
            }
        }
    }
}

run();
