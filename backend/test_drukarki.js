// Plik: paragon_niefiskalny.txt

const { BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { ThermalPrinter, PrinterTypes, CharacterSet } = require('node-thermal-printer');

async function print(printData, db, counters) {
    const { settings } = printData;
    const printerSettings = settings.printer || {};

    if (printerSettings.method === 'escpos') {
        return printViaThermalPrinterLib(printData, db, counters);
    } else {
        return printViaHtml(printData, db, counters);
    }
}

/**
 * OSTATECZNA, POPRAWIONA WERSJA DRUKOWANIA PRZEZ PORT SZEREGOWY
 */
async function printViaThermalPrinterLib(printData, db, counters) {
    const { transaction, settings } = printData;
    const portPath = settings.printer?.path;

    if (!portPath) {
        return { success: false, error: 'Nie skonfigurowano portu COM dla drukarki w Ustawieniach.' };
    }

    let printer = new ThermalPrinter({
        type: PrinterTypes.EPSON,
        interface: portPath,
        characterSet: CharacterSet.PC852_LATIN2,
        driver: require('serialport'),
        // ---> KLUCZOWA ZMIANA: Zmieniamy prędkość portu na 19200 <---
        options: {
            baudRate: 19200 
        }
    });

    try {
        const isConnected = await printer.isPrinterConnected();
        if (!isConnected) {
            throw new Error(`Nie można połączyć się z drukarką na porcie ${portPath}. Sprawdź kabel i zasilanie.`);
        }

        counters.receiptCounter++;
        const receiptNumberStr = `W${String(counters.receiptCounter).padStart(3, '0')}`;
        const companyData = settings.fiscal?.companyData || {};
        const formatDate = (date) => new Date(date).toLocaleDateString('pl-PL').replace(/\./g, '-');
        const formatTime = (date) => new Date(date).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });

        // Budowanie paragonu
        printer.alignCenter();
        printer.bold(true);
        printer.println(companyData.name || 'TWOJA FIRMA');
        printer.bold(false);
        printer.println(companyData.address || 'Ulica 1, 00-000 Miasto');
        printer.println(`NIP: ${companyData.nip || '000-000-00-00'}`);
        printer.drawLine();

        printer.bold(true);
        printer.println('PARAGON NIEOFISKALNY');
        printer.bold(false);
        printer.drawLine();
        printer.alignLeft();
        
        transaction.items.forEach(item => {
            const p = item.product;
            const priceStr = (p.Cena_Brutto_Calculated || 0).toFixed(2);
            const totalStr = (item.quantity * p.Cena_Brutto_Calculated).toFixed(2);
            printer.tableCustom([
                { text: p.Nazwa, align: "LEFT", width: 0.60, bold:true },
                { text: `${item.quantity}x${priceStr}`, align: "RIGHT", width: 0.20 },
                { text: totalStr, align: "RIGHT", width: 0.20 }
            ]);
        });

        printer.drawLine();
        printer.alignRight();
        printer.bold(true);
        printer.setTextSize(1, 1);
        printer.println(`RAZEM: ${transaction.totalAmount.toFixed(2)} PLN`);
        printer.setTextSize(0, 0);
        printer.bold(false);
        printer.drawLine();
        printer.alignLeft();

        if (transaction.nip) {
            printer.alignCenter();
            printer.bold(true);
            printer.println(`NIP NABYWCY: ${transaction.nip}`);
            printer.bold(false);
            printer.alignLeft();
        }

        printer.tableCustom([
            { text: receiptNumberStr, align: "LEFT", width: 0.5 },
            { text: `${formatDate(transaction.timestamp)} ${formatTime(transaction.timestamp)}`, align: "RIGHT", width: 0.5 }
        ]);
        
        const cashierFirstName = transaction.cashierName ? transaction.cashierName.split(' ')[0] : 'Kasjer';
        printer.println(`#${cashierFirstName}`);

        printer.cut();

        await printer.execute();
        
        console.log(`[node-thermal-printer] Paragon #${receiptNumberStr} pomyślnie wysłany.`);
        
        db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('receiptCounter', counters.receiptCounter);

        return { success: true, newCounters: counters };

    } catch (error) {
        console.error('[node-thermal-printer] Krytyczny błąd podczas drukowania:', error);
        counters.receiptCounter--;
        return { success: false, error: error.message, newCounters: counters };
    }
}

async function printViaHtml(printData, db, counters) {
    // Ta funkcja pozostaje bez zmian
    return new Promise(async (resolve) => {
        // ... (cały kod funkcji printViaHtml pozostaje taki sam)
    });
}

module.exports = {
    print
};