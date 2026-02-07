/**
 * ========================================
 * TEST SKRYPT: Połączenie z RadServ
 * ========================================
 * Sprawdza pełne dane z RadServ i diagnostyki
 */

const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');

const RADSRV_URL = 'https://rad.mparagon.pl:10443';

// Kolory w terminalu
const colors = {
    reset: '\x1b[0m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m',
    bold: '\x1b[1m'
};

function log(message, color = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
    console.log('');
    log('='.repeat(60), 'cyan');
    log(`  ${title}`, 'bold');
    log('='.repeat(60), 'cyan');
}

/**
 * HTTP Request wrapper
 */
function request(path, options = {}) {
    return new Promise((resolve, reject) => {
        const url = `${RADSRV_URL}${path}`;
        
        const reqOptions = {
            method: options.method || 'GET',
            headers: {
                'User-Agent': 'PcmPlatform',
                'Accept': 'text/html,application/json',
                ...options.headers
            },
            // Ignoruj błędy certyfikatu SSL (localhost)
            rejectUnauthorized: false
        };
        
        const req = https.request(url, reqOptions, (res) => {
            let data = '';
            
            res.on('data', (chunk) => {
                data += chunk;
            });
            
            res.on('end', () => {
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    resolve({ 
                        status: res.statusCode, 
                        data: data,
                        headers: res.headers
                    });
                } else {
                    reject(new Error(`HTTP ${res.statusCode}: ${data}`));
                }
            });
        });
        
        req.on('error', (error) => {
            reject(error);
        });
        
        if (options.body) {
            req.write(JSON.stringify(options.body));
        }
        
        req.end();
    });
}

/**
 * Test 1: Sprawdź czy RadServ odpowiada
 */
async function testRadServAvailability() {
    logSection('TEST 1: Dostępność RadServ');
    
    try {
        log('📡 Sprawdzam połączenie z RadServ...', 'cyan');
        log(`   URL: ${RADSRV_URL}/menu`, 'cyan');
        
        const response = await request('/menu');
        
        log('✅ RadServ ODPOWIADA!', 'green');
        log(`   Status HTTP: ${response.status}`, 'green');
        log(`   Content-Type: ${response.headers['content-type']}`, 'green');
        log(`   Długość odpowiedzi: ${response.data.length} bajtów`, 'green');
        
        return true;
    } catch (error) {
        log('❌ RadServ NIE ODPOWIADA!', 'red');
        log(`   Błąd: ${error.message}`, 'red');
        return false;
    }
}

/**
 * Test 2: Pobierz diagnostykę HTML
 */
