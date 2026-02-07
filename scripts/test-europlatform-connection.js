/**
 * TEST: Połączenie z EuroPlatform przez RadServ
 * 
 * Ten skrypt testuje:
 * 1. Połączenie z RadServ
 * 2. Sprawdzenie aktualnej konfiguracji
 * 3. Pobieranie danych lokacji
 * 4. Rejestrację na produkcji
 * 
 * Uruchomienie: node scripts/test-europlatform-connection.js
 */

const https = require('https');
const fs = require('fs');

// === KONFIGURACJA ===
const RADSRV_HOST = 'rad.mparagon.pl';
const RADSRV_PORT = 10443;

// Środowiska EuroPlatform
const ENVIRONMENTS = {
    'EP/PROD': 'edge-api.europlatform.pl',
    'EP/TEST': 'edge-api-test.europlatform.pl'
};

// Vendor codes - WAŻNE!
// Insoft PC POS używa innego vendor_code niż CCI
const VENDOR_CODES = {
    'CCI': {
        code: 'CCI',
        prefix: '676773',
        name: 'CCI (testowy)'
    },
    'INSOFT': {
        code: 'IST',  // Prawdopodobny kod Insoft
        prefix: '737883797084',
        name: 'Insoft PC POS'
    }
};

// === FUNKCJE POMOCNICZE ===

function httpsRequest(options, data = null) {
    return new Promise((resolve, reject) => {
        const req = https.request({
            ...options,
            rejectUnauthorized: false // Ignoruj błędy certyfikatu
        }, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: body,
                    json: () => {
                        try { return JSON.parse(body); }
                        catch (e) { return null; }
                    }
                });
            });
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

async function radSrvRequest(endpoint, method = 'POST', data = {}) {
    const body = JSON.stringify(data);
    const response = await httpsRequest({
        hostname: RADSRV_HOST,
        port: RADSRV_PORT,
        path: endpoint,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body)
        }
    }, body);
    return response;
}

async function radSrvGet(endpoint) {
    const response = await httpsRequest({
        hostname: RADSRV_HOST,
        port: RADSRV_PORT,
        path: endpoint,
        method: 'GET'
    });
    return response;
}

// === TESTY ===

async function testRadSrvConnection() {
    console.log('\n=== TEST 1: Połączenie z RadServ ===\n');
    
    try {
        const response = await radSrvRequest('/v2/mp/version', 'POST', {});
        const data = response.json();
        
        if (response.status === 200 && data?.version) {
            console.log(`✅ RadServ dostępny`);
            console.log(`   Wersja: ${data.version}`);
            return true;
        } else {
            console.log(`❌ RadServ niedostępny (status: ${response.status})`);
            return false;
        }
    } catch (error) {
        console.log(`❌ Błąd połączenia: ${error.message}`);
        console.log('   Sprawdź czy:');
        console.log('   1. Usługa RadServ jest uruchomiona');
        console.log('   2. Plik hosts zawiera: 127.0.0.1 rad.mparagon.pl');
        return false;
    }
}

async function testRadSrvStatus() {
    console.log('\n=== TEST 2: Status RadServ ===\n');
    
    try {
        const response = await radSrvRequest('/v2/mp/status', 'POST', {});
        const data = response.json();
        
        if (response.status === 200 && data) {
            console.log(`✅ Status pobrany`);
            console.log(`   Wersja: ${data.version}`);
            console.log(`   Skrypty: ${data.current_scripts_version}`);
            console.log(`   Uptime: ${data.uptime}`);
            console.log(`   Promocje: ${data.number_of_promotions}`);
            console.log(`   Oczekujące paragony: ${data.number_of_pending_receipts}`);
            console.log(`   Ostatnia komunikacja Edge: ${data.last_edge_communication}`);
            console.log(`   Ostatnia komunikacja POS: ${data.last_pos_communication}`);
            return data;
        } else {
            console.log(`❌ Błąd pobierania statusu`);
            return null;
        }
    } catch (error) {
        console.log(`❌ Błąd: ${error.message}`);
        return null;
    }
}

