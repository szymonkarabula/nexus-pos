/**
 * ULTRA-SZYBKI MODUŁ DRUKOWANIA ESC/POS
 * Bezpośredni zapis przez Windows COPY /B - bez spawn C++/Python
 * 
 * Czas wykonania: ~50-150ms (zamiast ~500-1500ms przez escpos_runner.js)
 */

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// ================================================================================
// KONFIGURACJA
// ================================================================================
const RECEIPT_WIDTH = 48;
const CODEPAGE_CP852 = 0x12;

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
            result.push(0x3F); // ?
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
        
        let nameStr = name.substring(0, NAME_MAX_WIDTH);
        if (name.length > NAME_MAX_WIDTH) {
            nameStr = name.substring(0, NAME_MAX_WIDTH - 1) + '.';
        }
        nameStr = nameStr.padEnd(NAME_MAX_WIDTH, ' ');
        
        const qtyStr = qty.toFixed(2).replace('.', ',');
        const priceStr = price.toFixed(2).replace('.', ',');
        let qtyPriceStr = `${qtyStr}*${priceStr}`;
        qtyPriceStr = qtyPriceStr.padEnd(QTY_PRICE_WIDTH, ' ');
        
        const total = (qty * price).toFixed(2).replace('.', ',');
        const totalStr = total + vatLetter;
        
        const leftBlock = nameStr + ' ' + qtyPriceStr;
        const spacesNeeded = Math.max(0, this.width - leftBlock.length - totalStr.length);
        const finalLine = leftBlock + ' '.repeat(spacesNeeded) + totalStr;
        
        this._appendBuffer(toCp852(finalLine));
        this.newline();
        this.resetStyle();
    }

    addSeparator() {
        this._append([0x1B, 0x33, 0x14]);
        this._appendBuffer(toCp852('-'.repeat(this.width)));
        this.newline();
        this._append([0x1B, 0x32]);
    }

    feed(lines = 1) {
        for (let i = 0; i < lines; i++) this.newline();
    }

    cut() {
        this.feed(6);
        this._append([0x1D, 0x56, 0x00]);
    }

    openDrawer() {
        this._append([0x1B, 0x70, 0x00, 0x19, 0xFA]);
    }

    getBuffer() {
        return Buffer.from(this.buffer);
    }
}

// ================================================================================
// FUNKCJA BUDUJĄCA PARAGON Z DANYCH TRANSAKCJI
// ================================================================================
function buildReceiptBuffer(printData, counters) {
    const { transaction, settings } = printData;
    const builder = new ReceiptBuilder(RECEIPT_WIDTH);
    
    const fiscal = settings.fiscal || {};
    const company = fiscal.companyData || settings.companyData || {};
    
    const now = new Date(transaction.timestamp || Date.now());
    const dateStr = now.toLocaleDateString('pl-PL').replace(/\./g, '-');
    const timeStr = now.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    
    // Numer paragonu
    const receiptCounter = counters.receiptCounter || 1;
    const receiptNumberStr = `W${String(receiptCounter).padStart(3, '0')}`;
    
    // === NAGŁÓWEK ===
    builder.addText(company.name || 'FIRMA', 'center', true);
    if (company.owner) builder.addText(company.owner, 'center');
    if (company.address) builder.addText(company.address, 'center');
    builder.addLine(`NIP: ${company.nip || '000-000-00-00'}`, receiptNumberStr);
    builder.addSeparator();
    
    // === TYTUŁ ===
    builder.addText('PARAGON NIEFISKALNY', 'center', true);
    builder.addSeparator();
    
    // === PRODUKTY ===
    const vatLetters = { '23.00': 'A', '8.00': 'B', '5.00': 'C', '0.00': 'D' };
    
    for (const item of (transaction.items || [])) {
        const product = item.product || {};
        if (product.is_deposit_item || item.is_return_item) continue;
        
        const name = (product.Nazwa || 'Produkt').toUpperCase();
        const qty = item.quantity || 1;
        const price = product.Cena_Brutto_Calculated || product.Cena_Detaliczna || 0;
        const vatRate = (product.Stawka_VAT || 23).toFixed(2);
        const vatLetter = vatLetters[vatRate] || 'A';
        
        builder.addProductLine(name, qty, price, vatLetter);
    }
    
    builder.addSeparator();
    
    // === SUMA ===
    const totalAmount = transaction.totalAmount || 0;
    builder.addLine('RAZEM', `PLN ${totalAmount.toFixed(2).replace('.', ',')}`, true);
    builder.addSeparator();
    builder.addTotalLine('SUMA PLN', totalAmount.toFixed(2).replace('.', ','));
    builder.addSeparator();
    
    // === PŁATNOŚĆ ===
    const nonFiscalNumber = transaction.nonFiscalReceiptNumber || receiptCounter;
    const receiptId = `F${String(nonFiscalNumber).padStart(4, '0')}`;
    const cashierName = transaction.cashierName || 'Kasjer';
    const cashierShort = cashierName.split(' ')[0];
    
    builder.addLine(`${receiptId} #${cashierShort}`, `${dateStr} ${timeStr}`);
    builder.addText('ROZLICZENIE PLATNOSCI:', 'center');
    
    const payment = transaction.paymentDetails || {};
    const paymentType = payment.paymentType || 'cash';
    const paymentLabel = paymentType === 'card' ? 'Karta:' : 'Gotowka:';
    builder.addLine(paymentLabel, totalAmount.toFixed(2).replace('.', ','));
    
    if (paymentType === 'cash' && payment.changeGiven > 0) {
        builder.addLine('Reszta:', payment.changeGiven.toFixed(2).replace('.', ','));
    }
    
    builder.addSeparator();
    
    // === STOPKA ===
    builder.addText('Dziekujemy i zapraszamy ponownie', 'center');
    builder.cut();
    
    return builder.getBuffer();
}

