/**
 * TEST BEZPOŚREDNIEGO OTWIERANIA SZUFŁADY PRZEZ PORT COM
 * 
 * Ten skrypt testuje otwieranie szuflady kasowej podłączonej bezpośrednio
 * do portu COM komputera POS (nie przez drukarkę fiskalną).
 * 
 * Użycie:
 *   node test-drawer-direct-com.js COM3
 * 
 * Lub bez argumentu (domyślnie COM3):
 *   node test-drawer-direct-com.js
 */

const { SerialPort } = require('serialport');

const PORT_NAME = process.argv[2] || 'COM3';

console.log('═══════════════════════════════════════════════════════');
console.log('TEST BEZPOŚREDNIEGO OTWIERANIA SZUFŁADY PRZEZ PORT COM');
console.log('═══════════════════════════════════════════════════════');
console.log(`Port: ${PORT_NAME}`);
console.log('═══════════════════════════════════════════════════════');
console.log('');

let port = null;

// Funkcja do otwarcia portu
async function openPort() {
    return new Promise((resolve, reject) => {
        console.log(`[1] Próba połączenia z portem ${PORT_NAME}...`);
        
        port = new SerialPort({
            path: PORT_NAME,
            baudRate: 9600,
            dataBits: 8,
            stopBits: 1,
            parity: 'none',
            autoOpen: false
        });

        port.open((err) => {
            if (err) {
                console.error('');
                console.error('═══════════════════════════════════════════════════════');
                console.error('BŁĄD POŁĄCZENIA');
                console.error('═══════════════════════════════════════════════════════');
                console.error(`Nie można otworzyć portu ${PORT_NAME}`);
                console.error(`Błąd: ${err.message}`);
                console.error('');
                console.error('PRZYCZYNY:');
                console.error('  • Port jest zajęty przez inną aplikację');
                console.error('  • Port nie istnieje');
                console.error('  • Brak uprawnień');
                console.error('  • Szuflada nie jest podłączona');
                console.error('');
                console.error('ROZWIĄZANIE:');
                console.error('  → Zamknij główną aplikację POS');
                console.error('  → Sprawdź Menedżer urządzeń');
                console.error('  → Uruchom jako administrator');
                console.error('  → Sprawdź, czy kabel jest podłączony');
                console.error('');
                reject(err);
            } else {
                console.log(`    ✓ Połączono z portem ${PORT_NAME}`);
                resolve();
            }
        });
    });
}

// Funkcja do wysłania komendy
async function sendCommand(command, name, description) {
    return new Promise((resolve, reject) => {
        console.log('');
        console.log(`[${name}] ${description}`);
        console.log(`         Komenda HEX: ${command.toString('hex').toUpperCase().match(/.{1,2}/g).join(' ')}`);
        
        port.write(command, (err) => {
            if (err) {
                console.error(`         ✗ Błąd wysyłania: ${err.message}`);
                reject(err);
            } else {
                port.drain((drainErr) => {
                    if (drainErr) {
                        console.error(`         ✗ Błąd drain: ${drainErr.message}`);
                        reject(drainErr);
                    } else {
                        console.log('         ✓ Komenda wysłana');
                        console.log('         → SPRAWDŹ CZY SZUFŁADA SIĘ OTWORZYŁA');
                        resolve();
                    }
                });
            }
        });
    });
}

// Funkcja do zamknięcia portu
function closePort() {
    return new Promise((resolve) => {
        if (port && port.isOpen) {
            port.close((err) => {
                if (err) {
                    console.error(`Błąd zamykania portu: ${err.message}`);
                } else {
                    console.log('✓ Port zamknięty');
                }
                resolve();
            });
        } else {
            resolve();
        }
    });
}

// Główna funkcja testowa
async function runTests() {
    try {
        // Otwórz port
        await openPort();
        
        console.log('');
        console.log('═══════════════════════════════════════════════════════');
        console.log('ROZPOCZYNAM TESTY OTWIERANIA SZUFŁADY');
        console.log('═══════════════════════════════════════════════════════');
        console.log('');
        console.log('UWAGA: Po każdym teście sprawdź, czy szuflada się otworzyła!');
        console.log('');

        // Test 1: Standardowa komenda ESC/POS
        await sendCommand(
            Buffer.from([0x1B, 0x70, 0x00]),
            'TEST 1',
            'ESC/POS standardowa [0x1B, 0x70, 0x00] (pin 2, czas 0ms)'
        );
        await new Promise(r => setTimeout(r, 3000));

        // Test 2: ESC/POS z czasem 25ms
        await sendCommand(
            Buffer.from([0x1B, 0x70, 0x00, 0x19]),
            'TEST 2',
            'ESC/POS z czasem [0x1B, 0x70, 0x00, 0x19] (pin 2, czas 25ms)'
        );
        await new Promise(r => setTimeout(r, 3000));

        // Test 3: ESC/POS pin 1
        await sendCommand(
            Buffer.from([0x1B, 0x70, 0x01]),
            'TEST 3',
            'ESC/POS pin 1 [0x1B, 0x70, 0x01] (pin 5, czas 0ms)'
        );
        await new Promise(r => setTimeout(r, 3000));

        // Test 4: ESC/POS z czasem 100ms
        await sendCommand(
            Buffer.from([0x1B, 0x70, 0x00, 0x64]),
            'TEST 4',
            'ESC/POS z czasem 100ms [0x1B, 0x70, 0x00, 0x64]'
        );
        await new Promise(r => setTimeout(r, 3000));

        // Test 5: ESC/POS z maksymalnym czasem
        await sendCommand(
            Buffer.from([0x1B, 0x70, 0x00, 0xFF]),
            'TEST 5',
            'ESC/POS z czasem 255ms [0x1B, 0x70, 0x00, 0xFF]'
        );
        await new Promise(r => setTimeout(r, 3000));

        console.log('');
        console.log('═══════════════════════════════════════════════════════');
        console.log('WSZYSTKIE TESTY ZAKOŃCZONE');
        console.log('═══════════════════════════════════════════════════════');
        console.log('');
        console.log('Zapisz, które testy otworzyły szufladę!');
        console.log('Najczęściej działa TEST 1 lub TEST 2.');
        console.log('');

    } catch (error) {
        console.error('');
        console.error('═══════════════════════════════════════════════════════');
        console.error('BŁĄD PODCZAS TESTÓW');
        console.error('═══════════════════════════════════════════════════════');
        console.error(`Błąd: ${error.message}`);
        console.error('');
    } finally {
        console.log('Zamykanie połączenia...');
        await closePort();
    }
}

// Uruchom testy
runTests().catch(console.error);


