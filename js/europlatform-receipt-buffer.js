/**
 * ================================================
 * MODUŁ: Bufor Paragonów EuroPlatform
 * ================================================
 * Zapisuje paragony wysłane do EuroPlatform z porównaniem cen
 */

const EuroplatformReceiptBuffer = (() => {
    'use strict';
    
    // Bufor w pamięci (max 100 paragonów)
    const MAX_BUFFER_SIZE = 100;
    let receipts = [];
    let receiptCounter = parseInt(localStorage.getItem('ep_receipt_counter') || '0');
    
    /**
     * Dodaje paragon do bufora
     * @param {Object} data - Dane paragonu
     * @param {Array} data.items - Pozycje paragonu
     * @param {Object} data.promoResult - Wynik promocji z EuroPlatform
     * @param {Object} data.confirmPayload - Payload wysłany do confirm
     * @param {Object} data.confirmResponse - Odpowiedź z confirm
     * @param {string} data.paymentMethod - Metoda płatności
     * @param {number} data.totalBeforePromo - Suma przed promocją
     * @param {number} data.totalAfterPromo - Suma po promocji
     */
    function addReceipt(data) {
        // Prosty numer sekwencyjny
        receiptCounter++;
        localStorage.setItem('ep_receipt_counter', String(receiptCounter));
        
        // Oblicz ceny z promoResult.receiptDetails (oryginalne ceny przed rabatem)
        const promoDetails = data.promoResult?.receiptDetails || [];
        
        // Mapuj pozycje z prawidłowymi cenami
        const items = (data.items || []).map((item, idx) => {
            const promoDetail = promoDetails.find(d => parseInt(d.position) === idx + 1);
            
            // Oryginalna cena z EP (price) lub z produktu
            const priceOriginal = promoDetail 
                ? parseFloat(promoDetail.price) || 0 
                : (item.originalPrice || item.ep_original_price || item.product?.Cena_Brutto_Calculated || 0);
            
            // Finalna cena z EP (value/quantity) lub z produktu  
            const priceFinal = promoDetail 
                ? parseFloat(promoDetail.value) / (parseFloat(promoDetail.quantity) || 1)
                : (item.product?.Cena_Brutto_Calculated || 0);
            
            const quantity = item.quantity || 1;
            const discount = promoDetail ? parseFloat(promoDetail.discount) || 0 : 0;
            
            return {
                position: idx + 1,
                name: item.product?.Nazwa || item.name || 'Nieznany',
                ean: item.product?.Kod_EAN || item.ean || '',
                quantity: quantity,
                // Ceny
                priceOriginal: priceOriginal,
                priceFinal: priceFinal,
                valueOriginal: priceOriginal * quantity,
                valueFinal: priceFinal * quantity,
                // Promocja
                discount: discount,
                discountText: promoDetail?.discountText || '',
                hadPromo: discount > 0
            };
        });
        
        // Oblicz sumy
        const totalBeforePromo = items.reduce((sum, i) => sum + i.valueOriginal, 0);
        const totalAfterPromo = items.reduce((sum, i) => sum + i.valueFinal, 0);
        const totalDiscount = items.reduce((sum, i) => sum + i.discount, 0);
        
        const receipt = {
            id: String(receiptCounter),
            timestamp: new Date().toISOString(),
            displayTime: new Date().toLocaleString('pl-PL'),
            
            // Podsumowanie (obliczone poprawnie)
            totalBeforePromo: Math.round(totalBeforePromo * 100) / 100,
            totalAfterPromo: Math.round(totalAfterPromo * 100) / 100,
            totalDiscount: Math.round(totalDiscount * 100) / 100,
            paymentMethod: data.paymentMethod || 'Nieznana',
            loyaltyCard: data.loyaltyCard || null,
            
            // Pozycje
            items: items,
            
            // Surowe dane (do debugowania)
            raw: {
                promoResult: data.promoResult || null,
                confirmPayload: data.confirmPayload || null,
                confirmResponse: data.confirmResponse || null
            }
        };
        
        // Dodaj na początek
        receipts.unshift(receipt);
        
        // Ogranicz rozmiar bufora
        if (receipts.length > MAX_BUFFER_SIZE) {
            receipts = receipts.slice(0, MAX_BUFFER_SIZE);
        }
        
        // Zapisz do localStorage
        saveToStorage();
        
        console.log('[EuroplatformReceiptBuffer] Dodano paragon:', receipt.id);
        return receipt;
    }
    
    /**
     * Pobiera wszystkie paragony z bufora
     */
    function getAll() {
        return [...receipts];
    }
    
    /**
     * Pobiera paragon po ID
     */
    function getById(id) {
        return receipts.find(r => r.id === id) || null;
    }
    
    /**
     * Aktualizuje ostatni paragon w buforze (np. po potwierdzeniu EP)
     * @param {Object} data - Dane do aktualizacji (confirmPayload, confirmResponse, promoResult)
     */
    function updateLastReceipt(data) {
        if (receipts.length === 0) {
            console.warn('[EuroplatformReceiptBuffer] Brak paragonów do aktualizacji');
            return null;
        }
        
        const lastReceipt = receipts[0];
        
        if (data.confirmPayload !== undefined) {
            lastReceipt.raw.confirmPayload = data.confirmPayload;
        }
        if (data.confirmResponse !== undefined) {
            lastReceipt.raw.confirmResponse = data.confirmResponse;
        }
        if (data.promoResult !== undefined) {
            lastReceipt.raw.promoResult = data.promoResult;
        }
        
        // Zapisz do localStorage
        saveToStorage();
        
        console.log('[EuroplatformReceiptBuffer] Zaktualizowano paragon:', lastReceipt.id);
        return lastReceipt;
    }
    
    /**
     * Czyści bufor
     */
    function clear() {
        receipts = [];
        saveToStorage();
        console.log('[EuroplatformReceiptBuffer] Bufor wyczyszczony');
    }
    
    /**
     * Zapisuje do localStorage
     */
    function saveToStorage() {
        try {
            localStorage.setItem('europlatform_receipt_buffer', JSON.stringify(receipts));
        } catch (e) {
            console.warn('[EuroplatformReceiptBuffer] Błąd zapisu do localStorage:', e);
        }
    }
    
    /**
     * Ładuje z localStorage
     */
    function loadFromStorage() {
        try {
            const stored = localStorage.getItem('europlatform_receipt_buffer');
            if (stored) {
                receipts = JSON.parse(stored);
                console.log('[EuroplatformReceiptBuffer] Załadowano', receipts.length, 'paragonów');
            }
        } catch (e) {
            console.warn('[EuroplatformReceiptBuffer] Błąd odczytu z localStorage:', e);
        }
    }
    
    /**
     * Generuje klasyczną formę paragonu (tekstową)
     */
    function formatClassic(receipt) {
        const WIDTH = 44;
        const line = '-'.repeat(WIDTH);
        
        let output = [];
        output.push('='.repeat(WIDTH));
        output.push(centerText('PARAGON EUROPLATFORM', WIDTH));
        output.push('='.repeat(WIDTH));
        output.push(`ID: ${receipt.id}`);
        output.push(`Data: ${receipt.displayTime}`);
        output.push(`Karta: ${receipt.loyaltyCard || 'Brak'}`);
        output.push(line);
        
        // Pozycje
        receipt.items.forEach(item => {
            output.push(`${item.position}. ${item.name.substring(0, 30)}`);
            output.push(`   ${item.quantity} x ${item.priceOriginal.toFixed(2)} = ${item.valueOriginal.toFixed(2)} PLN`);
            if (item.hadPromo) {
                output.push(`   >>> PROMOCJA: ${item.discountText}`);
                output.push(`   >>> RABAT: -${item.discount.toFixed(2)} PLN`);
                output.push(`   >>> NOWA CENA: ${item.valueFinal.toFixed(2)} PLN`);
            }
        });
        
        output.push(line);
        output.push(padLine('PRZED PROMOCJĄ:', `${receipt.totalBeforePromo.toFixed(2)} PLN`, WIDTH));
        output.push(padLine('RABATY:', `-${receipt.totalDiscount.toFixed(2)} PLN`, WIDTH));
        output.push(padLine('DO ZAPŁATY:', `${receipt.totalAfterPromo.toFixed(2)} PLN`, WIDTH));
        output.push('='.repeat(WIDTH));
        
        return output.join('\n');
    }
    
    /**
     * Generuje JSON (sformatowany)
     */
    function formatJSON(receipt) {
        return JSON.stringify(receipt, null, 2);
    }
    
    // Pomocnicze funkcje formatowania
    function centerText(text, width) {
        const padding = Math.floor((width - text.length) / 2);
        return ' '.repeat(Math.max(0, padding)) + text;
    }
    
    function padLine(left, right, width) {
        const padding = Math.max(1, width - left.length - right.length);
        return left + ' '.repeat(padding) + right;
    }
    
    /**
     * Renderuje modal z listą paragonów
     */
    function showBufferModal() {
        // Usuń istniejący modal
        const existing = document.getElementById('ep-buffer-modal');
        if (existing) existing.remove();
        
        const modal = document.createElement('div');
        modal.id = 'ep-buffer-modal';
        modal.innerHTML = `
            <style>
                #ep-buffer-modal {
                    position: fixed;
                    top: 0; left: 0; right: 0; bottom: 0;
                    background: rgba(0,0,0,0.8);
                    z-index: 100000;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-family: 'Segoe UI', sans-serif;
                }
                .ep-buffer-content {
                    background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
                    border-radius: 16px;
                    width: 95%;
                    max-width: 1200px;
                    max-height: 90vh;
                    display: flex;
                    flex-direction: column;
                    box-shadow: 0 20px 60px rgba(0,0,0,0.5);
                    border: 1px solid rgba(255,255,255,0.1);
                }
                .ep-buffer-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 20px 25px;
                    border-bottom: 1px solid rgba(255,255,255,0.1);
                    background: rgba(0,0,0,0.2);
                    border-radius: 16px 16px 0 0;
                }
                .ep-buffer-header h2 {
                    margin: 0;
                    color: #fff;
                    font-size: 1.4em;
                }
                .ep-buffer-header .ep-close-btn {
                    background: #e74c3c;
                    border: none;
                    color: #fff;
                    width: 36px; height: 36px;
                    border-radius: 50%;
                    cursor: pointer;
                    font-size: 1.2em;
                }
                .ep-buffer-body {
                    display: flex;
                    flex: 1;
                    overflow: hidden;
                }
                .ep-buffer-list {
                    width: 350px;
                    border-right: 1px solid rgba(255,255,255,0.1);
                    overflow-y: auto;
                    background: rgba(0,0,0,0.1);
                }
                .ep-buffer-item {
                    padding: 15px;
                    border-bottom: 1px solid rgba(255,255,255,0.05);
                    cursor: pointer;
                    transition: background 0.2s;
                }
                .ep-buffer-item:hover, .ep-buffer-item.active {
                    background: rgba(52, 152, 219, 0.3);
                }
                .ep-buffer-item .time {
                    font-size: 0.8em;
                    color: rgba(255,255,255,0.5);
                }
                .ep-buffer-item .total {
                    font-size: 1.1em;
                    color: #2ecc71;
                    font-weight: bold;
                }
                .ep-buffer-item .discount {
                    font-size: 0.9em;
                    color: #f39c12;
                }
                .ep-buffer-detail {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                }
                .ep-buffer-tabs {
                    display: flex;
                    padding: 10px;
                    gap: 10px;
                    background: rgba(0,0,0,0.2);
                }
                .ep-buffer-tab {
                    padding: 8px 16px;
                    border: none;
                    background: rgba(255,255,255,0.1);
                    color: #fff;
                    border-radius: 8px;
                    cursor: pointer;
                }
                .ep-buffer-tab.active {
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                }
                .ep-buffer-view {
                    flex: 1;
                    overflow-y: auto;
                    padding: 15px;
                }
                .ep-buffer-view pre {
                    margin: 0;
                    white-space: pre-wrap;
                    font-family: 'Consolas', 'Courier New', monospace;
                    font-size: 0.85em;
                    line-height: 1.5;
                    color: #ecf0f1;
                    background: rgba(0,0,0,0.3);
                    padding: 15px;
                    border-radius: 8px;
                }
                .ep-buffer-empty {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    height: 100%;
                    color: rgba(255,255,255,0.5);
                    font-size: 1.2em;
                }
                .ep-buffer-footer {
                    padding: 15px;
                    border-top: 1px solid rgba(255,255,255,0.1);
                    display: flex;
                    justify-content: space-between;
                    background: rgba(0,0,0,0.2);
                    border-radius: 0 0 16px 16px;
                }
                .ep-buffer-footer button {
                    padding: 10px 20px;
                    border: none;
                    border-radius: 8px;
                    cursor: pointer;
                    font-weight: bold;
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                }
                .ep-buffer-footer .btn-clear {
                    background: #e74c3c;
                    color: #fff;
                }
                .ep-buffer-footer .btn-copy {
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: #fff;
                }
                .ep-buffer-footer .btn-copy:hover {
                    transform: scale(1.02);
                }
                .ep-buffer-footer .btn-copy.copied {
                    background: #27ae60;
                }
                .ep-buffer-footer .btn-close {
                    background: #3498db;
                    color: #fff;
                }
            </style>
            <div class="ep-buffer-content">
                <div class="ep-buffer-header">
                    <h2><i class="fas fa-receipt"></i> Bufor Paragonów EuroPlatform (${receipts.length})</h2>
                    <button class="ep-close-btn"><i class="fas fa-times"></i></button>
                </div>
                <div class="ep-buffer-body">
                    <div class="ep-buffer-list" id="ep-buffer-list">
                        ${receipts.length === 0 ? '<div class="ep-buffer-empty">Brak paragonów</div>' : ''}
                        ${receipts.map((r, idx) => `
                            <div class="ep-buffer-item ${idx === 0 ? 'active' : ''}" data-id="${r.id}">
                                <div class="time">${r.displayTime}</div>
                                <div class="total">${r.totalAfterPromo.toFixed(2)} PLN</div>
                                ${r.totalDiscount > 0 ? `<div class="discount">Rabat: -${r.totalDiscount.toFixed(2)} PLN</div>` : ''}
                            </div>
                        `).join('')}
                    </div>
                    <div class="ep-buffer-detail">
                        <div class="ep-buffer-tabs">
                            <button class="ep-buffer-tab active" data-view="classic">📝 Klasyczny</button>
                            <button class="ep-buffer-tab" data-view="json">{ } JSON</button>
                            <button class="ep-buffer-tab" data-view="payload">📤 Payload</button>
                            <button class="ep-buffer-tab" data-view="response">📥 Response</button>
                        </div>
                        <div class="ep-buffer-view" id="ep-buffer-view">
                            ${receipts.length > 0 ? `<pre>${formatClassic(receipts[0])}</pre>` : '<div class="ep-buffer-empty">Wybierz paragon</div>'}
                        </div>
                    </div>
                </div>
                <div class="ep-buffer-footer">
                    <button class="btn-clear"><i class="fas fa-trash"></i> Wyczyść bufor</button>
                    <div style="display: flex; gap: 10px;">
                        <button class="btn-copy"><i class="fas fa-copy"></i> Kopiuj wszystko</button>
                        <button class="btn-close"><i class="fas fa-check"></i> Zamknij</button>
                    </div>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // Event listeners
        let currentReceiptId = receipts[0]?.id || null;
        let currentView = 'classic';
        
        const updateView = () => {
            const receipt = getById(currentReceiptId);
            const viewEl = modal.querySelector('#ep-buffer-view');
            if (!receipt) {
                viewEl.innerHTML = '<div class="ep-buffer-empty">Wybierz paragon</div>';
                return;
            }
            
            let content = '';
            switch (currentView) {
                case 'classic':
                    content = formatClassic(receipt);
                    break;
                case 'json':
                    content = formatJSON(receipt);
                    break;
                case 'payload':
                    content = JSON.stringify(receipt.raw.confirmPayload, null, 2) || 'Brak danych payload';
                    break;
                case 'response':
                    content = JSON.stringify(receipt.raw.confirmResponse, null, 2) || 'Brak odpowiedzi';
                    break;
            }
            viewEl.innerHTML = `<pre>${escapeHtml(content)}</pre>`;
        };
        
        // Kliknięcie na paragon
        modal.querySelectorAll('.ep-buffer-item').forEach(item => {
            item.addEventListener('click', () => {
                modal.querySelectorAll('.ep-buffer-item').forEach(i => i.classList.remove('active'));
                item.classList.add('active');
                currentReceiptId = item.dataset.id;
                updateView();
            });
        });
        
        // Zmiana zakładki
        modal.querySelectorAll('.ep-buffer-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                modal.querySelectorAll('.ep-buffer-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                currentView = tab.dataset.view;
                updateView();
            });
        });
        
        // Zamknij
        modal.querySelector('.ep-close-btn').addEventListener('click', () => modal.remove());
        modal.querySelector('.btn-close').addEventListener('click', () => modal.remove());
        
        // Wyczyść
        modal.querySelector('.btn-clear').addEventListener('click', () => {
            if (confirm('Czy na pewno wyczyścić bufor paragonów?')) {
                clear();
                modal.remove();
                if (window.NotificationModule) {
                    NotificationModule.info('Bufor paragonów wyczyszczony', 'EuroPlatform');
                }
            }
        });
        
        // Kopiuj wszystko do schowka
        const copyBtn = modal.querySelector('.btn-copy');
        copyBtn.addEventListener('click', async () => {
            const receipt = getById(currentReceiptId);
            if (!receipt) {
                if (window.NotificationModule) {
                    NotificationModule.warning('Wybierz paragon do skopiowania', 'EuroPlatform');
                }
                return;
            }
            
            // Przygotuj pełne dane do skopiowania
            const fullData = {
                _info: `=== PARAGON EUROPLATFORM #${receipt.id} ===`,
                _exported: new Date().toISOString(),
                
                // 1. Podsumowanie
                summary: {
                    id: receipt.id,
                    timestamp: receipt.timestamp,
                    displayTime: receipt.displayTime,
                    totalBeforePromo: receipt.totalBeforePromo,
                    totalAfterPromo: receipt.totalAfterPromo,
                    totalDiscount: receipt.totalDiscount,
                    paymentMethod: receipt.paymentMethod,
                    loyaltyCard: receipt.loyaltyCard
                },
                
                // 2. Pozycje
                items: receipt.items,
                
                // 3. Klasyczna forma (tekstowa)
                classicFormat: formatClassic(receipt),
                
                // 4. Surowe dane (payload, response, promoResult)
                raw: receipt.raw
            };
            
            const textToCopy = JSON.stringify(fullData, null, 2);
            
            try {
                await navigator.clipboard.writeText(textToCopy);
                
                // Animacja sukcesu
                copyBtn.classList.add('copied');
                copyBtn.innerHTML = '<i class="fas fa-check"></i> Skopiowano!';
                
                setTimeout(() => {
                    copyBtn.classList.remove('copied');
                    copyBtn.innerHTML = '<i class="fas fa-copy"></i> Kopiuj wszystko';
                }, 2000);
                
                if (window.NotificationModule) {
                    NotificationModule.success(`Skopiowano dane paragonu #${receipt.id}`, 'EuroPlatform');
                }
            } catch (err) {
                console.error('[EuroplatformReceiptBuffer] Błąd kopiowania:', err);
                if (window.NotificationModule) {
                    NotificationModule.error('Nie udało się skopiować do schowka', 'EuroPlatform');
                }
            }
        });
        
        // Kliknięcie w tło zamyka
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.remove();
        });
    }
    
    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    // Inicjalizacja - załaduj z localStorage
    loadFromStorage();
    
    return {
        addReceipt,
        getAll,
        getById,
        updateLastReceipt,
        clear,
        formatClassic,
        formatJSON,
        showBufferModal
    };
})();

// Eksport
if (typeof window !== 'undefined') {
    window.EuroplatformReceiptBuffer = EuroplatformReceiptBuffer;
}
