/**
 * ULTRA-SZYBKI TEST DRUKOWANIA PARAGONU NIEFISKALNEGO
 * Bezpośredni zapis ESC/POS przez Windows COPY /B
 * 
 * Użycie: node test-print-fast.js "Nazwa Drukarki"
 * Przykład: node test-print-fast.js "XP-80C"
 */

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// ================================================================================
// KONFIGURACJA
// ================================================================================
const RECEIPT_WIDTH = 48;
const CODEPAGE_CP852 = 0x12; // ESC/POS codepage dla CP852 (polskie znaki)

// ================================================================================
// MAPA KONWERSJI UTF-8 -> CP852 (polskie znaki)
// ================================================================================
const UTF8_TO_CP852 = {
    'ą': 0xA5, 'Ą': 0xA4,
    'ć': 0x86, 'Ć': 0x8F,
    'ę': 0xA9, 'Ę': 0xA8,
    'ł': 0x88, 'Ł': 0x9D,
    'ń': 0xE4, 'Ń': 0xE3,
    'ó': 0xA2, 'Ó': 0xE0,
    'ś': 0x98, 'Ś': 0x97,
    'ź': 0xAB, 'Ź': 0x8D,
    'ż': 0xBE, 'Ż': 0xBD
};

function toCp852(text) {
    const result = [];
    for (const char of text) {
        if (UTF8_TO_CP852[char] !== undefined) {
            result.push(UTF8_TO_CP852[char]);
        } else if (char.charCodeAt(0) < 128) {
            result.push(char.charCodeAt(0));
        } else {
            // Zamień nieznane znaki na ?
            result.push(0x3F);
        }
    }
    return Buffer.from(result);
}

// ================================================================================
// KLASA BUDUJĄCA PARAGON ESC/POS
// ================================================================================
class ReceiptBuilder {
    constructor(width = 48) {
        this.width = width;
        this.buffer = [];
        
        // Inicjalizacja drukarki
        this._append([0x1B, 0x40]);           // ESC @ - Reset
        this._append([0x1C, 0x2E]);           // FS .  - Tryb standardowy
        this._append([0x1B, 0x74, CODEPAGE_CP852]); // ESC t - Ustaw codepage CP852
        this._append([0x1B, 0x32]);           // ESC 2 - Standardowe odstępy linii
    }

    _append(bytes) {
        this.buffer.push(...bytes);
    }

    _appendBuffer(buf) {
        for (let i = 0; i < buf.length; i++) {
            this.buffer.push(buf[i]);
        }
    }

    setAlign(align) {
        const codes = { left: 0x00, center: 0x01, right: 0x02 };
        this._append([0x1B, 0x61, codes[align] || 0x00]);
    }

    setBold(enabled) {
        this._append([0x1B, 0x45, enabled ? 0x01 : 0x00]);
    }

    setSize(size) {
        const codes = { normal: 0x00, large: 0x11, tall: 0x01 };
        this._append([0x1D, 0x21, codes[size] || 0x00]);
    }

    resetStyle() {
        this.setSize('normal');
        this.setBold(false);
        this.setAlign('left');
    }

    newline() {
        this._append([0x0A]);
    }

    addText(text, align = 'left', bold = false) {
        this.setAlign(align);
        this.setBold(bold);
        this.setSize('normal');
        this._appendBuffer(toCp852(text));
        this.newline();
        this.resetStyle();
    }

    addLine(left, right, bold = false) {
        this.setAlign('left');
        this.setBold(bold);
        this.setSize('normal');
        
        const leftEncoded = toCp852(left);
        const rightEncoded = toCp852(right);
        const spaceCount = Math.max(0, this.width - leftEncoded.length - rightEncoded.length);
        
        this._appendBuffer(leftEncoded);
        for (let i = 0; i < spaceCount; i++) this._append([0x20]);
        this._appendBuffer(rightEncoded);
        this.newline();
        this.resetStyle();
    }

    addTotalLine(left, right) {
        this.setAlign('left');
        this.setBold(true);
        this.setSize('large');
        
        const effectiveWidth = Math.floor(this.width / 2);
        const spaceCount = Math.max(0, effectiveWidth - left.length - right.length);
        
        const line = left + ' '.repeat(spaceCount) + right;
        this._appendBuffer(toCp852(line));
        this.newline();
        this.resetStyle();
    }

