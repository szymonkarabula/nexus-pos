/**
 * TEST: Rejestracja w EuroPlatform przez RadServ
 * 
 * Ten skrypt:
 * 1. Zmienia środowisko na EP/PROD
 * 2. Restartuje RadServ (wymaga uprawnień administratora)
 * 3. Rejestruje sklep z podanymi danymi
 * 4. Pobiera promocje
 * 
 * Uruchomienie: node scripts/test-europlatform-register.js <locationId> <pin> [posNum]
 * Przykład: node scripts/test-europlatform-register.js 36499 399975 2
 */

const https = require('https');
const fs = require('fs');
const { exec } = require('child_process');

// === KONFIGURACJA ===
const RADSRV_HOST = 'rad.mparagon.pl';
const RADSRV_PORT = 10443;
const CONFIG_PATH = 'C:\\rad\\config2.json';

// === FUNKCJE POMOCNICZE ===

function httpsRequest(options, data = null) {
    return new Promise((resolve, reject) => {
        const req = https.request({
            ...options,
            rejectUnauthorized: false
        }, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    body: body,
                    json: () => { try { return JSON.parse(body); } catch (e) { return null; } }
                });
            });
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

async function radSrvGet(endpoint) {
    return httpsRequest({
        hostname: RADSRV_HOST,
        port: RADSRV_PORT,
        path: endpoint,
        method: 'GET'
    });
}

async function radSrvPost(endpoint, data = {}) {
    const body = JSON.stringify(data);
    return httpsRequest({
        hostname: RADSRV_HOST,
        port: RADSRV_PORT,
        path: endpoint,
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body)
        }
    }, body);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function execPromise(cmd) {
    return new Promise((resolve, reject) => {
        exec(cmd, { shell: 'powershell.exe' }, (error, stdout, stderr) => {
            if (error) reject(error);
            else resolve({ stdout, stderr });
        });
    });
}

// === KROKI REJESTRACJI ===

async function step1_checkRadServ() {
    console.log('\n[1/6] Sprawdzanie połączenia z RadServ...');
    
    try {
        const response = await radSrvPost('/v2/mp/version', {});
        const data = response.json();
        
        if (response.status === 200 && data?.version) {
            console.log(`      ✅ RadServ v${data.version} dostępny`);
            return true;
        }
    } catch (error) {
        console.log(`      ❌ RadServ niedostępny: ${error.message}`);
    }
    return false;
}

async function step2_checkEnvironment() {
    console.log('\n[2/6] Sprawdzanie środowiska...');
    
    try {
        const response = await radSrvGet('/menu/diagnostics');
        const html = response.body;
        
        const envMatch = html.match(/Środowisko:\s*(EP\/[A-Z]+)/);
        const currentEnv = envMatch ? envMatch[1] : null;
        
        console.log(`      Aktualne środowisko: ${currentEnv || 'nieznane'}`);
        
        return currentEnv;
    } catch (error) {
        console.log(`      ❌ Błąd: ${error.message}`);
        return null;
    }
}

async function step3_changeEnvironment(targetEnv = 'EP/PROD') {
    console.log(`\n[3/6] Zmiana środowiska na ${targetEnv}...`);
    
    try {
        if (!fs.existsSync(CONFIG_PATH)) {
            console.log(`      ❌ Plik config2.json nie istnieje`);
            return false;
        }
        
        const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
        
        if (config.edge_api?.environment === targetEnv) {
            console.log(`      ✅ Środowisko już ustawione na ${targetEnv}`);
            return true;
        }
        
        config.edge_api.environment = targetEnv;
        fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
        console.log(`      ✅ Zmieniono środowisko na ${targetEnv}`);
        
        return 'restart_needed';
    } catch (error) {
        console.log(`      ❌ Błąd: ${error.message}`);
        console.log(`      (Uruchom jako Administrator)`);
        return false;
    }
}

