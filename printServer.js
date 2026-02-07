// Plik: printServer.js

const express = require('express');
const cors = require('cors'); // <-- DODAJ TĘ LINIĘ
const path = require('path');
const fs = require('fs');

// === WYKRYWANIE TRYBU DEMO DLA PRINTSERVER ===
let IS_DEMO_MODE_PRINTSERVER = false;
function isDemoModePrintServer() {
    try {
        let demoModePath;
        // Sprawdź czy jesteśmy w trybie packaged (process.resourcesPath jest ustawiane przez Electron)
        if (process.resourcesPath) {
            // Sprawdź w ukrytej lokalizacji
            demoModePath = path.join(process.resourcesPath, 'app', 'config', 'app_config_v2.dat');
            // Dla kompatybilności sprawdź też starą lokalizację
            if (!fs.existsSync(demoModePath)) {
                demoModePath = path.join(process.resourcesPath, 'demo-mode.json');
            }
        } else {
            // W trybie dev
            demoModePath = path.join(__dirname, 'demo-mode.json');
        }
        
        if (fs.existsSync(demoModePath)) {
            const demoModeContent = fs.readFileSync(demoModePath, 'utf8');
            const demoModeJson = JSON.parse(demoModeContent);
            return demoModeJson.isDemo === true;
        }
        return false;
    } catch (error) {
        console.warn('[PrintServer DemoMode] Błąd podczas wykrywania trybu demo:', error.message);
        return false;
    }
}

// Funkcja obliczająca utarg z danego dnia (dla printServer)
function getDailyRevenuePrintServer(db, day, isFiscal) {
    try {
        if (!db) return 0;
        const dateStr = day || new Date().toISOString().split('T')[0];
        const query = `SELECT SUM(totalAmount) as total FROM transactions WHERE date(timestamp) = date(?) AND isFiscal = ?`;
        const result = db.prepare(query).get(dateStr, isFiscal ? 1 : 0);
        return result && result.total ? parseFloat(result.total) : 0;
    } catch (error) {
        console.error('[PrintServer DemoMode] Błąd podczas obliczania utargu:', error.message);
        return 0;
    }
}

// Funkcja sprawdzająca limit utargu (dla printServer)
function checkDailyRevenueLimitPrintServer(db, transactionAmount, isFiscal) {
    if (!IS_DEMO_MODE_PRINTSERVER) {
        return { allowed: true };
    }
    
    const LIMIT_FISCAL = 500;
    const LIMIT_NON_FISCAL = 500;
    const limit = isFiscal ? LIMIT_FISCAL : LIMIT_NON_FISCAL;
    const currentRevenue = getDailyRevenuePrintServer(db, null, isFiscal);
    const newRevenue = currentRevenue + transactionAmount;
    const remaining = Math.max(0, limit - currentRevenue);
    
    if (newRevenue > limit) {
        return {
            allowed: false,
            error: `Wersja demonstracyjna: limit ${limit}zł dla paragonów ${isFiscal ? 'fiskalnych' : 'niefiskalnych'} na dzień został osiągnięty. Pozostało: ${remaining.toFixed(2)}zł`
        };
    }
    
    return { allowed: true };
}
// === KONIEC WYKRYWANIA TRYBU DEMO ===

// Dynamiczne ładowanie modułu drukarki fiskalnej
let receiptModule = null;
function loadFiscalDriver(driverName = 'NOVITUS') {
    try {
        switch(driverName) {
            case 'POSNET':
                // Próbuj najpierw wersji z DLL, jeśli nie działa - użyj wersji serial
                try {
                    receiptModule = require('./POSNET_FISCALCOMMANDS/receipt_module.js');
                    console.log('[PrintServer FiscalDriver] Załadowano sterownik POSNET (DLL)');
                } catch (dllError) {
                    console.warn('[PrintServer FiscalDriver] Nie można załadować POSNET (DLL), używam wersji serial:', dllError.message);
                    receiptModule = require('./POSNET_FISCALCOMMANDS/receipt_module_serial.js');
                    console.log('[PrintServer FiscalDriver] Załadowano sterownik POSNET (Serial)');
                }
                break;
            case 'ELZAB':
                receiptModule = require('./ELZAB_FISCALCOMMANDS/receipt_module.js');
                console.log('[PrintServer FiscalDriver] Załadowano sterownik ELZAB');
                break;
            case 'NOVITUS':
            default:
                receiptModule = require('./NOVITUS_FISCALCOMMANDS/receipt_module.js');
                console.log('[PrintServer FiscalDriver] Załadowano sterownik NOVITUS (domyślny)');
                break;
        }
    } catch (error) {
        console.error(`[PrintServer FiscalDriver] Błąd ładowania sterownika ${driverName}, używam NOVITUS:`, error);
        receiptModule = require('./NOVITUS_FISCALCOMMANDS/receipt_module.js');
    }
}

// Załaduj domyślny sterownik przy starcie
loadFiscalDriver('NOVITUS');

const receiptPrinter = require('./backend/paragon_niefiskalny.js');
const reportPrinter = require('./backend/raporty_niefiskalne.js');
let serverInstance = null;
const app = express();
app.use(cors()); // <-- DODAJ TĘ LINIĘ
app.use(express.json({ limit: '10mb' }));

const requestBuffer = [];
const MAX_BUFFER_SIZE = 50;
function logToBuffer(logEntry) {
    requestBuffer.unshift(logEntry);
    if (requestBuffer.length > MAX_BUFFER_SIZE) {
        requestBuffer.length = MAX_BUFFER_SIZE;
    }
}

let hostSettings = {};
let db = null; // Będzie ustawione w funkcji start()