async function testRadSrvDiagnostics() {
    console.log('\n=== TEST 3: Diagnostyka RadServ ===\n');
    
    try {
        const response = await radSrvGet('/menu/diagnostics');
        const html = response.body;
        
        // Wyciągnij MCUID
        const mcuidMatch = html.match(/<p>([0-9a-fA-F]{24,})<\/p>/);
        const mcuid = mcuidMatch ? mcuidMatch[1] : null;
        
        // Wyciągnij środowisko
        const envMatch = html.match(/Środowisko:\s*(EP\/[A-Z]+)/);
        const environment = envMatch ? envMatch[1] : null;
        
        // Wyciągnij dane detalisty
        const retailerMatch = html.match(/Dane detalisty:.*?<\/p>\s*<p>([\s\S]*?)<\/p>/);
        const retailerData = retailerMatch ? retailerMatch[1].trim() : null;
        
        console.log(`   MCUID: ${mcuid || 'brak'}`);
        console.log(`   Środowisko: ${environment || 'nieznane'}`);
        console.log(`   Dane detalisty: ${retailerData || 'brak'}`);
        
        if (mcuid && mcuid !== '000000000000000000000000') {
            console.log(`\n✅ RadServ ZAREJESTROWANY`);
            
            // Analiza MCUID
            console.log(`\n   Analiza MCUID: ${mcuid}`);
            if (mcuid.startsWith('676773')) {
                console.log(`   Vendor: CCI (testowy)`);
            } else if (mcuid.startsWith('737883')) {
                console.log(`   Vendor: Insoft`);
            } else {
                console.log(`   Vendor: nieznany (prefix: ${mcuid.substring(0, 6)})`);
            }
            
            return { mcuid, environment, registered: true };
        } else {
            console.log(`\n⚠️ RadServ NIEZAREJESTROWANY`);
            return { mcuid, environment, registered: false };
        }
    } catch (error) {
        console.log(`❌ Błąd: ${error.message}`);
        return null;
    }
}

async function testEdgeApiConnection(environment = 'EP/TEST') {
    console.log(`\n=== TEST 4: Połączenie z Edge API (${environment}) ===\n`);
    
    const host = ENVIRONMENTS[environment];
    if (!host) {
        console.log(`❌ Nieznane środowisko: ${environment}`);
        return false;
    }
    
    try {
        const response = await httpsRequest({
            hostname: host,
            port: 443,
            path: '/',
            method: 'GET'
        });
        
        if (response.status === 200) {
            console.log(`✅ Edge API dostępne: ${host}`);
            return true;
        } else {
            console.log(`⚠️ Edge API odpowiedział: ${response.status}`);
            return true;
        }
    } catch (error) {
        console.log(`❌ Błąd połączenia z Edge API: ${error.message}`);
        return false;
    }
}

async function testFetchLocationData(locationId, pin = null, environment = 'EP/PROD') {
    console.log(`\n=== TEST 5: Pobieranie danych lokacji ${locationId} ===\n`);
    
    const host = ENVIRONMENTS[environment];
    
    // Generuj tymczasowy MPUID do zapytania (format Insoft)
    // Format: prefix(12) + 000 + locationId(5) + posNum(5)
    const tempPosNum = 99999;
    const mpuid = `737883797084000${locationId.toString().padStart(5, '0')}${tempPosNum.toString().padStart(5, '0')}`;
    
    const body = JSON.stringify({
        mp_vendor_code: 'IST', // Kod Insoft
        mpuid: mpuid,
        location_id: parseInt(locationId),
        source: 'rad3',
        pin: pin || undefined
    });

    console.log(`   Host: ${host}`);
    console.log(`   MPUID: ${mpuid}`);
    console.log(`   Location ID: ${locationId}`);
    console.log(`   PIN: ${pin ? '***' : 'brak'}`);
    
    try {
        const response = await httpsRequest({
            hostname: host,
            port: 443,
            path: '/v2/auth/registration',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body)
            }
        }, body);
        
        const data = response.json();
        
        console.log(`\n   Status HTTP: ${response.status}`);
        
        if (response.status === 201 && data?.location_data) {
            console.log(`\n✅ DANE LOKACJI POBRANE!`);
            console.log(`   Nazwa: ${data.location_data.fullName}`);
            console.log(`   Krótka nazwa: ${data.location_data.shortName}`);
            if (data.location_data.address) {
                const addr = data.location_data.address;
                console.log(`   Adres: ${addr.street} ${addr.building}, ${addr.postalCode} ${addr.city}`);
            }
            return data;
        } else if (response.status === 485) {
            console.log(`\n⚠️ Lokacja istnieje, ale wymagany jest PIN`);
            console.log(`   Kod błędu: 485 (Nieprawidłowy PIN)`);
            return { exists: true, needsPin: true };
        } else if (response.status === 492) {
            console.log(`\n❌ Lokacja nieaktywna`);
            console.log(`   Kod błędu: 492`);
            return { exists: false };
        } else if (response.status === 494) {
            console.log(`\n⚠️ MPUID już zarejestrowany`);
            console.log(`   Kod błędu: 494`);
            return { alreadyRegistered: true };
        } else {
            console.log(`\n❌ Błąd: ${data?.message || response.body}`);
            return null;
        }
    } catch (error) {
        console.log(`❌ Błąd: ${error.message}`);
        return null;
    }
}

