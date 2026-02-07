// Plik: NOVITUS_FISCALCOMMANDS/logowanie_kasjera.js
// OSTATECZNA WERSJA FINALNA: Poprawiona struktura komendy i suma kontrolna

const iconv = require('iconv-lite');
const ChecksumModule = require('./checksum.js');
const PortAccess = require('./port_access.js');

const encoding = 'cp852';

/**
 * Buduje bufor z komendą do zalogowania kasjera.
 * @param {string} cashierName - Imię kasjera.
 * @param {string} cashierId - Pełny ID kasjera z systemu.
 * @returns {Buffer} Bufor gotowy do wysłania.
 */
function _buildLoginCommand(cashierName, cashierId) {
    const shortName = (cashierName || '').substring(0, 10).toUpperCase();
    const shortCashierId = (cashierId || '0').split('-').pop().slice(-3) || '0';

    // === POCZĄTEK KLUCZOWEJ POPRAWKI ===

    // 1. Payload do obliczenia sumy kontrolnej NIE zawiera końcowego separatora `\r`.
    const payload = `P0#p${shortName}\r${shortCashierId}`;
    
    // 2. Suma kontrolna jest teraz obliczana na poprawnych danych.
    const checksum = ChecksumModule.calculate(payload);
    
    // 3. Finalna komenda jest składana w poprawny sposób:
    //    [prefix][payload][separator \r][checksum][terminator]
    const fullCommand = `\x1B${payload}\r${checksum}\x1B\\`;
    
    // === KONIEC KLUCZOWEJ POPRAWKI ===
    
    return iconv.encode(fullCommand, encoding);
}

/**
 * Główna funkcja wysyłająca komendę logowania kasjera.
 * (Ta funkcja pozostaje bez zmian)
 */
async function loginCashier(settings, cashierInfo) {
    if (!PortAccess.isConnected()) {
        const comPort = settings.fiscal?.fiscalPrinter || 'nieznany port';
        return { success: false, error: `Brak połączenia z drukarką na porcie ${comPort}.` };
    }

    if (!cashierInfo || !cashierInfo.name || !cashierInfo.id) {
        return { success: false, error: 'Nie przekazano prawidłowych danych kasjera.' };
    }

    try {
        await PortAccess.sendAndReceive(Buffer.from([0x10]), "Handshake Logowania");
        const loginBuffer = _buildLoginCommand(cashierInfo.name, cashierInfo.id);
        await PortAccess.sendAndReceive(loginBuffer, "Logowanie Kasjera", 2000);
        
        console.log(`[Logowanie Fiskalne] Kasjer ${cashierInfo.name} został zalogowany na drukarce fiskalnej.`);
        return { success: true };

    } catch (error) {
        console.error("Błąd podczas wysyłania komendy logowania kasjera:", error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    loginCashier
};