    addProductLine(name, qty, price, vatLetter) {
        this.setAlign('left');
        this.setBold(false);
        this.setSize('normal');
        
        const QTY_PRICE_WIDTH = 12;
        const TOTAL_WIDTH = 10;
        const NAME_MAX_WIDTH = this.width - QTY_PRICE_WIDTH - TOTAL_WIDTH - 2;
        
        // 1. Nazwa
        let nameStr = name.substring(0, NAME_MAX_WIDTH);
        if (name.length > NAME_MAX_WIDTH) {
            nameStr = name.substring(0, NAME_MAX_WIDTH - 1) + '.';
        }
        nameStr = nameStr.padEnd(NAME_MAX_WIDTH, ' ');
        
        // 2. Ilość * Cena
        const qtyStr = qty.toFixed(2).replace('.', ',');
        const priceStr = price.toFixed(2).replace('.', ',');
        let qtyPriceStr = `${qtyStr}*${priceStr}`;
        qtyPriceStr = qtyPriceStr.padEnd(QTY_PRICE_WIDTH, ' ');
        
        // 3. Suma z VAT
        const total = (qty * price).toFixed(2).replace('.', ',');
        const totalStr = total + vatLetter;
        
        // 4. Składanie linii
        const leftBlock = nameStr + ' ' + qtyPriceStr;
        const spacesNeeded = Math.max(0, this.width - leftBlock.length - totalStr.length);
        const finalLine = leftBlock + ' '.repeat(spacesNeeded) + totalStr;
        
        this._appendBuffer(toCp852(finalLine));
        this.newline();
        this.resetStyle();
    }

    addSeparator() {
        this._append([0x1B, 0x33, 0x14]); // Zmniejsz odstęp linii
        this._appendBuffer(toCp852('-'.repeat(this.width)));
        this.newline();
        this._append([0x1B, 0x32]); // Przywróć normalny odstęp
    }

    feed(lines = 1) {
        for (let i = 0; i < lines; i++) this.newline();
    }

    cut() {
        this.feed(6);
        this._append([0x1D, 0x56, 0x00]); // GS V 0 - Full cut
    }

    openDrawer() {
        // ESC p 0 25 250 - Otwórz szufladę
        this._append([0x1B, 0x70, 0x00, 0x19, 0xFA]);
    }

    getBuffer() {
        return Buffer.from(this.buffer);
    }
}

// ================================================================================
// FUNKCJA BUDUJĄCA PRZYKŁADOWY PARAGON
// ================================================================================
function buildTestReceipt(includeDrawer = true) {
    const builder = new ReceiptBuilder(RECEIPT_WIDTH);
    
    const now = new Date();
    const dateStr = now.toLocaleDateString('pl-PL').replace(/\./g, '-');
    const timeStr = now.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    
    // === NAGŁÓWEK ===
    builder.addText('TESTOWA FIRMA SP. Z O.O.', 'center', true);
    builder.addText('ul. Testowa 123', 'center');
    builder.addText('00-001 Warszawa', 'center');
    builder.addLine('NIP: 123-456-78-90', 'W001');
    builder.addSeparator();
    
    // === TYTUŁ ===
    builder.addText('PARAGON NIEFISKALNY', 'center', true);
    builder.addSeparator();
    
    // === PRODUKTY ===
    builder.addProductLine('CHLEB PSZENNY', 2, 4.50, 'B');
    builder.addProductLine('MLEKO 3.2%', 1, 3.99, 'B');
    builder.addProductLine('MASŁO EKSTRA 200G', 1, 8.49, 'B');
    builder.addProductLine('JABŁKA KRAJOWE', 1.5, 5.99, 'B');
    builder.addProductLine('KAWA MIELONA 500G', 1, 24.99, 'A');
    builder.addProductLine('WODA MINERALNA 1.5L', 3, 2.49, 'A');
    builder.addSeparator();
    
    // === SUMA ===
    const total = (2*4.50 + 3.99 + 8.49 + 1.5*5.99 + 24.99 + 3*2.49);
    builder.addLine('RAZEM', `PLN ${total.toFixed(2).replace('.', ',')}`, true);
    builder.addSeparator();
    builder.addTotalLine('SUMA PLN', total.toFixed(2).replace('.', ','));
    builder.addSeparator();
    
    // === PŁATNOŚĆ ===
    builder.addLine('F0001 #Kasjer', `${dateStr} ${timeStr}`);
    builder.addText('ROZLICZENIE PLATNOSCI:', 'center');
    builder.addLine('Gotowka:', total.toFixed(2).replace('.', ','));
    builder.addSeparator();
    
    // === STOPKA ===
    builder.addText('Dziekujemy i zapraszamy ponownie', 'center');
    
    // === OBETNIJ PAPIER ===
    builder.cut();
    
    // === OTWÓRZ SZUFLADĘ ===
    if (includeDrawer) {
        builder.openDrawer();
    }
    
    return builder.getBuffer();
}

