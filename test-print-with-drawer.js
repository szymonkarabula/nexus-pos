/**
 * ULTRA-SZYBKI TEST: Paragon + Szuflada w JEDNYM buforze
 * Najszybsza możliwa metoda - wszystko w jednym wydruku!
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

// ================================================================================
// MAPA CP852
// ================================================================================
const UTF8_TO_CP852 = {
    'ą': 0xA5, 'Ą': 0xA4, 'ć': 0x86, 'Ć': 0x8F,
    'ę': 0xA9, 'Ę': 0xA8, 'ł': 0x88, 'Ł': 0x9D,
    'ń': 0xE4, 'Ń': 0xE3, 'ó': 0xA2, 'Ó': 0xE0,
    'ś': 0x98, 'Ś': 0x97, 'ź': 0xAB, 'Ź': 0x8D,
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
            result.push(0x3F);
        }
    }
    return Buffer.from(result);
}

// ================================================================================
// BUDOWANIE PARAGONU Z SZUFLADĄ
// ================================================================================
function buildReceiptWithDrawer() {
    const WIDTH = 48;
    const buffer = [];
    
    const append = (bytes) => buffer.push(...bytes);
    const appendText = (text) => {
        const encoded = toCp852(text);
        for (let i = 0; i < encoded.length; i++) buffer.push(encoded[i]);
    };
    const newline = () => append([0x0A]);
    const setAlign = (a) => append([0x1B, 0x61, a === 'center' ? 0x01 : a === 'right' ? 0x02 : 0x00]);
    const setBold = (b) => append([0x1B, 0x45, b ? 0x01 : 0x00]);
    const setSize = (s) => append([0x1D, 0x21, s === 'large' ? 0x11 : 0x00]);
    
    // Inicjalizacja
    append([0x1B, 0x40]);           // Reset
    append([0x1C, 0x2E]);           // Tryb standardowy
    append([0x1B, 0x74, 0x12]);     // Codepage CP852
    append([0x1B, 0x32]);           // Standardowe odstępy
    
    // Nagłówek
    setAlign('center'); setBold(true);
    appendText('TESTOWA FIRMA SP. Z O.O.'); newline();
    setBold(false);
    appendText('ul. Testowa 123, 00-001 Warszawa'); newline();
    setAlign('left');
    appendText('NIP: 123-456-78-90'); 
    const spaces1 = ' '.repeat(WIDTH - 18 - 4);
    appendText(spaces1 + 'W001'); newline();
    
    // Separator
    append([0x1B, 0x33, 0x14]);
    appendText('-'.repeat(WIDTH)); newline();
    append([0x1B, 0x32]);
    
    // Tytuł
    setAlign('center'); setBold(true);
    appendText('PARAGON NIEFISKALNY'); newline();
    setBold(false); setAlign('left');
    
    // Separator
    append([0x1B, 0x33, 0x14]);
    appendText('-'.repeat(WIDTH)); newline();
    append([0x1B, 0x32]);
    
    // Produkty
    const products = [
        { name: 'CHLEB PSZENNY', qty: 2, price: 4.50, vat: 'B' },
        { name: 'MLEKO 3.2%', qty: 1, price: 3.99, vat: 'B' },
        { name: 'MASLO EKSTRA 200G', qty: 1, price: 8.49, vat: 'B' },
        { name: 'KAWA MIELONA 500G', qty: 1, price: 24.99, vat: 'A' }
    ];
    
    let total = 0;
    for (const p of products) {
        const itemTotal = p.qty * p.price;
        total += itemTotal;
        
        const nameStr = p.name.substring(0, 24).padEnd(24);
        const qtyPrice = `${p.qty.toFixed(2).replace('.', ',')}*${p.price.toFixed(2).replace('.', ',')}`.padEnd(12);
        const totalStr = itemTotal.toFixed(2).replace('.', ',') + p.vat;
        const spacesNeeded = WIDTH - nameStr.length - 1 - qtyPrice.length - totalStr.length;
        
        appendText(nameStr + ' ' + qtyPrice + ' '.repeat(Math.max(0, spacesNeeded)) + totalStr);
        newline();
    }
    
    // Separator
    append([0x1B, 0x33, 0x14]);
    appendText('-'.repeat(WIDTH)); newline();
    append([0x1B, 0x32]);
    
    // Suma
    setBold(true);
    const totalStr = `PLN ${total.toFixed(2).replace('.', ',')}`;
    appendText('RAZEM' + ' '.repeat(WIDTH - 5 - totalStr.length) + totalStr); newline();
    setBold(false);
    
    // Separator
    append([0x1B, 0x33, 0x14]);
    appendText('-'.repeat(WIDTH)); newline();
    append([0x1B, 0x32]);
    
    // Duża suma
    setSize('large'); setBold(true);
    const sumStr = total.toFixed(2).replace('.', ',');
    appendText('SUMA PLN' + ' '.repeat(24 - 8 - sumStr.length) + sumStr); newline();
    setSize('normal'); setBold(false);
    
    // Separator
    append([0x1B, 0x33, 0x14]);
    appendText('-'.repeat(WIDTH)); newline();
    append([0x1B, 0x32]);
    
    // Stopka
    const now = new Date();
    const dateStr = now.toLocaleDateString('pl-PL').replace(/\./g, '-');
    const timeStr = now.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    appendText('F0001 #Kasjer' + ' '.repeat(WIDTH - 13 - dateStr.length - 1 - timeStr.length) + dateStr + ' ' + timeStr);
    newline();
    
    setAlign('center');
    appendText('Dziekujemy i zapraszamy ponownie'); newline();
    
    // Feed i cut
    for (let i = 0; i < 6; i++) newline();
    append([0x1D, 0x56, 0x00]); // Cut
    
    // ========== SZUFLADA ==========
    // ESC p 0 25 250 - Otwórz szufladę
    append([0x1B, 0x70, 0x00, 0x19, 0xFA]);
    
    return Buffer.from(buffer);
}

// ================================================================================
// WYSYŁANIE PRZEZ C++ (modyfikacja - używamy własnego exe)
// ================================================================================
async function sendViaCppHelper(printerName, buffer) {
    const startTime = Date.now();
    
    // Zapisz payload jako JSON z base64 bufora
    const payload = {
        printerName: printerName,
        rawData: buffer.toString('base64')
    };
    
    const tempFile = path.join(os.tmpdir(), `raw_print_${Date.now()}.json`);
    fs.writeFileSync(tempFile, JSON.stringify(payload), 'utf8');
    
    // Użyj istniejącego open_drawer_cpp.exe lub stwórz prosty sender
    const cppExe = path.join(__dirname, 'backend', 'open_drawer_cpp.exe');
    
    if (!fs.existsSync(cppExe)) {
        // Fallback: użyj PowerShell (wolniejsze ale działa)
        return sendViaPowerShell(printerName, buffer);
    }
    
    return new Promise((resolve) => {
        const child = spawn(cppExe, [tempFile], { windowsHide: true });
        
        child.on('close', (code) => {
            try { fs.unlinkSync(tempFile); } catch(e) {}
            resolve({
                success: code === 0,
                duration: Date.now() - startTime,
                method: 'C++ RAW Sender'
            });
        });
        
        child.on('error', () => {
            try { fs.unlinkSync(tempFile); } catch(e) {}
            resolve(sendViaPowerShell(printerName, buffer));
        });
    });
}

// PowerShell fallback z poprawioną deklaracją (ANSI)
async function sendViaPowerShell(printerName, buffer) {
    const startTime = Date.now();
    const base64 = buffer.toString('base64');
    
    const ps = `
$bytes = [System.Convert]::FromBase64String('${base64}')
Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.Runtime.InteropServices;

public class RawPrint
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public class DOCINFOA
    {
        [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
    }

    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi)]
    public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);

    public static int Send(string printerName, byte[] pBytes)
    {
        IntPtr hPrinter = IntPtr.Zero;
        DOCINFOA di = new DOCINFOA();
        di.pDocName = "NEXUS ESC/POS";
        di.pDataType = "RAW";

        if (!OpenPrinter(printerName.Normalize(), out hPrinter, IntPtr.Zero))
            return -1;

        if (!StartDocPrinter(hPrinter, 1, di))
        {
            ClosePrinter(hPrinter);
            return -2;
        }

        if (!StartPagePrinter(hPrinter))
        {
            EndDocPrinter(hPrinter);
            ClosePrinter(hPrinter);
            return -3;
        }

        IntPtr pUnmanagedBytes = Marshal.AllocCoTaskMem(pBytes.Length);
        Marshal.Copy(pBytes, 0, pUnmanagedBytes, pBytes.Length);

        int dwWritten = 0;
        bool ok = WritePrinter(hPrinter, pUnmanagedBytes, pBytes.Length, out dwWritten);

        Marshal.FreeCoTaskMem(pUnmanagedBytes);

        EndPagePrinter(hPrinter);
        EndDocPrinter(hPrinter);
        ClosePrinter(hPrinter);

        return ok ? dwWritten : -4;
    }
}
"@ -ErrorAction SilentlyContinue

$result = [RawPrint]::Send('${printerName}', $bytes)
Write-Host "RESULT:$result"
`;
    
    return new Promise((resolve) => {
        const child = spawn('powershell.exe', ['-NoProfile', '-Command', ps], {
            windowsHide: true,
            timeout: 10000
        });
        
        let out = '';
        child.stdout.on('data', d => out += d.toString());
        
        child.on('close', () => {
            const match = out.match(/RESULT:(-?\d+)/);
            const written = match ? parseInt(match[1]) : 0;
            resolve({
                success: written > 0,
                duration: Date.now() - startTime,
                method: 'PowerShell RAW (ANSI)',
                bytesWritten: written
            });
        });
    });
}

// ================================================================================
// MAIN
// ================================================================================
async function main() {
    const printerName = process.argv[2] || 'XP-80C (copy 1)';
    
    console.log('================================================================================');
    console.log('TEST: PARAGON + SZUFLADA W JEDNYM BUFORZE');
    console.log('================================================================================\n');
    console.log(`Drukarka: ${printerName}\n`);
    
    // Buduj bufor
    const buildStart = Date.now();
    const buffer = buildReceiptWithDrawer();
    const buildTime = Date.now() - buildStart;
    console.log(`Budowanie bufora: ${buildTime}ms (${buffer.length} bajtów)`);
    
    // Wyślij
    console.log('Wysyłanie...');
    const result = await sendViaPowerShell(printerName, buffer);
    
    console.log('\n================================================================================');
    console.log('WYNIK');
    console.log('================================================================================');
    console.log(`Sukces: ${result.success}`);
    console.log(`Metoda: ${result.method}`);
    console.log(`Czas wysyłania: ${result.duration}ms`);
    console.log(`Bajty wysłane: ${result.bytesWritten}`);
    console.log(`CAŁKOWITY CZAS: ${buildTime + result.duration}ms`);
    console.log('================================================================================\n');
}

main().catch(console.error);