async function testDiagnostics() {
    logSection('TEST 2: Diagnostyka HTML (/menu/diagnostics)');
    
    try {
        log('📋 Pobieram diagnostykę...', 'cyan');
        
        const response = await request('/menu/diagnostics');
        const html = response.data;
        
        log('✅ Diagnostyka pobrana!', 'green');
        log(`   Długość HTML: ${html.length} bajtów`, 'green');
        
        // Parsowanie danych
        log('\n🔍 Parsowanie danych...', 'yellow');
        
        const mcuidMatch = html.match(/<h2>MCUID<\/h2>\s*<p>([^<]+)/);
        const mpuidMatch = html.match(/<h2>MPUID<\/h2>\s*<p>([^<]+)/);
        const locationMatch = html.match(/ID\s*lokacji:\s*(\d+)/i) || html.match(/Lokalizacja:\s*(\d+)/i);
        const envMatch = html.match(/Środowisko:\s*([^<\n]+)/);
        const versionMatch = html.match(/Wersja RAD:\s*([\d\.]+)/);
        
        const diagnostics = {
            mcuid: mcuidMatch ? mcuidMatch[1].trim() : null,
            mpuid: mpuidMatch ? mpuidMatch[1].trim() : null,
            locationId: locationMatch ? locationMatch[1].trim() : null,
            environment: envMatch ? envMatch[1].trim() : null,
            radsrvVersion: versionMatch ? versionMatch[1].trim() : null,
            isRegistered: mcuidMatch && mcuidMatch[1].trim() !== '000000000000000000000000'
        };
        
        // Wyświetl wyniki
        console.log('');
        log('📊 WYNIKI DIAGNOSTYKI:', 'bold');
        log('─'.repeat(60), 'cyan');
        
        if (diagnostics.mcuid) {
            log(`✅ MCUID:           ${diagnostics.mcuid}`, 'green');
            
            // Parsowanie MCUID: 737883797084 000364 99 0010
            // 12 cyfr: printerId (EAH)
            // 6 cyfr: locationId (padded)
            // 2 cyfry: unknown
            // 4 cyfry: posNum (padded)
            
            if (diagnostics.mcuid.length === 24) {
                const printerId = diagnostics.mcuid.substring(0, 12);
                const locationIdPart1 = diagnostics.mcuid.substring(12, 18);  // 000364
                const locationIdPart2 = diagnostics.mcuid.substring(18, 20);  // 99
                const posNumPadded = diagnostics.mcuid.substring(20, 24);     // 0010
                
                // ID Lokacji może być: locationIdPart1 + locationIdPart2 = 00036499 = 36499
                const locationIdFull = locationIdPart1 + locationIdPart2;    // "00036499"
                const locationId = parseInt(locationIdFull, 10);              // 36499
                
                const posNum = parseInt(posNumPadded, 10);
                
                log(`   ├─ ID Drukarki (EAH):  ${printerId}`, 'cyan');
                log(`   ├─ ID Lokacji:         ${locationId} (padded: ${locationIdFull})`, 'cyan');
                log(`   │   └─ Part 1:         ${locationIdPart1}`, 'cyan');
                log(`   │   └─ Part 2:         ${locationIdPart2}`, 'cyan');
                log(`   └─ Numer stanowiska:   ${posNum} (padded: ${posNumPadded})`, 'cyan');
                
                // Zapisz do obiektu diagnostics
                diagnostics.printerId = printerId;
                diagnostics.locationId = locationId.toString();
                diagnostics.posNum = posNum.toString();
            } else {
                log(`   ⚠️  MCUID ma nieprawidłową długość: ${diagnostics.mcuid.length} (oczekiwano 24)`, 'yellow');
            }
        } else {
            log('❌ MCUID:           NIE ZNALEZIONO', 'red');
        }
        
        if (diagnostics.mpuid) {
            log(`✅ MPUID:           ${diagnostics.mpuid}`, 'green');
        } else {
            log('❌ MPUID:           NIE ZNALEZIONO', 'yellow');
        }
        
        if (diagnostics.locationId) {
            log(`✅ ID Lokacji:      ${diagnostics.locationId}`, 'green');
        } else {
            log('❌ ID Lokacji:      NIE ZNALEZIONO', 'yellow');
        }
        
        if (diagnostics.environment) {
            log(`✅ Środowisko:      ${diagnostics.environment}`, 'green');
        } else {
            log('❌ Środowisko:      NIE ZNALEZIONO', 'yellow');
        }
        
        if (diagnostics.radsrvVersion) {
            log(`✅ Wersja RadServ:  ${diagnostics.radsrvVersion}`, 'green');
        } else {
            log('❌ Wersja RadServ:  NIE ZNALEZIONO', 'yellow');
        }
        
        console.log('');
        if (diagnostics.isRegistered) {
            log('✅ STANOWISKO ZAREJESTROWANE', 'green');
        } else {
            log('❌ STANOWISKO NIEZAREJESTROWANE', 'red');
        }
        
        return diagnostics;
    } catch (error) {
        log('❌ Błąd pobierania diagnostyki!', 'red');
        log(`   Błąd: ${error.message}`, 'red');
        return null;
    }
}

/**
 * Test 3: Sprawdź API /v2/mp/version
 */
