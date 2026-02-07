// Plik: POSNET_FISCALCOMMANDS/receipt_module.js
// Integracja z drukarkami POSNET używając libposcmbth.dll
//
// UWAGA: Ten moduł wymaga ffi-napi, który ma problemy z kompilacją na Windows z Node.js 22
// Jeśli instalacja ffi-napi nie działa, użyj receipt_module_serial.js zamiast tego
// (używa bezpośredniej komunikacji przez SerialPort, podobnie jak NOVITUS)

const path = require('path');
const iconv = require('iconv-lite');

// Próba załadowania modułu FFI do wywoływania funkcji DLL
let ffi = null;
let libposcmbth = null;

try {
    // Używamy ffi-napi (nowsza wersja node-ffi)
    ffi = require('ffi-napi');
    const ref = require('ref-napi');
    const Struct = require('ref-struct-napi');
    
    // Ścieżka do DLL - używamy absolutnej ścieżki
    const dllPath = path.resolve(__dirname, 'dll_cmbth_lib_64bit', 'libposcmbth.dll');
    
    console.log('[POSNET] Próba załadowania DLL z ścieżki:', dllPath);
    
    // Sprawdź czy plik istnieje
    const fs = require('fs');
    if (!fs.existsSync(dllPath)) {
        throw new Error(`Plik DLL nie istnieje: ${dllPath}`);
    }
    
    // ============================================================
    // WAŻNE: Ten kod RZECZYWISCIE używa biblioteki DLL przez ffi-napi
    // ffi.Library() ładuje libposcmbth.dll i pozwala wywoływać funkcje z niego
    // ============================================================
    //
    // ALE: Definicje funkcji poniżej są PRZYKŁADOWE i bazują na:
    // 1. Typowej strukturze bibliotek POSNET (Open, Close, Print...)
    // 2. Komendach paragonu podobnych do NOVITUS (P0, P1, P5) - bo wiele drukarek używa podobnych protokołów
    //
    // MUSISZ sprawdzić dokumentację libposcmbth.dll od producenta POSNET, aby uzyskać:
    // - Dokładne nazwy funkcji (mogą być inne niż Open, Close, PrintFiscalReceipt)
    // - Dokładne sygnatury funkcji (typy parametrów i zwracane wartości)
    // - Kody błędów i ich znaczenie
    // - Format komend paragonu (może być inny niż P0/P1/P5)
    //
    // ============================================================
    libposcmbth = ffi.Library(dllPath, {
        // Przykładowe definicje - SPRAWDŹ DOKUMENTACJĘ POSNET!
        'Open': ['int', ['string']], // int Open(const char* port) - może być inna nazwa
        'Close': ['int', []], // int Close() - może być inna nazwa
        'PrintFiscalReceipt': ['int', ['string']], // int PrintFiscalReceipt(const char* data) - może być inna nazwa
        'GetStatus': ['int', ['string', 'int']], // int GetStatus(char* buffer, int bufferSize) - może być inna nazwa
        // Możliwe alternatywne nazwy funkcji (sprawdź dokumentację POSNET):
        // 'PosOpen': ['int', ['string']],
        // 'PosClose': ['int', []],
        // 'PosPrintReceipt': ['int', ['string']],
        // 'SendCommand': ['int', ['string', 'int']],
        // 'WriteData': ['int', ['string', 'int']],
    });
    
    console.log('[POSNET] Biblioteka DLL załadowana pomyślnie');
} catch (error) {
    console.warn('[POSNET] Nie można załadować biblioteki DLL:', error.message);
    console.warn('[POSNET] Upewnij się, że:');
    console.warn('  1. Zainstalowano: npm install ffi-napi ref-napi ref-struct-napi');
    console.warn('  2. Uruchomiono: npm run rebuild');
    console.warn('  3. Pliki DLL są w folderze POSNET_FISCALCOMMANDS/dll_cmbth_lib_64bit/');
    libposcmbth = null;
}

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
 * 
 * UWAGA: Komendy P0, P1, P5 są podobne do NOVITUS, bo wiele drukarek fiskalnych
 * używa podobnych protokołów. ALE format może się różnić - sprawdź dokumentację POSNET!
 * 
 * Możliwe że POSNET używa:
 * - Innych prefiksów komend (nie P0/P1/P5)
 * - Innego formatu danych
 * - Innego separatora (nie średnik)
 * - Innego kodowania
 */
