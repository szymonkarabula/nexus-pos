// Plik: NOVITUS_FISCALCOMMANDS/szuflada.js
// MODUŁ: Obsługa otwierania szuflady kasowej dla drukarki fiskalnej NOVITUS

const iconv = require('iconv-lite');
const ChecksumModule = require('./checksum.js');
const PortAccess = require('./port_access.js');

const encoding = 'cp852';

/**
 * Buduje bufor z komendą NOVITUS do otwarcia szuflady.
 * Komenda z monitora portu szeregowego: 1b 50 31 24 64 20 41 45 1b 5c
 * Format: ESC + payload + ESC + \
 * 
 * Uwaga: Komenda używa niestandardowego formatu bez \r i checksum w środku.
 * Końcówka 1b 5c (ESC + \) może zawierać checksum wbudowany w ostatni bajt.
 * @returns {Buffer} Bufor gotowy do wysłania.
 */
function _buildOpenDrawerCommand() {
    // Dokładna komenda z monitora portu szeregowego
    // Hex: 1b 50 31 24 64 20 41 45 1b 5c
    // Format: ESC + P1$d AE + ESC + \
    const commandBytes = [0x1b, 0x50, 0x31, 0x24, 0x64, 0x20, 0x41, 0x45, 0x1b, 0x5c];
    
    return Buffer.from(commandBytes);
}

/**
 * Główna funkcja wysyłająca komendę otwarcia szuflady.
 * @param {object} settings - Obiekt ustawień aplikacji.
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function openDrawer(settings) {
    if (!PortAccess.isConnected()) {
        const comPort = settings.fiscal?.fiscalPrinter || 'nieznany port';
        return { success: false, error: `Brak połączenia z drukarką na porcie ${comPort}.` };
    }

    try {
        const drawerBuffer = _buildOpenDrawerCommand();
        PortAccess.sendAndReceive(drawerBuffer, "Otwarcie Szuflady (Fire-and-Forget)");
        
        console.log("[Szuflada] Polecenie otwarcia szuflady zostało wysłane.");
        return { success: true };

    } catch (error) {
        console.error("Błąd podczas wysyłania komendy otwarcia szuflady:", error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    openDrawer
};