async function testVersionAPI() {
    logSection('TEST 3: API /v2/mp/version');
    
    try {
        log('📡 Wysyłam POST do /v2/mp/version...', 'cyan');
        
        const response = await request('/v2/mp/version', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: {}
        });
        
        log('✅ API odpowiedziało!', 'green');
        log(`   Odpowiedź: ${response.data}`, 'green');
        
        try {
            const data = JSON.parse(response.data);
            log(`   Wersja: ${data.version || 'N/A'}`, 'cyan');
            return data;
        } catch (e) {
            log('⚠️  Odpowiedź nie jest JSON', 'yellow');
            return { raw: response.data };
        }
    } catch (error) {
        log('❌ API nie odpowiedziało!', 'red');
        log(`   Błąd: ${error.message}`, 'red');
        return null;
    }
}

/**
 * Test 4: Sprawdź API /v2/mp/status
 */
async function testStatusAPI() {
    logSection('TEST 4: API /v2/mp/status');
    
    try {
        log('📡 Wysyłam POST do /v2/mp/status...', 'cyan');
        
        const response = await request('/v2/mp/status', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: {}
        });
        
        log('✅ API odpowiedziało!', 'green');
        log(`   Odpowiedź: ${response.data}`, 'green');
        
        try {
            const data = JSON.parse(response.data);
            log(`   MCUID: ${data.mcuid || 'BRAK'}`, 'cyan');
            log(`   Promocje: ${data.number_of_promotions || 0}`, 'cyan');
            return data;
        } catch (e) {
            log('⚠️  Odpowiedź nie jest JSON', 'yellow');
            return { raw: response.data };
        }
    } catch (error) {
        log('❌ API nie odpowiedziało!', 'red');
        log(`   Błąd: ${error.message}`, 'red');
        return null;
    }
}

/**
 * Test 5: Szukaj plików Token i CryptoKey
 */
async function testTokenFiles(diagnostics) {
    logSection('TEST 5: Pliki Token i CryptoKey');
    
    try {
        const userDataPath = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos');
        
        // Sprawdź obie możliwe lokalizacje: RAD3 i rad3
        const possiblePaths = [
            path.join(userDataPath, 'RAD3'),
            path.join(userDataPath, 'rad3')
        ];
        
        let rad3Path = null;
        for (const p of possiblePaths) {
            if (fs.existsSync(p)) {
                rad3Path = p;
                break;
            }
        }
        
        log('📁 Szukam plików w AppData...', 'cyan');
        
        if (!rad3Path) {
            log('❌ Folder RAD3/rad3 nie istnieje', 'red');
            log(`   Sprawdzano: ${possiblePaths.join(', ')}`, 'yellow');
            return null;
        }
        
        log(`   ✅ Znaleziono: ${rad3Path}`, 'green');
        
        // Szukaj folderów stanowisk (różne formaty: stanowisko_1, 1, 6, etc.)
        const folders = fs.readdirSync(rad3Path).filter(f => {
            const fullPath = path.join(rad3Path, f);
            return fs.statSync(fullPath).isDirectory();
        });
        
        if (folders.length === 0) {
            log('❌ Nie znaleziono folderów stanowisk', 'red');
            return null;
        }
        
        log(`✅ Znaleziono ${folders.length} folder(ów) stanowisk:`, 'green');
        
        const results = [];
        
        for (const folder of folders) {
            const stationPath = path.join(rad3Path, folder);
            const tokenPath = path.join(stationPath, 'rad3_token.dat');
            const cryptoPath = path.join(stationPath, 'rad3_cryptokey.dat');
            const infoPath = path.join(stationPath, 'info.json');
            
            log(`\n   📂 ${folder}:`, 'yellow');
            
            const stationData = {
                folder: folder,
                hasToken: fs.existsSync(tokenPath),
                hasCrypto: fs.existsSync(cryptoPath),
                hasInfo: fs.existsSync(infoPath),
                token: null,
                cryptoKey: null,
                info: null
            };
            
            if (stationData.hasToken) {
                const tokenContent = fs.readFileSync(tokenPath, 'utf8').trim();
                stationData.token = tokenContent;
                log(`      ✅ Token:      ${tokenContent.substring(0, 50)}...`, 'green');
            } else {
                log(`      ❌ Token:      BRAK`, 'red');
            }
            
            if (stationData.hasCrypto) {
                const cryptoContent = fs.readFileSync(cryptoPath, 'utf8').trim();
                stationData.cryptoKey = cryptoContent;
                log(`      ✅ CryptoKey:  ${cryptoContent.substring(0, 50)}...`, 'green');
            } else {
                log(`      ❌ CryptoKey:  BRAK`, 'red');
            }
            
            if (stationData.hasInfo) {
                const infoContent = fs.readFileSync(infoPath, 'utf8');
                stationData.info = JSON.parse(infoContent);
                log(`      ✅ Info:       MPUID: ${stationData.info.mpuid || 'BRAK'}`, 'green');
            } else {
                log(`      ⚠️  Info:       BRAK`, 'yellow');
            }
            
            results.push(stationData);
        }
        
        return results;
    } catch (error) {
        log('❌ Błąd podczas szukania plików!', 'red');
        log(`   Błąd: ${error.message}`, 'red');
        return null;
    }
}

