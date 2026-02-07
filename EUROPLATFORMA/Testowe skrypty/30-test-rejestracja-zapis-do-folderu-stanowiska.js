/**
 * Test rejestracji z zapisem tokenów do folderu stanowiska
 * 
 * Testuje:
 * 1. Rejestrację stanowiska
 * 2. Zapis tokenów do folderu stanowiska
 * 3. Odczyt tokenów z folderu stanowiska
 */

const path = require('path');
const registerDevice = require('../Rejestracja/register-device-enhanced');
const tokenManager = require('../Stanowiska/token-manager');

async function test() {
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║  🧪 TEST: Rejestracja z zapisem do folderu stanowiska    ║');
    console.log('╚═══════════════════════════════════════════════════════════╝\n');
    
    try {
        // Test 1: Pobierz numer stanowiska
        console.log('[TEST 1] Pobieranie numeru stanowiska...');
        const stationNumber = await tokenManager.getStationNumber();
        console.log(`✅ Numer stanowiska: ${stationNumber}\n`);
        
        // Test 2: Sprawdź czy stanowisko ma już tokeny
        console.log('[TEST 2] Sprawdzanie czy stanowisko ma tokeny...');
        const hasCredentials = await tokenManager.hasStationCredentials(stationNumber);
        console.log(`${hasCredentials ? '⚠️' : '✅'} Stanowisko ${hasCredentials ? 'MA' : 'NIE MA'} zapisanych tokenów\n`);
        
        // Test 3: Rejestracja (tylko jeśli nie ma tokenów)
        if (!hasCredentials) {
            console.log('[TEST 3] Rejestracja stanowiska...');
            const result = await registerDevice.registerDevice(stationNumber);
            console.log('✅ Rejestracja zakończona:');
            console.log(JSON.stringify(result, null, 2));
            console.log();
        } else {
            console.log('[TEST 3] ⏭️ Pomijam rejestrację (stanowisko już zarejestrowane)\n');
        }
        
        // Test 4: Odczyt tokenów
        console.log('[TEST 4] Odczyt tokenów z folderu stanowiska...');
        const token = await tokenManager.loadToken(stationNumber);
        const cryptoKey = await tokenManager.loadCryptoKey(stationNumber);
        console.log(`✅ Token odczytany (${token.length} znaków)`);
        console.log(`✅ Klucz odczytany (${cryptoKey.length} znaków)`);
        console.log(`   Token (pierwsze 50 znaków): ${token.substring(0, 50)}...\n`);
        
        // Test 5: Lista wszystkich zarejestrowanych stanowisk
        console.log('[TEST 5] Lista wszystkich zarejestrowanych stanowisk...');
        const stations = await tokenManager.getRegisteredStations();
        console.log(`✅ Znaleziono ${stations.length} zarejestrowanych stanowisk:`);
        stations.forEach(station => {
            console.log(`   - Stanowisko ${station}`);
        });
        console.log();
        
        console.log('╔═══════════════════════════════════════════════════════════╗');
        console.log('║  ✅ WSZYSTKIE TESTY ZAKOŃCZONE SUKCESEM                  ║');
        console.log('╚═══════════════════════════════════════════════════════════╝');
        
    } catch (error) {
        console.error('\n❌ BŁĄD TESTU:');
        console.error(error);
        process.exit(1);
    }
}

// Uruchom test
if (require.main === module) {
    test();
}

module.exports = { test };