// Endpoint do drukowania paragonów fiskalnych (Z NOWYMI LOGAMI)
app.post('/print-fiscal-receipt', async (req, res) => {
    const startTime = new Date();
    const { transaction } = req.body;
    
    // ---> LOG 1: Potwierdzenie otrzymania żądania <---
    console.log(`[PrintServer] OTRZYMANO żądanie wydruku od Gościa. Kasjer: ${transaction?.cashierName || 'B/D'}, Kwota: ${transaction?.totalAmount || 'B/D'}`);

    if (!transaction) {
    return res.status(400).json({ success: false, error: 'Brak obiektu transakcji w żądaniu.' });
}
if (!hostSettings || !hostSettings.fiscal?.fiscalPrinter) {
    // Ten błąd teraz dokładnie powie, że serwer nie ma skonfigurowanej drukarki
    return res.status(500).json({ success: false, error: 'Serwer Gospodarza nie ma załadowanych lub skonfigurowanych ustawień drukarki fiskalnej.' });
}

    // === SPRAWDZENIE LIMITU UTARGU DLA TRYBU DEMO ===
    if (IS_DEMO_MODE_PRINTSERVER && db) {
        const revenueCheck = checkDailyRevenueLimitPrintServer(db, transaction.totalAmount, true);
        if (!revenueCheck.allowed) {
            console.log(`[PrintServer DemoMode] Limit utargu fiskalnego przekroczony: ${revenueCheck.error}`);
            return res.status(400).json({ success: false, error: revenueCheck.error });
        }
    }
    // === KONIEC SPRAWDZENIA LIMITU ===

    try {
        // Załaduj odpowiedni sterownik przed drukowaniem
        const driver = hostSettings?.fiscal?.driver || 'NOVITUS';
        loadFiscalDriver(driver);
        const result = await receiptModule.printFiscalReceipt(transaction, hostSettings);
        
        if (result.success) {
            logToBuffer({
                timestamp: startTime,
                success: true,
                cashier: transaction.cashierName,
                total: transaction.totalAmount,
                fiscalNumber: result.fiscalReceiptNumber
            });
            res.json({ success: true, fiscalReceiptNumber: result.fiscalReceiptNumber });
        } else {
            throw new Error(result.error);
        }
    } catch (error) {
        // ---> LOG 2: Potwierdzenie błędu PO otrzymaniu żądania <---
        console.error(`[PrintServer] BŁĄD: Otrzymano żądanie od Gościa, ale wystąpił problem podczas przetwarzania: ${error.message}`);
        
        logToBuffer({
            timestamp: startTime,
            success: false,
            cashier: transaction.cashierName,
            total: transaction.totalAmount,
            error: error.message
        });
        res.status(500).json({ success: false, error: error.message });
    }
});

// Reszta pliku bez zmian
app.get('/ping', (req, res) => {
    res.json({ success: true, message: 'NEXUS POS Host is online.' });
});

app.get('/buffer-history', (req, res) => {
    res.json({ success: true, history: requestBuffer });
});

// Plik: printServer.js

// === POCZĄTEK NOWEGO BLOKU: Endpoint do drukowania niefiskalnego ===
app.post('/print-non-fiscal', async (req, res) => {
    const startTime = new Date();
    const printData = req.body;

    if (!printData || !hostSettings || !db) {
        return res.status(400).json({ success: false, error: 'Brakujące dane lub serwer nie został poprawnie zainicjalizowany.' });
    }

    // === SPRAWDZENIE LIMITU UTARGU DLA TRYBU DEMO (tylko dla niefiskalnych) ===
    if (IS_DEMO_MODE_PRINTSERVER && printData.transaction && !printData.transaction.isFiscal) {
        const revenueCheck = checkDailyRevenueLimitPrintServer(db, printData.transaction.totalAmount, false);
        if (!revenueCheck.allowed) {
            console.log(`[PrintServer DemoMode] Limit utargu niefiskalnego przekroczony: ${revenueCheck.error}`);
            return res.status(400).json({ success: false, error: revenueCheck.error });
        }
    }
    // === KONIEC SPRAWDZENIA LIMITU ===

    try {
        let result;
        if (printData.type) { // To jest raport
            // Dla raportów musimy ręcznie obsłużyć licznik
            let currentCounter = counters.get();
            currentCounter++;
            counters.set(currentCounter);
            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('receiptCounter', currentCounter);
            
            // Wywołujemy oryginalny moduł, który zajmie się drukowaniem
            reportPrinter(printData, hostSettings); // Zakładając, że reportPrinter jest funkcją, a nie obiektem
            result = { success: true };
        } else { // To jest paragon
            // Moduł paragonu sam zarządza licznikami, więc przekazujemy mu referencje
            result = await receiptPrinter.print(printData, db, {
                receiptCounter: counters.get(),
                setReceiptCounter: counters.set
            });
        }
        
        if (result.success) {
            res.json({ success: true });
        } else {
            throw new Error(result.error);
        }
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

function start(config) {
    if (serverInstance) stop();
    
    // Inicjalizujemy zmienne modułu
    hostSettings = config.settings;
    db = config.dbInstance;
    counters = config.counters;
    
    // Wykryj tryb demo przy starcie serwera
    IS_DEMO_MODE_PRINTSERVER = isDemoModePrintServer();
    if (IS_DEMO_MODE_PRINTSERVER) {
        console.log('[PrintServer DemoMode] ⚠️ TRYB DEMO WŁĄCZONY');
    }

    serverInstance = app.listen(config.port, '0.0.0.0', () => {
        console.log(`[PrintServer] Gospodarz aktywny. Nasłuchuje na porcie ${config.port}.`);
    });
}
function stop() {
    if (serverInstance) {
        serverInstance.close(() => {
            console.log('[PrintServer] Serwer wydruku zatrzymany.');
            serverInstance = null;
        });
    }
}

module.exports = { start, stop };