/**
 * Test 6: Odczytaj dane z bazy SQLite Nexus
 */
async function testNexusDatabase() {
    logSection('TEST 6: Baza SQLite Nexus (settings)');
    
    try {
        const Database = require('better-sqlite3');
        const userDataPath = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos');
        const dbPath = path.join(userDataPath, 'pos-database.db');
        
        log('📁 Szukam bazy danych...', 'cyan');
        log(`   Ścieżka: ${dbPath}`, 'cyan');
        
        if (!fs.existsSync(dbPath)) {
            log('❌ Baza danych nie istnieje', 'red');
            return null;
        }
        
        log('✅ Baza danych znaleziona!', 'green');
        
        const db = new Database(dbPath, { readonly: true });
        
        // Pobierz ustawienia EuroPlatform
        log('\n🔍 Pobieram ustawienia EuroPlatform...', 'cyan');
        
        const settings = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
        
        if (!settings) {
            log('❌ Brak ustawień w bazie', 'red');
            db.close();
            return null;
        }
        
        const settingsData = JSON.parse(settings.value);
        const euroSettings = settingsData.europlatform || {};
        
        log('✅ Ustawienia EuroPlatform:', 'green');
        log(`   MCUID:         ${euroSettings.mcuid || 'BRAK'}`, euroSettings.mcuid ? 'cyan' : 'yellow');
        log(`   MPUID:         ${euroSettings.mpuid || 'BRAK'}`, euroSettings.mpuid ? 'cyan' : 'yellow');
        log(`   Printer ID:    ${euroSettings.printerId || 'BRAK'}`, euroSettings.printerId ? 'cyan' : 'yellow');
        log(`   Location ID:   ${euroSettings.locationId || 'BRAK'}`, euroSettings.locationId ? 'cyan' : 'yellow');
        log(`   POS Num:       ${euroSettings.posNum || 'BRAK'}`, euroSettings.posNum ? 'cyan' : 'yellow');
        log(`   PIN:           ${euroSettings.pin ? '****' : 'BRAK'}`, euroSettings.pin ? 'cyan' : 'yellow');
        log(`   Token:         ${euroSettings.token ? 'ZAPISANY' : 'BRAK'}`, euroSettings.token ? 'green' : 'red');
        log(`   CryptoKey:     ${euroSettings.cryptoKey ? 'ZAPISANY' : 'BRAK'}`, euroSettings.cryptoKey ? 'green' : 'red');
        
        // Pobierz dane fiskalne (BGO/EAH)
        log('\n🔍 Pobieram dane fiskalne...', 'cyan');
        
        const fiscal = settingsData.fiscal || {};
        const companyData = fiscal.companyData || {};
        
        if (companyData.bgoNumber) {
            log('✅ Dane fiskalne:', 'green');
            log(`   BGO Number:    ${companyData.bgoNumber}`, 'cyan');
            
            // Wyciągnij numer EAH z BGO
            const eahMatch = companyData.bgoNumber.match(/(\d+)/);
            if (eahMatch) {
                log(`   EAH (extracted): ${eahMatch[1]}`, 'cyan');
            }
        } else {
            log('⚠️  Brak danych fiskalnych (BGO)', 'yellow');
        }
        
        db.close();
        
        return {
            europlatform: euroSettings,
            fiscal: companyData
        };
    } catch (error) {
        log('❌ Błąd podczas odczytu bazy!', 'red');
        log(`   Błąd: ${error.message}`, 'red');
        
        // Sprawdź czy better-sqlite3 jest zainstalowane
        if (error.code === 'MODULE_NOT_FOUND') {
            log('', 'reset');
            log('💡 INSTALACJA WYMAGANEGO MODUŁU:', 'yellow');
            log('   npm install better-sqlite3', 'cyan');
        }
        
        return null;
    }
}

