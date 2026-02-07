// Plik: NOVITUS_FISCALCOMMANDS/port_access.js
// ---> OSTATECZNA, W PEŁNI UZUPEŁNIONA WERSJA <---

const { SerialPort } = require('serialport');

const PortAccess = (() => {
    let port = null;
    let isConnected = false;
    let currentPortName = null;

    const getStatus = () => ({
        isConnected: isConnected,
        portName: isConnected ? currentPortName : null
    });

    const connect = (comPort) => new Promise((resolve, reject) => {
        if (isConnected && port && port.isOpen) return resolve({ success: true });
        currentPortName = comPort;
        port = new SerialPort({
            path: currentPortName,
            baudRate: 9600,
            dataBits: 8,
            stopBits: 1,
            parity: 'none',
            autoOpen: false
        });
        port.open((err) => {
            if (err) {
                isConnected = false;
                reject(new Error(err.message.toLowerCase().includes('access is denied')
                    ? `Port ${currentPortName} jest zajęty.`
                    : err.message));
            } else {
                isConnected = true;
                port.on('close', () => { isConnected = false; port = null; });
                resolve({ success: true });
            }
        });
    });

    const disconnect = () => new Promise((resolve) => {
        if (!port || !port.isOpen) { isConnected = false; return resolve(); }
        port.close(() => { isConnected = false; port = null; resolve(); });
    });
    
    const verifyActiveConnection = () => new Promise((resolve, reject) => {
        if (!isConnected || !port) {
            return reject(new Error("Połączenie z portem COM nie jest aktywne."));
        }
        port.flush((err) => {
            if (err) {
                return reject(new Error(`Błąd czyszczenia bufora portu: ${err.message}`));
            }
            console.log('[PortAccess][Handshake] Bufor portu wyczyszczony. Wysyłanie zapytania...');
            const timeout = setTimeout(() => {
                port.removeListener('data', dataHandler);
                reject(new Error("Timeout: Drukarka nie odpowiedziała. Sprawdź, czy jest włączona i podłączona."));
            }, 2000);
            const dataHandler = (data) => {
                clearTimeout(timeout);
                port.removeListener('data', dataHandler);
                console.log('[PortAccess <- Odpowiedź Handshake]:', data.toString('hex'));
                resolve({ success: true, response: data });
            };
            port.on('data', dataHandler);
            port.write(Buffer.from([0x10]), (writeErr) => {
                if (writeErr) {
                    clearTimeout(timeout);
                    port.removeListener('data', dataHandler);
                    reject(new Error(`Błąd zapisu do portu: ${writeErr.message}`));
                }
            });
        });
    });

    // === POCZĄTEK UZUPEŁNIONEGO FRAGMENTU ===

    /**
     * Wysyła dane do portu szeregowego bez oczekiwania na odpowiedź.
     * Używane dla komend "Fire and Forget", np. wysyłanie linii paragonu.
     * @param {Buffer} buffer - Bufor z danymi do wysłania.
     * @param {string} logName - Nazwa operacji do logów.
     * @returns {Promise<{success: boolean}>}
     */
    const sendOnly = (buffer, logName = "DATA") => new Promise((resolve, reject) => {
        if (!isConnected || !port) {
            return reject(new Error("Nie można wysłać polecenia: Port nie jest połączony."));
        }

        console.log(`[PortAccess -> Wysłanie BEZ odpowiedzi] [${logName}]: ${buffer.toString('hex')}`);

        port.write(buffer, (writeErr) => {
            if (writeErr) {
                return reject(new Error(`Błąd zapisu do portu: ${writeErr.message}`));
            }
            // drain() upewnia się, że dane zostały fizycznie wysłane z bufora
            port.drain((drainErr) => {
                if (drainErr) {
                    return reject(new Error(`Błąd opróżniania bufora portu: ${drainErr.message}`));
                }
                resolve({ success: true });
            });
        });
    });

    /**
     * Wysyła dane do portu i czeka na odpowiedź.
     * Używane dla komend, które zwracają status lub dane.
     * @param {Buffer} buffer - Bufor z danymi do wysłania.
     * @param {string} logName - Nazwa operacji do logów.
     * @param {number} timeout - Czas oczekiwania na odpowiedź w milisekundach.
     * @returns {Promise<{success: boolean, response: Buffer}>}
     */
    const sendAndReceive = (buffer, logName = "DATA", timeout = 8000) => new Promise((resolve, reject) => {
        if (!isConnected || !port) {
            return reject(new Error("Nie można wysłać polecenia: Port nie jest połączony."));
        }

        console.log(`[PortAccess -> Wysłanie Z odpowiedzią] [${logName}]: ${buffer.toString('hex')}`);

        // Ustawiamy timer, który odrzuci Promise, jeśli nie będzie odpowiedzi
        const timeoutId = setTimeout(() => {
            port.removeListener('data', dataHandler); // Kluczowe: usuń listenera po timeout
            reject(new Error(`Timeout (${timeout}ms): Drukarka nie odpowiedziała na polecenie [${logName}].`));
        }, timeout);

        // Handler, który będzie nasłuchiwał na dane przychodzące z portu
        const dataHandler = (data) => {
            clearTimeout(timeoutId); // Anuluj timer
            port.removeListener('data', dataHandler); // Usuń listener, aby nie przechwycił kolejnych odpowiedzi
            console.log(`[PortAccess <- Odpowiedź] [${logName}]:`, data.toString('hex'));
            resolve({ success: true, response: data });
        };

        // Podłączamy nasz handler do zdarzenia 'data'
        port.on('data', dataHandler);

        // Wysyłamy dane
        port.write(buffer, (writeErr) => {
            if (writeErr) {
                clearTimeout(timeoutId);
                port.removeListener('data', dataHandler);
                reject(new Error(`Błąd zapisu do portu: ${writeErr.message}`));
            }
        });
    });

    // === KONIEC UZUPEŁNIONEGO FRAGMENTU ===

    return { 
        connect, 
        disconnect, 
        sendAndReceive, 
        sendOnly, 
        isConnected: () => isConnected, 
        getStatus,
        verifyActiveConnection
    };
})();

module.exports = PortAccess;