/**
 * Szybka rejestracja stanowiska 0020 po wyzerowaniu MCUID
 */

const https = require('https');
const fs = require('fs');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    eah: '737883797084',
    locationId: '36499',
    posNum: '0021',  // ← NOWE STANOWISKO (0020 jest już zajęte w chmurze)
    pin: '399975',
    vendorCode: 'INSFT',
    servicePassword: '202020'
};

function encrypt(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function request(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                ...headers
            }
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
        });

        req.on('error', reject);
        if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
        req.end();
    });
}

async function main() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  🚀 SZYBKA REJESTRACJA PO WYZEROWANIU MCUID               ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    // Format MPUID: EAH(12) + Location(8 jako 000XXXXX) + PosNum(4) = 24 cyfry
    const locationPadded = CONFIG.locationId.padStart(8, '0'); // Padding do 8 cyfr!
    const mpuid = `${CONFIG.eah}${locationPadded}${CONFIG.posNum.padStart(4, '0')}`;
    
    console.log('📋 Konfiguracja:');
    console.log(`   EAH: ${CONFIG.eah}`);
    console.log(`   Lokacja: ${CONFIG.locationId}`);
    console.log(`   Stanowisko: ${CONFIG.posNum}`);
    console.log(`   MPUID: ${mpuid}`);
    console.log(`   PIN: ${'*'.repeat(CONFIG.pin.length)}`);
    console.log();

    try {
        // KROK 1: Rejestracja (POST /v2/auth/registration)
        console.log('📤 KROK 1/5: Wysyłam POST /v2/auth/registration...');
        const regPayload = {
            mp_vendor_code: CONFIG.vendorCode,
            mpuid: mpuid,
            location_id: CONFIG.locationId,
            source: 'rad3',
            pin: CONFIG.pin
        };

        const regRes = await request('/v2/auth/registration', 'POST', regPayload);
        
        if (regRes.status !== 201) {
            throw new Error(`Błąd rejestracji: Status ${regRes.status}, Body: ${regRes.body}`);
        }

        const regData = JSON.parse(regRes.body);
        const token = regData.token;
        const cryptoKey = regData.crypto_key;

        console.log('   ✅ Token otrzymany');
        console.log('   ✅ Crypto Key otrzymany');
        console.log();

        // KROK 2: Potwierdzenie (PATCH /v2/auth/confirm)
        console.log('📤 KROK 2/5: Wysyłam PATCH /v2/auth/confirm...');
        const confirmPayload = {
            mp_vendor_code: CONFIG.vendorCode,
            mpuid: mpuid,
            location_id: CONFIG.locationId,
            source: 'rad3',
            pin: CONFIG.pin
        };

        const encryptedConfirm = encrypt(JSON.stringify(confirmPayload), cryptoKey);
        const confirmRes = await request('/v2/auth/confirm', 'PATCH', encryptedConfirm, {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/text'
        });

        if (confirmRes.status !== 200 && confirmRes.status !== 496) {
            throw new Error(`Błąd potwierdzenia: Status ${confirmRes.status}`);
        }

        console.log('   ✅ Autoryzacja potwierdzona');
        console.log();

        // KROK 3: Restart RadServ
        console.log('🔄 KROK 3/5: Restartuję RadServ...');
        try {
            const loginRes = await request('/menu/login', 'GET');
            const cookies = loginRes.headers['set-cookie'] ? loginRes.headers['set-cookie'][0] : '';

            const serviceLoginRes = await request('/menu/service/login', 'POST', 
                `password=${CONFIG.servicePassword}`, 
                { 'Content-Type': 'application/x-www-form-urlencoded', 'Cookie': cookies }
            );

            const sessionCookie = serviceLoginRes.headers['set-cookie'] ? 
                serviceLoginRes.headers['set-cookie'][0] : cookies;

            await request('/menu/service/restart', 'GET', null, { 'Cookie': sessionCookie })
                .catch(() => console.log('   ℹ️  Restart w toku...'));

            console.log('   ⏳ Czekam 25s na restart...');
            await new Promise(r => setTimeout(r, 25000));
            console.log('   ✅ RadServ zrestartowany');
        } catch (e) {
            console.log('   ⚠️  Restart może wymagać ręcznego potwierdzenia');
        }
        console.log();

        // KROK 4: Diagnostyka
        console.log('📡 KROK 4/5: Wysyłam diagnostykę...');
        const diagPayload = {
            mp_ver: '7.9.66.158',
            companies: [{
                nip: '9451570046',
                locations: [{
                    devices: [{
                        mcuid: mpuid,
                        pos_ver: '1.0.0',
                        pos_sub_ver: 'NEXUS-PRO-2026',
                        last_receipt_no: '1'
                    }],
                    id: CONFIG.locationId
                }]
            }],
            mpuid: mpuid,
            mp_vendor_code: CONFIG.vendorCode
        };

        const encryptedDiag = encrypt(JSON.stringify(diagPayload), cryptoKey);
        const diagRes = await request('/v2/mp/diagnostics', 'POST', encryptedDiag, {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/text'
        });

        if (diagRes.status === 200) {
            console.log('   ✅ Diagnostyka wysłana');
        } else {
            console.log('   ⚠️  Status:', diagRes.status);
        }
        console.log();

        // KROK 5: Zapisz dane
        console.log('💾 KROK 5/5: Zapisuję konfigurację...');
        const outputData = {
            mpuid: mpuid,
            token: token,
            crypto_key: cryptoKey,
            posNum: CONFIG.posNum,
            locationId: CONFIG.locationId,
            eah: CONFIG.eah
        };

        fs.writeFileSync('station_config.json', JSON.stringify(outputData, null, 2));
        console.log('   ✅ Zapisano do: station_config.json');
        console.log();

        // PODSUMOWANIE
        console.log('╔════════════════════════════════════════════════════════════╗');
        console.log('║  ✅✅✅ SUKCES! STANOWISKO ZAREJESTROWANE ✅✅✅            ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');
        
        console.log('📊 DANE DO SKOPIOWANIA:');
        console.log();
        console.log('// Wklej w konsoli Nexusa (F12):');
        console.log(`localStorage.setItem('europlatform_mpuid', '${mpuid}');`);
        console.log(`localStorage.setItem('europlatform_token', '${token}');`);
        console.log(`localStorage.setItem('europlatform_crypto_key', '${cryptoKey}');`);
        console.log(`localStorage.setItem('europlatform_pos_num', '${CONFIG.posNum}');`);
        console.log(`localStorage.setItem('europlatform_location_id', '${CONFIG.locationId}');`);
        console.log(`localStorage.setItem('europlatform_eah', '${CONFIG.eah}');`);
        console.log();
        console.log('🎯 Potem odśwież stronę (F5)');

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        console.error(error.stack);
    }
}

main();