// ================================================================================
// METODA 1: WINDOWS COPY /B (NAJSZYBSZA)
// ================================================================================
async function printDirectCopy(printerName, buffer) {
    const startTime = Date.now();
    
    // Utwórz plik tymczasowy
    const tempDir = os.tmpdir();
    const tempFile = path.join(tempDir, `receipt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}.prn`);
    
    fs.writeFileSync(tempFile, buffer);
    
    return new Promise((resolve) => {
        const printerPath = `\\\\.\\${printerName}`;
        const child = spawn('cmd.exe', ['/c', 'copy', '/b', tempFile, printerPath], {
            windowsHide: true,
            timeout: 5000
        });
        
        let stdout = '';
        let stderr = '';
        
        child.stdout.on('data', (data) => { stdout += data.toString(); });
        child.stderr.on('data', (data) => { stderr += data.toString(); });
        
        child.on('error', (error) => {
            cleanup(tempFile);
            resolve({ 
                success: false, 
                error: error.message,
                method: 'DirectCopy',
                duration: Date.now() - startTime
            });
        });
        
        child.on('close', (code) => {
            cleanup(tempFile);
            const duration = Date.now() - startTime;
            
            if (code === 0) {
                resolve({ 
                    success: true,
                    method: 'DirectCopy (Windows cmd COPY)',
                    duration,
                    bufferSize: buffer.length
                });
            } else {
                resolve({ 
                    success: false, 
                    error: `Exit code ${code}: ${stderr || stdout}`,
                    method: 'DirectCopy',
                    duration
                });
            }
        });
    });
}

// ================================================================================
// METODA 2: WINDOWS RAW PRINT (przez PowerShell jako fallback)
// ================================================================================
async function printRawPowerShell(printerName, buffer) {
    const startTime = Date.now();
    
    const base64Data = buffer.toString('base64');
    
    const psScript = `
$bytes = [System.Convert]::FromBase64String('${base64Data}')
$hPrinter = [System.IntPtr]::Zero
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class RawPrinter {
    [DllImport("winspool.drv", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern bool OpenPrinter(string pPrinterName, out IntPtr phPrinter, IntPtr pDefault);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool ClosePrinter(IntPtr hPrinter);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, int Level, ref DOCINFO pDocInfo);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);
    [DllImport("winspool.drv", SetLastError=true)]
    public static extern bool WritePrinter(IntPtr hPrinter, byte[] pBytes, int dwCount, out int pdwWritten);
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    public struct DOCINFO {
        [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPWStr)] public string pDatatype;
    }
}
"@ -ErrorAction SilentlyContinue
$doc = New-Object RawPrinter+DOCINFO
$doc.pDocName = "NEXUS ESC/POS"
$doc.pDatatype = "RAW"
if ([RawPrinter]::OpenPrinter('${printerName}', [ref]$hPrinter, [System.IntPtr]::Zero)) {
    [RawPrinter]::StartDocPrinter($hPrinter, 1, [ref]$doc) | Out-Null
    [RawPrinter]::StartPagePrinter($hPrinter) | Out-Null
    $written = 0
    [RawPrinter]::WritePrinter($hPrinter, $bytes, $bytes.Length, [ref]$written) | Out-Null
    [RawPrinter]::EndPagePrinter($hPrinter) | Out-Null
    [RawPrinter]::EndDocPrinter($hPrinter) | Out-Null
    [RawPrinter]::ClosePrinter($hPrinter) | Out-Null
    Write-Host "OK"
} else {
    Write-Host "FAIL"
}
`;
    
    return new Promise((resolve) => {
        const child = spawn('powershell.exe', ['-NoProfile', '-Command', psScript], {
            windowsHide: true,
            timeout: 10000
        });
        
        let stdout = '';
        let stderr = '';
        
        child.stdout.on('data', (data) => { stdout += data.toString(); });
        child.stderr.on('data', (data) => { stderr += data.toString(); });
        
        child.on('close', (code) => {
            const duration = Date.now() - startTime;
            const success = stdout.includes('OK');
            
            resolve({ 
                success,
                error: success ? null : (stderr || 'Unknown error'),
                method: 'PowerShell RAW',
                duration,
                bufferSize: buffer.length
            });
        });
    });
}

