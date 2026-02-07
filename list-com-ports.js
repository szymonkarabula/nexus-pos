/**
 * SKRYPT DO WYŚWIETLANIA DOSTĘPNYCH PORTÓW COM
 * 
 * Ten skrypt wyświetla wszystkie dostępne porty COM w systemie,
 * co pomaga zidentyfikować port, do którego podłączona jest szuflada.
 * 
 * Użycie:
 *   node list-com-ports.js
 */

const { SerialPort } = require('serialport');

console.log('═══════════════════════════════════════════════════════');
console.log('SKANOWANIE DOSTĘPNYCH PORTÓW COM');
console.log('═══════════════════════════════════════════════════════');
console.log('');

async function listPorts() {
    try {
        console.log('Skanowanie portów...');
        console.log('');
        
        const ports = await SerialPort.list();
        
        if (ports.length === 0) {
            console.log('⚠ Nie znaleziono żadnych portów COM.');
            console.log('');
            console.log('Możliwe przyczyny:');
            console.log('  • Brak urządzeń podłączonych przez port COM');
            console.log('  • Brak sterowników dla urządzeń');
            console.log('  • Urządzenia nie są podłączone');
            console.log('');
            return;
        }
        
        console.log(`✓ Znaleziono ${ports.length} port(ów) COM:\n`);
        
        ports.forEach((port, index) => {
            console.log(`[${index + 1}] ${port.path}`);
            
            if (port.manufacturer) {
                console.log(`    Producent: ${port.manufacturer}`);
            }
            
            if (port.vendorId && port.productId) {
                console.log(`    VID/PID: ${port.vendorId}:${port.productId}`);
            }
            
            if (port.pnpId) {
                console.log(`    PnP ID: ${port.pnpId}`);
            }
            
            if (port.serialNumber) {
                console.log(`    Numer seryjny: ${port.serialNumber}`);
            }
            
            if (port.locationId) {
                console.log(`    Lokalizacja: ${port.locationId}`);
            }
            
            console.log('');
        });
        
        console.log('═══════════════════════════════════════════════════════');
        console.log('WSKAZÓWKI:');
        console.log('═══════════════════════════════════════════════════════');
        console.log('');
        console.log('1. Sprawdź Menedżer urządzeń (Win+X → Menedżer urządzeń)');
        console.log('   → Rozwiń "Porty (COM i LPT)"');
        console.log('   → Porównaj z listą powyżej');
        console.log('');
        console.log('2. Jeśli szuflada jest podłączona, powinna być widoczna');
        console.log('   jako jeden z portów COM powyżej.');
        console.log('');
        console.log('3. Aby przetestować szufladę, użyj:');
        console.log(`   node test-drawer-direct-com.js [NAZWA_PORTU]`);
        console.log('');
        console.log('   Przykład:');
        console.log('   node test-drawer-direct-com.js COM3');
        console.log('');
        
    } catch (error) {
        console.error('');
        console.error('═══════════════════════════════════════════════════════');
        console.error('BŁĄD SKANOWANIA PORTÓW');
        console.error('═══════════════════════════════════════════════════════');
        console.error(`Błąd: ${error.message}`);
        console.error('');
        console.error('Możliwe przyczyny:');
        console.error('  • Brak biblioteki serialport');
        console.error('  • Brak uprawnień');
        console.error('  • Problem z systemem');
        console.error('');
    }
}

listPorts();