// ================================================================================
// FUNKCJA WYSYŁAJĄCA PRZEZ WINDOWS COPY /B
// ================================================================================
async function sendDirectCopy(printerName, buffer) {
    const startTime = Date.now();
    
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
                    method: 'DirectCopy (Windows COPY /B)',
                    duration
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

function cleanup(filePath) {
    try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch (e) { /* ignore */ }
}

// ================================================================================
// GŁÓWNA FUNKCJA DRUKOWANIA (zamiennik dla escpos_runner.js)
// ================================================================================
async function print(printData, db, counters) {
    const startTime = Date.now();
    console.log('[PrintFast] START - Ultra-szybkie drukowanie ESC/POS');
    
    try {
        const { settings } = printData;
        const printerName = settings.selectedPrinter;
        
        if (!printerName) {
            return { success: false, error: 'Nie wybrano drukarki' };
        }
        
        // 1. Zbuduj bufor ESC/POS
        const buildStart = Date.now();
        const buffer = buildReceiptBuffer(printData, counters);
        const buildTime = Date.now() - buildStart;
        console.log(`[PrintFast] Zbudowano bufor w ${buildTime}ms (${buffer.length} bajtów)`);
        
        // 2. Wyślij do drukarki
        const result = await sendDirectCopy(printerName, buffer);
        
        const totalTime = Date.now() - startTime;
        console.log(`[PrintFast] ${result.success ? 'SUKCES' : 'BŁĄD'} - Całkowity czas: ${totalTime}ms`);
        
        if (result.success) {
            // Inkrementuj liczniki
            counters.receiptCounter = (counters.receiptCounter || 0) + 1;
            
            return {
                success: true,
                newCounters: {
                    receiptCounter: counters.receiptCounter,
                    fiscalReceiptCounter: counters.fiscalReceiptCounter
                },
                timing: {
                    build: buildTime,
                    send: result.duration,
                    total: totalTime
                }
            };
        } else {
            return {
                success: false,
                error: result.error
            };
        }
        
    } catch (error) {
        console.error('[PrintFast] Wyjątek:', error);
        return { success: false, error: error.message };
    }
}

// ================================================================================
// EKSPORT
// ================================================================================
module.exports = {
    print,
    buildReceiptBuffer,
    sendDirectCopy,
    ReceiptBuilder,
    toCp852
};
