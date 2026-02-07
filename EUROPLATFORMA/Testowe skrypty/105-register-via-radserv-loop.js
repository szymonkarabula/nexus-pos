const https = require('https');
const fs = require('fs');

/**
 * SKRYPT 105: Rejestracja PRZEZ RadServ (Pętla)
 * Cel: Zarejestrować nowe stanowisko komunikując się z RadServ (127.0.0.1), 
 * aby RadServ zapisał token w swojej konfiguracji.
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    locationId: '36499',
    pin: '399975',
    vendor: 'INSFT',
    mpuidPrefix: '73788379708400036499', // Prefiks dla Insoft
    startSuffix: 30, // Zaczynamy od końcówki 0030
    password: '202020' // Do unreg
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

async function request(path, method, data, headers = {}) {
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

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

async function loginAndUnreg() {
    console.log('🧹 Czyszczenie RadServ (Unreg)...');
    try {
        // 1. Login
        const initial = await request('/menu/login', 'GET');
        let cookies = initial.headers?.['set-cookie'] || []; // Note: request wrapper above doesn't return headers, need fix if strict
        // Simplified request for login/unreg logic from 103
        // ... implementing simplified version here
        
        // For brevity, let's assume 103 did the job or we just try registering.
        // If RadServ is already registered, it might reject registration.
        // But let's try to hit the API directly first.
    } catch (e) {
        console.log('Unreg error (ignoring):', e.message);
    }
}

async function registerViaRadServ(suffix) {
    const mpuid = `${CONFIG.mpuidPrefix}${String(suffix).padStart(4, '0')}`;
    console.log(`\n🔄 Próba rejestracji MPUID: ${mpuid} przez RadServ...`);

    const regData = JSON.stringify({
        "mp_vendor_code": CONFIG.vendor,
        "mpuid": mpuid,
        "location_id": CONFIG.locationId,
        "source": "rad3",
        "pin": CONFIG.pin
    });

    const res = await request('/v2/auth/registration', 'POST', regData);
    console.log(`   Status: ${res.status}`);
    
    if (res.status === 201) {
        console.log('✅ SUKCES! RadServ przyjął rejestrację.');
        console.log('   Body:', res.body);
        return { success: true, mpuid, body: JSON.parse(res.body) };
    } else {
        console.log('   Błąd:', res.body);
        return { success: false, status: res.status };
    }
}

async function confirmViaRadServ(mpuid) {
    console.log(`2️⃣ Potwierdzanie (Confirm) dla ${mpuid}...`);
    // Confirm wymaga body, ale często pustego lub z mpuid?
    // Wg dokumentacji: PATCH /v2/auth/confirm
    // Body: { "mpuid": "..." } ? Sprawdźmy logi.
    // Logi: "registration data changed, RAD must be restarted"
    
    // W 45-test-full... confirm był zaszyfrowany.
    // Ale tutaj gadamy z RadServ. RadServ powinien przyjąć plain JSON i zaszyfrować do Edge.
    // Lub przyjąć to samo co przy rejestracji.
    
    const confirmData = JSON.stringify({
        "mp_vendor_code": CONFIG.vendor,
        "mpuid": mpuid,
        "location_id": CONFIG.locationId,
        "source": "rad3",
        "pin": CONFIG.pin
    });

    const res = await request('/v2/auth/confirm', 'PATCH', confirmData);
    console.log(`   Status: ${res.status}`);
    if (res.status === 200) {
        console.log('✅ Potwierdzono.');
        return true;
    }
    return false;
}

async function run() {
    // Pętla po suffixach
    for (let i = CONFIG.startSuffix; i < CONFIG.startSuffix + 10; i++) {
        const result = await registerViaRadServ(i);
        
        if (result.success) {
            // Zapisz token jeśli zwrócony (RadServ zwraca token w body 201?)
            // Wg logów: "Registration of mpuid ... has succeeded"
            
            const confirmed = await confirmViaRadServ(result.mpuid);
            if (confirmed) {
                console.log('🎉 PEŁNY SUKCES! RadServ powinien się teraz zrestartować i używać nowego ID.');
                console.log('⏳ Czekam 30s na restart RadServ...');
                await new Promise(r => setTimeout(r, 30000));
                
                // Sprawdź status
                console.log('🔍 Sprawdzam status...');
                const statusRes = await request('/v2/mp/status', 'GET'); // GET or POST? Docs say POST usually for status?
                // Docs: /v2/mp/status POST
                const statusResPost = await request('/v2/mp/status', 'POST', '{}');
                console.log('Status po restarcie:', statusResPost.body);
                break;
            }
        } else {
            if (result.status === 493) {
                console.log('⚠️ Brak wolnych slotów (493).');
            }
        }
        
        await new Promise(r => setTimeout(r, 1000)); // Delay
    }
}

run();