async function step4_restartRadServ() {
    console.log('\n[4/6] Restartowanie RadServ...');
    console.log('      (Wymaga uprawnień administratora)');
    
    try {
        await execPromise('Restart-Service radsrv');
        console.log('      ✅ Polecenie restartu wysłane');
        
        // Poczekaj na restart
        console.log('      Czekam na ponowne uruchomienie...');
        await sleep(5000);
        
        // Sprawdź czy RadServ wrócił
        for (let i = 0; i < 10; i++) {
            try {
                const response = await radSrvPost('/v2/mp/version', {});
                if (response.status === 200) {
                    console.log('      ✅ RadServ uruchomiony');
                    return true;
                }
            } catch (e) {
                // Kontynuuj próby
            }
            await sleep(1000);
        }
        
        console.log('      ⚠️ RadServ nie odpowiada po restarcie');
        return false;
    } catch (error) {
        console.log(`      ❌ Błąd restartu: ${error.message}`);
        console.log('      Uruchom ręcznie jako Administrator:');
        console.log('      Restart-Service radsrv');
        return false;
    }
}

async function step5_register(locationId, pin, posNum) {
    console.log(`\n[5/6] Rejestracja sklepu...`);
    console.log(`      Location ID: ${locationId}`);
    console.log(`      PIN: ******`);
    console.log(`      Nr stanowiska: ${posNum}`);
    
    try {
        // Zapisz PIN
        console.log('      Zapisywanie PIN...');
        const pinResponse = await radSrvGet(`/menu/save_pin?pin=${encodeURIComponent(pin)}`);
        
        await sleep(1000);
        
        // Wykonaj rejestrację
        console.log('      Wykonywanie rejestracji...');
        const regUrl = `/menu/register?location_id=${locationId}&pos_num=${posNum}`;
        const regResponse = await radSrvGet(regUrl);
        const html = regResponse.body;
        
        if (html.includes('prawidłowo') || html.includes('sukces') || html.includes('Rejestracja przeprowadzona')) {
            console.log('      ✅ REJESTRACJA POMYŚLNA!');
            return true;
        } else if (html.includes('485')) {
            console.log('      ❌ Błąd 485: Nieprawidłowy PIN');
            return false;
        } else if (html.includes('492')) {
            console.log('      ❌ Błąd 492: Lokacja nieaktywna');
            return false;
        } else if (html.includes('494')) {
            console.log('      ⚠️ Błąd 494: Stanowisko już zarejestrowane');
            console.log('      Spróbuj innego numeru stanowiska');
            return false;
        } else {
            // Wyciągnij błąd z HTML
            const plainText = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').substring(0, 300);
            console.log(`      ❌ Odpowiedź: ${plainText}`);
            return false;
        }
    } catch (error) {
        console.log(`      ❌ Błąd: ${error.message}`);
        return false;
    }
}

async function step6_downloadPromotions() {
    console.log('\n[6/6] Pobieranie promocji...');
    
    try {
        const response = await radSrvGet('/menu/promoplus/download');
        console.log('      Żądanie wysłane...');
        
        await sleep(3000);
        
        // Sprawdź liczbę promocji
        const statusResponse = await radSrvPost('/v2/mp/status', {});
        const status = statusResponse.json();
        
        if (status) {
            console.log(`      ✅ Promocje: ${status.number_of_promotions || 0}`);
            return true;
        }
    } catch (error) {
        console.log(`      ⚠️ Błąd pobierania promocji: ${error.message}`);
    }
    return false;
}

