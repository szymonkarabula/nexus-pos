// Plik: NOVITUS_FISCALCOMMANDS/wylogowanie_kasjera.js
// NOWY MODUŁ: Obsługa wylogowania kasjera na drukarce fiskalnej

const iconv = require('iconv-lite');
const ChecksumModule = require('./checksum.js');
const PortAccess = require('./port_access.js');

const encoding = 'cp852';

/**
 * Buduje bufor z komendą do wylogowania kasjera.
 * @param {string} cashierName - Imię kasjera.
 * @param {string} cashierId - Pełny ID kasjera z systemu.
 * @returns {Buffer} Bufor gotowy do wysłania.
 */
function _buildLogoutCommand(cashierName, cashierId) {
    const shortName = (cashierName || '').substring(0, 10).toUpperCase();
    const shortCashierId = (cashierId || '0').split('-').pop().slice(-3) || '0';

    // Payload do obliczenia sumy kontrolnej
    const payload = `P0#q${shortName}\r${shortCashierId}`;
    
    const checksum = ChecksumModule.calculate(payload);
    
    // Finalna komenda składana we właściwy sposób
    const fullCommand = `\x1B${payload}\r${checksum}\x1B\\`;
    
    return iconv.encode(fullCommand, encoding);
}

/**
 * Główna funkcja wysyłająca komendę wylogowania kasjera.
 * @param {object} settings - Obiekt ustawień aplikacji.
 * @param {object} cashierInfo - Obiekt z danymi kasjera.
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function logoutCashier(settings, cashierInfo) {
    if (!PortAccess.isConnected()) {
        const comPort = settings.fiscal?.fiscalPrinter || 'nieznany port';
        return { success: false, error: `Brak połączenia z drukarką na porcie ${comPort}.` };
    }

    if (!cashierInfo || !cashierInfo.name || !cashierInfo.id) {
        return { success: false, error: 'Nie przekazano prawidłowych danych kasjera.' };
    }

    try {
        await PortAccess.sendAndReceive(Buffer.from([0x10]), "Handshake Wylogowania");
        const logoutBuffer = _buildLogoutCommand(cashierInfo.name, cashierInfo.id);
        PortAccess.sendAndReceive(logoutBuffer, "Wylogowanie Kasjera (Fire-and-Forget)");
        
        console.log(`[Wylogowanie Fiskalne] Polecenie wylogowania kasjera ${cashierInfo.name} zostało wysłane.`);
        return { success: true };

    } catch (error) {
        console.error("Błąd podczas wysyłania komendy wylogowania kasjera:", error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    logoutCashier
};