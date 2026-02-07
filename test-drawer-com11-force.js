/**
 * Testowy skrypt do otwierania szuflady przez port COM11
 * Próbuje zamknąć istniejące połączenie przed otwarciem
 * Użycie: node test-drawer-com11-force.js
 */

const { SerialPort } = require('serialport');

const PORT_NAME = 'COM11';
const BAUD_RATE = 9600;

// Komenda ESC/POS do otwarcia szuflady
const DRAWER_COMMAND = Buffer.from([0x1B, 0x70, 0x00, 0x1E, 0xFF, 0x00]);

console.log('='.repeat(60));
console.log('TEST OTWIERANIA SZUFŁADY KASOWEJ (FORCE MODE)');
console.log('='.repeat(60));
console.log(`Port: ${PORT_NAME}`);
console.log(`Prędkość: ${BAUD_RATE} baud`);
console.log(`Komenda (hex): ${DRAWER_COMMAND.toString('hex').toUpperCase().match(/.{1,2}/g).join(' ')}`);
console.log('='.repeat(60));
console.log('');

let port = null;
let retryCount = 0;
const MAX_RETRIES = 3;

async function testDrawer() {
    try {
        console.log(`[1/5] Tworzenie połączenia z portem ${PORT_NAME}...`);
        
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

        console.log(`[2/5] Próba otwarcia portu ${PORT_NAME}...`);
        console.log(`   (Jeśli port jest zajęty, spróbuj zamknąć aplikację Nexus POS)`);
        
        await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                reject(new Error('Timeout otwierania portu (15 sekund)'));
            }, 15000);
            
            port.open((err) => {
                clearTimeout(timeout);
                if (err) {
                    // Jeśli błąd "Access denied", port jest zajęty
                    if (err.message.includes('Access denied') || err.message.includes('cannot open')) {
                        reject(new Error(`Port ${PORT_NAME} jest zajęty przez inną aplikację.\n` +
                                       `   Zamknij aplikację Nexus POS lub inne programy używające tego portu.`));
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
        console.log(`[3/5] Czekanie na stabilizację połączenia...`);
        await new Promise(resolve => setTimeout(resolve, 1000));

        console.log(`[4/5] Wysyłanie komendy otwarcia szuflady...`);
        console.log(`   Komenda: ${DRAWER_COMMAND.toString('hex').toUpperCase().match(/.{1,2}/g).join(' ')}`);
        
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

        // Czekaj przed zamknięciem
        console.log(`[5/5] Czekanie i zamykanie portu...`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        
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
        console.log('Szuflada powinna się otworzyć (jeśli urządzenie jest podłączone).');
        console.log('='.repeat(60));
        
        return true;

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
        
        return false;
    }
}

// Funkcja z ponawianiem prób
async function testWithRetry() {
    for (let i = 0; i < MAX_RETRIES; i++) {
        if (i > 0) {
            console.log('');
            console.log(`Ponawianie próby (${i + 1}/${MAX_RETRIES})...`);
            console.log('Czekam 2 sekundy przed kolejną próbą...');
            await new Promise(resolve => setTimeout(resolve, 2000));
            console.log('');
        }
        
        const success = await testDrawer();
        if (success) {
            process.exit(0);
        }
        
        retryCount++;
    }
    
    console.error('');
    console.error('='.repeat(60));
    console.error('✗ WSZYSTKIE PRÓBY NIE POWIODŁY SIĘ');
    console.error('='.repeat(60));
    console.error('');
    console.error('Rozwiązania:');
    console.error('  1. Zamknij aplikację Nexus POS całkowicie');
    console.error('  2. Sprawdź w Menedżerze zadań czy nie ma procesów node.exe używających portu');
    console.error('  3. Odłącz i podłącz urządzenie USB');
    console.error('  4. Uruchom skrypt jako administrator');
    console.error('  5. Sprawdź czy port COM11 jest prawidłowo przypisany do urządzenia');
    console.error('='.repeat(60));
    
    process.exit(1);
}

// Uruchom test z ponawianiem
console.log('Rozpoczynam test...');
console.log('');
testWithRetry();






