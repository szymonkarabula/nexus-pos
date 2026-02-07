/**
 * TEST OTWIERANIA SZUFŁADY PRZEZ ZŁĄCZE RJ11 NA KOMPUTERZE POS
 * 
 * Złącze RJ11 na komputerze POS może być:
 * 1. Podłączone do kontrolera GPIO (wymaga Windows API)
 * 2. Widoczne jako port COM (jeśli jest konwerter)
 * 3. Wymaga specjalnych sterowników od producenta
 * 
 * Użycie:
 *   node test-rj11-drawer.js
 */

const { SerialPort } = require('serialport');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

console.log('═══════════════════════════════════════════════════════');
console.log('TEST SZUFŁADY PRZEZ ZŁĄCZE RJ11 - KOMPUTER POS');
console.log('═══════════════════════════════════════════════════════');
console.log('');

/**
 * KROK 1: Sprawdź dostępne porty COM
 * (może być konwerter RJ11 -> COM)
 */
async function checkComPorts() {
    console.log('[KROK 1] Sprawdzanie dostępnych portów COM...');
    console.log('');
    
    try {
        const ports = await SerialPort.list();
        
        if (ports.length === 0) {
            console.log('  ⚠ Nie znaleziono portów COM');
            console.log('');
            return [];
        }
        
        console.log(`  ✓ Znaleziono ${ports.length} port(ów) COM:`);
        ports.forEach(port => {
            console.log(`    - ${port.path}${port.manufacturer ? ` (${port.manufacturer})` : ''}`);
        });
        console.log('');
        
        return ports;
    } catch (error) {
        console.error(`  ✗ Błąd: ${error.message}`);
        console.log('');
        return [];
    }
}

/**
 * KROK 2: Sprawdź urządzenia w Menedżerze urządzeń
 */
async function checkDeviceManager() {
    console.log('[KROK 2] Sprawdzanie urządzeń w systemie...');
    console.log('');
    
    try {
        // PowerShell: Get-PnpDevice | Where-Object {$_.Class -eq "Ports" -or $_.Class -eq "System"}
        const { stdout } = await execAsync(
            'powershell -Command "Get-PnpDevice | Where-Object {$_.Class -eq \'Ports\' -or $_.FriendlyName -like \'*COM*\' -or $_.FriendlyName -like \'*Serial*\'} | Select-Object FriendlyName, Status, Class | Format-Table -AutoSize"'
        );
        
        if (stdout && stdout.trim()) {
            console.log('  Urządzenia portów COM/Serial:');
            console.log(stdout);
        } else {
            console.log('  ⚠ Nie znaleziono urządzeń portów');
        }
        console.log('');
    } catch (error) {
        console.log('  ⚠ Nie można sprawdzić Menedżera urządzeń');
        console.log('');
    }
}

/**
 * KROK 3: Sprawdź, czy jest dostępne API GPIO
 * (dla płyt POS z kontrolerem GPIO)
 */
async function checkGpioSupport() {
    console.log('[KROK 3] Sprawdzanie wsparcia GPIO...');
    console.log('');
    
    try {
        // Sprawdź, czy są dostępne biblioteki do GPIO
        console.log('  Sprawdzanie dostępnych bibliotek...');
        
        // Możliwe biblioteki:
        // - onoff (dla Linux/Raspberry Pi - nie działa na Windows)
        // - windows-gpio (specjalna biblioteka dla Windows)
        // - node-gpio (ogólna, ale może nie działać na Windows)
        
        console.log('  ⚠ Windows nie ma natywnego wsparcia GPIO przez Node.js');
        console.log('  → Wymaga specjalnych sterowników od producenta płyty POS');
        console.log('  → Lub konwertera RJ11 -> COM/USB');
        console.log('');
    } catch (error) {
        console.log('  ⚠ Nie można sprawdzić wsparcia GPIO');
        console.log('');
    }
}

/**
 * KROK 4: Test otwierania przez port COM (jeśli jest konwerter)
 */
