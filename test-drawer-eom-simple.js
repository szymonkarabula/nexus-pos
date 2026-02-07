/**
 * Testowy skrypt do otwierania szuflady przez port COM11
 * Specjalnie dla urządzeń EOM-BT-100U (EOM-POS)
 * 
 * Zgodnie z instrukcją, urządzenie otwiera szufladę po otrzymaniu jakichkolwiek danych.
 * W instrukcji pokazują wysłanie "hello", ale używamy standardowej komendy ESC/POS.
 * 
 * Użycie: node test-drawer-eom-simple.js [PORT]
 * Przykład: node test-drawer-eom-simple.js COM11
 */

const { SerialPort } = require('serialport');

const PORT_NAME = process.argv[2] || 'COM11';
const BAUD_RATE = 9600;

// Opcja 1: Standardowa komenda ESC/POS (zalecana)
const DRAWER_COMMAND_ESCPOS = Buffer.from([0x1B, 0x70, 0x00, 0x1E, 0xFF, 0x00]);

// Opcja 2: Prosty tekst (jak w instrukcji EOM-POS)
const DRAWER_COMMAND_TEXT = Buffer.from('hello');

// Używamy komendy ESC/POS (bardziej uniwersalna)
const DRAWER_COMMAND = DRAWER_COMMAND_ESCPOS;

console.log('='.repeat(60));
console.log('TEST OTWIERANIA SZUFŁADY - EOM-BT-100U (EOM-POS)');
console.log('='.repeat(60));
console.log(`Port: ${PORT_NAME}`);
console.log(`Prędkość: ${BAUD_RATE} baud`);
console.log(`Komenda ESC/POS (hex): ${DRAWER_COMMAND_ESCPOS.toString('hex').toUpperCase().match(/.{1,2}/g).join(' ')}`);
console.log(`Komenda tekstowa (alternatywa): "${DRAWER_COMMAND_TEXT.toString()}"`);
console.log(`Używana komenda: ESC/POS`);
console.log('='.repeat(60));
console.log('');
console.log('UWAGA:');
console.log('  - Zamknij aplikację Nexus POS przed uruchomieniem tego skryptu');
console.log('  - Port COM11 musi być wolny');
console.log('  - Urządzenie EOM-BT-100U otwiera szufladę po otrzymaniu jakichkolwiek danych');
console.log('');

let port = null;

async function testDrawer() {
    try {
        console.log(`[1/4] Tworzenie połączenia z portem ${PORT_NAME}...`);
        
        port = new SerialPort({
            path: PORT_NAME,
            baudRate: BAUD_RATE,
            dataBits: 8,
            stopBits: 1,
            parity: 'none',
            autoOpen: false
        });

        port.on('error', (err) => {
            console.error(`[BŁĄD] Błąd portu: ${err.message}`);
        });

        console.log(`[2/4] Otwieranie portu ${PORT_NAME}...`);
        
        await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                reject(new Error('Timeout otwierania portu (10 sekund)'));
            }, 10000);
            
            port.open((err) => {
                clearTimeout(timeout);
                if (err) {
                    if (err.message.includes('Access denied') || err.message.includes('cannot open')) {
                        reject(new Error(`Port ${PORT_NAME} jest zajęty.\n` +
                                       `   Zamknij aplikację Nexus POS i spróbuj ponownie.`));
                    } else {
                        reject(new Error(`Nie można otworzyć portu: ${err.message}`));
                    }
                } else {
                    console.log(`  ✓ Port ${PORT_NAME} otwarty pomyślnie!`);
                    resolve();
                }
            });
        });

        // Czekaj na stabilizację
        console.log(`[3/4] Czekanie na stabilizację (500ms)...`);
        await new Promise(resolve => setTimeout(resolve, 500));

        console.log(`[4/4] Wysyłanie komendy otwarcia szuflady...`);
        console.log(`   Komenda (hex): ${DRAWER_COMMAND.toString('hex').toUpperCase().match(/.{1,2}/g).join(' ')}`);
        
        await new Promise((resolve, reject) => {
            port.write(DRAWER_COMMAND, (err) => {
                if (err) {
                    reject(new Error(`Błąd wysyłania komendy: ${err.message}`));
                } else {
                    console.log(`  ✓ Komenda wysłana!`);
                    port.drain((err) => {
                        if (err) {
                            reject(new Error(`Błąd drain: ${err.message}`));
                        } else {
                            console.log(`  ✓ Dane wysłane do urządzenia`);
                            resolve();
                        }
                    });
                }
            });
        });

        // Czekaj przed zamknięciem (daj czas na otwarcie szuflady)
        await new Promise(resolve => setTimeout(resolve, 500));

        console.log(`Zamykanie portu...`);
        
        await new Promise((resolve, reject) => {
            port.close((err) => {
                if (err) {
                    reject(new Error(`Błąd zamykania portu: ${err.message}`));
                } else {
                    console.log(`  ✓ Port zamknięty`);
                    resolve();
                }
            });
        });

        console.log('');
        console.log('='.repeat(60));
        console.log('✓ TEST ZAKOŃCZONY POMYŚLNIE!');
        console.log('Szuflada powinna się otworzyć.');
        console.log('');
        console.log('Jeśli szuflada się nie otworzyła:');
        console.log('  1. Sprawdź czy urządzenie EOM-BT-100U jest podłączone');
        console.log('  2. Sprawdź czy port COM11 jest prawidłowy w Menedżerze urządzeń');
        console.log('  3. Spróbuj użyć prostego tekstu zamiast ESC/POS (zmień DRAWER_COMMAND)');
        console.log('='.repeat(60));
        
        process.exit(0);

    } catch (error) {
        console.error('');
        console.error('='.repeat(60));
        console.error('✗ BŁĄD PODCZAS TESTU');
        console.error('='.repeat(60));
        console.error(`Błąd: ${error.message}`);
        console.error('');
        
        if (port && port.isOpen) {
            console.log('Zamykanie portu...');
            try {
                await new Promise((resolve) => {
                    port.close(resolve);
                });
            } catch (closeErr) {
                console.error(`Błąd zamykania portu: ${closeErr.message}`);
            }
        }
        
        console.error('');
        console.error('Możliwe przyczyny:');
        console.error('  - Port jest zajęty przez aplikację Nexus POS');
        console.error('  - Port nie istnieje lub urządzenie nie jest podłączone');
        console.error('  - Nieprawidłowe ustawienia portu');
        console.error('  - Brak uprawnień do dostępu do portu');
        console.error('');
        console.error('Rozwiązania:');
        console.error('  1. Zamknij aplikację Nexus POS całkowicie');
        console.error('  2. Sprawdź w Menedżerze urządzeń czy port COM11 istnieje');
        console.error('  3. Uruchom skrypt jako administrator');
        console.error('='.repeat(60));
        
        process.exit(1);
    }
}

// Uruchom test
console.log('Rozpoczynam test...');
console.log('');
testDrawer();






