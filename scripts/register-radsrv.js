/**
 * Rejestracja RadServ przez API
 */

const https = require('https');

const LOCATION_ID = 36499;  // Lokalizacja z PC POS
const POS_NUM = 3;  // Stanowisko 3 (nowe!)
const PIN = '399975';  // PIN od użytkownika

// Generowanie MPUID - format z PC POS: prefix + 6499 (4 cyfry z location) + pos_num
// Oryginalny MPUID z PC POS: 737883797084000364990001
// Prefix:    7378837970840003
// Location:  6499 (ostatnie 4 cyfry z 36499)
// Pos:       0001
const MPUID_PREFIX = '7378837970840003';
const LOCATION_SHORT = String(LOCATION_ID).slice(-4);  // Ostatnie 4 cyfry: 6499
const MPUID = MPUID_PREFIX + LOCATION_SHORT + String(POS_NUM).padStart(4, '0');
console.log('Generated MPUID:', MPUID, '(location:', LOCATION_SHORT, ', pos_num:', POS_NUM + ')');

function request(method, endpoint, data) {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(data);
        
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: endpoint,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body)
            },
            rejectUnauthorized: false
        };
        
        console.log(`\n📤 ${method} ${endpoint}`);
        console.log(`   Body: ${body}`);
        
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                console.log(`📥 Response: ${res.statusCode}`);
                console.log(`   Body: ${data}`);
                resolve({ status: res.statusCode, data });
            });
        });
        
        req.on('error', (e) => {
            console.error(`❌ Error: ${e.message}`);
            reject(e);
        });
        
        req.write(body);
        req.end();
    });
}

function post(endpoint, data) {
    return request('POST', endpoint, data);
}

function patch(endpoint, data) {
    return request('PATCH', endpoint, data);
}

async function main() {
    console.log('╔══════════════════════════════════════════════╗');
    console.log('║      REJESTRACJA RADSRV - NEXUS POS          ║');
    console.log('╚══════════════════════════════════════════════╝');
    
    console.log(`\nLokalizacja: ${LOCATION_ID}`);
    console.log(`Stanowisko: ${POS_NUM}`);
    
    // Najpierw wyczyść starą rejestrację
    console.log('\n=== KROK 0: Czyszczenie starej rejestracji (mcuidclear) ===');
    const clear = await post('/v2/auth/mcuidclear', {
        location_id: String(LOCATION_ID),
        pos_num: String(POS_NUM)
    });
    console.log('mcuidclear result:', clear.status, clear.data);
    
    // Krok 1: Inicjacja rejestracji z PIN
    console.log('\n=== KROK 1: Inicjacja rejestracji z PIN ===');
    const reg1 = await post('/v2/auth/registration', {
        location_id: String(LOCATION_ID),
        pos_num: String(POS_NUM),
        mpuid: MPUID,
        pin: PIN,
        mp_vendor_code: 'NexusPOS'
    });
    
    if (reg1.status === 200) {
        console.log('\n✅ Rejestracja zainicjowana!');
        
        // Krok 2: Potwierdzenie z PIN
        console.log('\n=== KROK 2: Potwierdzenie z PIN ===');
        const confirm = await patch('/v2/auth/confirm', {
            location_id: String(LOCATION_ID),
            pos_num: String(POS_NUM),
            pin: PIN
        });
        
        if (confirm.status === 200) {
            console.log('\n🎉 REJESTRACJA ZAKOŃCZONA SUKCESEM!');
            console.log('Response:', confirm.data);
            
            // Sprawdź MCUID
            console.log('\n=== Sprawdzanie MCUID ===');
            const status = await post('/v2/mp/status', {});
            console.log('\nStatus RadServ:', status.data);
        } else {
            console.log('Błąd potwierdzenia:', confirm.status, confirm.data);
        }
    } else if (reg1.status === 493) {
        console.log('\n⚠️ Wymaga PIN - próbuję PATCH /v2/auth/confirm...');
        
        // Dwuetapowa rejestracja - confirm z PIN
        const confirm = await patch('/v2/auth/confirm', {
            location_id: String(LOCATION_ID),
            pos_num: String(POS_NUM),
            pin: PIN
        });
        
        console.log('Confirm result:', confirm.status, confirm.data);
        
        if (confirm.status === 200) {
            console.log('\n🎉 REJESTRACJA Z PIN ZAKOŃCZONA SUKCESEM!');
        }
    } else if (reg1.status === 492 || reg1.status === 494) {
        console.log('\n⚠️ MPUID już zarejestrowany - próbuję odświeżyć token (PATCH)...');
        
        // Użyj PATCH do odświeżenia tokena
        const refresh = await patch('/v2/auth/registration', {
            location_id: String(LOCATION_ID),
            pos_num: String(POS_NUM),
            mpuid: MPUID,
            mp_vendor_code: 'NexusPOS'
        });
        
        console.log('Refresh result:', refresh.status);
        
        if (refresh.status === 200) {
            console.log('\n🎉 TOKEN ODŚWIEŻONY!');
            console.log('Response:', refresh.data);
        }
    } else if (reg1.status === 500) {
        console.log('\n❌ Błąd serwera - sprawdź logi RadServ');
    }
}

main().catch(console.error);
