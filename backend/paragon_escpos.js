// Plik: backend/paragon_escpos.js
// WERSJA FINALNA, OPARTA NA LOGICE MODUŁU FISKALNEGO

const escpos = require('escpos');
const usb = require('escpos-usb');
escpos.USB = usb; // Powiązanie bibliotek

// === FUNKCJE POMOCNICZE DO BUDOWANIA PARAGONU ===

// Funkcja pomocnicza do wykrywania trybu demo
function isDemoModeEscpos() {
    try {
        const fs = require('fs');
        const path = require('path');
        let demoModePath;
        if (process.resourcesPath) {
            // Sprawdź w ukrytej lokalizacji
            demoModePath = path.join(process.resourcesPath, 'app', 'config', 'app_config_v2.dat');
            // Dla kompatybilności sprawdź też starą lokalizację
            if (!fs.existsSync(demoModePath)) {
                demoModePath = path.join(process.resourcesPath, 'demo-mode.json');
            }
        } else {
            demoModePath = path.join(__dirname, '..', 'demo-mode.json');
        }
        if (fs.existsSync(demoModePath)) {
            const demoModeContent = fs.readFileSync(demoModePath, 'utf8');
            const demoModeJson = JSON.parse(demoModeContent);
            return demoModeJson.isDemo === true;
        }
        return false;
    } catch (error) {
        return false;
    }
}

// Funkcja zwracająca dane firmy (demo lub rzeczywiste)
// W trybie demo używamy rzeczywistych danych firmy (tak samo jak w pełnej wersji)
function getCompanyDataForReceiptEscpos(settings, isFiscal) {
    // W trybie demo dla paragonów niefiskalnych używamy rzeczywistych danych firmy
    // (tak samo jak w pełnej wersji, bez zmian)
    return settings.companyData || (settings.fiscal && settings.fiscal.companyData) || {
        name: 'DOMYŚLNA NAZWA FIRMY',
        owner: 'Domyślny Właściciel',
        address: 'Domyślny Adres',
        bdo: '000000000',
        nip: '000-000-00-00'
    };
}

function _build_header(printer, transaction, settings, primaryReceiptIdentifier) {
    const companyData = getCompanyDataForReceiptEscpos(settings, transaction.isFiscal);
    printer
        .encode('cp852')
        .align('ct')
        .style('b')
        .size(1, 1) // Standardowy rozmiar, ale pogrubiony
        .text(companyData.name || 'DOMYŚLNA NAZWA FIRMY')
        .style('normal')
        .size(0, 0) // Powrót do najmniejszego rozmiaru
        .text(companyData.owner || '')
        .text(companyData.address || 'Domyślny Adres')
        .text(`Nr. BDO: ${companyData.bdo || ''}`)
        .feed(1);

    printer
        .tableCustom([
            { text: `NIP: ${companyData.nip || '000-000-00-00'}`, align: "LEFT", width: 0.5 },
            { text: primaryReceiptIdentifier, align: "RIGHT", width: 0.5 }
        ])
        .tableCustom([
            { text: new Date(transaction.timestamp).toLocaleDateString('pl-PL'), align: "LEFT", width: 0.5 },
            { text: new Date(transaction.timestamp).toLocaleTimeString('pl-PL'), align: "RIGHT", width: 0.5 }
        ]);

    const titleText = transaction.isFiscal 
        ? (transaction.originalTxId ? 'KOREKTA DO PARAGONU' : 'PARAGON FISKALNY')
        : 'PARAGON NIEOFISKALNY';

    printer
        .drawLine()
        .align('ct')
        .style('b')
        .size(1, 1) // Podwójna wysokość i szerokość
        .text(titleText)
        .size(0, 0) // Powrót do standardu
        .style('normal')
        .drawLine();
}

