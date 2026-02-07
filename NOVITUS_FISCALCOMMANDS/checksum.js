// Plik: NOVITUS_FISCALCOMMANDS/checksum.js
// Moduł do obliczania sumy kontrolnej (XOR od 0xA2) dla poleceń drukarki fiskalnej.

const iconv = require('iconv-lite');

// Domyślne kodowanie używane przez drukarkę.
const DEFAULT_ENCODING = 'cp852';

/**
 * Oblicza sumę kontrolną dla podanego ciągu polecenia.
 * @param {string} commandString - Ciąg polecenia (payload) bez znaków startu (ESC) i końca (CR, checksum, ESC, \).
 * @param {string} [encoding=DEFAULT_ENCODING] - Kodowanie znaków do użycia.
 * @returns {string} 2-znakowy, heksadecymalny ciąg sumy kontrolnej (małymi literami).
 */
function calculate(commandString, encoding = DEFAULT_ENCODING) {
    // Wartość początkowa sumy kontrolnej zgodnie z dokumentacją/analizą.
    let checksum = 0xA2;

    // Konwertujemy string na bufor bajtów w odpowiednim kodowaniu.
    const buffer = iconv.encode(commandString, encoding);

    // Wykonujemy operację XOR na każdym bajcie bufora.
    for (const byte of buffer) {
        checksum ^= byte;
    }

    // Konwertujemy wynik (liczbę) na 2-znakowy string heksadecymalny,
    // dopełniając zerem z lewej, jeśli jest to konieczne (np. 'a' -> '0a').
    return checksum.toString(16).padStart(2, '0').toLowerCase();
}

// Eksportujemy funkcję, aby można było jej używać w innych plikach.
module.exports = {
    calculate
};