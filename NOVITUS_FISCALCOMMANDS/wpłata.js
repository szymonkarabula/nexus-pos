// Plik: NOVITUS_FISCALCOMMANDS/wpłata.js
// OSTATECZNA WERSJA FINALNA: Poprawiona struktura komendy

const iconv = require('iconv-lite');
const ChecksumModule = require('./checksum.js');
const PortAccess = require('./port_access.js');

const encoding = 'cp852';

/**
 * Buduje bufor z komendą wpłaty do kasy.
 * @param {number} amount - Kwota wpłaty.
 * @returns {Buffer} Bufor gotowy do wysłania.
 */
function _buildCashInCommand(amount) {
    const amountStr = String(Math.round(amount * 1)); 

    // === POCZĄTEK KLUCZOWEJ POPRAWKI ===
    // Payload do obliczenia sumy kontrolnej.
    const payload = `P0#i${amountStr}/`;
    
    const checksum = ChecksumModule.calculate(payload);
    
    // Finalna komenda jest składana w poprawny, sprawdzony sposób:
    // [prefix][payload][separator \r][checksum][terminator]
    const fullCommand = `\x1B${payload}\r${checksum}\x1B\\`;
    // === KONIEC KLUCZOWEJ POPRAWKI ===
    
    return iconv.encode(fullCommand, encoding);
}

/**
 * Główna funkcja wysyłająca komendę wpłaty.
 * (Ta funkcja pozostaje bez zmian)
 */
async function cashIn(settings, operationData) {
    if (!PortAccess.isConnected()) {
        const comPort = settings.fiscal?.fiscalPrinter || 'nieznany port';
        return { success: false, error: `Brak połączenia z drukarką na porcie ${comPort}.` };
    }

    if (!operationData || typeof operationData.amount !== 'number' || operationData.amount <= 0) {
        return { success: false, error: 'Nie przekazano prawidłowej kwoty wpłaty.' };
    }

    try {
        await PortAccess.sendAndReceive(Buffer.from([0x10]), "Handshake Wpłaty");
        const cashInBuffer = _buildCashInCommand(operationData.amount);
        PortAccess.sendAndReceive(cashInBuffer, "Wpłata do kasy (Fire-and-Forget)");
        
        console.log(`[Wpłata Fiskalna] Polecenie wpłaty ${operationData.amount} zł zostało wysłane.`);
        return { success: true };

    } catch (error) {
        console.error("Błąd podczas wysyłania komendy wpłaty:", error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    cashIn
};