function _build_items(printer, transaction) {
    printer.align('lt');
    const vatLetters = { '23.00': 'A', '8.00': 'B', '5.00': 'C', '0.00': 'D' };

    transaction.items.forEach(item => {
        const p = item.product;
        const priceGrossFinal = p.Cena_Brutto_Calculated;
        const itemTotalGrossFinal = item.quantity * priceGrossFinal;
        
        // Logika dla kaucji i zwrotów
        if (p.is_deposit_item || item.is_return_item) {
            printer.tableCustom([
                { text: p.Nazwa.toUpperCase(), align: "LEFT", width: 0.75 },
                { text: itemTotalGrossFinal.toFixed(2), align: "RIGHT", width: 0.25 }
            ]);
            return;
        }

        const vatRateKey = parseFloat(p.Stawka_VAT).toFixed(2);
        const vatLetter = vatLetters[vatRateKey] || 'E';

        // Drukowanie nazwy produktu w osobnej linii
        printer.text(p.Nazwa.toUpperCase());

        if (item.original_brutto_price != null) {
            // Pozycja z rabatem/narzutem
            const originalTotalGross = item.original_brutto_price * item.quantity;
            printer.tableCustom([
                { text: `  ${item.quantity} * ${item.original_brutto_price.toFixed(2)}`, align: "LEFT", width: 0.7 },
                { text: `${originalTotalGross.toFixed(2)}${vatLetter}`, align: "RIGHT", width: 0.3 }
            ]);

            const modificationAmount = itemTotalGrossFinal - originalTotalGross;
            const modTypeString = item.modification_type === 'discount' ? 'RABAT' : 'NARZUT';
            printer.tableCustom([
                { text: `  ${modTypeString} (${item.modification_value})`, align: "LEFT", width: 0.7 },
                { text: `${modificationAmount.toFixed(2)}`, align: "RIGHT", width: 0.3 }
            ]);

        } else {
            // Pozycja bez modyfikacji
            printer.tableCustom([
                { text: `  ${item.quantity} * ${priceGrossFinal.toFixed(2)}`, align: "LEFT", width: 0.7 },
                { text: `${itemTotalGrossFinal.toFixed(2)}${vatLetter}`, align: "RIGHT", width: 0.3 }
            ]);
        }
    });
}

function _build_footer(printer, transaction) {
    printer.drawLine();

    // Podsumowanie VAT (jeśli istnieje)
    if (transaction.vatSummary && Object.keys(transaction.vatSummary).length > 0) {
        Object.values(transaction.vatSummary).sort((a,b) => a.letter.localeCompare(b.letter)).forEach(summary => {
            const leftText = `SP.OP. ${summary.letter} PTU ${summary.rate}%`;
            const middleText = summary.gross.toFixed(2);
            const rightText = summary.vat.toFixed(2);
            printer.tableCustom([
                { text: leftText, align: "LEFT", width: 0.5 },
                { text: middleText, align: "CENTER", width: 0.25 },
                { text: rightText, align: "RIGHT", width: 0.25 }
            ]);
        });
        printer.drawLine();
    }

    printer
        .style('b')
        .size(1, 1)
        .tableCustom([
            { text: "SUMA PLN", align: "LEFT", width: 0.5 },
            { text: transaction.totalAmount.toFixed(2), align: "RIGHT", width: 0.5 }
        ])
        .size(0, 0)
        .style('normal')
        .drawLine();

    if (transaction.nip) {
        printer.align('ct').style('b').text("NIP NABYWCY:").text(transaction.nip).style('normal');
    }

    // Informacje o płatności
    const pd = transaction.paymentDetails;
    if (pd.paymentType === 'mix') {
        printer.align('lt').text("PLATNOSCI CZESCIOWE:");
        pd.methods.forEach(method => {
            const label = { cash: 'Gotowka:', card: 'Karta:', eur: 'EURO:', usd: 'USD:' }[method.type] || `${method.type}:`;
            printer.tableCustom([
                { text: `  ${label}`, align: "LEFT", width: 0.5 },
                { text: method.amount.toFixed(2), align: "RIGHT", width: 0.5 }
            ]);
        });
    } else {
        const label = { cash: 'Gotowka:', card: 'Karta:', eur: 'EURO:', usd: 'USD:' }[pd.paymentType] || `${pd.paymentType}:`;
        printer.tableCustom([
            { text: label, align: "LEFT", width: 0.5 },
            { text: pd.amountReceived.toFixed(2), align: "RIGHT", width: 0.5 }
        ]);
    }

    if (pd.changeGiven > 0.005) {
        printer.tableCustom([
            { text: "Reszta:", align: "LEFT", width: 0.5, style: 'B' },
            { text: pd.changeGiven.toFixed(2), align: "RIGHT", width: 0.5, style: 'B' }
        ]);
    }

    printer.drawLine();
    printer.align('ct').text("dziękujemy i zapraszamy ponownie");
}