/**
 * Podsumowanie
 */
function printSummary(diagnostics, versionData, statusData, tokenFiles, nexusData) {
    logSection('PODSUMOWANIE TESTÓW');
    
    console.log('');
    log('📊 ZEBRANE DANE:', 'bold');
    log('─'.repeat(60), 'cyan');
    
    // Status połączenia
    log('🔌 Status połączenia:', 'yellow');
    log(`   RadServ dostępny:       ✅ TAK`, 'green');
    
    // Dane z diagnostyki
    if (diagnostics) {
        log('\n📋 Dane z diagnostyki HTML:', 'yellow');
        log(`   MCUID:                  ${diagnostics.mcuid || '❌ BRAK'}`, diagnostics.mcuid ? 'green' : 'red');
        log(`   MPUID:                  ${diagnostics.mpuid || '❌ BRAK'}`, diagnostics.mpuid ? 'green' : 'yellow');
        log(`   Printer ID (EAH):       ${diagnostics.printerId || '❌ BRAK'}`, diagnostics.printerId ? 'green' : 'yellow');
        log(`   ID Lokacji:             ${diagnostics.locationId || '❌ BRAK'}`, diagnostics.locationId ? 'green' : 'yellow');
        log(`   Numer stanowiska:       ${diagnostics.posNum || '❌ BRAK'}`, diagnostics.posNum ? 'green' : 'yellow');
        log(`   Środowisko:             ${diagnostics.environment || '❌ BRAK'}`, diagnostics.environment ? 'green' : 'yellow');
        log(`   Wersja RadServ:         ${diagnostics.radsrvVersion || '❌ BRAK'}`, diagnostics.radsrvVersion ? 'green' : 'yellow');
        log(`   Stan rejestracji:       ${diagnostics.isRegistered ? '✅ ZAREJESTROWANE' : '❌ NIEZAREJESTROWANE'}`, diagnostics.isRegistered ? 'green' : 'red');
    }
    
    // Dane z API
    if (versionData) {
        log('\n📡 Dane z API /v2/mp/version:', 'yellow');
        log(`   Wersja:                 ${versionData.version || '❌ BRAK'}`, versionData.version ? 'green' : 'yellow');
    }
    
    if (statusData) {
        log('\n📡 Dane z API /v2/mp/status:', 'yellow');
        log(`   MCUID:                  ${statusData.mcuid || '❌ BRAK'}`, statusData.mcuid ? 'green' : 'red');
        log(`   Promocje:               ${statusData.number_of_promotions || 0}`, 'cyan');
    }
    
    if (tokenFiles && tokenFiles.length > 0) {
        log('\n📁 Pliki Token/CryptoKey:', 'yellow');
        tokenFiles.forEach((station, index) => {
            log(`   Stanowisko ${index + 1} (${station.folder}):`, 'cyan');
            log(`      Token:              ${station.hasToken ? '✅ ZAPISANY' : '❌ BRAK'}`, station.hasToken ? 'green' : 'red');
            log(`      CryptoKey:          ${station.hasCrypto ? '✅ ZAPISANY' : '❌ BRAK'}`, station.hasCrypto ? 'green' : 'red');
        });
    }
    
    if (nexusData) {
        log('\n💾 Dane z bazy Nexus:', 'yellow');
        if (nexusData.europlatform) {
            log(`   MCUID (DB):             ${nexusData.europlatform.mcuid || '❌ BRAK'}`, nexusData.europlatform.mcuid ? 'green' : 'yellow');
            log(`   Printer ID (DB):        ${nexusData.europlatform.printerId || '❌ BRAK'}`, nexusData.europlatform.printerId ? 'green' : 'yellow');
            log(`   Location ID (DB):       ${nexusData.europlatform.locationId || '❌ BRAK'}`, nexusData.europlatform.locationId ? 'green' : 'yellow');
            log(`   POS Num (DB):           ${nexusData.europlatform.posNum || '❌ BRAK'}`, nexusData.europlatform.posNum ? 'green' : 'yellow');
            log(`   Token (DB):             ${nexusData.europlatform.token ? '✅ ZAPISANY' : '❌ BRAK'}`, nexusData.europlatform.token ? 'green' : 'red');
        }
        if (nexusData.fiscal && nexusData.fiscal.bgoNumber) {
            log(`   BGO Number:             ${nexusData.fiscal.bgoNumber}`, 'green');
        }
    }
    
    console.log('');
    log('─'.repeat(60), 'cyan');
    
    // Wnioski
    console.log('');
    log('💡 WNIOSKI:', 'bold');
    
    if (diagnostics && diagnostics.mcuid) {
        log('✅ Diagnostyka HTML zawiera pełne dane (MCUID znaleziony)', 'green');
        log('✅ Modal powinien wyświetlać status "Połączono"', 'green');
    } else {
        log('⚠️  Diagnostyka HTML nie zawiera MCUID', 'yellow');
    }
    
    if (statusData && statusData.mcuid) {
        log('✅ API /v2/mp/status zwraca MCUID', 'green');
    } else {
        log('⚠️  API /v2/mp/status NIE zwraca MCUID (fallback do diagnostyki)', 'yellow');
    }
    
    console.log('');
}