function _buildReceiptCommand(transaction, settings) {
    const commands = [];
    
    // Komenda otwarcia paragonu (P0) - SPRAWDŹ czy POSNET używa tego samego formatu!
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
        
        // Format może być inny dla POSNET - sprawdź dokumentację!
        const p1Command = `P1;${name};${ptu};${quantity};${price};${total}`;
        commands.push(p1Command);
    }
    
    // Komenda zamknięcia paragonu (P5) - SPRAWDŹ format dla POSNET!
    const paymentType = transaction.paymentDetails?.paymentType || 'cash';
    const paymentCode = paymentType === 'card' ? '1' : '0'; // 0 = gotówka, 1 = karta
    const totalAmount = _formatNumberForPrinter(Math.abs(transaction.totalAmount));
    
    const p5Command = `P5;${paymentCode};${totalAmount}`;
    commands.push(p5Command);
    
    return commands.join('\r\n') + '\r';
}

/**
 * Drukuje paragon fiskalny dla drukarki POSNET
 * @param {Object} transaction - Dane transakcji
 * @param {Object} settings - Ustawienia aplikacji
 * @returns {Promise<Object>} Wynik drukowania
 */
async function printFiscalReceipt(transaction, settings) {
    try {
        console.log('[POSNET] Rozpoczynam drukowanie paragonu fiskalnego...');
        
        // Jeśli DLL nie jest załadowane, zwróć błąd
        if (!libposcmbth) {
            return { 
                success: false, 
                error: 'Biblioteka POSNET nie jest dostępna. Zainstaluj: npm install ffi-napi ref-napi ref-struct-napi' 
            };
        }
        
        // Pobierz port COM z ustawień
        const comPort = settings.fiscal?.fiscalPrinter || 'COM1';
        const portName = comPort.startsWith('COM') ? comPort : `COM${comPort}`;
        
        // Otwórz połączenie z drukarką
        console.log(`[POSNET] Próba otwarcia portu: ${portName}`);
        const openResult = libposcmbth.Open(portName);
        
        if (openResult !== 0) {
            return { 
                success: false, 
                error: `Nie można otworzyć portu ${portName}. Kod błędu: ${openResult}` 
            };
        }
        
        console.log('[POSNET] Port otwarty pomyślnie');
        
        try {
            // Buduj komendy paragonu
            const receiptData = _buildReceiptCommand(transaction, settings);
            console.log('[POSNET] Komendy paragonu:', receiptData);
            
            // Konwertuj do CP852 (kodowanie dla drukarek fiskalnych)
            const receiptBuffer = iconv.encode(receiptData, 'cp852');
            
            // Wyślij dane do drukarki
            // Uwaga: W zależności od dokumentacji DLL, może być potrzebna inna funkcja
            const printResult = libposcmbth.PrintFiscalReceipt(receiptBuffer.toString('binary'));
            
            if (printResult !== 0) {
                throw new Error(`Błąd drukowania. Kod błędu: ${printResult}`);
            }
            
            console.log('[POSNET] Paragon wydrukowany pomyślnie');
            
            // Pobierz numer paragonu (jeśli dostępne)
            let fiscalNumber = 'WYSLANO';
            try {
                const statusBuffer = Buffer.alloc(256);
                const statusResult = libposcmbth.GetStatus(statusBuffer, 256);
                if (statusResult === 0) {
                    // Parsuj numer paragonu z odpowiedzi (zależnie od formatu)
                    fiscalNumber = statusBuffer.toString('utf8').trim();
                }
            } catch (e) {
                console.warn('[POSNET] Nie można pobrać numeru paragonu:', e);
            }
            
            return { 
                success: true, 
                fiscalReceiptNumber: fiscalNumber 
            };
            
        } finally {
            // Zawsze zamknij połączenie
            libposcmbth.Close();
            console.log('[POSNET] Port zamknięty');
        }
        
    } catch (error) {
        console.error('[POSNET] Błąd drukowania:', error);
        
        // Upewnij się, że port jest zamknięty
        if (libposcmbth) {
            try {
                libposcmbth.Close();
            } catch (e) {
                console.error('[POSNET] Błąd zamykania portu:', e);
            }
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