// === GŁÓWNA FUNKCJA DRUKUJĄCA ===
async function printReceiptEscpos(printData, db, counters) {
    console.log('[ESC/POS Final] START: Rozpoczęto funkcję drukowania.');
    
    let device;
    try {
        // Identyfikatory Twojej drukarki XP-80C
        device = new escpos.USB(0x1FC9, 0x2016); 
    } catch (e) {
        console.error('[ESC/POS Final] KRYTYCZNY BŁĄD: Nie można znaleźć urządzenia USB.', e);
        return { success: false, error: "Nie znaleziono drukarki USB. Sprawdź podłączenie i sterowniki Zadig." };
    }

    const printer = new escpos.Printer(device);
    
    try {
        const { transaction, settings } = printData;

        counters.receiptCounter++;
        if (transaction.isFiscal) counters.fiscalReceiptCounter++;
        const primaryReceiptIdentifier = transaction.isFiscal ? `F${String(counters.fiscalReceiptCounter).padStart(5, '0')}` : `W${String(transaction.nonFiscalReceiptNumber).padStart(3, '0')}`;
        if (transaction.isFiscal) transaction.paymentDetails.fiscalReceiptNumber = primaryReceiptIdentifier;

        await new Promise((resolve, reject) => {
            device.open(err => {
                if (err) return reject(err);
                
                console.log('[ESC/POS Final] Połączono z drukarką. Budowanie bufora...');

                _build_header(printer, transaction, settings, primaryReceiptIdentifier);
                _build_items(printer, transaction);
                _build_footer(printer, transaction);

                printer.feed(3).cut();

                console.log('[ESC/POS Final] Bufor gotowy. Wysyłanie do drukarki i zamykanie...');
                printer.close(resolve);
            });
        });

        console.log('[ESC/POS Final] SUKCES: Wydruk zakończony.');
        
        // Zapis liczników po udanym wydruku
        try {
            const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
            db.transaction(() => {
                // POPRAWKA: Upewnij się, że liczniki są zapisywane jako liczby (nie stringi)
                const receiptCounterNum = typeof counters.receiptCounter === 'number' ? counters.receiptCounter : parseInt(counters.receiptCounter, 10) || 0;
                const fiscalReceiptCounterNum = typeof counters.fiscalReceiptCounter === 'number' ? counters.fiscalReceiptCounter : parseInt(counters.fiscalReceiptCounter, 10) || 0;
                
                stmt.run('receiptCounter', receiptCounterNum);
                stmt.run('fiscalReceiptCounter', fiscalReceiptCounterNum);
            })();
        } catch (dbError) {
            console.error("[ESC/POS Final] Błąd zapisu liczników:", dbError.message);
        }
        
        return { success: true, newCounters: counters };

    } catch (error) {
        console.error("[ESC/POS Final] KRYTYCZNY BŁĄD w głównym bloku:", error);
        
        if (device) try { device.close(); } catch (e) {}
        
        counters.receiptCounter--;
        if (printData.transaction.isFiscal) counters.fiscalReceiptCounter--;
        
        return { success: false, error: error.message, newCounters: counters };
    }
}

module.exports = {
    printReceiptEscpos
};