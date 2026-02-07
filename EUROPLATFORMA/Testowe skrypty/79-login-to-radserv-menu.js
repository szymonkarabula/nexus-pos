/**
 * Skrypt do logowania do menu serwisowego RadServ
 * Celem jest uzyskanie stanu "Zalogowany" w https://127.0.0.1:10443/menu/diagnostics
 * Hasło: 654321 lub 202020
 */

const https = require('https');
const querystring = require('cookie'); // Użyjemy do parsowania ciasteczek jeśli trzeba

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    passwords: ['654321', '202020']
};

async function attemptLogin(password) {
    console.log(`\n🔑 Próba logowania hasłem: ${password}...`);
    
    return new Promise((resolve, reject) => {
        // Dane formularza logowania (zazwyczaj RadServ używa prostego POST do /menu/switch/login lub podobnego)
        // Sprawdzimy najpierw /menu/login
        const postData = `password=${password}`;

        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: '/menu/switch/login', // Ścieżka z raportu "Odkrycia"
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Content-Length': postData.length
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                console.log(`[POST /menu/switch/login] Status: ${res.statusCode}`);
                console.log('Headers:', JSON.stringify(res.headers, null, 2));
                
                if (res.statusCode === 302 || res.statusCode === 200) {
                    const cookies = res.headers['set-cookie'];
                    console.log('✅ Prawdopodobny sukces! Ciasteczka:', cookies);
                    resolve(cookies);
                } else {
                    console.log('❌ Logowanie nieudane.');
                    resolve(null);
                }
            });
        });

        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

async function checkDiagnostics(cookies) {
    console.log('\n📊 Sprawdzanie statusu diagnostyki...');
    
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: '/menu/diagnostics',
            method: 'GET',
            headers: {
                'Cookie': cookies ? cookies.join('; ') : ''
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                console.log(`[GET /menu/diagnostics] Status: ${res.statusCode}`);
                // Szukamy frazy "Zalogowany" lub "Registered" w HTML
                const isLogged = data.includes('Zalogowany') || data.includes('Logged') || data.includes('mcuid');
                console.log('Czy zalogowany (w HTML):', isLogged);
                if (data.length > 500) {
                    console.log('Fragment odpowiedzi (pierwsze 500 znaków):');
                    console.log(data.substring(0, 500));
                } else {
                    console.log('Odpowiedź:', data);
                }
                resolve(isLogged);
            });
        });

        req.on('error', reject);
        req.end();
    });
}

async function run() {
    console.log('🚀 START: Logowanie do RadServ Menu');
    
    let sessionCookies = null;

    for (const pwd of CONFIG.passwords) {
        sessionCookies = await attemptLogin(pwd);
        if (sessionCookies) {
            const loggedIn = await checkDiagnostics(sessionCookies);
            if (loggedIn) {
                console.log('\n🎉 SUKCES! Jesteśmy zalogowani w menu diagnostycznym.');
                break;
            }
        }
    }

    if (!sessionCookies) {
        console.log('\n❌ Nie udało się zalogować żadnym hasłem.');
        // Spróbujmy jeszcze sprawdzić diagnostykę bez ciasteczek (może już jest zalogowany?)
        await checkDiagnostics(null);
    }
}

run();
