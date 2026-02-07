/**
 * Split Payment Module
 * Obsługa modala podziału płatności na różne metody
 */

/**
 * Funkcja pomocnicza do obliczania efektywnego kursu wymiany
 * @param {string} currencyType - Typ waluty ('eur' lub 'usd')
 * @returns {number} - Efektywny kurs wymiany
 */
window._getEffectiveExchangeRate = function(currencyType) {
    const s = AppState.settings.exchangeRates;
    let baseRate, marginPercent;
    if (currencyType === 'eur') { 
        baseRate = s.baseEUR; 
        marginPercent = s.marginPercentEUR; 
    } else if (currencyType === 'usd') { 
        baseRate = s.baseUSD; 
        marginPercent = s.marginPercentUSD; 
    } else { 
        return 0; 
    }
    return baseRate * (1 - marginPercent / 100);
};

async function handleSplitPayment(onPaymentSuccessCallback) {
    ModalModule.hide();
    const { remaining } = AppState.currentPayment;
    const exchangeRates = AppState.settings.exchangeRates || {};
    const eurEnabled = exchangeRates.enabledEUR !== false; // domyślnie true
    const usdEnabled = exchangeRates.enabledUSD !== false; // domyślnie true
    const eurRate = eurEnabled ? _getEffectiveExchangeRate('eur') : 0;
    const usdRate = usdEnabled ? _getEffectiveExchangeRate('usd') : 0;

    const modalContent = document.createElement('div');
    modalContent.className = 'split-payment-modal';
    modalContent.innerHTML = `
        <div class="split-payment-main">
            <div class="split-payment-header">
            <div class="split-remaining-amount">
                <span class="split-remaining-label">Do podziału pozostało</span>
                <span class="split-remaining-value" id="split-remaining-display">${ShoppingCartModule.formatPrice(remaining)}</span>
            </div>
        </div>
        
        <div class="split-payment-quick-actions">
            <button type="button" class="split-quick-btn" data-action="50-50" title="Podziel po równo">
                <i class="fas fa-balance-scale"></i>
                <span>50/50</span>
            </button>
            <button type="button" class="split-quick-btn" data-action="all-cash" title="Całość gotówką">
                <i class="fas fa-money-bill-wave"></i>
                <span>Całość Gotówką</span>
            </button>
            <button type="button" class="split-quick-btn" data-action="all-card" title="Całość kartą">
                <i class="fas fa-credit-card"></i>
                <span>Całość Kartą</span>
            </button>
            <button type="button" class="split-quick-btn" data-action="clear" title="Wyczyść">
                <i class="fas fa-eraser"></i>
                <span>Wyczyść</span>
            </button>
        </div>

        <div class="split-payment-methods">
            <div class="split-method-card split-method-cash">
                <div class="split-method-header">
                    <div class="split-method-icon">
                        <i class="fas fa-money-bill-wave"></i>
                    </div>
                    <div class="split-method-info">
                        <label for="split-cash-input" class="split-method-label">Gotówka</label>
                        <span class="split-method-currency">PLN</span>
                    </div>
                </div>
                <div class="split-input-container" data-input-id="split-cash-input"></div>
                <div class="split-method-total" id="split-cash-total">0,00 zł</div>
            </div>

            <div class="split-method-card split-method-card-payment">
                <div class="split-method-header">
                    <div class="split-method-icon">
                        <i class="fas fa-credit-card"></i>
                    </div>
                    <div class="split-method-info">
                        <label for="split-card-input" class="split-method-label">Karta</label>
                        <span class="split-method-currency">PLN</span>
                    </div>
                </div>
                <div class="split-input-container" data-input-id="split-card-input"></div>
                <div class="split-method-total" id="split-card-total">${ShoppingCartModule.formatPrice(remaining)}</div>
            </div>

            ${eurEnabled ? `
            <div class="split-method-card split-method-eur" ${eurRate <= 0 ? 'style="opacity: 0.5; pointer-events: none;"' : ''}>
                <div class="split-method-header">
                    <div class="split-method-icon">
                        <i class="fas fa-euro-sign"></i>
                    </div>
                    <div class="split-method-info">
                        <label for="split-eur-input" class="split-method-label">Euro</label>
                        <span class="split-method-currency">€ (${eurRate > 0 ? eurRate.toFixed(4).replace('.',',') : 'N/A'} PLN)</span>
                    </div>
                </div>
                <div class="split-input-container" data-input-id="split-eur-input"></div>
                <div class="split-method-total" id="split-eur-total">0,00 zł</div>
            </div>
            ` : ''}

            ${usdEnabled ? `
            <div class="split-method-card split-method-usd" ${usdRate <= 0 ? 'style="opacity: 0.5; pointer-events: none;"' : ''}>
                <div class="split-method-header">
                    <div class="split-method-icon">
                        <i class="fas fa-dollar-sign"></i>
                    </div>
                    <div class="split-method-info">
                        <label for="split-usd-input" class="split-method-label">Dolar</label>
                        <span class="split-method-currency">$ (${usdRate > 0 ? usdRate.toFixed(4).replace('.',',') : 'N/A'} PLN)</span>
                    </div>
                </div>
                <div class="split-input-container" data-input-id="split-usd-input"></div>
                <div class="split-method-total" id="split-usd-total">0,00 zł</div>
            </div>
            ` : ''}
        </div>

        <div class="split-payment-summary">
            <div class="split-summary-row">
                <span class="split-summary-label">Suma wprowadzona:</span>
                <span class="split-summary-value" id="split-total-entered">0,00 zł</span>
            </div>
            <div class="split-summary-row split-summary-remaining">
                <span class="split-summary-label">Pozostało:</span>
                <span class="split-summary-value" id="split-summary-remaining">${ShoppingCartModule.formatPrice(remaining)}</span>
            </div>
        </div>
        
        <div class="split-payment-actions">
            <button class="split-action-tile split-action-cancel" id="split-cancel-btn">
                <i class="fas fa-times"></i>
                <span>Anuluj</span>
            </button>
            <button class="split-action-tile split-action-confirm" id="split-confirm-btn">
                <i class="fas fa-check"></i>
                <span>Zatwierdź Podział</span>
            </button>
        </div>
        </div>
        <div class="split-payment-numpad-sidebar" id="split-payment-numpad-sidebar"></div>
    `;

    // Funkcja przetwarzania płatności
    const processSplitPayment = () => {
        const cashAmount = parseFloat(document.getElementById('split-cash-input').value.replace(',', '.')) || 0;
        const cardAmount = parseFloat(document.getElementById('split-card-input').value.replace(',', '.')) || 0;
        const eurInputEl = document.getElementById('split-eur-input');
        const usdInputEl = document.getElementById('split-usd-input');
        const eurAmount = eurInputEl ? (parseFloat(eurInputEl.value.replace(',', '.')) || 0) : 0;
        const usdAmount = usdInputEl ? (parseFloat(usdInputEl.value.replace(',', '.')) || 0) : 0;

        const totalPaidInPln = cashAmount + cardAmount + (eurAmount * eurRate) + (usdAmount * usdRate);
        const difference = Math.abs(totalPaidInPln - remaining);

        if (difference > 0.01) {
            NotificationModule.error(`Suma wprowadzonych kwot nie zgadza się z kwotą do zapłaty. Różnica: ${ShoppingCartModule.formatPrice(difference)}`, "Błąd Walidacji");
            return;
        }

        // Dodajemy metody płatności tylko jeśli kwota jest większa od zera
        AppState.currentPayment.methods = [];
        if (cashAmount > 0) AppState.currentPayment.methods.push({ type: 'cash', amount: cashAmount, amountPLN: cashAmount });
        if (cardAmount > 0) AppState.currentPayment.methods.push({ type: 'card', amount: cardAmount, amountPLN: cardAmount });
        if (eurAmount > 0) AppState.currentPayment.methods.push({ type: 'eur', amount: eurAmount, amountPLN: eurAmount * eurRate });
        if (usdAmount > 0) AppState.currentPayment.methods.push({ type: 'usd', amount: usdAmount, amountPLN: usdAmount * usdRate });

        AppState.currentPayment.paid = AppState.currentPayment.total;
        AppState.currentPayment.remaining = 0;
        
        const modalDialog = document.getElementById('main-modal');
        // Usuń przycisk toggle przed zamknięciem modala
        if (modalDialog) {
            const modalHeader = modalDialog.querySelector('.modal-header');
            if (modalHeader) {
                const toggleButton = modalHeader.querySelector('.split-numpad-toggle-btn');
                if (toggleButton) {
                    toggleButton.remove();
                }
            }
            if (AppState.settings.appearance.showModalNumpad) {
                NumpadInputModule.cleanup(modalDialog);
            }
        }
        document.getElementById('main-modal').classList.remove('split-payment-modal-layout');
        ModalModule.hide();
        
        if (typeof window !== 'undefined' && typeof window._finalizePaymentProcess === 'function') {
            window._finalizePaymentProcess(onPaymentSuccessCallback);
        } else if (typeof _finalizePaymentProcess === 'function') {
            _finalizePaymentProcess(onPaymentSuccessCallback);
        } else {
            console.error('_finalizePaymentProcess is not defined');
            NotificationModule.error('Błąd podczas finalizacji płatności', 'Błąd');
        }
    };

    ModalModule.show({
        title: "Podziel Płatność",
        icon: 'fas fa-columns',
        customContent: modalContent,
        size: 'large',
        actions: []
    });
    
    document.getElementById('main-modal').classList.add('split-payment-modal-layout');

    // Przypisz funkcje do kafelków po wyświetleniu modala
    setTimeout(() => {
        const confirmBtn = document.getElementById('split-confirm-btn');
        const cancelBtn = document.getElementById('split-cancel-btn');
        
        if (confirmBtn) {
            confirmBtn.onclick = processSplitPayment;
        }
        if (cancelBtn) {
            cancelBtn.onclick = () => {
                AppState.currentPayment = null;
                const modalDialog = document.getElementById('main-modal');
                // Usuń przycisk toggle przed zamknięciem modala
                if (modalDialog) {
                    const modalHeader = modalDialog.querySelector('.modal-header');
                    if (modalHeader) {
                        const toggleButton = modalHeader.querySelector('.split-numpad-toggle-btn');
                        if (toggleButton) {
                            toggleButton.remove();
                        }
                    }
                    if (AppState.settings.appearance.showModalNumpad) {
                        NumpadInputModule.cleanup(modalDialog);
                    }
                }
                document.getElementById('main-modal').classList.remove('split-payment-modal-layout');
                ModalModule.hide();
            };
        }
    }, 50);

    // Inicjalizacja numpada i dodanie przycisku toggle
    const modalDialog = document.getElementById('main-modal');
    
    // onShown callback
    setTimeout(() => {
        // Utwórz inputy używając nowego modułu
            const cashContainer = modalContent.querySelector('[data-input-id="split-cash-input"]');
            const cardContainer = modalContent.querySelector('[data-input-id="split-card-input"]');
            const eurContainer = eurEnabled ? modalContent.querySelector('[data-input-id="split-eur-input"]') : null;
            const usdContainer = usdEnabled ? modalContent.querySelector('[data-input-id="split-usd-input"]') : null;
            
            const cashInput = NumpadInputModule.createInput('split-cash-input', '0,00', '0,00');
            cashInput.className = 'split-amount-input numpad-input-modern';
            cashContainer.appendChild(cashInput);
            
            const cardInput = NumpadInputModule.createInput('split-card-input', '0,00', remaining.toFixed(2).replace('.',','));
            cardInput.className = 'split-amount-input numpad-input-modern';
            cardContainer.appendChild(cardInput);
            
            let eurInput = null;
            let usdInput = null;
            
            if (eurContainer) {
                eurInput = NumpadInputModule.createInput('split-eur-input', '0,00', '0,00');
                eurInput.className = 'split-amount-input numpad-input-modern';
                if (eurRate <= 0) eurInput.disabled = true;
                eurContainer.appendChild(eurInput);
            }
            
            if (usdContainer) {
                usdInput = NumpadInputModule.createInput('split-usd-input', '0,00', '0,00');
                usdInput.className = 'split-amount-input numpad-input-modern';
                if (usdRate <= 0) usdInput.disabled = true;
                usdContainer.appendChild(usdInput);
            }
            
            const remainingDisplay = document.getElementById('split-remaining-display');
            const totalEnteredDisplay = document.getElementById('split-total-entered');
            const summaryRemainingDisplay = document.getElementById('split-summary-remaining');
            const cashTotalDisplay = document.getElementById('split-cash-total');
            const cardTotalDisplay = document.getElementById('split-card-total');
            const eurTotalDisplay = eurEnabled ? document.getElementById('split-eur-total') : null;
            const usdTotalDisplay = usdEnabled ? document.getElementById('split-usd-total') : null;
            
            const updateDisplay = () => {
                const cashVal = parseFloat(cashInput.value.replace(',', '.')) || 0;
                const cardVal = parseFloat(cardInput.value.replace(',', '.')) || 0;
                const eurVal = eurInput ? (parseFloat(eurInput.value.replace(',', '.')) || 0) : 0;
                const usdVal = usdInput ? (parseFloat(usdInput.value.replace(',', '.')) || 0) : 0;

                const eurInPln = eurVal * eurRate;
                const usdInPln = usdVal * usdRate;
                const totalPaid = cashVal + cardVal + eurInPln + usdInPln;
                const remainingAmount = remaining - totalPaid;

                // Update individual totals
                cashTotalDisplay.textContent = ShoppingCartModule.formatPrice(cashVal);
                cardTotalDisplay.textContent = ShoppingCartModule.formatPrice(cardVal);
                if (eurTotalDisplay) eurTotalDisplay.textContent = ShoppingCartModule.formatPrice(eurInPln);
                if (usdTotalDisplay) usdTotalDisplay.textContent = ShoppingCartModule.formatPrice(usdInPln);

                // Update summary
                totalEnteredDisplay.textContent = ShoppingCartModule.formatPrice(totalPaid);
                remainingDisplay.textContent = ShoppingCartModule.formatPrice(Math.max(0, remainingAmount));
                summaryRemainingDisplay.textContent = ShoppingCartModule.formatPrice(Math.max(0, remainingAmount));

                // Visual feedback
                const isComplete = Math.abs(remainingAmount) < 0.01;
                const isOverpaid = remainingAmount < -0.01;
                
                remainingDisplay.className = 'split-remaining-value' + (isComplete ? ' split-complete' : isOverpaid ? ' split-overpaid' : '');
                summaryRemainingDisplay.className = 'split-summary-value' + (isComplete ? ' split-complete' : isOverpaid ? ' split-overpaid' : '');
            };
            
            const recalculateSplit = (updatedInputId) => {
                const remainingPln = remaining;
                let cashVal = parseFloat(cashInput.value.replace(',', '.')) || 0;
                let cardVal = parseFloat(cardInput.value.replace(',', '.')) || 0;
                let eurVal = eurInput ? (parseFloat(eurInput.value.replace(',', '.')) || 0) : 0;
                let usdVal = usdInput ? (parseFloat(usdInput.value.replace(',', '.')) || 0) : 0;

                const eurInPln = eurVal * eurRate;
                const usdInPln = usdVal * usdRate;
                
                let totalPaid = cashVal + cardVal + eurInPln + usdInPln;
                let difference = remainingPln - totalPaid;

                // Smart auto-fill: distribute difference to the most appropriate field
                if (Math.abs(difference) > 0.01) {
                    if (updatedInputId === 'split-cash-input') {
                        cardVal = window.roundToTwoDecimals(cardVal + difference);
                        if (cardVal < 0) {
                            cashVal = window.roundToTwoDecimals(cashVal + cardVal);
                            cardVal = 0;
                        }
                        cardInput.value = cardVal.toFixed(2).replace('.', ',');
                    } else if (updatedInputId === 'split-card-input') {
                        cashVal = window.roundToTwoDecimals(cashVal + difference);
                        if (cashVal < 0) {
                            cardVal = window.roundToTwoDecimals(cardVal + cashVal);
                            cashVal = 0;
                        }
                        cashInput.value = cashVal.toFixed(2).replace('.', ',');
                    } else if (updatedInputId === 'split-eur-input' && eurInput) {
                        cardVal = window.roundToTwoDecimals(cardVal + difference);
                        if (cardVal < 0) {
                            eurVal = window.roundToTwoDecimals(eurVal + (cardVal / eurRate));
                            cardVal = 0;
                            eurInput.value = eurVal.toFixed(2).replace('.', ',');
                        }
                        cardInput.value = cardVal.toFixed(2).replace('.', ',');
                    } else if (updatedInputId === 'split-usd-input' && usdInput) {
                        cardVal = window.roundToTwoDecimals(cardVal + difference);
                        if (cardVal < 0) {
                            usdVal = window.roundToTwoDecimals(usdVal + (cardVal / usdRate));
                            cardVal = 0;
                            usdInput.value = usdVal.toFixed(2).replace('.', ',');
                        }
                        cardInput.value = cardVal.toFixed(2).replace('.', ',');
                    }
                }
                
                updateDisplay();
            };

            // Quick action buttons
            const quickActionButtons = modalContent.querySelectorAll('.split-quick-btn');
            quickActionButtons.forEach(btn => {
                btn.addEventListener('click', () => {
                    const action = btn.dataset.action;
                    const halfAmount = (remaining / 2).toFixed(2).replace('.', ',');
                    
                    switch(action) {
                        case '50-50':
                            cashInput.value = halfAmount;
                            cardInput.value = halfAmount;
                            if (eurInput) eurInput.value = '0,00';
                            if (usdInput) usdInput.value = '0,00';
                            break;
                        case 'all-cash':
                            cashInput.value = remaining.toFixed(2).replace('.', ',');
                            cardInput.value = '0,00';
                            if (eurInput) eurInput.value = '0,00';
                            if (usdInput) usdInput.value = '0,00';
                            break;
                        case 'all-card':
                            cashInput.value = '0,00';
                            cardInput.value = remaining.toFixed(2).replace('.', ',');
                            if (eurInput) eurInput.value = '0,00';
                            if (usdInput) usdInput.value = '0,00';
                            break;
                        case 'clear':
                            cashInput.value = '0,00';
                            cardInput.value = remaining.toFixed(2).replace('.', ',');
                            if (eurInput) eurInput.value = '0,00';
                            if (usdInput) usdInput.value = '0,00';
                            break;
                    }
                    updateDisplay();
                });
            });

            cashInput.addEventListener('input', () => {
                recalculateSplit('split-cash-input');
                updateDisplay();
            });
            cardInput.addEventListener('input', () => {
                recalculateSplit('split-card-input');
                updateDisplay();
            });
            if (eurInput) {
                eurInput.addEventListener('input', () => {
                    recalculateSplit('split-eur-input');
                    updateDisplay();
                });
            }
            if (usdInput) {
                usdInput.addEventListener('input', () => {
                    recalculateSplit('split-usd-input');
                    updateDisplay();
                });
            }
            
            // Initial display update
            updateDisplay();

            // Inicjalizacja numpada w bocznej części modala
            const numpadSidebar = modalContent.querySelector('#split-payment-numpad-sidebar');
            const modalDialog = document.getElementById('main-modal');
            let numpadVisible = AppState.settings.appearance.showModalNumpad;
            
            if (numpadVisible && numpadSidebar) {
                const numpad = NumpadInputModule.createNumpad('split-cash-input');
                numpadSidebar.appendChild(numpad);
                modalContent.classList.add('has-numpad');
                
                setTimeout(() => {
                    if (modalDialog) {
                        NumpadInputModule.initForModal(modalDialog);
                    }
                }, 100);
                
                const numpadGrid = numpad.querySelector('.numpad-modern-grid');
                if (numpadGrid) {
                    const setupFocusListener = (input, inputId) => {
                        input.addEventListener('click', () => {
                            numpadGrid.dataset.targetInput = inputId;
                            numpadGrid.dataset.overwriteMode = 'true';
                        });
                    };
                    setupFocusListener(cashInput, 'split-cash-input');
                    setupFocusListener(cardInput, 'split-card-input');
                    if (eurInput) setupFocusListener(eurInput, 'split-eur-input');
                    if (usdInput) setupFocusListener(usdInput, 'split-usd-input');
                }
            } else if (numpadSidebar) {
                numpadSidebar.style.display = 'none';
            }
            
            if (modalDialog && AppState.settings.appearance.showModalNumpad) {
                // Dodatkowe opóźnienie dla przycisku toggle, aby upewnić się, że modal jest w pełni wyrenderowany
                setTimeout(() => {
                    const modalHeader = modalDialog.querySelector('.modal-header');
                    if (modalHeader) {
                        // Sprawdź czy przycisk już istnieje - jeśli tak, usuń go
                        const existingToggle = modalHeader.querySelector('.split-numpad-toggle-btn');
                        if (existingToggle) {
                            existingToggle.remove();
                        }
                        
                        const toggleButton = document.createElement('button');
                        toggleButton.className = 'split-numpad-toggle-btn';
                        toggleButton.innerHTML = '<i class="fas fa-chevron-right"></i>';
                        toggleButton.title = 'Pokaż/Ukryj numpad';
                        toggleButton.setAttribute('aria-label', 'Toggle numpad');
                        
                        toggleButton.addEventListener('click', (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            
                            // Pobierz elementy bezpośrednio z DOM
                            const currentModalDialog = document.getElementById('main-modal');
                            const currentNumpadSidebar = currentModalDialog ? currentModalDialog.querySelector('#split-payment-numpad-sidebar') : null;
                            const currentModalContent = currentModalDialog ? currentModalDialog.querySelector('.split-payment-modal') : null;
                            
                            if (currentNumpadSidebar && currentModalContent) {
                                const isCurrentlyVisible = currentNumpadSidebar.style.display !== 'none' && 
                                                           currentNumpadSidebar.offsetParent !== null;
                                const icon = toggleButton.querySelector('i');
                                
                                if (isCurrentlyVisible) {
                                    // Ukryj numpad
                                    currentNumpadSidebar.style.display = 'none';
                                    currentModalContent.classList.remove('has-numpad');
                                    toggleButton.classList.remove('active');
                                    if (icon) icon.className = 'fas fa-chevron-left';
                                } else {
                                    // Pokaż numpad
                                    currentNumpadSidebar.style.display = 'flex';
                                    currentModalContent.classList.add('has-numpad');
                                    toggleButton.classList.add('active');
                                    if (icon) icon.className = 'fas fa-chevron-right';
                                    setTimeout(() => {
                                        if (currentModalDialog) {
                                            NumpadInputModule.initForModal(currentModalDialog);
                                        }
                                    }, 50);
                                }
                            }
                        });
                        
                        modalHeader.style.position = 'relative';
                        modalHeader.appendChild(toggleButton);
                        
                        if (numpadVisible) {
                            toggleButton.classList.add('active');
                            toggleButton.querySelector('i').className = 'fas fa-chevron-right';
                        } else {
                            toggleButton.querySelector('i').className = 'fas fa-chevron-left';
                        }
                    }
                }, 50);
            }
    }, 100);
}



