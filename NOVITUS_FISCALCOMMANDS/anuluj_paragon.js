// Plik: NOVITUS_FISCALCOMMANDS/anuluj_paragon.js
// WERSJA ZMODYFIKOWANA: Usunięto oczekiwanie na odpowiedź (fire-and-forget)

// Importujemy tylko te moduły, które są potrzebne
const PortAccess = require('./port_access.js');

/**
 * Buduje bufor z zahardkodowaną komendą do anulowania paragonu.
 * @returns {Buffer} Bufor gotowy do wysłania.
 */
function _buildCancelCommand() {
    // Hardkodujemy DOKŁADNĄ sekwencję bajtów.
    // Sekwencja: . P  0  $  e  8  e  ESC \
    // HEX:      1b 50 30 24 65 38 65 1b 5c
    const hardcodedCommand = Buffer.from([
        0x1b, 0x50, 0x30, 0x24, 0x65, 0x38, 0x65, 0x1b, 0x5c
    ]);

    return hardcodedCommand;
}

/**
 * Główna funkcja wysyłająca komendę anulowania paragonu bez oczekiwania na odpowiedź.
 * @param {object} settings - Obiekt ustawień aplikacji.
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function cancelFiscalReceipt(settings) {
    if (!PortAccess.isConnected()) {
        const comPort = settings.fiscal?.fiscalPrinter || 'nieznany port';
        return { success: false, error: `Brak połączenia z drukarką na porcie ${comPort}.` };
    }

    try {
        // Zakładamy, że moduł PortAccess posiada metodę .send(), która tylko wysyła dane.
        // Jeśli metoda w Państwa module nazywa się inaczej (np. .write()), należy dostosować poniższy kod.

        // Ten krok może nie być konieczny, ale jest bezpiecznym "handshake"
        await PortAccess.sendOnly(Buffer.from([0x10]), "Handshake Anulowania");

        const cancelBuffer = _buildCancelCommand();
        // Wysyłamy główną komendę anulowania i nie czekamy na odpowiedź
        await PortAccess.sendOnly(cancelBuffer, "Anulowanie Paragonu (Hardcoded)");
        
        console.log("[Anulowanie] Komenda anulowania paragonu została wysłana do drukarki.");
        return { success: true };

    } catch (error) {
        // Błąd może teraz dotyczyć głównie problemów z samym wysłaniem (np. port zamknięty),
        // a nie błędu zwróconego przez drukarkę.
        console.error("Błąd podczas wysyłania komendy anulowania paragonu:", error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    cancelFiscalReceipt
};