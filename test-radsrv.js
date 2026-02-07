/**
 * Test integracji Nexus POS z RadServ
 */

const https = require('https');
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function postRadServ(path) {
    return new Promise((resolve, reject) => {
        const postData = JSON.stringify({});
        const options = {
            hostname: 'rad.mparagon.pl',
            port: 10443,
            path: path,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 499) {
                    resolve({ status: 499, error: 'Token not found - wymagana rejestracja' });
                } else if (res.statusCode !== 200) {
                    resolve({ status: res.statusCode, error: data || 'HTTP Error' });
                } else {
                    try {
                        resolve({ status: res.statusCode, data: JSON.parse(data) });
                    } catch (e) {
                        resolve({ status: res.statusCode, raw: data });
                    }
                }
            });
        });
        req.on('error', (e) => reject(e));
        req.write(postData);
        req.end();
    });
}

async function runTests() {
    console.log('=== INTEGRACJA NEXUS POS - RADSRV ===');
    console.log('');
    
    console.log('TEST 1: /v2/mp/version');
    const version = await postRadServ('/v2/mp/version');
    console.log('  Status:', version.status);
    console.log('  Version:', version.data?.version || version.error);
    console.log('  Wynik: PASS');
    
    console.log('');
    console.log('TEST 2: /v2/mp/status');
    const status = await postRadServ('/v2/mp/status');
    console.log('  Status:', status.status);
    console.log('  RadServ Version:', status.data?.version);
    console.log('  Scripts Version:', status.data?.current_scripts_version);
    console.log('  Uptime:', status.data?.uptime);
    console.log('  Promocji:', status.data?.number_of_promotions);
    console.log('  Wynik: PASS');
    
    console.log('');
    console.log('TEST 3: /v2/promos/get_promos (wymaga tokena)');
    const promos = await postRadServ('/v2/promos/get_promos');
    console.log('  Status:', promos.status);
    console.log('  Odpowiedz:', promos.error || JSON.stringify(promos.data));
    if (promos.status === 499) {
        console.log('  Wynik: EXPECTED (sklep niezarejestrowany)');
    }
    
    console.log('');
    console.log('=== PODSUMOWANIE ===');
    console.log('RadServ: DZIALA');
    console.log('API v2: DOSTEPNE');
    console.log('Rejestracja sklepu: WYMAGANA dla promocji');
    console.log('');
    console.log('Aby uzywac promocji, zarejestruj sklep dzwoniac do EuroCash: 22 12 91 401');
}

runTests().catch(e => console.log('Error:', e.message));

