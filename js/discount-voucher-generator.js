/**
 * Moduł do generowania bonów rabatowych z kodem kreskowym
 */

const DiscountVoucherGenerator = (() => {
    'use strict';

    /**
     * Generuje unikalny kod kreskowy dla bonu (EAN-13 - same cyfry!)
     * @returns {string} Kod kreskowy (EAN-13 format - 13 cyfr)
     */
    function generateBarcode() {
        // Format EAN-13: 13 cyfr, zaczynamy od "2" (wewnętrzne użycie)
        const timestamp = Date.now().toString().slice(-9); // Ostatnie 9 cyfr timestampu
        const random = Math.floor(Math.random() * 100).toString().padStart(2, '0'); // 2 losowe cyfry
        
        // Połącz: 2 (prefix) + timestamp (9 cyfr) + random (2 cyfry) = 12 cyfr
        const code12 = '2' + timestamp + random;
        
        // Oblicz cyfrę kontrolną (EAN-13 checksum)
        let sum = 0;
        for (let i = 0; i < 12; i++) {
            const digit = parseInt(code12[i]);
            sum += (i % 2 === 0) ? digit : digit * 3;
        }
        const checkDigit = (10 - (sum % 10)) % 10;
        
        return code12 + checkDigit.toString();
    }

    /**
     * Tworzy bon rabatowy
     * @param {Object} options - Opcje bonu
     * @param {number} options.amount - Kwota bonu
     * @param {number} options.validityDays - Liczba dni ważności
     * @param {string} options.prefix - Prefiks kodu
     * @param {string} options.type - Typ bonu ('deposit_return', 'promotion', 'manual')
     * @param {string} options.depositReturnId - ID zwrotu kaucji (opcjonalne)
     * @returns {Promise<Object>} Obiekt bonu
     */
    async function createVoucher(options) {
        const {
            amount,
            validityDays = 30,
            type = 'manual',
            depositReturnId = null,
            createdBy = null
        } = options;

        if (!amount || amount <= 0) {
            throw new Error('Kwota bonu musi być większa od zera');
        }

        const barcode = generateBarcode(); // Generuje EAN-13 z samych cyfr
        const now = new Date();
        const expiresAt = new Date(now.getTime() + (validityDays * 24 * 60 * 60 * 1000));

        const voucher = {
            id: `voucher-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            barcode: barcode,
            amount: Math.round(amount * 100) / 100, // Zaokrąglij do 2 miejsc po przecinku
            type: type,
            status: 'active',
            created_at: now.toISOString(),
            expires_at: expiresAt.toISOString(),
            used_at: null,
            used_in_transaction: null,
            created_by: createdBy || 'system',
            deposit_return_id: depositReturnId,
            notes: type === 'deposit_return' ? 'Bon za zwrot kaucji' : null
        };

        // Zapisz bon do bazy danych
        try {
            await window.electronAPI.saveVoucher(voucher);
            console.log('[VoucherGenerator] Bon utworzony:', voucher.id);
            return voucher;
        } catch (error) {
            console.error('[VoucherGenerator] Błąd zapisu bonu:', error);
            throw error;
        }
    }

    /**
     * Generuje bon za zwrot kaucji
     * @param {number} depositAmount - Kwota zwrotu kaucji
     * @param {Object} settings - Ustawienia bonów
     * @param {string} depositReturnId - ID zwrotu kaucji
     * @returns {Promise<Object>} Obiekt bonu
     */
    async function createVoucherForDepositReturn(depositAmount, settings, depositReturnId = null) {
        const voucherSettings = settings.discountVouchers || {};
        
        if (!voucherSettings.enabledForDeposits) {
            throw new Error('Bony za zwroty kaucji są wyłączone w ustawieniach');
        }

        const minAmount = voucherSettings.minAmount || 0.01;
        if (depositAmount < minAmount) {
            throw new Error(`Kwota zwrotu (${depositAmount.toFixed(2)} zł) jest mniejsza niż minimalna kwota bonu (${minAmount.toFixed(2)} zł)`);
        }

        return await createVoucher({
            amount: depositAmount,
            validityDays: voucherSettings.validityDays || 30,
            type: 'deposit_return',
            depositReturnId: depositReturnId
        });
    }

    /**
     * Sprawdza czy bon jest ważny
     * @param {Object} voucher - Obiekt bonu
     * @returns {boolean} Czy bon jest ważny
     */
    function isVoucherValid(voucher) {
        if (voucher.status !== 'active') {
            return false;
        }

        if (voucher.used_at) {
            return false;
        }

        if (voucher.expires_at) {
            const now = new Date();
            const expiresAt = new Date(voucher.expires_at);
            if (now > expiresAt) {
                return false;
            }
        }

        return true;
    }

    /**
     * Oznacza bon jako użyty
     * @param {string} voucherId - ID bonu
     * @param {string} transactionId - ID transakcji, w której bon został użyty
     * @returns {Promise<Object>} Zaktualizowany bon
     */
    async function markVoucherAsUsed(voucherId, transactionId) {
        try {
            const result = await window.electronAPI.useVoucher(voucherId, transactionId);
            return result;
        } catch (error) {
            console.error('[VoucherGenerator] Błąd oznaczenia bonu jako użyty:', error);
            throw error;
        }
    }

    /**
     * Pobiera bon po kodzie kreskowym
     * @param {string} barcode - Kod kreskowy bonu
     * @returns {Promise<Object|null>} Obiekt bonu lub null
     */
    async function getVoucherByBarcode(barcode) {
        try {
            const voucher = await window.electronAPI.getVoucherByBarcode(barcode);
            return voucher;
        } catch (error) {
            console.error('[VoucherGenerator] Błąd pobierania bonu:', error);
            return null;
        }
    }

    return {
        generateBarcode,
        createVoucher,
        createVoucherForDepositReturn,
        isVoucherValid,
        markVoucherAsUsed,
        getVoucherByBarcode
    };
})();

// Eksport dla Node.js (jeśli używany w main.js)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = DiscountVoucherGenerator;
}

