/**
 * Testowy skrypt do otwierania szuflady kasowej przez port COM11
 * Użycie: node test-drawer-com11.js
 */

const { SerialPort } = require('serialport');

const PORT_NAME = 'COM11';
const BAUD_RATE = 9600;

// Komenda ESC/POS do otwarcia szuflady
// Format: ESC p 0 RS 255 0
// Hex: 1B 70 00 1E FF 00
const DRAWER_COMMAND = Buffer.from([0x1B, 0x70, 0x00, 0x1E, 0xFF, 0x00]);

console.log('='.repeat(60));
console.log('TEST OTWIERANIA SZUFŁADY KASOWEJ');
console.log('='.repeat(60));
console.log(`Port: ${PORT_NAME}`);
console.log(`Prędkość: ${BAUD_RATE} baud`);
console.log(`Komenda (hex): ${DRAWER_COMMAND.toString('hex').toUpperCase().match(/.{1,2}/g).join(' ')}`);
console.log('='.repeat(60));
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

        // Obsługa błędów
        port.on('error', (err) => {
            console.error(`[BŁĄD] Błąd portu: ${err.message}`);
            process.exit(1);
        });

        console.log(`[2/4] Otwieranie portu ${PORT_NAME}...`);
        
        await new Promise((resolve, reject) => {
            port.open((err) => {
                if (err) {
                    reject(new Error(`Nie można otworzyć portu: ${err.message}`));
                } else {
                    console.log(`✓ Port ${PORT_NAME} otwarty pomyślnie!`);
                    resolve();
                }
            });
        });

        // Czekaj chwilę na stabilizację
        await new Promise(resolve => setTimeout(resolve, 500));

        console.log(`[3/4] Wysyłanie komendy otwarcia szuflady...`);
        console.log(`   Komenda: ${DRAWER_COMMAND.toString('hex').toUpperCase().match(/.{1,2}/g).join(' ')}`);
        
        await new Promise((resolve, reject) => {
            port.write(DRAWER_COMMAND, (err) => {
                if (err) {
                    reject(new Error(`Błąd wysyłania komendy: ${err.message}`));
                } else {
                    console.log(`✓ Komenda wysłana!`);
                    // Czekaj aż dane zostaną wysłane
                    port.drain((err) => {
                        if (err) {
                            reject(new Error(`Błąd drain: ${err.message}`));
                        } else {
                            console.log(`✓ Dane wysłane do urządzenia`);
                            resolve();
                        }
                    });
                }
            });
        });

        // Czekaj chwilę przed zamknięciem
        await new Promise(resolve => setTimeout(resolve, 500));

        console.log(`[4/4] Zamykanie portu...`);
        
        await new Promise((resolve, reject) => {
            port.close((err) => {
                if (err) {
                    reject(new Error(`Błąd zamykania portu: ${err.message}`));
                } else {
                    console.log(`✓ Port zamknięty`);
                    resolve();
                }
            });
        });

        console.log('');
        console.log('='.repeat(60));
        console.log('✓ TEST ZAKOŃCZONY POMYŚLNIE!');
        console.log('Szuflada powinna się otworzyć (jeśli urządzenie jest podłączone).');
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
        console.error('  - Port COM11 nie istnieje lub jest zajęty');
        console.error('  - Urządzenie nie jest podłączone');
        console.error('  - Nieprawidłowe ustawienia portu (baud rate, parity, etc.)');
        console.error('  - Brak uprawnień do dostępu do portu');
        console.error('='.repeat(60));
        
        process.exit(1);
    }
}

// Uruchom test
console.log('Rozpoczynam test...');
console.log('');
testDrawer();






