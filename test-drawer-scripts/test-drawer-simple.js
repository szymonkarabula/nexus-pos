/**
 * PROSTY TEST OTWIERANIA SZUFŁADY - POKAZUJE OUTPUT W TERMINALU
 */

const PortAccess = require('../NOVITUS_FISCALCOMMANDS/port_access.js');

const PORT_NAME = process.argv[2] || 'COM4';

console.log('===========================================================');
console.log('TEST OTWIERANIA SZUFŁADY - DRUKARKA NOVITUS');
console.log('===========================================================');
console.log(`Port: ${PORT_NAME}`);
console.log('===========================================================');
console.log('');

async function test() {
    try {
        console.log('[1] Sprawdzanie połączenia...');
        
        if (!PortAccess.isConnected()) {
            console.log(`[2] Łączenie z portem ${PORT_NAME}...`);
            console.log('    UWAGA: Zamknij główną aplikację POS jeśli jest otwarta!');
            console.log('');
            
            try {
                await PortAccess.connect(PORT_NAME);
                console.log(`    ✓ Połączono z portem ${PORT_NAME}`);
            } catch (error) {
                console.error('');
                console.error('═══════════════════════════════════════════════════════');
                console.error('BŁĄD POŁĄCZENIA');
                console.error('═══════════════════════════════════════════════════════');
                console.error(`Nie można otworzyć portu ${PORT_NAME}`);
                console.error(`Błąd: ${error.message}`);
                console.error('');
                console.error('PRZYCZYNY:');
                console.error('  • Port jest zajęty przez inną aplikację');
                console.error('  • Port nie istnieje');
                console.error('  • Brak uprawnień');
                console.error('');
                console.error('ROZWIĄZANIE:');
                console.error('  → Zamknij główną aplikację POS');
                console.error('  → Sprawdź Menedżer urządzeń');
                console.error('  → Uruchom jako administrator');
                console.error('');
                process.exit(1);
            }
        } else {
            console.log('    ✓ Port już połączony');
        }
        
        console.log('[3] Weryfikacja (handshake)...');
        try {
            await PortAccess.verifyActiveConnection();
            console.log('    ✓ Drukarka odpowiada');
        } catch (e) {
            console.warn(`    ⚠ ${e.message}`);
        }
        
        console.log('');
        console.log('═══════════════════════════════════════════════════════');
        console.log('TESTY OTWIERANIA SZUFŁADY');
        console.log('═══════════════════════════════════════════════════════');
        console.log('');
        
        // TEST 1
        console.log('[TEST 1] ESC/POS: [0x1B, 0x70, 0x00]');
        try {
            await PortAccess.sendOnly(Buffer.from([0x1B, 0x70, 0x00]), "Test 1");
            console.log('         ✓ Wysłano');
            console.log('         → SPRAWDŹ CZY SZUFŁADA SIĘ OTWORZYŁA');
            await new Promise(r => setTimeout(r, 2000));
        } catch (e) {
            console.error(`         ✗ ${e.message}`);
        }
        
        // TEST 2
        console.log('[TEST 2] ESC/POS z czasem: [0x1B, 0x70, 0x00, 0x19]');
        try {
            await PortAccess.sendOnly(Buffer.from([0x1B, 0x70, 0x00, 0x19]), "Test 2");
            console.log('         ✓ Wysłano');
            console.log('         → SPRAWDŹ CZY SZUFŁADA SIĘ OTWORZYŁA');
            await new Promise(r => setTimeout(r, 2000));
        } catch (e) {
            console.error(`         ✗ ${e.message}`);
        }
        
        // TEST 3
        console.log('[TEST 3] ESC/POS pin 1: [0x1B, 0x70, 0x01]');
        try {
            await PortAccess.sendOnly(Buffer.from([0x1B, 0x70, 0x01]), "Test 3");
            console.log('         ✓ Wysłano');
            console.log('         → SPRAWDŹ CZY SZUFŁADA SIĘ OTWORZYŁA');
            await new Promise(r => setTimeout(r, 2000));
        } catch (e) {
            console.error(`         ✗ ${e.message}`);
        }
        
        // TEST 4
        console.log('[TEST 4] Z handshake: [0x10] + [0x1B, 0x70, 0x00]');
        try {
            await PortAccess.sendAndReceive(Buffer.from([0x10]), "Handshake", 2000);
            await new Promise(r => setTimeout(r, 200));
            await PortAccess.sendOnly(Buffer.from([0x1B, 0x70, 0x00]), "Test 4");
            console.log('         ✓ Wysłano');
            console.log('         → SPRAWDŹ CZY SZUFŁADA SIĘ OTWORZYŁA');
            await new Promise(r => setTimeout(r, 2000));
        } catch (e) {
            console.error(`         ✗ ${e.message}`);
        }
        
        // TEST 5
        console.log('[TEST 5] Novitus: [0x1B, 0x70, 0x00, 0x32, 0x00]');
        try {
            await PortAccess.sendOnly(Buffer.from([0x1B, 0x70, 0x00, 0x32, 0x00]), "Test 5");
            console.log('         ✓ Wysłano');
            console.log('         → SPRAWDŹ CZY SZUFŁADA SIĘ OTWORZYŁA');
            await new Promise(r => setTimeout(r, 2000));
        } catch (e) {
            console.error(`         ✗ ${e.message}`);
        }
        
        // TEST 6
        console.log('[TEST 6] Z odpowiedzią: [0x1B, 0x70, 0x00]');
        try {
            const resp = await PortAccess.sendAndReceive(Buffer.from([0x1B, 0x70, 0x00]), "Test 6", 3000);
            console.log(`         ✓ Wysłano, odpowiedź: ${resp.response.toString('hex').toUpperCase()}`);
            console.log('         → SPRAWDŹ CZY SZUFŁADA SIĘ OTWORZYŁA');
            await new Promise(r => setTimeout(r, 2000));
        } catch (e) {
            console.error(`         ✗ ${e.message}`);
        }
        
        // TEST 7
        console.log('[TEST 7] Bezpośrednia: [0x1B, 0x70, 0x00]');
        try {
            await PortAccess.sendOnly(Buffer.from([0x1B, 0x70, 0x00]), "Test 7");
            await new Promise(r => setTimeout(r, 100));
            console.log('         ✓ Wysłano');
            console.log('         → SPRAWDŹ CZY SZUFŁADA SIĘ OTWORZYŁA');
            await new Promise(r => setTimeout(r, 2000));
        } catch (e) {
            console.error(`         ✗ ${e.message}`);
        }
        
        console.log('');
        console.log('═══════════════════════════════════════════════════════');
        console.log('WSZYSTKIE TESTY ZAKOŃCZONE');
        console.log('═══════════════════════════════════════════════════════');
        console.log('Zapisz które testy otworzyły szufladę!');
        console.log('');
        
    } catch (error) {
        console.error('BŁĄD:', error.message);
    } finally {
        console.log('Zamykanie połączenia...');
        try {
            await PortAccess.disconnect();
            console.log('✓ Zamknięte');
        } catch (e) {
            console.error('✗ Błąd:', e.message);
        }
    }
}

test();


