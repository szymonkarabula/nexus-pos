const https = require('https');
const config = require('./config');

/**
 * SKRYPT POMOCNICZY: Pobieranie listy promocji z menu RadServ
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

async function request(path, method = 'GET', data = null, headers = {}, returnHeaders = false) {
    const options = {
        hostname: config.host,
        port: config.port,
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

async function fetchPromotions() {
    console.log('🔍 Logowanie do RadServ i pobieranie listy promocji...');
    
    try {
        // 1. Pobierz ciasteczko
        const initial = await request('/menu/login', 'GET', null, {}, true);
        let cookies = initial.headers['set-cookie'] || [];
        
        // 2. Zaloguj
        const loginRes = await request('/menu/service/login', 'POST', `password=${config.servicePassword}`, {
            'Cookie': cookies
        }, true);
        
        if (loginRes.headers['set-cookie']) {
            cookies = cookies.concat(loginRes.headers['set-cookie']);
        }
        const cookieHeader = cookies.map(c => c.split(';')[0]).join('; ');

        // 3. Pobierz listę promocji
        const promoRes = await request('/menu/promoplus/list', 'GET', null, { 'Cookie': cookieHeader });
        
        console.log(`Status odpowiedzi: ${promoRes.status}`);
        
        // Prosta analiza HTML, żeby wyciągnąć EANy i Nazwy (RegEx)
        // Szukamy wzorców w tabeli HTML
        const html = promoRes.body;
        
        // Zapiszmy raw HTML do pliku do analizy
        const fs = require('fs');
        fs.writeFileSync('promotions_list.html', html);
        console.log('📄 Zapisano surowy HTML do promotions_list.html');

        console.log('\n--- ZNALEZIONE PRODUKTY (Przykładowe) ---');
        // Przykładowy regex - dostosujemy po zobaczeniu HTML
        // Szukamy ciągów cyfr (EAN) w pobliżu nazw
        const matches = html.matchAll(/<td>(\d{8,14})<\/td>\s*<td>([^<]+)<\/td>/g);
        let count = 0;
        for (const match of matches) {
            console.log(`📦 EAN: ${match[1]} | Nazwa: ${match[2].trim()}`);
            count++;
        }
        
        if (count === 0) {
            console.log('⚠️ Nie udało się sparsować tabeli prostym RegExem. Sprawdź plik .html');
            // Wypisz fragment body dla podglądu
            console.log(html.substring(html.indexOf('body'), html.indexOf('body') + 500));
        }

    } catch (e) {
        console.error('❌ Błąd:', e.message);
    }
}

fetchPromotions();