async function testChangeEnvironment(newEnv = 'EP/PROD') {
    console.log(`\n=== TEST 6: Zmiana środowiska na ${newEnv} ===\n`);
    
    // Sprawdź czy config2.json istnieje
    const configPath = 'C:\\rad\\config2.json';
    
    try {
        if (fs.existsSync(configPath)) {
            const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            console.log(`   Aktualne środowisko: ${config.edge_api?.environment || 'nieznane'}`);
            
            if (config.edge_api?.environment === newEnv) {
                console.log(`✅ Środowisko już ustawione na ${newEnv}`);
                return true;
            }
            
            // Zmień środowisko
            config.edge_api.environment = newEnv;
            fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
            console.log(`✅ Środowisko zmienione na ${newEnv}`);
            console.log(`\n⚠️ WYMAGANY RESTART RADSRV!`);
            console.log(`   Uruchom jako Administrator: Restart-Service radsrv`);
            return true;
        } else {
            console.log(`❌ Plik config2.json nie istnieje: ${configPath}`);
            return false;
        }
    } catch (error) {
        console.log(`❌ Błąd: ${error.message}`);
        console.log(`   (Może wymagać uprawnień administratora)`);
        return false;
    }
}

async function testRegisterViaRadServ(locationId, posNum, pin) {
    console.log(`\n=== TEST 7: Rejestracja przez RadServ ===\n`);
    console.log(`   Location ID: ${locationId}`);
    console.log(`   POS Num: ${posNum}`);
    console.log(`   PIN: ${pin ? '***' : 'brak'}`);
    
    try {
        // 1. Zapisz PIN
        if (pin) {
            console.log(`\n   Zapisywanie PIN...`);
            const pinResponse = await radSrvGet(`/menu/save_pin?pin=${encodeURIComponent(pin)}`);
            if (pinResponse.body.includes('zapisany')) {
                console.log(`   ✅ PIN zapisany`);
            } else {
                console.log(`   ⚠️ Odpowiedź: ${pinResponse.body.substring(0, 100)}...`);
            }
        }
        
        // 2. Wykonaj rejestrację
        console.log(`\n   Wykonywanie rejestracji...`);
        const regUrl = `/menu/register?location_id=${locationId}&pos_num=${posNum}`;
        const regResponse = await radSrvGet(regUrl);
        
        // Sprawdź odpowiedź
        const html = regResponse.body;
        
        if (html.includes('prawidłowo') || html.includes('Rejestracja przeprowadzona') || html.includes('sukces')) {
            console.log(`\n✅ REJESTRACJA ZAKOŃCZONA POMYŚLNIE!`);
            return { success: true };
        } else if (html.includes('485')) {
            console.log(`\n❌ Błąd 485: Nieprawidłowy PIN`);
            return { success: false, error: 'Nieprawidłowy PIN', code: 485 };
        } else if (html.includes('492')) {
            console.log(`\n❌ Błąd 492: Lokacja nieaktywna`);
            return { success: false, error: 'Lokacja nieaktywna', code: 492 };
        } else if (html.includes('494')) {
            console.log(`\n⚠️ Błąd 494: Stanowisko już zarejestrowane`);
            console.log(`   Spróbuj innego numeru stanowiska.`);
            return { success: false, error: 'Stanowisko już zarejestrowane', code: 494 };
        } else {
            // Wyciągnij tekst błędu
            const errorMatch = html.match(/Błąd[^<]*<[^>]*>([^<]+)/);
            const errorText = errorMatch ? errorMatch[1] : 'Nieznany błąd';
            console.log(`\n❌ Błąd rejestracji: ${errorText}`);
            return { success: false, error: errorText };
        }
    } catch (error) {
        console.log(`❌ Błąd: ${error.message}`);
        return { success: false, error: error.message };
    }
}

