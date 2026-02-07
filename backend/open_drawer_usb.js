/**
 * Moduł do otwierania szuflady przez USB (ESC/POS)
 * Używa tego samego mechanizmu co paragony wysokiej jakości (escpos-usb)
 * 
 * Komenda z monitora portu szeregowego: 1B 70 00 1E FF 00
 * Format: ESC p 0 RS 255 0
 */

const escpos = require('escpos');
const usb = require('escpos-usb');
escpos.USB = usb; // Powiązanie bibliotek

/**
 * Otwiera szufladę przez USB używając komendy ESC/POS
 * @param {Object} settings - Ustawienia aplikacji (może zawierać VID/PID drukarki)
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function openDrawerUSB(settings) {
    console.log('[OpenDrawerUSB] Próba otwarcia szuflady przez USB...');
    
    let device;
    let vid, pid;
    
    try {
        // Spróbuj pobrać VID/PID z ustawień lub użyj domyślnych (XP-80C)
        if (settings && settings.printer && settings.printer.vid && settings.printer.pid) {
            vid = parseInt(settings.printer.vid, 16);
            pid = parseInt(settings.printer.pid, 16);
            console.log(`[OpenDrawerUSB] Używam VID/PID z ustawień: 0x${vid.toString(16).toUpperCase()} / 0x${pid.toString(16).toUpperCase()}`);
        } else {
            // Domyślne VID/PID dla drukarki XP-80C (takie same jak w paragon_escpos.js)
            vid = 0x1FC9;
            pid = 0x2016;
            console.log(`[OpenDrawerUSB] Używam domyślnych VID/PID: 0x${vid.toString(16).toUpperCase()} / 0x${pid.toString(16).toUpperCase()}`);
        }
        
        // Utwórz urządzenie USB
        device = new escpos.USB(vid, pid);
        
    } catch (e) {
        console.error('[OpenDrawerUSB] BŁĄD: Nie można utworzyć urządzenia USB.', e);
        return { success: false, error: `Nie można znaleźć drukarki USB (VID: 0x${vid?.toString(16).toUpperCase()}, PID: 0x${pid?.toString(16).toUpperCase()}). Sprawdź podłączenie i sterowniki Zadig.` };
    }

    try {
        // Komenda ESC/POS do otwarcia szuflady z monitora portu szeregowego
        // Format: 1B 70 00 1E FF 00
        // ESC (1B) + p (70) + pin 0 (00) + RS (1E) + czas 255ms (FF) + 0 (00)
        const drawerCommand = Buffer.from([0x1B, 0x70, 0x00, 0x1E, 0xFF, 0x00]);
        
        console.log(`[OpenDrawerUSB] Komenda ESC/POS (hex): ${drawerCommand.toString('hex').toUpperCase().match(/.{1,2}/g).join(' ')}`);
        
        // Używamy Printer z escpos, aby móc wysłać surowe komendy
        const printer = new escpos.Printer(device);
        
        await new Promise((resolve, reject) => {
            device.open((err) => {
                if (err) {
                    console.error('[OpenDrawerUSB] Błąd otwarcia urządzenia USB:', err);
                    return reject(err);
                }
                
                console.log('[OpenDrawerUSB] Połączono z drukarką USB. Wysyłanie komendy otwarcia szuflady...');
                
                try {
                    // W bibliotece escpos, możemy użyć printer.buffer() do dodania surowych danych
                    // Następnie printer.close() automatycznie wyśle bufor
                    if (printer.buffer) {
                        // Dodaj komendę do bufora
                        printer.buffer(drawerCommand);
                    } else if (printer.raw && typeof printer.raw === 'function') {
                        // Alternatywnie użyj metody raw()
                        printer.raw(drawerCommand);
                    } else {
                        // Jeśli żadna metoda nie działa, spróbuj bezpośrednio przez device
                        // W escpos-usb, device ma metodę write()
                        if (device.write) {
                            device.write(drawerCommand);
                        } else {
                            throw new Error('Nie można znaleźć metody wysyłania danych do drukarki USB');
                        }
                    }
                    
                    // Zamykamy połączenie - to automatycznie wyśle bufor
                    printer.close((closeErr) => {
                        if (closeErr) {
                            console.error('[OpenDrawerUSB] Błąd zamykania urządzenia:', closeErr);
                            return reject(closeErr);
                        }
                        console.log('[OpenDrawerUSB] Komenda wysłana i połączenie zamknięte.');
                        resolve();
                    });
                } catch (writeErr) {
                    console.error('[OpenDrawerUSB] Błąd wysyłania komendy:', writeErr);
                    device.close(() => reject(writeErr));
                }
            });
        });

        console.log('[OpenDrawerUSB] SUKCES: Komenda otwarcia szuflady wysłana przez USB');
        return { success: true };

    } catch (error) {
        console.error('[OpenDrawerUSB] KRYTYCZNY BŁĄD:', error);
        
        if (device) {
            try {
                device.close();
            } catch (e) {
                // Ignoruj błędy zamykania
            }
        }
        
        return { success: false, error: error.message };
    }
}

module.exports = { openDrawerUSB };