async function testComPortDrawer(portName) {
    console.log(`[KROK 4] Test otwierania szuflady przez port ${portName}...`);
    console.log('');
    
    let port = null;
    
    try {
        port = new SerialPort({
            path: portName,
            baudRate: 9600,
            dataBits: 8,
            stopBits: 1,
            parity: 'none',
            autoOpen: false
        });

        await new Promise((resolve, reject) => {
            port.open((err) => {
                if (err) {
                    reject(err);
                } else {
                    resolve();
                }
            });
        });

        console.log(`  ✓ Połączono z portem ${portName}`);
        console.log('  Wysyłanie komendy ESC/POS...');
        
        // Standardowa komenda otwarcia szuflady
        const command = Buffer.from([0x1B, 0x70, 0x00]);
        
        await new Promise((resolve, reject) => {
            port.write(command, (err) => {
                if (err) {
                    reject(err);
                } else {
                    port.drain((drainErr) => {
                        if (drainErr) {
                            reject(drainErr);
                        } else {
                            resolve();
                        }
                    });
                }
            });
        });

        console.log('  ✓ Komenda wysłana');
        console.log('  → SPRAWDŹ CZY SZUFŁADA SIĘ OTWORZYŁA');
        console.log('');

        await new Promise(r => setTimeout(r, 2000));

        await new Promise((resolve) => {
            port.close(() => resolve());
        });

        return true;
    } catch (error) {
        console.error(`  ✗ Błąd: ${error.message}`);
        console.log('');
        
        if (port && port.isOpen) {
            await new Promise((resolve) => {
                port.close(() => resolve());
            });
        }
        
        return false;
    }
}

/**
 * KROK 5: Informacje o możliwych rozwiązaniach
 */
function showSolutions() {
    console.log('═══════════════════════════════════════════════════════');
    console.log('MOŻLIWE ROZWIĄZANIA DLA ZŁĄCZA RJ11');
    console.log('═══════════════════════════════════════════════════════');
    console.log('');
    console.log('1. SPRAWDŹ, CZY JEST KONWERTER RJ11 -> COM');
    console.log('   → Jeśli tak, użyj test-drawer-direct-com.bat');
    console.log('   → Port COM powinien być widoczny w Menedżerze urządzeń');
    console.log('');
    console.log('2. SPRAWDŹ DOKUMENTACJĘ PŁYTY POS');
    console.log('   → Producent może dostarczyć:');
    console.log('     • Sterowniki do kontrolera GPIO');
    console.log('     • Bibliotekę DLL do sterowania szufladą');
    console.log('     • SDK/API do integracji');
    console.log('');
    console.log('3. SPRAWDŹ, CZY SZUFŁADA MA KONWERTER');
    console.log('   → Niektóre szuflady mają wbudowany konwerter RJ11 -> USB');
    console.log('   → Może być widoczna jako urządzenie USB');
    console.log('');
    console.log('4. UŻYJ ADAPTERA RJ11 -> USB/COM');
    console.log('   → Adapter BT-100U (RJ11 -> USB)');
    console.log('   → Adapter RJ11 -> RS-232 (COM)');
    console.log('');
    console.log('5. SPRAWDŹ W Menedżerze urządzeń:');
    console.log('   → Win+X → Menedżer urządzeń');
    console.log('   → Szukaj: "Porty (COM i LPT)", "Urządzenia HID", "Inne urządzenia"');
    console.log('   → Sprawdź, czy jest coś związanego z szufladą');
    console.log('');
}

/**
 * Główna funkcja
 */
async function main() {
    // Krok 1: Sprawdź porty COM
    const ports = await checkComPorts();
    
    // Krok 2: Sprawdź Menedżer urządzeń
    await checkDeviceManager();
    
    // Krok 3: Sprawdź GPIO
    await checkGpioSupport();
    
    // Krok 4: Testuj porty COM (jeśli są dostępne)
    if (ports.length > 0) {
        console.log('═══════════════════════════════════════════════════════');
        console.log('TESTY OTWIERANIA SZUFŁADY PRZEZ PORTY COM');
        console.log('═══════════════════════════════════════════════════════');
        console.log('');
        console.log('Jeśli szuflada jest podłączona przez konwerter RJ11->COM,');
        console.log('jeden z portów poniżej może być właściwy:');
        console.log('');
        
        for (const port of ports) {
            const portName = port.path;
            console.log(`Testowanie portu ${portName}...`);
            const success = await testComPortDrawer(portName);
            
            if (success) {
                console.log(`  → Port ${portName} może być właściwy!`);
                console.log('  → Sprawdź, czy szuflada się otworzyła');
            }
            
            await new Promise(r => setTimeout(r, 2000));
        }
        
        console.log('');
    } else {
        console.log('═══════════════════════════════════════════════════════');
        console.log('BRAK PORTÓW COM');
        console.log('═══════════════════════════════════════════════════════');
        console.log('');
        console.log('Złącze RJ11 prawdopodobnie nie jest konwerterem na port COM.');
        console.log('Sprawdź rozwiązania poniżej.');
        console.log('');
    }
    
    // Krok 5: Pokaż rozwiązania
    showSolutions();
    
    console.log('═══════════════════════════════════════════════════════');
    console.log('TEST ZAKOŃCZONY');
    console.log('═══════════════════════════════════════════════════════');
}

main().catch(console.error);


