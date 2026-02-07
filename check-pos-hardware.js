/**
 * SKRYPT DO IDENTYFIKACJI SPRZĘTU POS
 * 
 * Ten skrypt pomaga zidentyfikować:
 * - Model płyty głównej
 * - Dostępne porty i urządzenia
 * - Informacje o systemie
 * 
 * Użycie:
 *   node check-pos-hardware.js
 */

const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

console.log('═══════════════════════════════════════════════════════');
console.log('IDENTYFIKACJA SPRZĘTU POS');
console.log('═══════════════════════════════════════════════════════');
console.log('');

/**
 * Pobierz informacje o płycie głównej
 */
async function getMotherboardInfo() {
    console.log('[1] Informacje o płycie głównej:');
    console.log('');
    
    try {
        // PowerShell: Get-WmiObject Win32_BaseBoard
        const { stdout } = await execAsync(
            'powershell -Command "Get-WmiObject Win32_BaseBoard | Select-Object Manufacturer, Product, SerialNumber | Format-List"'
        );
        
        if (stdout && stdout.trim()) {
            console.log(stdout);
        } else {
            console.log('  ⚠ Nie można pobrać informacji o płycie głównej');
        }
    } catch (error) {
        console.log('  ⚠ Nie można pobrać informacji o płycie głównej');
    }
    
    console.log('');
}

/**
 * Pobierz informacje o systemie
 */
async function getSystemInfo() {
    console.log('[2] Informacje o systemie:');
    console.log('');
    
    try {
        // PowerShell: Get-ComputerInfo
        const { stdout } = await execAsync(
            'powershell -Command "Get-ComputerInfo | Select-Object WindowsProductName, WindowsVersion, TotalPhysicalMemory | Format-List"'
        );
        
        if (stdout && stdout.trim()) {
            console.log(stdout);
        } else {
            console.log('  ⚠ Nie można pobrać informacji o systemie');
        }
    } catch (error) {
        console.log('  ⚠ Nie można pobrać informacji o systemie');
    }
    
    console.log('');
}

/**
 * Pobierz wszystkie porty COM i LPT
 */
async function getPorts() {
    console.log('[3] Porty COM i LPT:');
    console.log('');
    
    try {
        // PowerShell: Get-WmiObject Win32_SerialPort
        const { stdout } = await execAsync(
            'powershell -Command "Get-WmiObject Win32_SerialPort | Select-Object DeviceID, Description, Name | Format-Table -AutoSize"'
        );
        
        if (stdout && stdout.trim()) {
            console.log(stdout);
        } else {
            console.log('  ⚠ Nie znaleziono portów COM/LPT');
        }
    } catch (error) {
        console.log('  ⚠ Nie można pobrać informacji o portach');
    }
    
    console.log('');
}

/**
 * Pobierz urządzenia PnP
 */
async function getPnPDevices() {
    console.log('[4] Urządzenia PnP (może zawierać kontrolery GPIO):');
    console.log('');
    
    try {
        // PowerShell: Get-PnpDevice
        const { stdout } = await execAsync(
            'powershell -Command "Get-PnpDevice | Where-Object {$_.Class -eq \'System\' -or $_.FriendlyName -like \'*GPIO*\' -or $_.FriendlyName -like \'*Serial*\' -or $_.FriendlyName -like \'*Port*\'} | Select-Object FriendlyName, Status, Class | Format-Table -AutoSize"'
        );
        
        if (stdout && stdout.trim()) {
            console.log(stdout);
        } else {
            console.log('  ⚠ Nie znaleziono odpowiednich urządzeń');
        }
    } catch (error) {
        console.log('  ⚠ Nie można pobrać informacji o urządzeniach PnP');
    }
    
    console.log('');
}

/**
 * Pobierz urządzenia USB
 */
