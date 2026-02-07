const fs = require('fs');
const https = require('https');
const path = require('path');

/**
 * SKRYPT 110: Zapisanie tokenu z RadServ i restart
 */

const DATA = {
    mpuid: '737883797084000364990010',
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ2NDA3MzEsImlhdCI6MTc2OTM1MTkwNSwiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDEwIn0.Q3vT4lxrLW9vmcBDIJWn_QUkywNNSYQQq5CfdYL_aQ4',
    crypto_key: '52BD59B7AE89D67A34A6D23196856565F85FB8DA30E9AB46BB64562911900452'
};

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    password: '202020'
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function saveToken() {
    const filePath = path.join(__dirname, `registered_tokens/station_${DATA.mpuid}_radserv.json`);
    fs.writeFileSync(filePath, JSON.stringify(DATA, null, 2));
    console.log(`💾 Zapisano token do: ${filePath}`);
}

async function request(path, method = 'GET', data = null, headers = {}, returnHeaders = false) {
    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: path,
        method: method,
        headers: {
            'User-Agent': 'PcmPlatform',
            ...headers
        }
    };

    if (data) {
        options.headers['Content-Type'] = 'application/x-www-form-urlencoded';
        options.headers['Content-Length'] = Buffer.byteLength(data);
    }

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                if (returnHeaders) {
                    resolve({ status: res.statusCode, headers: res.headers, body });
                } else {
                    resolve({ status: res.statusCode, body });
                }
            });
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

async function restartRadServ() {
    console.log('🔄 Restartowanie RadServ...');
    try {
        // Login
        const initial = await request('/menu/login', 'GET', null, {}, true);
        let cookies = initial.headers['set-cookie'] || [];
        const loginRes = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`, { 'Cookie': cookies }, true);
        if (loginRes.headers['set-cookie']) cookies = cookies.concat(loginRes.headers['set-cookie']);
        const cookieHeader = cookies.map(c => c.split(';')[0]).join('; ');

        // Restart
        request('/menu/service/restart', 'GET', null, { 'Cookie': cookieHeader }).catch(() => {});
        console.log('✅ Wysłano komendę restartu.');
    } catch (e) {
        console.error('Błąd restartu:', e.message);
    }
}

async function run() {
    saveToken();
    await restartRadServ();
    
    console.log('⏳ Czekam 20s na podniesienie się usługi...');
    await new Promise(r => setTimeout(r, 20000));
    
    console.log('🔍 Sprawdzanie statusu...');
    try {
        // Login again
        const initial = await request('/menu/login', 'GET', null, {}, true);
        let cookies = initial.headers['set-cookie'] || [];
        const loginRes = await request('/menu/service/login', 'POST', `password=${CONFIG.password}`, { 'Cookie': cookies }, true);
        if (loginRes.headers['set-cookie']) cookies = cookies.concat(loginRes.headers['set-cookie']);
        const cookieHeader = cookies.map(c => c.split(';')[0]).join('; ');
        
        const diagRes = await request('/menu/diagnostics', 'GET', null, { 'Cookie': cookieHeader });
        
        const match = diagRes.body.match(/MCUID<\/h2>\s*<p>([^<]+)<\/p>/) || diagRes.body.match(/MCUID\s*([0-9]+)/);
        if (match) {
            const mcuid = match[1] || match[0];
            console.log(`🔎 Odczytany MCUID: ${mcuid}`);
            if (mcuid.includes(DATA.mpuid)) {
                console.log('🎉 SUKCES! MCUID jest poprawny!');
            } else if (mcuid.includes('000000')) {
                console.log('❌ MCUID nadal zerowy.');
            } else {
                console.log('⚠️ MCUID inny niż oczekiwany.');
            }
        } else {
            console.log('❌ Nie znaleziono MCUID w odpowiedzi.');
        }
    } catch (e) {
        console.error('Błąd sprawdzania:', e.message);
    }
}

run();