// === GŁÓWNA FUNKCJA ===

async function main() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║     TEST POŁĄCZENIA Z EUROPLATFORM - NEXUS POS             ║');
    console.log('╠════════════════════════════════════════════════════════════╣');
    console.log('║  Ten skrypt testuje połączenie z EuroPlatform przez RadServ║');
    console.log('╚════════════════════════════════════════════════════════════╝');
    
    // Argumenty z linii poleceń
    const args = process.argv.slice(2);
    const locationId = args[0] || null;
    const pin = args[1] || null;
    const posNum = args[2] || '1';
    
    // Test 1: Połączenie z RadServ
    const radSrvOk = await testRadSrvConnection();
    if (!radSrvOk) {
        console.log('\n❌ RadServ niedostępny - przerywam testy');
        return;
    }
    
    // Test 2: Status RadServ
    await testRadSrvStatus();
    
    // Test 3: Diagnostyka RadServ
    const diagnostics = await testRadSrvDiagnostics();
    
    // Test 4: Połączenie z Edge API
    await testEdgeApiConnection('EP/PROD');
    
    // Test 5: Pobieranie danych lokacji (jeśli podano locationId)
    if (locationId) {
        await testFetchLocationData(locationId, pin, 'EP/PROD');
    } else {
        console.log('\n=== TEST 5: Pobieranie danych lokacji ===');
        console.log('   ⏩ Pominięty (nie podano Location ID)');
        console.log('   Użycie: node test-europlatform-connection.js <locationId> [pin] [posNum]');
    }
    
    // Test 6: Zmiana środowiska (tylko informacja)
    console.log('\n=== TEST 6: Informacja o środowisku ===');
    if (diagnostics?.environment === 'EP/TEST') {
        console.log('   ⚠️ RadServ jest w trybie TESTOWYM');
        console.log('   Aby przełączyć na PRODUKCJĘ:');
        console.log('   1. Zmień w C:\\rad\\config2.json: "environment": "EP/PROD"');
        console.log('   2. Uruchom jako Admin: Restart-Service radsrv');
    } else if (diagnostics?.environment === 'EP/PROD') {
        console.log('   ✅ RadServ jest w trybie PRODUKCYJNYM');
    }
    
    // Podsumowanie
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║                      PODSUMOWANIE                          ║');
    console.log('╠════════════════════════════════════════════════════════════╣');
    console.log(`║  RadServ: ${radSrvOk ? '✅ Dostępny' : '❌ Niedostępny'}                                    ║`);
    console.log(`║  Środowisko: ${(diagnostics?.environment || 'nieznane').padEnd(10)}                             ║`);
    console.log(`║  Zarejestrowany: ${diagnostics?.registered ? '✅ Tak' : '❌ Nie'}                                ║`);
    if (diagnostics?.mcuid) {
        console.log(`║  MCUID: ${diagnostics.mcuid.substring(0, 20)}...           ║`);
    }
    console.log('╚════════════════════════════════════════════════════════════╝');
    
    if (locationId && pin) {
        console.log('\n📋 Aby zarejestrować sklep, uruchom:');
        console.log(`   node scripts/test-europlatform-register.js ${locationId} ${pin} ${posNum}`);
    }
}

main().catch(console.error);
