// Plik: NOVITUS_FISCALCOMMANDS/wypłata.js
// OSTATECZNA WERSJA FINALNA: Przywrócono kropkę jako separator dziesiętny

const iconv = require('iconv-lite');
const ChecksumModule = require('./checksum.js');
const PortAccess = require('./port_access.js');

const encoding = 'cp852';

/**
 * Buduje bufor z komendą wypłaty z kasy.
 * @param {number} amount - Kwota wypłaty.
 * @returns {Buffer} Bufor gotowy do wysłania.
 */
function _buildCashOutCommand(amount) {
    let amountStr;
    const roundedAmount = Math.round(amount * 100) / 100;

    if (roundedAmount % 1 === 0) {
        amountStr = String(roundedAmount);
    } else {
        // === POCZĄTEK KLUCZOWEJ POPRAWKI ===
        // Formatujemy do dwóch miejsc po przecinku, używając kropki.
        amountStr = roundedAmount.toFixed(2);
        // === KONIEC KLUCZOWEJ POPRAWKI ===
    }

    const payload = `P0#d${amountStr}/`;
    const checksum = ChecksumModule.calculate(payload);
    const fullCommand = `\x1B${payload}\r${checksum}\x1B\\`;
    
    return iconv.encode(fullCommand, encoding);
}

/**
 * Główna funkcja wysyłająca komendę wypłaty.
 * (Ta funkcja pozostaje bez zmian)
 */
async function cashOut(settings, operationData) {
    if (!PortAccess.isConnected()) {
        const comPort = settings.fiscal?.fiscalPrinter || 'nieznany port';
        return { success: false, error: `Brak połączenia z drukarką na porcie ${comPort}.` };
    }
    if (!operationData || typeof operationData.amount !== 'number' || operationData.amount <= 0) {
        return { success: false, error: 'Nie przekazano prawidłowej kwoty wypłaty.' };
    }
    try {
        await PortAccess.sendAndReceive(Buffer.from([0x10]), "Handshake Wypłaty");
        const cashOutBuffer = _buildCashOutCommand(operationData.amount);
        PortAccess.sendAndReceive(cashOutBuffer, "Wypłata z kasy (Fire-and-Forget)");
        console.log(`[Wypłata Fiskalna] Polecenie wypłaty ${operationData.amount} zł zostało wysłane.`);
        return { success: true };
    } catch (error) {
        console.error("Błąd podczas wysyłania komendy wypłaty:", error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    cashOut
};