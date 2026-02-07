

async function handleCashPayment(onPaymentSuccessCallback) {
    // === DEBUG LOGGING: Śledź wywołania funkcji ===
    const callTimestamp = new Date().toISOString();
    console.log(`[PAYMENT DEBUG] ========== handleCashPayment() WYWOŁANA ========== ${callTimestamp}`);
    console.log(`[PAYMENT DEBUG] Stack trace:`, new Error().stack);
    console.log(`[PAYMENT DEBUG] Callback type:`, typeof onPaymentSuccessCallback);
    
    ModalModule.hide();
    
    // Usuń wszystkie istniejące inputy z tym ID przed rozpoczęciem
    const existingInputs = document.querySelectorAll('#amount-received');
    if (existingInputs.length > 0) {
        console.warn(`[PAYMENT DEBUG] ⚠️ Znaleziono ${existingInputs.length} istniejących inputów #amount-received - usuwam!`);
    }
    existingInputs.forEach(input => input.remove());
    
    const { remaining } = AppState.currentPayment;
    
    // Oblicz kursy walut dla wyświetlenia
    const eurRate = getEffectiveExchangeRate('eur');
    const usdRate = getEffectiveExchangeRate('usd');
    const remainingEUR = eurRate > 0 ? (remaining / eurRate) : 0;
    const remainingUSD = usdRate > 0 ? (remaining / usdRate) : 0;
    
    // Sprawdź czy waluty są włączone
    const exchangeRates = AppState.settings.exchangeRates || {};
    const eurEnabled = (exchangeRates.enabledEUR === undefined) ? true : exchangeRates.enabledEUR;
    const usdEnabled = (exchangeRates.enabledUSD === undefined) ? true : exchangeRates.enabledUSD;

    const modalContent = document.createElement('div');
    modalContent.className = 'cash-payment-modal';
    modalContent.innerHTML = `
        <div class="cash-payment-main">
            <div class="cash-payment-header">
                <div class="cash-amount-display">
                    <div class="cash-amount-label">DO ZAPŁATY</div>
                    <div class="cash-amount-value" id="cash-amount-due">${ShoppingCartModule.formatPrice(remaining)}</div>
                    ${(eurEnabled && remainingEUR > 0) || (usdEnabled && remainingUSD > 0) ? `
                    <div class="cash-amount-foreign">
                        ${eurEnabled && remainingEUR > 0 ? `<span class="foreign-amount">≈ ${remainingEUR.toFixed(2).replace('.', ',')} EUR</span>` : ''}
                        ${usdEnabled && remainingUSD > 0 ? `<span class="foreign-amount">≈ ${remainingUSD.toFixed(2).replace('.', ',')} USD</span>` : ''}
                    </div>
                    ` : ''}
                </div>
            </div>
            
            <div class="cash-payment-body">
                <div class="cash-input-section">
                    <label for="amount-received" class="cash-input-label">
                        <i class="fas fa-money-bill-wave"></i>
                        Otrzymano od klienta (PLN)
                    </label>
                    <div class="cash-input-container" id="cash-input-container"></div>
                    <div class="cash-change-display" id="cash-change-display">
                        <div class="change-label">Reszta:</div>
                        <div class="change-value" id="change-value">0,00 zł</div>
                    </div>
                </div>
            </div>
        </div>
        <div class="cash-payment-numpad-sidebar" id="cash-payment-numpad-sidebar"></div>
    `;

    // Utwórz input bezpośrednio z możliwością wpisywania z klawiatury fizycznej
    const inputContainer = modalContent.querySelector('#cash-input-container');
    
    // WYczyść kontener całkowicie - usuń wszystkie elementy
    if (inputContainer) {
        inputContainer.innerHTML = '';
    }
    
    // Sprawdź czy input z tym ID już istnieje gdzie indziej w dokumencie i usuń go
    const existingInputById = document.getElementById('amount-received');
    if (existingInputById) {
        existingInputById.remove();
    }
    
    const amountInput = document.createElement('input');
    amountInput.type = 'text';
    amountInput.id = 'amount-received';
    amountInput.className = 'cash-amount-input numpad-input-modern';
    amountInput.value = remaining.toFixed(2).replace('.', ',');
    amountInput.placeholder = '0,00';
    
    // Blokuj tylko wirtualną klawiaturę (touch devices), ale pozwól na wpisywanie z fizycznej klawiatury
    amountInput.inputMode = 'none';
    amountInput.addEventListener('touchstart', (e) => {
        e.preventDefault();
    }, { passive: false });
    
    // Obsługa formatowania podczas wpisywania
    let shouldClearOnInput = true; // Flaga do czyszczenia przy pierwszym wpisaniu
    const initialValue = remaining.toFixed(2).replace('.', ',');
    
    amountInput.addEventListener('keydown', (e) => {
        // Pozwól na cyfry, przecinek, kropkę, backspace, delete, strzałki, tab, enter
        const allowedKeys = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'Enter'];
        const isDigit = /^[0-9]$/.test(e.key);
        const isCommaOrDot = e.key === ',' || e.key === '.';
        
        if (!isDigit && !isCommaOrDot && !allowedKeys.includes(e.key) && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
        }
        
        // Jeśli użytkownik zaczyna wpisywać cyfrę i pole jest zaznaczone, wyczyść je
        if (isDigit && shouldClearOnInput && amountInput.value === initialValue) {
            const selection = window.getSelection ? window.getSelection().toString() : '';
            const textSelected = amountInput.selectionStart !== amountInput.selectionEnd;
            if (textSelected || selection) {
                amountInput.value = '';
                shouldClearOnInput = false;
            }
        }
    });
    
    // Obsługa input - jeśli użytkownik wpisuje i wartość to początkowa, wyczyść
    amountInput.addEventListener('input', (e) => {
        if (shouldClearOnInput && e.target.value === initialValue) {
            const newValue = e.target.value.replace(/[^0-9,]/g, '');
            if (newValue && /[0-9]/.test(newValue)) {
                e.target.value = newValue;
                shouldClearOnInput = false;
            }
        } else {
            shouldClearOnInput = false;
        }
    });
    
    if (inputContainer) {
        inputContainer.appendChild(amountInput);
    }

    // Utwórz numpad jeśli jest włączony - dodaj do bocznego panelu
    const numpadSidebar = modalContent.querySelector('#cash-payment-numpad-sidebar');
    let numpadVisible = AppState.settings.appearance.showModalNumpad;
    
    if (numpadVisible && numpadSidebar) {
        const numpad = NumpadInputModule.createNumpad('amount-received');
        numpadSidebar.appendChild(numpad);
        modalContent.classList.add('has-numpad');
    } else if (numpadSidebar) {
        numpadSidebar.style.display = 'none';
    }

    // Utwórz kolorowe kafelki zamiast standardowych przycisków
    const actionButtonsHTML = `
        <div class="cash-payment-actions">
            <button class="cash-action-tile cash-action-cancel" id="cash-cancel-btn">
                <i class="fas fa-times"></i>
                <span>Anuluj</span>
            </button>
            <button class="cash-action-tile cash-action-split" id="cash-split-btn">
                <i class="fas fa-columns"></i>
                <span>Podziel Płatność</span>
            </button>
            <button class="cash-action-tile cash-action-confirm" id="cash-confirm-btn">
                <i class="fas fa-check"></i>
                <span>Zatwierdź</span>
            </button>
        </div>
    `;
    
    const mainContent = modalContent.querySelector('.cash-payment-main');
    if (mainContent) {
        mainContent.insertAdjacentHTML('beforeend', actionButtonsHTML);
    }

    // === ZABEZPIECZENIE: Sprawdź czy modal płatności nie jest już otwarty ===
    const existingModal = document.getElementById('main-modal');
    if (existingModal && existingModal.classList.contains('active') && existingModal.classList.contains('cash-payment-modal-layout')) {
        console.error('[PAYMENT DEBUG] ❌ KRYTYCZNY BŁĄD: Modal płatności gotówką jest już otwarty!');
        console.error('[PAYMENT DEBUG] To może wskazywać na duplikację event listeners');
        console.error('[PAYMENT DEBUG] Stack trace:', new Error().stack);
        return; // ZATRZYMAJ - nie otwieraj drugiego modala!
    }
    
    console.log('[PAYMENT DEBUG] ✅ Showing modal...');
    ModalModule.show({
        title: "Płatność Gotówką",
        icon: 'fas fa-money-bill-wave',
        customContent: modalContent,
        size: 'large',
        actions: []
    });
    
    console.log('[PAYMENT DEBUG] ✅ Modal shown, adding CSS class...');
    document.getElementById('main-modal').classList.add('cash-payment-modal-layout');

    // Inicjalizacja numpada i dodanie przycisku toggle
    const modalDialog = document.getElementById('main-modal');
    if (modalDialog) {
        // Zawsze inicjalizuj numpad jeśli jest widoczny
        if (numpadVisible && numpadSidebar) {
            // Poczekaj aż modal będzie w pełni wyrenderowany
            setTimeout(() => {
                NumpadInputModule.initForModal(modalDialog);
            }, 100);
        }
        
        // Dodaj przycisk toggle numpada tylko jeśli numpad jest włączony w ustawieniach
        if (AppState.settings.appearance.showModalNumpad) {
            // Poczekaj aż modal będzie w pełni wyrenderowany
            setTimeout(() => {
                const modalHeader = modalDialog.querySelector('.modal-header');
                if (modalHeader) {
                    // Sprawdź czy przycisk już istnieje - jeśli tak, usuń go
                    const existingToggle = modalHeader.querySelector('.cash-numpad-toggle-btn');
                    if (existingToggle) {
                        existingToggle.remove();
                    }
                    
                    const toggleButton = document.createElement('button');
                    toggleButton.className = 'cash-numpad-toggle-btn';
                    toggleButton.innerHTML = '<i class="fas fa-chevron-right"></i>';
                    toggleButton.title = 'Pokaż/Ukryj numpad';
                    toggleButton.setAttribute('aria-label', 'Toggle numpad');
                    
                    // Funkcja toggle
                    toggleButton.addEventListener('click', (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        
                        // Pobierz elementy bezpośrednio z DOM
                        const currentModalDialog = document.getElementById('main-modal');
                        const currentNumpadSidebar = currentModalDialog ? currentModalDialog.querySelector('#cash-payment-numpad-sidebar') : null;
                        const currentModalContent = currentModalDialog ? currentModalDialog.querySelector('.cash-payment-modal') : null;
                        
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
                                // Inicjalizuj numpad gdy jest pokazywany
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
                    
                    // Ustaw początkowy stan
                    if (numpadVisible) {
                        toggleButton.classList.add('active');
                        toggleButton.querySelector('i').className = 'fas fa-chevron-right';
                    } else {
                        toggleButton.querySelector('i').className = 'fas fa-chevron-left';
                    }
                }
            }, 100);
        }
    }
    
    // Funkcja aktualizacji wyświetlania reszty
    const updateChangeDisplay = () => {
        const received = parseFloat(amountInput.value.replace(',', '.')) || 0;
        const change = window.roundToTwoDecimals(received - remaining);
        const changeDisplay = modalContent.querySelector('#change-value');
        const changeContainer = modalContent.querySelector('#cash-change-display');
        
        if (changeDisplay && changeContainer) {
            if (change > 0) {
                changeDisplay.textContent = ShoppingCartModule.formatPrice(change);
                changeContainer.classList.add('has-change');
                changeContainer.classList.remove('insufficient');
            } else if (change < 0) {
                changeDisplay.textContent = ShoppingCartModule.formatPrice(Math.abs(change));
                changeContainer.classList.add('insufficient');
                changeContainer.classList.remove('has-change');
            } else {
                changeDisplay.textContent = '0,00 zł';
                changeContainer.classList.remove('has-change', 'insufficient');
            }
        }
    };
    
    // Nasłuchuj zmian w input
    amountInput.addEventListener('input', updateChangeDisplay);
    
    // Funkcja przetwarzania płatności
    const processPaymentPart = (isFinal) => {
        let received = parseFloat(amountInput.value.replace(',', '.')) || 0;
        const remainingToPay = AppState.currentPayment.remaining;
        
        // Jeśli wprowadzono 0, użyj kwoty do zapłaty
        if (received === 0) {
            received = remainingToPay;
        }

        if (isFinal && received < remainingToPay - 0.005) {
            NotificationModule.warning("Wprowadź kwotę równą lub wyższą od należności.", "Zbyt mała kwota");
            amountInput.classList.add('input-error-shake');
            setTimeout(() => amountInput.classList.remove('input-error-shake'), 500);
            return;
        }

        AppState.currentPayment.methods.push({ type: 'cash', amount: received, amountPLN: received });
        AppState.currentPayment.paid += received;
        AppState.currentPayment.remaining = window.roundToTwoDecimals(AppState.currentPayment.remaining - received);
        
        // === CLEANUP: Pobierz modalDialog na początku ===
        const modalDialog = document.getElementById('main-modal');
        
        if (modalDialog) {
            modalDialog.classList.remove('cash-payment-modal-layout');
        }
        
        // Usuń przycisk toggle przed zamknięciem modala
        if (modalDialog) {
            // Usuń event listener Enter
            if (modalDialog._cashPaymentEnterHandler) {
                document.removeEventListener('keydown', modalDialog._cashPaymentEnterHandler);
                delete modalDialog._cashPaymentEnterHandler;
            }
            
            const modalHeader = modalDialog.querySelector('.modal-header');
            if (modalHeader) {
                const toggleButton = modalHeader.querySelector('.cash-numpad-toggle-btn');
                if (toggleButton) {
                    toggleButton.remove();
                }
            }
            if (AppState.settings.appearance.showModalNumpad) {
                NumpadInputModule.cleanup(modalDialog);
            }
        }
        
        // === CLEANUP: Usuń klasę CSS i flagę przed zamknięciem modala ===
        if (modalDialog) {
            console.log('[PAYMENT DEBUG] 🧹 Czyszczenie modalu płatności...');
            modalDialog.classList.remove('cash-payment-modal-layout');
            
            // Usuń flagi event listeners z przycisków
            const confirmBtn = document.getElementById('cash-confirm-btn');
            const splitBtn = document.getElementById('cash-split-btn');
            const cancelBtn = document.getElementById('cash-cancel-btn');
            if (confirmBtn) delete confirmBtn._cashPaymentHandlerAttached;
            if (splitBtn) delete splitBtn._cashPaymentHandlerAttached;
            if (cancelBtn) delete cancelBtn._cashPaymentHandlerAttached;
        }
        
        ModalModule.hide();

        if (isFinal || AppState.currentPayment.remaining <= 0.005) {
            // Funkcja powinna być dostępna przez window
            if (typeof window !== 'undefined' && typeof window._finalizePaymentProcess === 'function') {
                window._finalizePaymentProcess(onPaymentSuccessCallback);
            } else if (typeof _finalizePaymentProcess === 'function') {
                _finalizePaymentProcess(onPaymentSuccessCallback);
            } else {
                console.error('_finalizePaymentProcess is not defined');
                NotificationModule.error('Błąd podczas finalizacji płatności', 'Błąd');
            }
        } else {
            if (typeof showPaymentMethodSelectionUI === 'function') {
                showPaymentMethodSelectionUI(onPaymentSuccessCallback);
            } else if (typeof window !== 'undefined' && typeof window.showPaymentMethodSelectionUI === 'function') {
                window.showPaymentMethodSelectionUI(onPaymentSuccessCallback);
            } else {
                console.error('showPaymentMethodSelectionUI is not defined');
                NotificationModule.error('Błąd podczas wyboru metody płatności', 'Błąd');
            }
        }
    };
    
    // Przypisz funkcje do kafelków po wyświetleniu modala
    setTimeout(() => {
        const confirmBtn = document.getElementById('cash-confirm-btn');
        const splitBtn = document.getElementById('cash-split-btn');
        const cancelBtn = document.getElementById('cash-cancel-btn');
        
        // === ZABEZPIECZENIE: Sprawdź czy przyciski już mają event listeners ===
        if (confirmBtn) {
            if (confirmBtn._cashPaymentHandlerAttached) {
                console.error('[PAYMENT DEBUG] ❌ WYKRYTO DUPLIKAT! confirmBtn już ma event listener!');
                console.error('[PAYMENT DEBUG] Stack trace:', new Error().stack);
            }
            confirmBtn.onclick = () => { 
                console.log(`[PAYMENT DEBUG] ✅ Confirm button clicked - ${new Date().toISOString()}`);
                processPaymentPart(true); 
            };
            confirmBtn._cashPaymentHandlerAttached = true;
        }
        if (splitBtn) {
            if (splitBtn._cashPaymentHandlerAttached) {
                console.error('[PAYMENT DEBUG] ❌ WYKRYTO DUPLIKAT! splitBtn już ma event listener!');
            }
            splitBtn.onclick = () => {
                console.log(`[PAYMENT DEBUG] ✅ Split button clicked - ${new Date().toISOString()}`);
                handleSplitPayment(onPaymentSuccessCallback);
            };
            splitBtn._cashPaymentHandlerAttached = true;
        }
        if (cancelBtn) {
            if (cancelBtn._cashPaymentHandlerAttached) {
                console.error('[PAYMENT DEBUG] ❌ WYKRYTO DUPLIKAT! cancelBtn już ma event listener!');
            }
            cancelBtn.onclick = () => {
                console.log(`[PAYMENT DEBUG] ✅ Cancel button clicked - ${new Date().toISOString()}`);
 
                AppState.currentPayment = null;
                // Usuń przycisk toggle przed zamknięciem modala
                const modalDialog = document.getElementById('main-modal');
                if (modalDialog) {
                    // Usuń event listener Enter
                    if (modalDialog._cashPaymentEnterHandler) {
                        document.removeEventListener('keydown', modalDialog._cashPaymentEnterHandler);
                        delete modalDialog._cashPaymentEnterHandler;
                    }
                    
                    const modalHeader = modalDialog.querySelector('.modal-header');
                    if (modalHeader) {
                        const toggleButton = modalHeader.querySelector('.cash-numpad-toggle-btn');
                        if (toggleButton) {
                            toggleButton.remove();
                        }
                    }
                    if (AppState.settings.appearance.showModalNumpad) {
                        NumpadInputModule.cleanup(modalDialog);
                    }
                }
                document.getElementById('main-modal').classList.remove('cash-payment-modal-layout');
                ModalModule.hide(); 
            };
        }
        
        // Obsługa klawisza Enter dla przycisku "ZATWIERDŹ"
        const enterHandler = (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
                const modalDialog = document.getElementById('main-modal');
                if (!modalDialog || modalDialog.style.display === 'none') {
                    return;
                }
                
                // Sprawdź, czy to modal płatności gotówką
                const cashPaymentModal = modalDialog.querySelector('.cash-payment-modal');
                if (!cashPaymentModal) {
                    return;
                }
                
                // Sprawdź, czy aktywny element nie jest textarea
                const activeElement = document.activeElement;
                if (activeElement && activeElement.tagName === 'TEXTAREA') {
                    return;
                }
                
                // Jeśli przycisk "ZATWIERDŹ" istnieje, kliknij go
                if (confirmBtn && confirmBtn.style.display !== 'none') {
                    e.preventDefault();
                    confirmBtn.click();
                }
            }
        };
        
        document.addEventListener('keydown', enterHandler);
        
        // Zapisz handler, aby móc go usunąć po zamknięciu modala
        const modalDialog = document.getElementById('main-modal');
        if (modalDialog) {
            modalDialog._cashPaymentEnterHandler = enterHandler;
        }
    }, 50);
    
    // Inicjalizuj wyświetlanie reszty
    updateChangeDisplay();
    
    // Ustaw focus na input i zaznacz cały tekst, aby można było od razu wpisywać
    setTimeout(() => {
        if (amountInput) {
            // Zaznacz cały tekst w polu input
            amountInput.focus();
            amountInput.select();
            
            const numpadGrid = modalContent.querySelector('.numpad-modern-grid');
            if (numpadGrid) {
                numpadGrid.dataset.targetInput = 'amount-received';
                numpadGrid.dataset.overwriteMode = 'true';
            }
        }
    }, 150);
}