async function getUsbDevices() {
    console.log('[5] Urządzenia USB (może zawierać konwertery):');
    console.log('');
    
    try {
        // PowerShell: Get-PnpDevice
        const { stdout } = await execAsync(
            'powershell -Command "Get-PnpDevice | Where-Object {$_.Class -eq \'USB\' -or $_.FriendlyName -like \'*USB*\'} | Select-Object FriendlyName, Status | Format-Table -AutoSize"'
        );
        
        if (stdout && stdout.trim()) {
            console.log(stdout);
        } else {
            console.log('  ⚠ Nie znaleziono urządzeń USB');
        }
    } catch (error) {
        console.log('  ⚠ Nie można pobrać informacji o urządzeniach USB');
    }
    
    console.log('');
}

/**
 * Pobierz nieznane urządzenia (może wymagać sterowników)
 */
async function getUnknownDevices() {
    console.log('[6] Nieznane urządzenia (może wymagać sterowników):');
    console.log('');
    
    try {
        // PowerShell: Get-PnpDevice
        const { stdout } = await execAsync(
            'powershell -Command "Get-PnpDevice | Where-Object {$_.Status -eq \'Error\' -or $_.Class -eq \'Unknown\'} | Select-Object FriendlyName, Status, Class | Format-Table -AutoSize"'
        );
        
        if (stdout && stdout.trim()) {
            console.log(stdout);
            console.log('  ⚠ Te urządzenia mogą wymagać sterowników!');
        } else {
            console.log('  ✓ Nie znaleziono nieznanych urządzeń');
        }
    } catch (error) {
        console.log('  ⚠ Nie można pobrać informacji o nieznanych urządzeniach');
    }
    
    console.log('');
}

/**
 * Instrukcje
 */
function showInstructions() {
    console.log('═══════════════════════════════════════════════════════');
    console.log('CO DALEJ?');
    console.log('═══════════════════════════════════════════════════════');
    console.log('');
    console.log('1. ZAPISZ INFORMACJE O PŁYCIE GŁÓWNEJ');
    console.log('   → Znajdź model płyty (Manufacturer, Product)');
    console.log('   → Wyszukaj dokumentację w internecie');
    console.log('   → Sprawdź, czy producent dostarcza sterowniki do złącza RJ11');
    console.log('');
    console.log('2. SPRAWDŹ URZĄDZENIA W MENEDŻERZE URZĄDZEŃ');
    console.log('   → Win+X → Menedżer urządzeń');
    console.log('   → Sprawdź sekcje: Porty (COM i LPT), System, Inne urządzenia');
    console.log('   → Jeśli widzisz "Unknown Device" lub urządzenie z żółtym trójkątem,');
    console.log('     może to być kontroler GPIO wymagający sterowników');
    console.log('');
    console.log('3. SPRAWDŹ DOKUMENTACJĘ SZUFŁADY');
    console.log('   → Znajdź model szuflady');
    console.log('   → Sprawdź, jakie komendy obsługuje');
    console.log('   → Sprawdź, czy wymaga specjalnych sterowników');
    console.log('');
    console.log('4. SKONTAKTUJ SIĘ Z PRODUCENTEM');
    console.log('   → Zapytaj o sterowniki do złącza RJ11');
    console.log('   → Zapytaj o bibliotekę DLL lub SDK do sterowania szufladą');
    console.log('   → Zapytaj o przykładowy kod');
    console.log('');
    console.log('5. PRZETESTUJ ZŁĄCZE');
    console.log('   → Uruchom: node test-rj11-drawer.js');
    console.log('   → Sprawdź, czy jest widoczne jako port COM');
    console.log('   → Jeśli tak, użyj: node test-drawer-direct-com.js COM3');
    console.log('');
}

/**
 * Główna funkcja
 */
async function main() {
    await getMotherboardInfo();
    await getSystemInfo();
    await getPorts();
    await getPnPDevices();
    await getUsbDevices();
    await getUnknownDevices();
    
    showInstructions();
    
    console.log('═══════════════════════════════════════════════════════');
    console.log('IDENTYFIKACJA ZAKOŃCZONA');
    console.log('═══════════════════════════════════════════════════════');
    console.log('');
    console.log('Zapisz informacje o płycie głównej i urządzeniach,');
    console.log('aby móc skontaktować się z producentem lub znaleźć');
    console.log('dokumentację w internecie.');
    console.log('');
}

main().catch(console.error);


