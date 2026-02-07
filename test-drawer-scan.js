/**
 * Skrypt do skanowania portów COM i testowania otwierania szuflady
 * Użycie: node test-drawer-scan.js [PORT_NAME]
 * Przykład: node test-drawer-scan.js COM11
 */

const { SerialPort } = require('serialport');

// Pobierz nazwę portu z argumentów lub użyj COM11 jako domyślnego
const PORT_NAME = process.argv[2] || 'COM11';
const BAUD_RATE = 9600;

// Komenda ESC/POS do otwarcia szuflady
const DRAWER_COMMAND = Buffer.from([0x1B, 0x70, 0x00, 0x1E, 0xFF, 0x00]);

console.log('='.repeat(60));
console.log('SKANOWANIE PORTÓW COM I TEST OTWIERANIA SZUFŁADY');
console.log('='.repeat(60));
console.log('');

// Funkcja do skanowania dostępnych portów
async function scanPorts() {
    try {
        console.log('Skanowanie dostępnych portów COM...');
        const ports = await SerialPort.list();
        
        if (ports.length === 0) {
            console.log('  ✗ Nie znaleziono żadnych portów COM');
            return [];
        }
        
        console.log(`  ✓ Znaleziono ${ports.length} port(ów):`);
        ports.forEach((port, index) => {
            console.log(`    ${index + 1}. ${port.path} - ${port.manufacturer || 'Nieznany producent'}`);
            if (port.pnpId) {
                console.log(`       PnP ID: ${port.pnpId}`);
            }
        });
        console.log('');
        
        return ports;
    } catch (error) {
        console.error(`  ✗ Błąd skanowania portów: ${error.message}`);
        return [];
    }
}

// Funkcja do testowania otwierania szuflady
async function testDrawer(portName) {
    let port = null;
    
    try {
        console.log(`[1/4] Tworzenie połączenia z portem ${portName}...`);
        
        port = new SerialPort({
            path: portName,
            baudRate: BAUD_RATE,
            dataBits: 8,
            stopBits: 1,
            parity: 'none',
            autoOpen: false
        });

        port.on('error', (err) => {
            console.error(`[BŁĄD] Błąd portu: ${err.message}`);
        });

        console.log(`[2/4] Otwieranie portu ${portName}...`);
        
        await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                reject(new Error('Timeout otwierania portu (10 sekund)'));
            }, 10000);
            
            port.open((err) => {
                clearTimeout(timeout);
                if (err) {
                    reject(new Error(`Nie można otworzyć portu: ${err.message}`));
                } else {
                    console.log(`  ✓ Port ${portName} otwarty pomyślnie!`);
                    resolve();
                }
            });
        });

        // Czekaj na stabilizację
        await new Promise(resolve => setTimeout(resolve, 500));

        console.log(`[3/4] Wysyłanie komendy otwarcia szuflady...`);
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

        // Czekaj przed zamknięciem
        await new Promise(resolve => setTimeout(resolve, 500));

        console.log(`[4/4] Zamykanie portu...`);
        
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
        
        console.error('');
        console.error('Możliwe przyczyny:');
        console.error('  - Port jest zajęty przez inną aplikację');
        console.error('  - Urządzenie nie jest podłączone');
        console.error('  - Nieprawidłowe ustawienia portu');
        console.error('  - Brak uprawnień do dostępu do portu');
        console.error('  - Port wymaga uprawnień administratora');
        console.error('');
        console.error('Spróbuj:');
        console.error('  1. Zamknij inne aplikacje używające tego portu');
        console.error('  2. Uruchom skrypt jako administrator');
        console.error('  3. Sprawdź czy urządzenie jest podłączone');
        console.error('='.repeat(60));
        
        return false;
    }
}

// Główna funkcja
async function main() {
    // Najpierw skanuj porty
    const ports = await scanPorts();
    
    // Sprawdź czy podany port istnieje
    const portExists = ports.some(p => p.path === PORT_NAME);
    
    if (!portExists && ports.length > 0) {
        console.log(`⚠ Ostrzeżenie: Port ${PORT_NAME} nie został znaleziony w dostępnych portach.`);
        console.log(`  Próbuję mimo to połączyć się z ${PORT_NAME}...`);
        console.log('');
    } else if (ports.length === 0) {
        console.log(`⚠ Ostrzeżenie: Nie znaleziono żadnych portów COM.`);
        console.log(`  Próbuję mimo to połączyć się z ${PORT_NAME}...`);
        console.log('');
    }
    
    // Testuj otwieranie szuflady
    console.log(`Testowanie portu: ${PORT_NAME}`);
    console.log('');
    const success = await testDrawer(PORT_NAME);
    
    process.exit(success ? 0 : 1);
}

// Uruchom
main().catch(error => {
    console.error('Krytyczny błąd:', error);
    process.exit(1);
});






