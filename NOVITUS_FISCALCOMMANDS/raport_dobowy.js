// Plik: NOVITUS_FISCALCOMMANDS/raport_dobowy.js
// OSTATECZNA WERSJA FINALNA: Poprawiony ID kasjera i struktura komendy

const iconv = require('iconv-lite');
const ChecksumModule = require('./checksum.js');
const PortAccess = require('./port_access.js');

const encoding = 'cp852';

/**
 * Buduje bufor z komendą do wydruku raportu dobowego.
 * @param {string} cashierName - Imię kasjera.
 *   - Ograniczone do 10 znaków dla bezpieczeństwa protokołu.
 * @param {string} cashierId - Pełny ID kasjera z systemu (np. "cashier-1752546386690").
 *   - Zostanie automatycznie skrócony do 4 ostatnich cyfr.
 * @returns {Buffer} Bufor gotowy do wysłania.
 */
function _buildReportCommand(cashierName, cashierId) {
    // === POCZĄTEK KLUCZOWYCH ZMIAN ===

    // 1. DYNAMICZNA DATA (z poprzedniej poprawki)
    const now = new Date();
    const year = String(now.getFullYear() % 100);
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    // 2. SKRÓCENIE ID KASJERA
    // Wyciągamy ostatnie 4 cyfry z ID, aby uzyskać krótki, numeryczny identyfikator.
    // Domyślnie '0' jeśli format ID jest nieoczekiwany.
    const shortCashierId = (cashierId || '0').split('-').pop().slice(-2) || '0';
    
    // 3. OGRANICZENIE DŁUGOŚCI NAZWY KASJERA
    const shortCashierName = (cashierName || '').substring(0, 10);

    // 4. POPRAWIONA STRUKTURA PAYLOADU
    // Payload NIE zawiera już `\r` na końcu.
    const payload = `P1;${year};${month};${day}#r${shortCashierId}\r${shortCashierName}`;
    
    const checksum = ChecksumModule.calculate(payload);
    
    // 5. POPRAWIONA STRUKTURA FINALNEJ KOMENDY
    // Znak `\r` jest dodawany POZA payloadem, tuż przed sumą kontrolną.
    const fullCommand = `\x1B${payload}\r${checksum}\x1B\\`;
    
    // === KONIEC KLUCZOWYCH ZMIAN ===
    
    return iconv.encode(fullCommand, encoding);
}

/**
 * Główna funkcja wysyłająca komendę wydruku raportu dobowego.
 * (Ta funkcja pozostaje bez zmian, jest już poprawna)
 */
async function printDailyReport(settings, cashierInfo) {
    if (!PortAccess.isConnected()) {
        const comPort = settings.fiscal?.fiscalPrinter || 'nieznany port';
        return { success: false, error: `Brak połączenia z drukarką na porcie ${comPort}.` };
    }

    if (!cashierInfo || !cashierInfo.name || !cashierInfo.id) {
        return { success: false, error: 'Nie przekazano prawidłowych danych kasjera.' };
    }

    try {
        await PortAccess.sendAndReceive(Buffer.from([0x10]), "Handshake Raportu Dobowego");
        const reportBuffer = _buildReportCommand(cashierInfo.name, cashierInfo.id);
        PortAccess.sendAndReceive(reportBuffer, "Wysłanie Raportu Dobowego (Fire-and-Forget)");
        
        console.log("[Raport Dobowy] Polecenie wydruku raportu dobowego zostało wysłane do drukarki.");
        return { success: true };

    } catch (error) {
        console.error("Błąd podczas wysyłania komendy raportu dobowego:", error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    printDailyReport
};