async function showFinalDiagnostics() {
    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('                   STAN PO REJESTRACJI                      ');
    console.log('═══════════════════════════════════════════════════════════');
    
    try {
        const response = await radSrvGet('/menu/diagnostics');
        const html = response.body;
        
        // MCUID
        const mcuidMatch = html.match(/<p>([0-9a-fA-F]{24,})<\/p>/);
        const mcuid = mcuidMatch ? mcuidMatch[1] : 'brak';
        
        // Środowisko
        const envMatch = html.match(/Środowisko:\s*(EP\/[A-Z]+)/);
        const env = envMatch ? envMatch[1] : 'nieznane';
        
        // Status
        const statusResponse = await radSrvPost('/v2/mp/status', {});
        const status = statusResponse.json();
        
        console.log(`\n   MCUID:        ${mcuid}`);
        console.log(`   Środowisko:   ${env}`);
        console.log(`   Promocje:     ${status?.number_of_promotions || 0}`);
        console.log(`   Wersja:       ${status?.version || 'nieznana'}`);
        
        if (mcuid !== '000000000000000000000000' && mcuid !== 'brak') {
            console.log('\n   ✅ SKLEP ZAREJESTROWANY W EUROPLATFORM!');
            console.log('\n   Możesz teraz używać promocji w Nexus POS.');
        } else {
            console.log('\n   ❌ Sklep NIE jest zarejestrowany');
        }
        
    } catch (error) {
        console.log(`   Błąd pobierania diagnostyki: ${error.message}`);
    }
    
    console.log('\n═══════════════════════════════════════════════════════════\n');
}

// === GŁÓWNA FUNKCJA ===

async function main() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║     REJESTRACJA W EUROPLATFORM - NEXUS POS                 ║');
    console.log('╚════════════════════════════════════════════════════════════╝');
    
    // Argumenty
    const args = process.argv.slice(2);
    const locationId = args[0];
    const pin = args[1];
    const posNum = args[2] || '1';
    
    if (!locationId || !pin) {
        console.log('\n❌ Brak wymaganych argumentów!');
        console.log('\nUżycie:');
        console.log('   node scripts/test-europlatform-register.js <locationId> <pin> [posNum]');
        console.log('\nPrzykład:');
        console.log('   node scripts/test-europlatform-register.js 36499 399975 2');
        console.log('\nGdzie:');
        console.log('   locationId - ID lokacji z EuroPlatform');
        console.log('   pin        - PIN dealera otrzymany od EuroCash');
        console.log('   posNum     - Numer stanowiska (domyślnie 1)');
        return;
    }
    
    console.log(`\n📋 Dane rejestracji:`);
    console.log(`   Location ID: ${locationId}`);
    console.log(`   PIN: ******`);
    console.log(`   Nr stanowiska: ${posNum}`);
    
    // Krok 1: Sprawdź RadServ
    const radSrvOk = await step1_checkRadServ();
    if (!radSrvOk) {
        console.log('\n❌ Przerwano - RadServ niedostępny');
        return;
    }
    
    // Krok 2: Sprawdź środowisko
    const currentEnv = await step2_checkEnvironment();
    
    // Krok 3: Zmień środowisko na PROD jeśli potrzeba
    if (currentEnv !== 'EP/PROD') {
        const envResult = await step3_changeEnvironment('EP/PROD');
        
        if (envResult === 'restart_needed') {
            // Krok 4: Restart RadServ
            const restarted = await step4_restartRadServ();
            if (!restarted) {
                console.log('\n⚠️ Restart nie powiódł się automatycznie.');
                console.log('   Uruchom ręcznie jako Administrator:');
                console.log('   Restart-Service radsrv');
                console.log('\n   Następnie uruchom ten skrypt ponownie.');
                return;
            }
        } else if (!envResult) {
            console.log('\n❌ Nie można zmienić środowiska');
            return;
        }
    } else {
        console.log('\n[3/6] Środowisko już na EP/PROD');
        console.log('[4/6] Restart nie wymagany');
    }
    
    // Krok 5: Rejestracja
    const registered = await step5_register(locationId, pin, posNum);
    
    if (registered) {
        // Krok 6: Pobierz promocje
        await step6_downloadPromotions();
    }
    
    // Pokaż końcową diagnostykę
    await showFinalDiagnostics();
}

main().catch(console.error);