/**
 * MAIN
 */
async function main() {
    log('\n╔══════════════════════════════════════════════════════════╗', 'bold');
    log('║      TEST POŁĄCZENIA Z RADSERV (EuroPlatform)          ║', 'bold');
    log('╚══════════════════════════════════════════════════════════╝', 'bold');
    
    let diagnostics = null;
    let versionData = null;
    let statusData = null;
    let tokenFiles = null;
    let nexusData = null;
    
    // Test 1: Dostępność
    const isAvailable = await testRadServAvailability();
    
    if (!isAvailable) {
        log('\n❌ RadServ nie jest dostępny. Sprawdź czy usługa działa.', 'red');
        log('   Komenda: net start RADSRV', 'cyan');
        process.exit(1);
    }
    
    // Test 2: Diagnostyka
    diagnostics = await testDiagnostics();
    
    // Test 3: API Version
    versionData = await testVersionAPI();
    
    // Test 4: API Status
    statusData = await testStatusAPI();
    
    // Test 5: Pliki Token/CryptoKey
    tokenFiles = await testTokenFiles(diagnostics);
    
    // Test 6: Baza danych Nexus
    nexusData = await testNexusDatabase();
    
    // Podsumowanie
    printSummary(diagnostics, versionData, statusData, tokenFiles, nexusData);
    
    log('\n✅ Test zakończony!', 'green');
    console.log('');
}

// Uruchom testy
main().catch((error) => {
    log('\n❌ Błąd krytyczny:', 'red');
    console.error(error);
    process.exit(1);
});