/**
 * Funkcja pomocnicza do obliczania efektywnego kursu wymiany
 * @param {string} currencyType - Typ waluty ('eur' lub 'usd')
 * @returns {number} - Efektywny kurs wymiany
 */
window._getEffectiveExchangeRate = function(currencyType) {
    const s = AppState.settings.exchangeRates;
    let baseRate, marginPercent;
    if (currencyType === 'eur') { 
        baseRate = s.baseEUR; 
        marginPercent = s.marginPercentEUR; 
    } else if (currencyType === 'usd') { 
        baseRate = s.baseUSD; 
        marginPercent = s.marginPercentUSD; 
    } else { 
        return 0; 
    }
    return baseRate * (1 - marginPercent / 100);
};

async function handleSplitPayment(onPaymentSuccessCallback) {
    ModalModule.hide();
    const { remaining } = AppState.currentPayment;
    const exchangeRates = AppState.settings.exchangeRates || {};
    const eurEnabled = exchangeRates.enabledEUR !== false; // domyślnie true
    const usdEnabled = exchangeRates.enabledUSD !== false; // domyślnie true
    const eurRate = eurEnabled ? _getEffectiveExchangeRate('eur') : 0;
    const usdRate = usdEnabled ? _getEffectiveExchangeRate('usd') : 0;

    const modalContent = document.createElement('div');
    modalContent.className = 'split-payment-modal';
    modalContent.innerHTML = `
        <div class="split-payment-main">
            <div class="split-payment-header">
            <div class="split-remaining-amount">
                <span class="split-remaining-label">Do podziału pozostało</span>
                <span class="split-remaining-value" id="split-remaining-display">${ShoppingCartModule.formatPrice(remaining)}</span>
            </div>
        </div>
        
        <div class="split-payment-quick-actions">
            <button type="button" class="split-quick-btn" data-action="50-50" title="Podziel po równo">
                <i class="fas fa-balance-scale"></i>
                <span>50/50</span>
            </button>
            <button type="button" class="split-quick-btn" data-action="all-cash" title="Całość gotówką">
                <i class="fas fa-money-bill-wave"></i>
                <span>Całość Gotówką</span>
            </button>
            <button type="button" class="split-quick-btn" data-action="all-card" title="Całość kartą">
                <i class="fas fa-credit-card"></i>
                <span>Całość Kartą</span>
            </button>
            <button type="button" class="split-quick-btn" data-action="clear" title="Wyczyść">
                <i class="fas fa-eraser"></i>
                <span>Wyczyść</span>
            </button>
        </div>

        <div class="split-payment-methods">
            <div class="split-method-card split-method-cash">
                <div class="split-method-header">
                    <div class="split-method-icon">
                        <i class="fas fa-money-bill-wave"></i>
                    </div>
                    <div class="split-method-info">
                        <label for="split-cash-input" class="split-method-label">Gotówka</label>
                        <span class="split-method-currency">PLN</span>
                    </div>
                </div>
                <div class="split-input-container" data-input-id="split-cash-input"></div>
                <div class="split-method-total" id="split-cash-total">0,00 zł</div>
            </div>

            <div class="split-method-card split-method-card-payment">
                <div class="split-method-header">
                    <div class="split-method-icon">
                        <i class="fas fa-credit-card"></i>
                    </div>
                    <div class="split-method-info">
                        <label for="split-card-input" class="split-method-label">Karta</label>
                        <span class="split-method-currency">PLN</span>
                    </div>
                </div>
                <div class="split-input-container" data-input-id="split-card-input"></div>
                <div class="split-method-total" id="split-card-total">${ShoppingCartModule.formatPrice(remaining)}</div>
            </div>

            ${eurEnabled ? `
            <div class="split-method-card split-method-eur" ${eurRate <= 0 ? 'style="opacity: 0.5; pointer-events: none;"' : ''}>
                <div class="split-method-header">
                    <div class="split-method-icon">
                        <i class="fas fa-euro-sign"></i>
                    </div>
                    <div class="split-method-info">
                        <label for="split-eur-input" class="split-method-label">Euro</label>
                        <span class="split-method-currency">€ (${eurRate > 0 ? eurRate.toFixed(4).replace('.',',') : 'N/A'} PLN)</span>
                    </div>
                </div>
                <div class="split-input-container" data-input-id="split-eur-input"></div>
                <div class="split-method-total" id="split-eur-total">0,00 zł</div>
            </div>
            ` : ''}

            ${usdEnabled ? `
            <div class="split-method-card split-method-usd" ${usdRate <= 0 ? 'style="opacity: 0.5; pointer-events: none;"' : ''}>
                <div class="split-method-header">
                    <div class="split-method-icon">
                        <i class="fas fa-dollar-sign"></i>
                    </div>
                    <div class="split-method-info">
                        <label for="split-usd-input" class="split-method-label">Dolar</label>
                        <span class="split-method-currency">$ (${usdRate > 0 ? usdRate.toFixed(4).replace('.',',') : 'N/A'} PLN)</span>
                    </div>
                </div>
                <div class="split-input-container" data-input-id="split-usd-input"></div>
                <div class="split-method-total" id="split-usd-total">0,00 zł</div>
            </div>
            ` : ''}
        </div>

        <div class="split-payment-summary">
            <div class="split-summary-row">
                <span class="split-summary-label">Suma wprowadzona:</span>
                <span class="split-summary-value" id="split-total-entered">0,00 zł</span>
            </div>
            <div class="split-summary-row split-summary-remaining">
                <span class="split-summary-label">Pozostało:</span>
                <span class="split-summary-value" id="split-summary-remaining">${ShoppingCartModule.formatPrice(remaining)}</span>
            </div>
        </div>
        
        <div class="split-payment-actions">
            <button class="split-action-tile split-action-cancel" id="split-cancel-btn">
                <i class="fas fa-times"></i>
                <span>Anuluj</span>
            </button>
            <button class="split-action-tile split-action-confirm" id="split-confirm-btn">
                <i class="fas fa-check"></i>
                <span>Zatwierdź Podział</span>
            </button>
        </div>
        </div>
        <div class="split-payment-numpad-sidebar" id="split-payment-numpad-sidebar"></div>
    `;

    // Funkcja przetwarzania płatności
    const processSplitPayment = () => {
        const cashAmount = parseFloat(document.getElementById('split-cash-input').value.replace(',', '.')) || 0;
        const cardAmount = parseFloat(document.getElementById('split-card-input').value.replace(',', '.')) || 0;
        const eurInputEl = document.getElementById('split-eur-input');
        const usdInputEl = document.getElementById('split-usd-input');
        const eurAmount = eurInputEl ? (parseFloat(eurInputEl.value.replace(',', '.')) || 0) : 0;
        const usdAmount = usdInputEl ? (parseFloat(usdInputEl.value.replace(',', '.')) || 0) : 0;

        const totalPaidInPln = cashAmount + cardAmount + (eurAmount * eurRate) + (usdAmount * usdRate);
        const difference = Math.abs(totalPaidInPln - remaining);

        if (difference > 0.01) {
            NotificationModule.error(`Suma wprowadzonych kwot nie zgadza się z kwotą do zapłaty. Różnica: ${ShoppingCartModule.formatPrice(difference)}`, "Błąd Walidacji");
            return;
        }

        // Dodajemy metody płatności tylko jeśli kwota jest większa od zera
        AppState.currentPayment.methods = [];
        if (cashAmount > 0) AppState.currentPayment.methods.push({ type: 'cash', amount: cashAmount, amountPLN: cashAmount });
        if (cardAmount > 0) AppState.currentPayment.methods.push({ type: 'card', amount: cardAmount, amountPLN: cardAmount });
        if (eurAmount > 0) AppState.currentPayment.methods.push({ type: 'eur', amount: eurAmount, amountPLN: eurAmount * eurRate });
        if (usdAmount > 0) AppState.currentPayment.methods.push({ type: 'usd', amount: usdAmount, amountPLN: usdAmount * usdRate });

        AppState.currentPayment.paid = AppState.currentPayment.total;
        AppState.currentPayment.remaining = 0;
        
        const modalDialog = document.getElementById('main-modal');
        // Usuń przycisk toggle przed zamknięciem modala
        if (modalDialog) {
            const modalHeader = modalDialog.querySelector('.modal-header');
            if (modalHeader) {
                const toggleButton = modalHeader.querySelector('.split-numpad-toggle-btn');
                if (toggleButton) {
                    toggleButton.remove();
                }
            }
            if (AppState.settings.appearance.showModalNumpad) {
                NumpadInputModule.cleanup(modalDialog);
            }
        }
        document.getElementById('main-modal').classList.remove('split-payment-modal-layout');
        ModalModule.hide();
        
        if (typeof window !== 'undefined' && typeof window._finalizePaymentProcess === 'function') {
            window._finalizePaymentProcess(onPaymentSuccessCallback);
        } else if (typeof _finalizePaymentProcess === 'function') {
            _finalizePaymentProcess(onPaymentSuccessCallback);
        } else {
            console.error('_finalizePaymentProcess is not defined');
            NotificationModule.error('Błąd podczas finalizacji płatności', 'Błąd');
        }
    };

    ModalModule.show({
        title: "Podziel Płatność",
        icon: 'fas fa-columns',
        customContent: modalContent,
        size: 'large',
        actions: []
    });
    
    document.getElementById('main-modal').classList.add('split-payment-modal-layout');

    // Przypisz funkcje do kafelków po wyświetleniu modala
    setTimeout(() => {
        const confirmBtn = document.getElementById('split-confirm-btn');
        const cancelBtn = document.getElementById('split-cancel-btn');
        
        if (confirmBtn) {
            confirmBtn.onclick = processSplitPayment;
        }
        if (cancelBtn) {
            cancelBtn.onclick = () => {
                AppState.currentPayment = null;
                const modalDialog = document.getElementById('main-modal');
                // Usuń przycisk toggle przed zamknięciem modala
                if (modalDialog) {
                    const modalHeader = modalDialog.querySelector('.modal-header');
                    if (modalHeader) {
                        const toggleButton = modalHeader.querySelector('.split-numpad-toggle-btn');
                        if (toggleButton) {
                            toggleButton.remove();
                        }
                    }
                    if (AppState.settings.appearance.showModalNumpad) {
                        NumpadInputModule.cleanup(modalDialog);
                    }
                }
                document.getElementById('main-modal').classList.remove('split-payment-modal-layout');
                ModalModule.hide();
            };
        }
    }, 50);

    // Inicjalizacja numpada i dodanie przycisku toggle
    const modalDialog = document.getElementById('main-modal');
    
    // onShown callback
    setTimeout(() => {
        // Utwórz inputy używając nowego modułu
            const cashContainer = modalContent.querySelector('[data-input-id="split-cash-input"]');
            const cardContainer = modalContent.querySelector('[data-input-id="split-card-input"]');
            const eurContainer = eurEnabled ? modalContent.querySelector('[data-input-id="split-eur-input"]') : null;
            const usdContainer = usdEnabled ? modalContent.querySelector('[data-input-id="split-usd-input"]') : null;
            
            const cashInput = NumpadInputModule.createInput('split-cash-input', '0,00', '0,00');
            cashInput.className = 'split-amount-input numpad-input-modern';
            cashContainer.appendChild(cashInput);
            
            const cardInput = NumpadInputModule.createInput('split-card-input', '0,00', remaining.toFixed(2).replace('.',','));
            cardInput.className = 'split-amount-input numpad-input-modern';
            cardContainer.appendChild(cardInput);
            
            let eurInput = null;
            let usdInput = null;
            
            if (eurContainer) {
                eurInput = NumpadInputModule.createInput('split-eur-input', '0,00', '0,00');
                eurInput.className = 'split-amount-input numpad-input-modern';
                if (eurRate <= 0) eurInput.disabled = true;
                eurContainer.appendChild(eurInput);
            }
            
            if (usdContainer) {
                usdInput = NumpadInputModule.createInput('split-usd-input', '0,00', '0,00');
                usdInput.className = 'split-amount-input numpad-input-modern';
                if (usdRate <= 0) usdInput.disabled = true;
                usdContainer.appendChild(usdInput);
            }
            
            const remainingDisplay = document.getElementById('split-remaining-display');
            const totalEnteredDisplay = document.getElementById('split-total-entered');
            const summaryRemainingDisplay = document.getElementById('split-summary-remaining');
            const cashTotalDisplay = document.getElementById('split-cash-total');
            const cardTotalDisplay = document.getElementById('split-card-total');
            const eurTotalDisplay = eurEnabled ? document.getElementById('split-eur-total') : null;
            const usdTotalDisplay = usdEnabled ? document.getElementById('split-usd-total') : null;
            
            const updateDisplay = () => {
                const cashVal = parseFloat(cashInput.value.replace(',', '.')) || 0;
                const cardVal = parseFloat(cardInput.value.replace(',', '.')) || 0;
                const eurVal = eurInput ? (parseFloat(eurInput.value.replace(',', '.')) || 0) : 0;
                const usdVal = usdInput ? (parseFloat(usdInput.value.replace(',', '.')) || 0) : 0;

                const eurInPln = eurVal * eurRate;
                const usdInPln = usdVal * usdRate;
                const totalPaid = cashVal + cardVal + eurInPln + usdInPln;
                const remainingAmount = remaining - totalPaid;

                // Update individual totals
                cashTotalDisplay.textContent = ShoppingCartModule.formatPrice(cashVal);
                cardTotalDisplay.textContent = ShoppingCartModule.formatPrice(cardVal);
                if (eurTotalDisplay) eurTotalDisplay.textContent = ShoppingCartModule.formatPrice(eurInPln);
                if (usdTotalDisplay) usdTotalDisplay.textContent = ShoppingCartModule.formatPrice(usdInPln);

                // Update summary
                totalEnteredDisplay.textContent = ShoppingCartModule.formatPrice(totalPaid);
                remainingDisplay.textContent = ShoppingCartModule.formatPrice(Math.max(0, remainingAmount));
                summaryRemainingDisplay.textContent = ShoppingCartModule.formatPrice(Math.max(0, remainingAmount));

                // Visual feedback
                const isComplete = Math.abs(remainingAmount) < 0.01;
                const isOverpaid = remainingAmount < -0.01;
                
                remainingDisplay.className = 'split-remaining-value' + (isComplete ? ' split-complete' : isOverpaid ? ' split-overpaid' : '');
                summaryRemainingDisplay.className = 'split-summary-value' + (isComplete ? ' split-complete' : isOverpaid ? ' split-overpaid' : '');
            };
            
            const recalculateSplit = (updatedInputId) => {
                const remainingPln = remaining;
                let cashVal = parseFloat(cashInput.value.replace(',', '.')) || 0;
                let cardVal = parseFloat(cardInput.value.replace(',', '.')) || 0;
                let eurVal = eurInput ? (parseFloat(eurInput.value.replace(',', '.')) || 0) : 0;
                let usdVal = usdInput ? (parseFloat(usdInput.value.replace(',', '.')) || 0) : 0;

                const eurInPln = eurVal * eurRate;
                const usdInPln = usdVal * usdRate;
                
                let totalPaid = cashVal + cardVal + eurInPln + usdInPln;
                let difference = remainingPln - totalPaid;

                // Smart auto-fill: distribute difference to the most appropriate field
                if (Math.abs(difference) > 0.01) {
                    if (updatedInputId === 'split-cash-input') {
                        cardVal = window.roundToTwoDecimals(cardVal + difference);
                        if (cardVal < 0) {
                            cashVal = window.roundToTwoDecimals(cashVal + cardVal);
                            cardVal = 0;
                        }
                        cardInput.value = cardVal.toFixed(2).replace('.', ',');
                    } else if (updatedInputId === 'split-card-input') {
                        cashVal = window.roundToTwoDecimals(cashVal + difference);
                        if (cashVal < 0) {
                            cardVal = window.roundToTwoDecimals(cardVal + cashVal);
                            cashVal = 0;
                        }
                        cashInput.value = cashVal.toFixed(2).replace('.', ',');
                    } else if (updatedInputId === 'split-eur-input' && eurInput) {
                        cardVal = window.roundToTwoDecimals(cardVal + difference);
                        if (cardVal < 0) {
                            eurVal = window.roundToTwoDecimals(eurVal + (cardVal / eurRate));
                            cardVal = 0;
                            eurInput.value = eurVal.toFixed(2).replace('.', ',');
                        }
                        cardInput.value = cardVal.toFixed(2).replace('.', ',');
                    } else if (updatedInputId === 'split-usd-input' && usdInput) {
                        cardVal = window.roundToTwoDecimals(cardVal + difference);
                        if (cardVal < 0) {
                            usdVal = window.roundToTwoDecimals(usdVal + (cardVal / usdRate));
                            cardVal = 0;
                            usdInput.value = usdVal.toFixed(2).replace('.', ',');
                        }
                        cardInput.value = cardVal.toFixed(2).replace('.', ',');
                    }
                }
                
                updateDisplay();
            };

            // Quick action buttons
            const quickActionButtons = modalContent.querySelectorAll('.split-quick-btn');
            quickActionButtons.forEach(btn => {
                btn.addEventListener('click', () => {
                    const action = btn.dataset.action;
                    const halfAmount = (remaining / 2).toFixed(2).replace('.', ',');
                    
                    switch(action) {
                        case '50-50':
                            cashInput.value = halfAmount;
                            cardInput.value = halfAmount;
                            if (eurInput) eurInput.value = '0,00';
                            if (usdInput) usdInput.value = '0,00';
                            break;
                        case 'all-cash':
                            cashInput.value = remaining.toFixed(2).replace('.', ',');
                            cardInput.value = '0,00';
                            if (eurInput) eurInput.value = '0,00';
                            if (usdInput) usdInput.value = '0,00';
                            break;
                        case 'all-card':
                            cashInput.value = '0,00';
                            cardInput.value = remaining.toFixed(2).replace('.', ',');
                            if (eurInput) eurInput.value = '0,00';
                            if (usdInput) usdInput.value = '0,00';
                            break;
                        case 'clear':
                            cashInput.value = '0,00';
                            cardInput.value = remaining.toFixed(2).replace('.', ',');
                            if (eurInput) eurInput.value = '0,00';
                            if (usdInput) usdInput.value = '0,00';
                            break;
                    }
                    updateDisplay();
                });
            });

            cashInput.addEventListener('input', () => {
                recalculateSplit('split-cash-input');
                updateDisplay();
            });
            cardInput.addEventListener('input', () => {
                recalculateSplit('split-card-input');
                updateDisplay();
            });
            if (eurInput) {
                eurInput.addEventListener('input', () => {
                    recalculateSplit('split-eur-input');
                    updateDisplay();
                });
            }
            if (usdInput) {
                usdInput.addEventListener('input', () => {
                    recalculateSplit('split-usd-input');
                    updateDisplay();
                });
            }
            
            // Initial display update
            updateDisplay();

            // Inicjalizacja numpada w bocznej części modala
            const numpadSidebar = modalContent.querySelector('#split-payment-numpad-sidebar');
            const modalDialog = document.getElementById('main-modal');
            let numpadVisible = AppState.settings.appearance.showModalNumpad;
            
            if (numpadVisible && numpadSidebar) {
                const numpad = NumpadInputModule.createNumpad('split-cash-input');
                numpadSidebar.appendChild(numpad);
                modalContent.classList.add('has-numpad');
                
                setTimeout(() => {
                    if (modalDialog) {
                        NumpadInputModule.initForModal(modalDialog);
                    }
                }, 100);
                
                const numpadGrid = numpad.querySelector('.numpad-modern-grid');
                if (numpadGrid) {
                    const setupFocusListener = (input, inputId) => {
                        input.addEventListener('click', () => {
                            numpadGrid.dataset.targetInput = inputId;
                            numpadGrid.dataset.overwriteMode = 'true';
                        });
                    };
                    setupFocusListener(cashInput, 'split-cash-input');
                    setupFocusListener(cardInput, 'split-card-input');
                    if (eurInput) setupFocusListener(eurInput, 'split-eur-input');
                    if (usdInput) setupFocusListener(usdInput, 'split-usd-input');
                }
            } else if (numpadSidebar) {
                numpadSidebar.style.display = 'none';
            }
            
            if (modalDialog && AppState.settings.appearance.showModalNumpad) {
                // Dodatkowe opóźnienie dla przycisku toggle, aby upewnić się, że modal jest w pełni wyrenderowany
                setTimeout(() => {
                    const modalHeader = modalDialog.querySelector('.modal-header');
                    if (modalHeader) {
                        // Sprawdź czy przycisk już istnieje - jeśli tak, usuń go
                        const existingToggle = modalHeader.querySelector('.split-numpad-toggle-btn');
                        if (existingToggle) {
                            existingToggle.remove();
                        }
                        
                        const toggleButton = document.createElement('button');
                        toggleButton.className = 'split-numpad-toggle-btn';
                        toggleButton.innerHTML = '<i class="fas fa-chevron-right"></i>';
                        toggleButton.title = 'Pokaż/Ukryj numpad';
                        toggleButton.setAttribute('aria-label', 'Toggle numpad');
                        
                        toggleButton.addEventListener('click', (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            
                            // Pobierz elementy bezpośrednio z DOM
                            const currentModalDialog = document.getElementById('main-modal');
                            const currentNumpadSidebar = currentModalDialog ? currentModalDialog.querySelector('#split-payment-numpad-sidebar') : null;
                            const currentModalContent = currentModalDialog ? currentModalDialog.querySelector('.split-payment-modal') : null;
                            
                            if (currentNumpadSidebar && currentModalContent) {
                                const isCurrentlyVisible = currentNumpadSidebar.style.display !== 'none' && 
                                                           currentNumpadSidebar.offsetParent !== null;
                                const icon = toggleButton.querySelector('i');
                                
                                if (isCurrentlyVisible) {
                                    // Ukryj numpad
                                    currentNumpadSidebar.style.display = 'none';
                                    currentModalContent.classList.remove('has-numpad');
                                    toggleButton.classList.remove('active');
                                    if (icon) icon.className = 'fas fa-chevron-left';
                                } else {
                                    // Pokaż numpad
                                    currentNumpadSidebar.style.display = 'flex';
                                    currentModalContent.classList.add('has-numpad');
                                    toggleButton.classList.add('active');
                                    if (icon) icon.className = 'fas fa-chevron-right';
                                    setTimeout(() => {
                                        if (currentModalDialog) {
                                            NumpadInputModule.initForModal(currentModalDialog);
                                        }
                                    }, 50);
                                }
                            }
                        });
                        
                        modalHeader.style.position = 'relative';
                        modalHeader.appendChild(toggleButton);
                        
                        if (numpadVisible) {
                            toggleButton.classList.add('active');
                            toggleButton.querySelector('i').className = 'fas fa-chevron-right';
                        } else {
                            toggleButton.querySelector('i').className = 'fas fa-chevron-left';
                        }
                    }
                }, 50);
            }
    }, 100);
}