function cleanup(filePath) {
    try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch (e) { /* ignore */ }
}

// ================================================================================
// GŁÓWNA FUNKCJA TESTOWA
// ================================================================================
async function main() {
    console.log('================================================================================');
    console.log('ULTRA-SZYBKI TEST DRUKOWANIA PARAGONU NIEFISKALNEGO (ESC/POS)');
    console.log('================================================================================\n');
    
    const printerName = process.argv[2];
    const method = process.argv[3] || 'copy'; // 'copy' lub 'powershell'
    const includeDrawer = process.argv[4] !== 'no-drawer';
    
    if (!printerName) {
        console.log('❌ Brak nazwy drukarki!\n');
        console.log('Użycie: node test-print-fast.js "Nazwa Drukarki" [copy|powershell] [no-drawer]');
        console.log('');
        console.log('Przykłady:');
        console.log('  node test-print-fast.js "XP-80C"');
        console.log('  node test-print-fast.js "XP-80C" powershell');
        console.log('  node test-print-fast.js "XP-80C" copy no-drawer');
        console.log('');
        console.log('Metody:');
        console.log('  copy      - Windows COPY /B (NAJSZYBSZA, domyślna)');
        console.log('  powershell - PowerShell RAW Print (wolniejsza, ale bardziej kompatybilna)');
        process.exit(1);
    }
    
    console.log(`📍 Nazwa drukarki: ${printerName}`);
    console.log(`⚙️  Metoda: ${method === 'copy' ? 'DirectCopy (Windows COPY /B)' : 'PowerShell RAW'}`);
    console.log(`🔓 Szuflada: ${includeDrawer ? 'TAK (będzie otwarta)' : 'NIE'}`);
    console.log('');
    
    // Budowanie paragonu
    console.log('📝 Budowanie paragonu ESC/POS...');
    const buildStart = Date.now();
    const receiptBuffer = buildTestReceipt(includeDrawer);
    const buildTime = Date.now() - buildStart;
    console.log(`   ✅ Zbudowano w ${buildTime}ms (${receiptBuffer.length} bajtów)\n`);
    
    // Drukowanie
    console.log('🖨️  Drukowanie...');
    let result;
    
    if (method === 'powershell') {
        result = await printRawPowerShell(printerName, receiptBuffer);
    } else {
        result = await printDirectCopy(printerName, receiptBuffer);
    }
    
    console.log('');
    console.log('================================================================================');
    console.log('WYNIK TESTU');
    console.log('================================================================================');
    
    if (result.success) {
        console.log(`✅ STATUS: SUKCES\n`);
        console.log(`📊 SZCZEGÓŁY:`);
        console.log(`   Metoda:        ${result.method}`);
        console.log(`   Czas druku:    ${result.duration}ms`);
        console.log(`   Czas budowy:   ${buildTime}ms`);
        console.log(`   CAŁKOWITY:     ${buildTime + result.duration}ms`);
        console.log(`   Rozmiar:       ${result.bufferSize} bajtów`);
    } else {
        console.log(`❌ STATUS: BŁĄD\n`);
        console.log(`📊 SZCZEGÓŁY:`);
        console.log(`   Metoda:  ${result.method}`);
        console.log(`   Błąd:    ${result.error}`);
        console.log(`   Czas:    ${result.duration}ms`);
    }
    
    console.log('');
    console.log('================================================================================');
    
    // Analiza wydajności
    const totalTime = buildTime + result.duration;
    console.log('\n📈 ANALIZA WYDAJNOŚCI:');
    if (totalTime < 100) {
        console.log('   ⚡⚡⚡ ULTRA-SZYBKIE! (<100ms)');
    } else if (totalTime < 200) {
        console.log('   ⚡⚡ BARDZO SZYBKIE! (100-200ms)');
    } else if (totalTime < 500) {
        console.log('   ⚡ SZYBKIE (200-500ms)');
    } else if (totalTime < 1000) {
        console.log('   ⏱️  ŚREDNIE (500-1000ms)');
    } else {
        console.log('   🐌 WOLNE (>1000ms) - rozważ optymalizację');
    }
    
    console.log('');
    console.log('================================================================================\n');
}

main().catch(console.error);
