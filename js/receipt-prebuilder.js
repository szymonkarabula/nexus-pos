/**
 * RECEIPT PRE-BUILDER
 * Moduł budujący szkic paragonu ESC/POS w tle podczas skanowania produktów.
 * Dzięki temu przy zatwierdzeniu płatności wystarczy tylko dodać szczegóły płatności
 * i natychmiast wysłać do drukarki.
 * 
 * Zysk czasowy: ~50-200ms przy zatwierdzeniu płatności
 */

const ReceiptPrebuilder = (() => {
    // Cache zbudowanego szkicu
    let _cachedDraft = null;
    let _cachedCartHash = null;
    let _isBuilding = false;
    
    // Konfiguracja ESC/POS
    const WIDTH = 48;
    const CODEPAGE_CP852 = 0x12;
    
    // Mapa konwersji UTF-8 -> CP852
    const UTF8_TO_CP852 = {
        'ą': 0xA5, 'Ą': 0xA4, 'ć': 0x86, 'Ć': 0x8F,
        'ę': 0xA9, 'Ę': 0xA8, 'ł': 0x88, 'Ł': 0x9D,
        'ń': 0xE4, 'Ń': 0xE3, 'ó': 0xA2, 'Ó': 0xE0,
        'ś': 0x98, 'Ś': 0x97, 'ź': 0xAB, 'Ź': 0x8D,
        'ż': 0xBE, 'Ż': 0xBD
    };
    
    function toCp852(text) {
        const result = [];
        for (const char of text) {
            if (UTF8_TO_CP852[char] !== undefined) {
                result.push(UTF8_TO_CP852[char]);
            } else if (char.charCodeAt(0) < 128) {
                result.push(char.charCodeAt(0));
            } else {
                result.push(0x3F); // ?
            }
        }
        return result;
    }
    
    /**
     * Oblicza hash koszyka do wykrywania zmian
     */
    function calculateCartHash(cartItems, settings) {
        const itemsStr = JSON.stringify(cartItems.map(i => ({
            id: i.product?.id,
            qty: i.quantity,
            price: i.product?.Cena_Brutto_Calculated
        })));
        const companyStr = settings?.fiscal?.companyData?.name || '';
        return itemsStr + companyStr;
    }
    
    /**
     * Buduje szkic paragonu w tle (bez danych płatności)
     * Wywoływane po każdym dodaniu/usunięciu produktu
     */
    function buildDraft(cartItems, settings) {
        if (_isBuilding) return;
        
        const newHash = calculateCartHash(cartItems, settings);
        if (newHash === _cachedCartHash && _cachedDraft) {
            console.log('[PreBuilder] Cache valid, skip rebuild');
            return;
        }
        
        _isBuilding = true;
        
        // Buduj w setTimeout żeby nie blokować UI
        setTimeout(() => {
            try {
                const startTime = performance.now();
                
                const buffer = [];
                const append = (bytes) => buffer.push(...bytes);
                const appendText = (text) => buffer.push(...toCp852(text));
                const newline = () => append([0x0A]);
                
                // Inicjalizacja
                append([0x1B, 0x40]);           // Reset
                append([0x1C, 0x2E]);           // Tryb standardowy
                append([0x1B, 0x74, CODEPAGE_CP852]); // Codepage CP852
                append([0x1B, 0x32]);           // Standardowe odstępy
                
                // Nagłówek
                const company = settings?.fiscal?.companyData || {};
                append([0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01]); // Center, Bold
                appendText(company.name || 'FIRMA');
                newline();
                append([0x1B, 0x45, 0x00]); // Bold off
                if (company.owner) { appendText(company.owner); newline(); }
                if (company.address) { appendText(company.address); newline(); }
                append([0x1B, 0x61, 0x00]); // Left
                
                // NIP + Numer (placeholder - będzie uzupełniony)
                const nipLine = `NIP: ${company.nip || '000-000-00-00'}`;
                const spaces1 = ' '.repeat(Math.max(0, WIDTH - nipLine.length - 5));
                appendText(nipLine + spaces1 + 'W___'); // Placeholder
                newline();
                
                // Separator + Tytuł
                append([0x1B, 0x33, 0x14]);
                appendText('-'.repeat(WIDTH));
                newline();
                append([0x1B, 0x32]);
                
                append([0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01]);
                appendText('PARAGON NIEFISKALNY');
                newline();
                append([0x1B, 0x45, 0x00, 0x1B, 0x61, 0x00]);
                
                append([0x1B, 0x33, 0x14]);
                appendText('-'.repeat(WIDTH));
                newline();
                append([0x1B, 0x32]);
                
                // Produkty
                const vatLetters = { '23.00': 'A', '23': 'A', '8.00': 'B', '8': 'B', '5.00': 'C', '5': 'C', '0.00': 'D', '0': 'D' };
                let total = 0;
                
                for (const item of cartItems) {
                    if (item.product?.is_deposit_item || item.is_return_item) continue;
                    
                    const product = item.product || {};
                    const qty = item.quantity || 1;
                    const price = product.Cena_Brutto_Calculated || 0;
                    const itemTotal = qty * price;
                    total += itemTotal;
                    
                    const vatRate = String(product.Stawka_VAT || '23');
                    const vatLetter = vatLetters[vatRate] || vatLetters[vatRate + '.00'] || 'A';
                    
                    // Formatowanie linii produktu
                    const name = (product.Nazwa || 'Produkt').toUpperCase().substring(0, 24).padEnd(24);
                    const qtyPrice = `${qty.toFixed(2).replace('.', ',')}*${price.toFixed(2).replace('.', ',')}`.padEnd(12);
                    const totalStr = itemTotal.toFixed(2).replace('.', ',') + vatLetter;
                    const spacesNeeded = Math.max(0, WIDTH - name.length - 1 - qtyPrice.length - totalStr.length);
                    
                    appendText(name + ' ' + qtyPrice + ' '.repeat(spacesNeeded) + totalStr);
                    newline();
                }
                
                // Separator + Suma
                append([0x1B, 0x33, 0x14]);
                appendText('-'.repeat(WIDTH));
                newline();
                append([0x1B, 0x32]);
                
                append([0x1B, 0x45, 0x01]);
                const totalStr = `PLN ${total.toFixed(2).replace('.', ',')}`;
                appendText('RAZEM' + ' '.repeat(WIDTH - 5 - totalStr.length) + totalStr);
                newline();
                append([0x1B, 0x45, 0x00]);
                
                append([0x1B, 0x33, 0x14]);
                appendText('-'.repeat(WIDTH));
                newline();
                append([0x1B, 0x32]);
                
                // Duża suma
                append([0x1D, 0x21, 0x11, 0x1B, 0x45, 0x01]);
                const sumStr = total.toFixed(2).replace('.', ',');
                appendText('SUMA PLN' + ' '.repeat(24 - 8 - sumStr.length) + sumStr);
                newline();
                append([0x1D, 0x21, 0x00, 0x1B, 0x45, 0x00]);
                
                // Cache
                _cachedDraft = {
                    headerBuffer: buffer,
                    total: total,
                    itemCount: cartItems.length,
                    timestamp: Date.now()
                };
                _cachedCartHash = newHash;
                
                const buildTime = performance.now() - startTime;
                console.log(`[PreBuilder] Draft built in ${buildTime.toFixed(1)}ms (${buffer.length} bytes, ${cartItems.length} items)`);
                
            } catch (e) {
                console.error('[PreBuilder] Error:', e);
            } finally {
                _isBuilding = false;
            }
        }, 10); // Małe opóźnienie żeby nie blokować UI
    }
    
    /**
     * Finalizuje paragon z danymi płatności
     * Wywoływane przy zatwierdzeniu - bardzo szybkie!
     */
    function finalize(paymentDetails, receiptNumber, cashierName) {
        const startTime = performance.now();
        
        if (!_cachedDraft) {
            console.warn('[PreBuilder] No draft cached, returning null');
            return null;
        }
        
        const buffer = [..._cachedDraft.headerBuffer];
        const append = (bytes) => buffer.push(...bytes);
        const appendText = (text) => buffer.push(...toCp852(text));
        const newline = () => append([0x0A]);
        
        // Separator
        append([0x1B, 0x33, 0x14]);
        appendText('-'.repeat(WIDTH));
        newline();
        append([0x1B, 0x32]);
        
        // Data/czas + numer
        const now = new Date();
        const dateStr = now.toLocaleDateString('pl-PL').replace(/\./g, '-');
        const timeStr = now.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
        const receiptId = `F${String(receiptNumber).padStart(4, '0')}`;
        const cashierShort = (cashierName || 'Kasjer').split(' ')[0];
        
        const leftPart = `${receiptId} #${cashierShort}`;
        const rightPart = `${dateStr} ${timeStr}`;
        appendText(leftPart + ' '.repeat(Math.max(0, WIDTH - leftPart.length - rightPart.length)) + rightPart);
        newline();
        
        // Płatność
        append([0x1B, 0x61, 0x01]);
        appendText('ROZLICZENIE PLATNOSCI:');
        newline();
        append([0x1B, 0x61, 0x00]);
        
        const paymentType = paymentDetails?.paymentType || 'cash';
        const paymentLabel = paymentType === 'card' ? 'Karta:' : 'Gotowka:';
        const amountStr = (_cachedDraft.total).toFixed(2).replace('.', ',');
        appendText(paymentLabel + ' '.repeat(WIDTH - paymentLabel.length - amountStr.length) + amountStr);
        newline();
        
        if (paymentType === 'cash' && paymentDetails?.changeGiven > 0) {
            const changeStr = paymentDetails.changeGiven.toFixed(2).replace('.', ',');
            appendText('Reszta:' + ' '.repeat(WIDTH - 7 - changeStr.length) + changeStr);
            newline();
        }
        
        // Separator + Stopka
        append([0x1B, 0x33, 0x14]);
        appendText('-'.repeat(WIDTH));
        newline();
        append([0x1B, 0x32]);
        
        append([0x1B, 0x61, 0x01]);
        appendText('Dziekujemy i zapraszamy ponownie');
        newline();
        
        // Feed + Cut
        for (let i = 0; i < 6; i++) newline();
        append([0x1D, 0x56, 0x00]);
        
        // Szuflada
        append([0x1B, 0x70, 0x00, 0x19, 0xFA]);
        
        const finalizeTime = performance.now() - startTime;
        console.log(`[PreBuilder] Finalized in ${finalizeTime.toFixed(1)}ms (${buffer.length} bytes)`);
        
        return new Uint8Array(buffer);
    }
    
    /**
     * Czyści cache (np. po zakończeniu transakcji)
     */
    function clearCache() {
        _cachedDraft = null;
        _cachedCartHash = null;
        console.log('[PreBuilder] Cache cleared');
    }
    
    /**
     * Sprawdza czy mamy gotowy draft
     */
    function hasDraft() {
        return !!_cachedDraft;
    }
    
    return {
        buildDraft,
        finalize,
        clearCache,
        hasDraft,
        toCp852
    };
})();

// Eksport dla Node.js (jeśli używane w main.js)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ReceiptPrebuilder;
}
