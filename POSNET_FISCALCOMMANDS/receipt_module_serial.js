// Plik: POSNET_FISCALCOMMANDS/receipt_module_serial.js
// Alternatywna implementacja używająca bezpośredniej komunikacji przez SerialPort
// (podobnie jak NOVITUS) - jeśli POSNET obsługuje komunikację szeregową

const { SerialPort } = require('serialport');
const iconv = require('iconv-lite');

let port = null;
let isConnected = false;

/**
 * Mapowanie stawki VAT do kodu PTU dla POSNET
 */
function _mapVatToPtu(vatRateString) {
    const rate = parseFloat(String(vatRateString).replace(',', '.'));
    if (Math.abs(rate - 23.00) < 0.1) return "A";
    if (Math.abs(rate - 8.00)  < 0.1) return "B";
    if (Math.abs(rate - 5.00)  < 0.1) return "C";
    if (Math.abs(rate - 0.00)  < 0.1) return "D";
    return "G";
}

/**
 * Formatowanie liczby dla drukarki
 */
function _formatNumberForPrinter(num) {
    const rounded = Math.round(Math.abs(num) * 100) / 100;
    return rounded.toFixed(2).replace('.', ',');
}

/**
 * Budowanie komendy paragonu dla POSNET
 * UWAGA: Format komend może się różnić - sprawdź dokumentację POSNET!
 */
function _buildReceiptCommand(transaction, settings) {
    const commands = [];
    
    // Komenda otwarcia paragonu (P0) - SPRAWDŹ format dla POSNET!
    const nip = transaction.nip || '';
    let p0Command = `P0;0;0;1;0$h`;
    if (nip && /^\d{10}$/.test(nip)) {
        p0Command += nip;
    }
    commands.push(p0Command);
    
    // Komendy pozycji (P1) - SPRAWDŹ format dla POSNET!
    for (const item of transaction.items) {
        const isNegative = item.product.Cena_Brutto_Calculated < 0;
        if (item.product.is_deposit_item === true || item.is_return_item === true || isNegative) continue;
        
        const product = item.product;
        const name = product.Nazwa.substring(0, 40).toUpperCase();
        const ptu = _mapVatToPtu(product.Stawka_VAT);
        const quantity = item.quantity;
        const price = _formatNumberForPrinter(Math.abs(product.Cena_Brutto_Calculated));
        const total = _formatNumberForPrinter(Math.abs(product.Cena_Brutto_Calculated * quantity));
        
        const p1Command = `P1;${name};${ptu};${quantity};${price};${total}`;
        commands.push(p1Command);
    }
    
    // Komenda zamknięcia paragonu (P5) - SPRAWDŹ format dla POSNET!
    const paymentType = transaction.paymentDetails?.paymentType || 'cash';
    const paymentCode = paymentType === 'card' ? '1' : '0';
    const totalAmount = _formatNumberForPrinter(Math.abs(transaction.totalAmount));
    
    const p5Command = `P5;${paymentCode};${totalAmount}`;
    commands.push(p5Command);
    
    return commands.join('\r\n') + '\r';
}

/**
 * Połączenie z drukarką przez port COM
 */
function _connectToPrinter(comPort) {
    return new Promise((resolve, reject) => {
        if (isConnected && port && port.isOpen) {
            return resolve();
        }
        
        port = new SerialPort({
            path: comPort,
            baudRate: 9600, // SPRAWDŹ prędkość dla POSNET!
            dataBits: 8,
            stopBits: 1,
            parity: 'none',
            autoOpen: false
        });
        
        port.open((err) => {
            if (err) {
                isConnected = false;
                reject(new Error(`Nie można otworzyć portu ${comPort}: ${err.message}`));
            } else {
                isConnected = true;
                port.on('close', () => { isConnected = false; port = null; });
                resolve();
            }
        });
    });
}

/**
 * Wysłanie danych do drukarki
 */
function _sendData(data) {
    return new Promise((resolve, reject) => {
        if (!port || !port.isOpen) {
            return reject(new Error('Port nie jest otwarty'));
        }
        
        port.write(data, (err) => {
            if (err) {
                reject(err);
            } else {
                port.drain(() => resolve());
            }
        });
    });
}

/**
 * Drukuje paragon fiskalny dla drukarki POSNET
 * @param {Object} transaction - Dane transakcji
 * @param {Object} settings - Ustawienia aplikacji
 * @returns {Promise<Object>} Wynik drukowania
 */
async function printFiscalReceipt(transaction, settings) {
    try {
        console.log('[POSNET Serial] Rozpoczynam drukowanie paragonu fiskalnego...');
        
        // Pobierz port COM z ustawień
        const comPort = settings.fiscal?.fiscalPrinter || 'COM1';
        const portName = comPort.startsWith('COM') ? comPort : `COM${comPort}`;
        
        // Połącz z drukarką
        await _connectToPrinter(portName);
        console.log(`[POSNET Serial] Połączono z portem ${portName}`);
        
        try {
            // Buduj komendy paragonu
            const receiptData = _buildReceiptCommand(transaction, settings);
            console.log('[POSNET Serial] Komendy paragonu:', receiptData);
            
            // Konwertuj do CP852 (kodowanie dla drukarek fiskalnych)
            const receiptBuffer = iconv.encode(receiptData, 'cp852');
            
            // Wyślij dane do drukarki
            await _sendData(receiptBuffer);
            console.log('[POSNET Serial] Paragon wysłany do drukarki');
            
            return { 
                success: true, 
                fiscalReceiptNumber: 'WYSLANO' 
            };
            
        } finally {
            // Zamknij połączenie
            if (port && port.isOpen) {
                port.close();
                isConnected = false;
                port = null;
                console.log('[POSNET Serial] Port zamknięty');
            }
        }
        
    } catch (error) {
        console.error('[POSNET Serial] Błąd drukowania:', error);
        
        // Upewnij się, że port jest zamknięty
        if (port && port.isOpen) {
            try {
                port.close();
            } catch (e) {
                console.error('[POSNET Serial] Błąd zamykania portu:', e);
            }
            isConnected = false;
            port = null;
        }
        
        return { 
            success: false, 
            error: error.message || 'Nieznany błąd podczas drukowania' 
        };
    }
}

module.exports = {
    printFiscalReceipt
};

