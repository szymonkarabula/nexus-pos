/**
 * ================================================
 * MODUŁ: Drukowanie Bonów przez Drukarkę Systemową
 * ================================================
 * Renderowanie bonów jako HTML czarno-biały dla drukarek termicznych
 */

const VoucherSystemPrintModule = (() => {
    'use strict';

    // =========================================
    // BARCODE GENERATION (EAN-13)
    // =========================================

    /**
     * Generuje SVG kodu kreskowego EAN-13 (czarno-biały)
     */
    function generateBarcodeSVG(code, options = {}) {
        const {
            width = 200,
            height = 50,
            fontSize = 11,
            showText = true
        } = options;

        // Upewnij się, że kod ma 13 znaków (EAN-13)
        let ean13 = code.toString().padStart(13, '0').substring(0, 13);
        
        // Wzorce kodowania EAN-13
        const L_CODES = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
        const R_CODES = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
        const FIRST_DIGIT_PATTERNS = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
        const G_CODES = L_CODES.map(code => code.split('').map(b => b === '0' ? '1' : '0').reverse().join(''));

        const firstDigit = parseInt(ean13[0]);
        const pattern = FIRST_DIGIT_PATTERNS[firstDigit];
        
        let binary = '101'; // Start guard
        
        // Koduj 6 cyfr po lewej
        for (let i = 0; i < 6; i++) {
            const digit = parseInt(ean13[i + 1]);
            if (pattern[i] === 'L') {
                binary += L_CODES[digit];
            } else {
                binary += G_CODES[digit];
            }
        }
        
        binary += '01010'; // Center guard
        
        // Koduj 6 cyfr po prawej
        for (let i = 0; i < 6; i++) {
            const digit = parseInt(ean13[i + 7]);
            binary += R_CODES[digit];
        }
        
        binary += '101'; // End guard

        // Generuj SVG
        const totalBars = binary.length;
        const actualBarWidth = Math.floor(width / totalBars);
        const actualWidth = actualBarWidth * totalBars;
        
        let bars = '';
        for (let i = 0; i < binary.length; i++) {
            if (binary[i] === '1') {
                bars += `<rect x="${i * actualBarWidth}" y="0" width="${actualBarWidth}" height="${height}" fill="black"/>`;
            }
        }

        const textY = height + fontSize + 2;
        const textElement = showText ? `<text x="${actualWidth / 2}" y="${textY}" font-family="monospace" font-size="${fontSize}" text-anchor="middle" fill="black">${ean13}</text>` : '';

        return `<svg xmlns="http://www.w3.org/2000/svg" width="${actualWidth}" height="${height + (showText ? fontSize + 5 : 0)}" viewBox="0 0 ${actualWidth} ${height + (showText ? fontSize + 5 : 0)}">${bars}${textElement}</svg>`;
    }

    // =========================================
    // VOUCHER HTML TEMPLATE (CZARNO-BIAŁY)
    // =========================================

    /**
     * Generuje HTML bonu do druku (czarno-biały dla drukarki termicznej)
     */
    function generateVoucherHTML(voucher, settings = {}) {
        const voucherSettings = settings.discountVouchers || AppState?.settings?.discountVouchers || {};
        const config = voucher.config || {};
        const company = settings.company || AppState?.settings?.company || {};

        const amount = (voucher.amount || 0).toFixed(2).replace('.', ',');
        const createdAt = voucher.created_at ? new Date(voucher.created_at).toLocaleDateString('pl-PL') : new Date().toLocaleDateString('pl-PL');
        const expiresAt = voucher.expires_at ? new Date(voucher.expires_at).toLocaleDateString('pl-PL') : '';
        const barcode = voucher.barcode || '0000000000000';

        // Nowe pola z konfiguracji
        const headerText = config.headerText || 'BON RABATOWY';
        const bodyText = config.bodyText || 'DO WYKORZYSTANIA NA ZAKUPY';
        const footerText = config.footerText || 'Bon nie podlega wymianie na gotówkę.';
        const headerImage = config.headerImage || '';

        // Warunki realizacji
        const conditions = [];
        if (config.requireLoyaltyCard) {
            conditions.push('* Wymagana karta lojalnosciowa');
        }
        if (config.minRedemptionAmount > 0) {
            conditions.push(`* Min. zakupy do realizacji: ${config.minRedemptionAmount} zl`);
        }

        // Generuj kod kreskowy SVG
        const barcodeSVG = generateBarcodeSVG(barcode, { width: 180, height: 45, showText: true });

        // Jeśli wywołujemy to dla podglądu w modalu, zwracamy tylko środek (bez <html> i <body>)
        const isPreview = true; 

        const content = `
    <div class="voucher-container" style="font-family: 'Courier New', monospace; border: 2px solid #000; padding: 10px; text-align: center; background: #fff; color: #000; width: 100%;">
        ${headerImage ? `<img src="${headerImage}" style="max-width: 100%; max-height: 100px; margin-bottom: 15px; display: block; margin-left: auto; margin-right: auto;">` : ''}
        
        <div style="border-bottom: 1px dashed #000; padding-bottom: 8px; margin-bottom: 8px;">
            <div style="font-size: 10px; letter-spacing: 2px;">* * * * * * * * * * * *</div>
            <div style="font-size: 18px; font-weight: bold; margin: 5px 0; text-transform: uppercase;">${headerText}</div>
            <div style="font-size: 10px;">${bodyText}</div>
            <div style="font-size: 10px; letter-spacing: 2px;">* * * * * * * * * * * *</div>
        </div>
        
        <div style="padding: 10px 0; border-bottom: 1px dashed #000; margin-bottom: 8px;">
            <div style="font-size: 10px; margin-bottom: 3px;">WARTOSC BONU</div>
            <div style="font-size: 28px; font-weight: bold; letter-spacing: 2px;">${amount} zl</div>
        </div>
        
        <div style="padding: 8px 0; font-size: 11px; line-height: 1.5; border-bottom: 1px dashed #000; margin-bottom: 8px;">
            Bon do wykorzystania przy nastepnych zakupach.
        </div>
        
        <div style="display: flex; justify-content: space-between; font-size: 9px; margin-bottom: 8px;">
            <div>Wystawiono: ${createdAt}</div>
            <div>Wazny do: ${expiresAt}</div>
        </div>
        
        ${conditions.length > 0 ? `
        <div style="font-size: 9px; margin-bottom: 8px; padding: 5px; border: 1px solid #000; text-align: left;">
            <div style="font-weight:bold;margin-bottom:2px;">WARUNKI:</div>
            ${conditions.join('<br>')}
        </div>
        ` : ''}
        
        <div style="text-align: center; padding: 10px 0; border-top: 1px dashed #000;">
            ${barcodeSVG}
        </div>
        
        <div style="text-align: center; font-size: 8px; margin-top: 8px; padding-top: 8px; border-top: 1px dashed #000;">
            ${company.name ? `<div style="font-weight:bold;">${company.name}</div>` : ''}
            <div>${footerText}</div>
        </div>
    </div>`;

        return content;
    }

    // =========================================
    // PRINTING
    // =========================================

    /**
     * Drukuje bon przez ESC/POS (wymuszone)
     */
    async function printVoucher(voucher, settings = null) {
        const actualSettings = settings || AppState?.settings || {};
        console.log('[VoucherPrint] Drukowanie bonu przez ESC/POS:', voucher.barcode);

        try {
            if (window.electronAPI && window.electronAPI.printVoucherPreview) {
                const result = await window.electronAPI.printVoucherPreview(voucher);
                if (result && result.success) {
                    console.log('[VoucherPrint] ✅ Bon wydrukowany pomyślnie przez ESC/POS');
                    return { success: true };
                } else {
                    throw new Error(result?.error || 'Błąd drukowania ESC/POS');
                }
            } else {
                throw new Error('Brak dostępu do funkcji drukowania ESC/POS');
            }
        } catch (error) {
            console.error('[VoucherPrint] ❌ Błąd drukowania ESC/POS:', error);
            throw error;
        }
    }

    /**
     * Fallback - nieużywany (wymuszony ESC/POS)
     */
    async function printVoucherFallback(html) {
        console.warn('[VoucherPrint] Fallback HTML pominięty - wymuszony ESC/POS');
        return { success: false, error: 'Wymuszony druk ESC/POS' };
    }

    /**
     * Pobiera podgląd HTML bonu (do wyświetlenia w iframe)
     */
    function getVoucherPreviewHTML(voucher, settings = null) {
        return generateVoucherHTML(voucher, settings || AppState?.settings || {});
    }

    // =========================================
    // VOUCHER LIFECYCLE (Firestore + lokalna baza)
    // =========================================

    /**
     * Zapisuje bon lokalnie i synchronizuje do Firestore
     */
    async function saveAndSyncVoucher(voucher) {
        try {
            // 1. Zapisz lokalnie
            if (window.electronAPI?.saveVoucher) {
                const result = await window.electronAPI.saveVoucher(voucher);
                if (!result?.success) {
                    console.error('[VoucherSync] Błąd zapisu lokalnego:', result?.error);
                    return { success: false, error: result?.error };
                }
            }
            
            // 2. Synchronizuj do Firestore (w tle)
            if (window.electronAPI?.voucherSyncToFirestore) {
                window.electronAPI.voucherSyncToFirestore(voucher)
                    .then(res => {
                        if (res?.success) {
                            console.log('[VoucherSync] ✅ Bon zsynchronizowany:', voucher.barcode);
                        } else {
                            console.warn('[VoucherSync] Offline - bon zostanie zsynchronizowany później');
                        }
                    })
                    .catch(err => console.warn('[VoucherSync] Sync error:', err));
            }
            
            return { success: true, voucher };
        } catch (error) {
            console.error('[VoucherSync] ❌ Błąd:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Pełna synchronizacja bonów (push + pull + cleanup)
     */
    async function fullSync() {
        try {
            if (window.electronAPI?.voucherFullSync) {
                const result = await window.electronAPI.voucherFullSync();
                console.log('[VoucherSync] Pełna synchronizacja:', result);
                return result;
            }
            return { success: false, error: 'Brak API' };
        } catch (error) {
            console.error('[VoucherSync] Błąd pełnej synchronizacji:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Pobiera wszystkie aktywne bony
     */
    async function getAllActiveVouchers() {
        try {
            if (window.electronAPI?.voucherGetAllActive) {
                return await window.electronAPI.voucherGetAllActive();
            }
            return [];
        } catch (error) {
            console.error('[VoucherSync] Błąd pobierania bonów:', error);
            return [];
        }
    }

    /**
     * Weryfikuje czy bon jest ważny i może być wykorzystany
     */
    async function verifyVoucher(barcode, transactionAmount = 0, hasLoyaltyCard = false) {
        try {
            // Najpierw sprawdź w lokalnej bazie
            let voucher = null;
            if (window.electronAPI?.getVoucherByBarcode) {
                voucher = await window.electronAPI.getVoucherByBarcode(barcode);
            }

            // Jeśli nie znaleziono lokalnie, wymuś synchronizację i sprawdź ponownie
            if (!voucher) {
                console.log('[VoucherVerify] Bon nie znaleziony lokalnie, synchronizuję...');
                await fullSync();
                if (window.electronAPI?.getVoucherByBarcode) {
                    voucher = await window.electronAPI.getVoucherByBarcode(barcode);
                }
            }

            if (!voucher) {
                return { valid: false, error: 'Bon nie istnieje lub został już wykorzystany' };
            }

            // Sprawdź status
            if (voucher.status !== 'active') {
                return { valid: false, error: 'Bon został już wykorzystany' };
            }

            // Sprawdź datę ważności
            if (voucher.expires_at) {
                const expiresAt = new Date(voucher.expires_at);
                if (new Date() > expiresAt) {
                    return { valid: false, error: `Bon stracił ważność ${expiresAt.toLocaleDateString('pl-PL')}` };
                }
            }

            // Sprawdź warunki realizacji
            const config = voucher.config || {};

            if (config.requireLoyaltyCard && !hasLoyaltyCard) {
                return { valid: false, error: 'Wymagana karta lojalnościowa do realizacji bonu' };
            }

            if (config.minRedemptionAmount > 0 && transactionAmount < config.minRedemptionAmount) {
                return { 
                    valid: false, 
                    error: `Minimalna kwota zakupów do realizacji bonu: ${config.minRedemptionAmount} zł (obecna: ${transactionAmount.toFixed(2)} zł)` 
                };
            }

            return { 
                valid: true, 
                voucher: voucher,
                amount: voucher.amount 
            };
        } catch (error) {
            console.error('[VoucherVerify] ❌ Błąd weryfikacji bonu:', error);
            return { valid: false, error: 'Błąd weryfikacji bonu' };
        }
    }

    /**
     * Oznacz bon jako użyty i synchronizuj zmianę
     */
    async function useVoucher(voucherId, transactionId) {
        try {
            if (window.electronAPI?.useVoucher) {
                const result = await window.electronAPI.useVoucher(voucherId, transactionId);
                if (result?.success && result?.voucher) {
                    // Synchronizuj zmianę do Firestore
                    if (window.electronAPI?.voucherSyncToFirestore) {
                        window.electronAPI.voucherSyncToFirestore(result.voucher).catch(() => {});
                    }
                }
                return result;
            }
            return { success: false, error: 'Brak API' };
        } catch (error) {
            console.error('[VoucherUse] Błąd:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Uruchom automatyczną synchronizację (wywoływane co X minut)
     */
    let _syncInterval = null;
    function startAutoSync(intervalMinutes = 5) {
        if (_syncInterval) clearInterval(_syncInterval);
        
        // Pierwsza synchronizacja po 10 sekundach od startu
        setTimeout(() => {
            fullSync().then(r => console.log('[VoucherAutoSync] Pierwsza synchronizacja:', r));
        }, 10000);
        
        // Potem co intervalMinutes minut
        _syncInterval = setInterval(() => {
            fullSync().then(r => {
                if (r?.pushed > 0 || r?.pulled > 0) {
                    console.log('[VoucherAutoSync] Synchronizacja:', r);
                }
            });
        }, intervalMinutes * 60 * 1000);
        
        console.log(`[VoucherAutoSync] ✅ Auto-sync uruchomiony co ${intervalMinutes} min`);
    }

    function stopAutoSync() {
        if (_syncInterval) {
            clearInterval(_syncInterval);
            _syncInterval = null;
        }
    }

    return {
        generateVoucherHTML,
        generateBarcodeSVG,
        printVoucher,
        getVoucherPreviewHTML,
        saveAndSyncVoucher,
        fullSync,
        getAllActiveVouchers,
        verifyVoucher,
        useVoucher,
        startAutoSync,
        stopAutoSync
    };
})();

// Eksport dla globalnego dostępu
window.VoucherSystemPrintModule = VoucherSystemPrintModule;
