// === MODUŁ DO ZMIANY CENY PRODUKTU ===
const PriceChangeModule = (() => {
    let currentProduct = null;
    let onSaveCallback = null;

    function _cleanupValidation() {
        // Wyczyść wszystkie timeouty walidacji
        Object.keys(validationTimeouts).forEach(key => {
            if (validationTimeouts[key]) {
                clearTimeout(validationTimeouts[key]);
                validationTimeouts[key] = null;
            }
        });
        
        // Usuń wszystkie tooltippy walidacji z modala
        const modal = DOMElements.mainModal;
        if (modal) {
            const tooltips = modal.querySelectorAll('.validation-tooltip');
            tooltips.forEach(tooltip => tooltip.remove());
            
            // Ukryj wszystkie ikony walidacji
            const icons = modal.querySelectorAll('.validation-icon');
            icons.forEach(icon => {
                icon.classList.remove('show', 'validation-valid', 'validation-invalid');
                icon.innerHTML = '';
                icon.removeAttribute('title');
            });
        }
    }

    function open(product, callback) {
        currentProduct = product;
        onSaveCallback = callback;
        
        // Wyczyść poprzednie tooltippy i timeouty przed otwarciem nowego modala
        _cleanupValidation();

        const modalContent = document.getElementById('change-price-form-content').cloneNode(true);
        
        // Utwórz pusty przycisk, aby ModalModule nie dodawał domyślnego "Zamknij"
        const emptyButton = document.createElement('button');
        emptyButton.style.display = 'none';
        
        ModalModule.show({
            customContent: modalContent,
            title: "Zmiana Ceny Produktu",
            icon: 'fas fa-dollar-sign',
            actions: [emptyButton], // Pusty przycisk, aby nie dodawał domyślnego "Zamknij"
            onShown: () => {
                _initForm();
                _initKeyboardToggle();
                _initActionButtons();
            },
            onHide: () => {
                _cleanupValidation();
            }
        });
    }

    function _initForm() {
        const modal = DOMElements.mainModal;
        
        // Wypełnianie pól danymi
        modal.querySelector('#change-price-product-name').value = currentProduct.Nazwa || '';
        modal.querySelector('#change-price-name-on-pos').value = currentProduct.Skrot || currentProduct.Nazwa || '';
        modal.querySelector('#change-price-purchase-net').value = String(currentProduct.Cena_Netto_Zakupu || 0).replace('.', ',');
        
        // Ustaw stawkę VAT - użyj dokładnej wartości z produktu, nie domyślnej 23%
        const vatSelect = modal.querySelector('#change-price-vat');
        if (vatSelect) {
            // Pobierz wartość VAT z produktu
            let vatValue = currentProduct.Stawka_VAT;
            const originalVatValue = vatValue; // Zapisz oryginalną wartość do logowania
            
            console.log('[PriceChange] Oryginalna wartość Stawka_VAT z produktu:', originalVatValue, 'typ:', typeof originalVatValue);
            
            // Konwertuj na liczbę jeśli jest stringiem
            if (typeof vatValue === 'string') {
                vatValue = parseFloat(vatValue);
                console.log('[PriceChange] Po konwersji string → number:', vatValue);
            }
            
            // Jeśli wartość jest null/undefined/NaN, użyj domyślnej tylko jeśli naprawdę nie ma wartości
            if (vatValue === null || vatValue === undefined || isNaN(vatValue)) {
                console.log('[PriceChange] ⚠️ Brak wartości VAT w produkcie, używam domyślnej 23%');
                vatValue = 23.00; // Domyślna tylko jeśli naprawdę brak wartości
            } else {
                console.log('[PriceChange] ✅ Używam stawki VAT z produktu:', vatValue);
            }
            
            // Formatuj do formatu "XX.00" aby pasowało do opcji w select
            const formattedVat = vatValue.toFixed(2);
            console.log('[PriceChange] Sformatowana wartość VAT:', formattedVat);
            
            // Sprawdź czy taka opcja istnieje w select
            const optionExists = Array.from(vatSelect.options).some(opt => opt.value === formattedVat);
            
            if (optionExists) {
                vatSelect.value = formattedVat;
                console.log('[PriceChange] ✅ Ustawiono stawkę VAT na:', formattedVat);
            } else {
                // Jeśli opcja nie istnieje, dodaj ją dynamicznie
                const newOption = document.createElement('option');
                newOption.value = formattedVat;
                newOption.textContent = `${vatValue}%`;
                vatSelect.appendChild(newOption);
                vatSelect.value = formattedVat;
                console.log(`[PriceChange] ✅ Dodano niestandardową stawkę VAT: ${formattedVat}% i ustawiono jako aktywną`);
            }
        }
        
        modal.querySelector('#change-price-sell-gross').value = (currentProduct.Cena_Brutto_Calculated || 0).toFixed(2).replace('.', ',');
        modal.querySelector('#change-price-ean').value = currentProduct.Kod_EAN || '';
        modal.querySelector('#change-price-unit').value = currentProduct.Jednostka || 'szt';

        // Wypełnianie listy asortymentów
        const categorySelect = modal.querySelector('#change-price-category');
        categorySelect.innerHTML = AppState.knownCategories.map(cat => `<option value="${cat}">${cat}</option>`).join('');
        if (currentProduct.Asortyment) {
            categorySelect.value = currentProduct.Asortyment;
        }

        // Listener dla dodawania nowego asortymentu
        const addCategoryBtn = modal.querySelector('#change-price-add-category-btn');
        if (addCategoryBtn) {
            addCategoryBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                _handleAddNewCategory(modal);
            });
        }

        // Oblicz i wypełnij marżę
        const netPurchasePrice = parseFloat(currentProduct.Cena_Netto_Zakupu) || 0;
        const netSalePrice = parseFloat(currentProduct.Cena_Detaliczna) || 0;
        const marginAmount = netSalePrice - netPurchasePrice;
        const marginPercent = netPurchasePrice > 0 ? ((netSalePrice / netPurchasePrice) - 1) * 100 : 0;

        modal.querySelector('#change-price-margin-percent').value = marginPercent.toFixed(2).replace('.', ',');
        modal.querySelector('#change-price-margin-amount').value = marginAmount.toFixed(2).replace('.', ',');

        // Ustaw pola numeryczne - upewnij się, że można wpisywać z fizycznej klawiatury
        const numpadFields = ['change-price-purchase-net', 'change-price-sell-gross', 'change-price-margin-percent', 'change-price-margin-amount'];
        numpadFields.forEach(fieldId => {
            const input = modal.querySelector(`#${fieldId}`);
            if (input) {
                // Usuń readOnly - pozwól na wpisywanie z klawiatury fizycznej
                input.removeAttribute('readonly');
                input.readOnly = false;
                // Usuń disabled jeśli istnieje
                input.removeAttribute('disabled');
                input.disabled = false;
                // Ustaw inputmode na decimal dla lepszej kompatybilności z fizyczną klawiaturą
                input.inputMode = 'decimal';
            }
        });

        // Ustaw pola tekstowe - upewnij się, że można wpisywać z fizycznej klawiatury
        const textFieldsWithKeyboard = ['change-price-name-on-pos', 'change-price-ean'];
        textFieldsWithKeyboard.forEach(fieldId => {
            const input = modal.querySelector(`#${fieldId}`);
            if (input) {
                // Usuń readOnly - pozwól na wpisywanie z klawiatury fizycznej
                input.removeAttribute('readonly');
                input.readOnly = false;
                // Usuń disabled jeśli istnieje
                input.removeAttribute('disabled');
                input.disabled = false;
                // Ustaw inputmode na text dla lepszej kompatybilności z fizyczną klawiaturą
                input.inputMode = 'text';
            }
        });
        
        // Upewnij się, że pole nazwy produktu również nie ma readOnly
        const productNameInput = modal.querySelector('#change-price-product-name');
        if (productNameInput) {
            productNameInput.removeAttribute('readonly');
            productNameInput.readOnly = false;
            productNameInput.removeAttribute('disabled');
            productNameInput.disabled = false;
        }

        // Walidacja i formatowanie pól numerycznych (ceny)
        const priceFields = ['change-price-purchase-net', 'change-price-sell-gross', 'change-price-margin-percent', 'change-price-margin-amount'];
        priceFields.forEach(fieldId => {
            const input = modal.querySelector(`#${fieldId}`);
            if (input) {
                input.addEventListener('input', (e) => {
                    _validateAndFormatPrice(e.target);
                });
                input.addEventListener('blur', (e) => {
                    _validateAndFormatPrice(e.target);
                });
            }
        });

        // Listenery do dynamicznego przeliczania
        modal.querySelector('#change-price-purchase-net').addEventListener('input', () => _recalculateFromPurchaseOrVAT());
        modal.querySelector('#change-price-vat').addEventListener('change', () => _recalculateFromPurchaseOrVAT());
        modal.querySelector('#change-price-sell-gross').addEventListener('input', () => _recalculateFromGrossPrice());
        modal.querySelector('#change-price-margin-percent').addEventListener('input', () => _recalculateFromMarginPercent());
        modal.querySelector('#change-price-margin-amount').addEventListener('input', () => _recalculateFromMarginAmount());

        // Dodaj listenery focus dla WSZYSTKICH pól input, aby klawiatura wirtualna przełączała się na właściwe pole
        const allInputFields = [
            'change-price-product-name',
            'change-price-name-on-pos',
            'change-price-ean',
            'change-price-purchase-net',
            'change-price-margin-amount',
            'change-price-margin-percent',
            'change-price-sell-gross'
        ];
        allInputFields.forEach(fieldId => {
            const input = modal.querySelector(`#${fieldId}`);
            if (input) {
                // Flaga zapobiegająca ponownemu zaznaczaniu podczas pisania
                let isEditing = false;
                
                // Automatyczne zaznaczanie całej zawartości po kliknięciu w pole
                input.addEventListener('focus', (e) => {
                    // Zaznacz tylko jeśli użytkownik nie jest w trakcie edycji
                    if (!isEditing) {
                        setTimeout(() => {
                            e.target.select();
                        }, 10);
                    }
                    
                    // Jeśli klawiatura jest już otwarta, przełącz ją na nowe pole
                    const wrapper = modal.querySelector('.price-modal-wrapper');
                    if (wrapper && wrapper.classList.contains('has-keyboard')) {
                        _showKeyboardForField(fieldId);
                    }
                });
                
                // Również zaznacz po kliknięciu myszką (rozpocznij nową edycję)
                input.addEventListener('click', (e) => {
                    // Reset flagi edycji - to nowe kliknięcie
                    isEditing = false;
                    e.target.select();
                });
                
                // Po wpisaniu znaku ustaw flagę edycji
                input.addEventListener('input', (e) => {
                    isEditing = true;
                });
                
                // Reset flagi gdy pole traci focus
                input.addEventListener('blur', (e) => {
                    isEditing = false;
                });
                
                // Reset flagi po naciśnięciu Enter lub Escape
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') {
                        isEditing = false;
                    }
                });
            }
        });

        // Dodaj ikonę walidacji dla nazwy produktu (jeśli nie istnieje)
        // Reuse productNameInput from line 121
        const nameOnPosInput = modal.querySelector('#change-price-name-on-pos');
        
        if (productNameInput && !modal.querySelector('#validation-product-name')) {
            const nameField = productNameInput.closest('.price-modal-product-name-field');
            if (nameField) {
                // Utwórz wrapper dla inputa z walidacją (podobnie jak dla EAN)
                const wrapper = document.createElement('div');
                wrapper.className = 'price-input-with-validation';
                
                // Przenieś input do wrappera
                const parent = productNameInput.parentElement;
                parent.insertBefore(wrapper, productNameInput);
                wrapper.appendChild(productNameInput);
                
                // Dodaj ikonę walidacji
                const validationIcon = document.createElement('span');
                validationIcon.className = 'validation-icon';
                validationIcon.id = 'validation-product-name';
                wrapper.appendChild(validationIcon);
            }
        }
        
        // Synchronizacja nazw: nazwa produktu -> nazwa na kasie (jednokierunkowa)
        if (productNameInput && nameOnPosInput) {
            productNameInput.addEventListener('input', (e) => {
                // Podczas pisania pozwól na spacje na końcu - nie używaj trim
                const validatedValue = _validateProductName(e.target.value, false);
                e.target.value = validatedValue;
                nameOnPosInput.value = validatedValue.trim();
            });
            productNameInput.addEventListener('blur', (e) => {
                // Podczas blur usuń spacje na początku i końcu
                const validatedValue = _validateProductName(e.target.value, true);
                e.target.value = validatedValue;
                nameOnPosInput.value = validatedValue;
            });
        }

        // Dodaj ikonę walidacji dla nazwy na kasie (jeśli nie istnieje)
        if (nameOnPosInput && !modal.querySelector('#validation-name-on-pos')) {
            const nameOnPosField = nameOnPosInput.closest('.price-field-content');
            if (nameOnPosField) {
                // Znajdź istniejący wrapper lub utwórz nowy
                let wrapper = nameOnPosInput.parentElement;
                if (!wrapper.classList.contains('price-input-with-validation')) {
                    // Utwórz wrapper dla inputa z walidacją
                    const newWrapper = document.createElement('div');
                    newWrapper.className = 'price-input-with-validation';
                    nameOnPosInput.parentElement.insertBefore(newWrapper, nameOnPosInput);
                    newWrapper.appendChild(nameOnPosInput);
                    wrapper = newWrapper;
                }
                
                // Dodaj ikonę walidacji
                const validationIcon = document.createElement('span');
                validationIcon.className = 'validation-icon';
                validationIcon.id = 'validation-name-on-pos';
                wrapper.appendChild(validationIcon);
            }
        }

        // Walidacja nazwy na kasie
        if (nameOnPosInput) {
            nameOnPosInput.addEventListener('input', (e) => {
                const validatedValue = _validateProductName(e.target.value);
                e.target.value = validatedValue;
                
                // Walidacja duplikatów dla nazwy na kasie
                const value = validatedValue.trim();
                const originalValue = currentProduct.Skrot || currentProduct.Nazwa || '';
                
                // Ukryj ikonę jeśli wartość jest pusta lub taka sama jak oryginalna
                if (!value || value === originalValue) {
                    _updateValidationIcon('validation-name-on-pos', null, null);
                    return;
                }
                
                // Debounce walidacji
                if (validationTimeouts['name-on-pos']) {
                    clearTimeout(validationTimeouts['name-on-pos']);
                }
                
                validationTimeouts['name-on-pos'] = setTimeout(async () => {
                    await _validateField('name-on-pos', value);
                }, 500);
            });
            nameOnPosInput.addEventListener('blur', (e) => {
                const validatedValue = _validateProductName(e.target.value);
                e.target.value = validatedValue;
                
                // Walidacja po blur
                const value = validatedValue.trim();
                const originalValue = currentProduct.Skrot || currentProduct.Nazwa || '';
                if (value && value !== originalValue) {
                    _validateField('name-on-pos', value);
                } else {
                    _updateValidationIcon('validation-name-on-pos', null, null);
                }
            });
        }

        // Inicjalizacja walidacji
        _initValidation();
        
        // Zaktualizuj stan przycisku zapisu po inicjalizacji formularza
        setTimeout(() => _updateSaveButtonState(), 100);
    }

    function _initKeyboardToggle() {
        const modal = DOMElements.mainModal;
        const header = modal.querySelector('.modal-header');
        
        if (!header) return;
        
        // Sprawdź czy przycisk już istnieje
        let toggleBtn = header.querySelector('.price-keyboard-toggle-btn');
        
        if (!toggleBtn) {
            toggleBtn = document.createElement('button');
            toggleBtn.className = 'price-keyboard-toggle-btn';
            toggleBtn.innerHTML = '<i class="fas fa-keyboard"></i>';
            toggleBtn.title = 'Pokaż/Ukryj klawiaturę QWERTY';
            toggleBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                _toggleKeyboard();
            });
            header.appendChild(toggleBtn);
        }
    }

    function _initActionButtons() {
        const modal = DOMElements.mainModal;
        const cancelBtn = modal.querySelector('#price-modal-cancel-btn');
        const saveBtn = modal.querySelector('#price-modal-save-btn');
        
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => {
                _cleanupValidation();
                ModalModule.hide();
            });
        }
        
        if (saveBtn) {
            saveBtn.addEventListener('click', () => {
                _handleSave();
            });
            // Zaktualizuj stan przycisku zapisu po inicjalizacji
            _updateSaveButtonState();
        }
    }

    function _getCurrentFocusedField() {
        // Sprawdź które pole jest aktualnie zaznaczone (ma focus)
        const activeElement = document.activeElement;
        
        // Lista WSZYSTKICH pól, które mogą używać klawiatury wirtualnej
        const keyboardFields = [
            'change-price-product-name',
            'change-price-name-on-pos',
            'change-price-ean',
            'change-price-purchase-net',
            'change-price-margin-amount',
            'change-price-margin-percent',
            'change-price-sell-gross'
        ];
        
        // Jeśli aktywne pole jest na liście, zwróć jego ID
        if (activeElement && activeElement.id && keyboardFields.includes(activeElement.id)) {
            return activeElement.id;
        }
        
        // Jeśli żadne pole nie ma focus, zwróć domyślne (nazwa na kasie)
        return 'change-price-name-on-pos';
    }

    function _toggleKeyboard() {
        const modal = DOMElements.mainModal;
        const wrapper = modal.querySelector('.price-modal-wrapper');
        const keyboardBottom = modal.querySelector('.price-modal-keyboard-bottom');
        const toggleBtn = modal.querySelector('.price-keyboard-toggle-btn');
        
        if (!wrapper || !keyboardBottom) return;
        
        const isActive = wrapper.classList.contains('has-keyboard');
        
        if (isActive) {
            wrapper.classList.remove('has-keyboard');
            keyboardBottom.classList.remove('active');
            if (toggleBtn) toggleBtn.classList.remove('active');
            // Opóźnij czyszczenie, aby animacja zakończyła się
            setTimeout(() => {
                keyboardBottom.innerHTML = '';
            }, 300);
        } else {
            wrapper.classList.add('has-keyboard');
            if (toggleBtn) toggleBtn.classList.add('active');
            // Utwórz klawiaturę QWERTY dla aktualnie zaznaczonego pola
            const currentFieldId = _getCurrentFocusedField();
            _showKeyboardForField(currentFieldId);
        }
    }

    function _showKeyboardForField(fieldId) {
        const modal = DOMElements.mainModal;
        const wrapper = modal.querySelector('.price-modal-wrapper');
        const keyboardBottom = modal.querySelector('.price-modal-keyboard-bottom');
        const toggleBtn = modal.querySelector('.price-keyboard-toggle-btn');
        
        if (!wrapper || !keyboardBottom) return;
        
        // Upewnij się, że klawiatura jest widoczna
        if (!wrapper.classList.contains('has-keyboard')) {
            wrapper.classList.add('has-keyboard');
            if (toggleBtn) toggleBtn.classList.add('active');
        }
        
        // Usuń starą klawiaturę
        keyboardBottom.innerHTML = '';
        
        // Utwórz nową klawiaturę QWERTY dla wybranego pola
        if (window.VirtualKeyboardModule) {
            const keyboard = window.VirtualKeyboardModule.createKeyboard(fieldId);
            keyboardBottom.appendChild(keyboard);
            
            // Pokaż klawiaturę (slide-up animation)
            keyboardBottom.classList.add('active');
            
            // Inicjalizuj klawiaturę
            if (window.VirtualKeyboardModule.initForModal) {
                window.VirtualKeyboardModule.initForModal(keyboardBottom);
            }
        }
    }

    function _handleAddNewCategory(modal) {
        if (!window.NotificationModule) {
            console.error('[PriceChange] NotificationModule nie jest dostępny');
            return;
        }

        // Zapisz aktualne wartości pól przed otwarciem prompta
        const currentValues = {
            name: modal.querySelector('#change-price-product-name')?.value,
            posName: modal.querySelector('#change-price-name-on-pos')?.value,
            ean: modal.querySelector('#change-price-ean')?.value,
            purchase: modal.querySelector('#change-price-purchase-net')?.value,
            vat: modal.querySelector('#change-price-vat')?.value,
            unit: modal.querySelector('#change-price-unit')?.value,
            marginPercent: modal.querySelector('#change-price-margin-percent')?.value,
            marginAmount: modal.querySelector('#change-price-margin-amount')?.value,
            gross: modal.querySelector('#change-price-sell-gross')?.value
        };

        window.NotificationModule.show("Wpisz nazwę nowego asortymentu:", "Nowy Asortyment", "prompt", [
            { text: "Anuluj", class: "secondary", value: false },
            { text: "Zapisz", class: "primary", value: true }
        ])
            .then(async (result) => {
                if (result.confirmed && result.value) {
                    const newCategory = result.value.trim();
                    
                    if (!newCategory) {
                        _restoreModalWithValues(currentValues);
                        return;
                    }

                    // Dodaj do znanych kategorii jeśli nowa
                    if (!AppState.knownCategories.includes(newCategory)) {
                        AppState.knownCategories.push(newCategory);
                        AppState.knownCategories.sort();
                        
                        // Zapisz do ustawień i czekaj na zakończenie
                        if (window.electronAPI && window.electronAPI.saveSettings) {
                            if (!AppState.settings) AppState.settings = {};
                            if (!AppState.settings.productDatabase) AppState.settings.productDatabase = {};
                            AppState.settings.productDatabase.knownCategories = AppState.knownCategories;
                            await window.electronAPI.saveSettings(AppState.settings).catch(err => {
                                console.warn('[PriceChange] Nie udało się zapisać asortymentów:', err);
                            });
                        }
                    }
                    
                    // Przywróć modal i ustaw nową kategorię
                    _restoreModalWithValues(currentValues, newCategory);
                    
                    // Powiadomienie o sukcesie (Toast nie zamyka modala)
                    if (window.NotificationModule && window.NotificationModule.showToast) {
                        window.NotificationModule.showToast(`Dodano asortyment: ${newCategory}`, 'success');
                    }
                } else {
                    _restoreModalWithValues(currentValues);
                }
            });
    }

    function _restoreModalWithValues(values, newCategory = null) {
        // Ponownie otwórz modal (PriceChangeModule.open używa currentProduct)
        PriceChangeModule.open(currentProduct, onSaveCallback);
        
        // Po krótkim opóźnieniu przywróć wartości (bo open() je nadpisuje danymi z produktu)
        setTimeout(() => {
            const modal = DOMElements.mainModal;
            if (!modal) return;

            if (values.name !== undefined) modal.querySelector('#change-price-product-name').value = values.name;
            if (values.posName !== undefined) modal.querySelector('#change-price-name-on-pos').value = values.posName;
            if (values.ean !== undefined) modal.querySelector('#change-price-ean').value = values.ean;
            if (values.purchase !== undefined) modal.querySelector('#change-price-purchase-net').value = values.purchase;
            if (values.vat !== undefined) modal.querySelector('#change-price-vat').value = values.vat;
            if (values.unit !== undefined) modal.querySelector('#change-price-unit').value = values.unit;
            if (values.marginPercent !== undefined) modal.querySelector('#change-price-margin-percent').value = values.marginPercent;
            if (values.marginAmount !== undefined) modal.querySelector('#change-price-margin-amount').value = values.marginAmount;
            if (values.gross !== undefined) modal.querySelector('#change-price-sell-gross').value = values.gross;

            // Odśwież listę asortymentów
            const categorySelect = modal.querySelector('#change-price-category');
            if (categorySelect) {
                categorySelect.innerHTML = AppState.knownCategories.map(cat => `<option value="${cat}">${cat}</option>`).join('');
                if (newCategory) {
                    categorySelect.value = newCategory;
                }
            }
        }, 100);
    }

    function _recalculateFromPurchaseOrVAT() {
        const modal = DOMElements.mainModal;
        const purchasePrice = parseFloat(modal.querySelector('#change-price-purchase-net').value.replace(',', '.')) || 0;
        const vatRate = parseFloat(modal.querySelector('#change-price-vat').value);
        const marginPercent = parseFloat(modal.querySelector('#change-price-margin-percent').value.replace(',', '.')) || 0;

        if (purchasePrice > 0 && marginPercent !== 0) {
            const netSalePrice = window.roundToTwoDecimals(purchasePrice * (1 + marginPercent / 100));
            const grossSalePrice = window.roundToTwoDecimals(netSalePrice * (1 + vatRate / 100));
            const marginAmount = netSalePrice - purchasePrice;

            modal.querySelector('#change-price-sell-gross').value = grossSalePrice.toFixed(2).replace('.', ',');
            modal.querySelector('#change-price-margin-amount').value = marginAmount.toFixed(2).replace('.', ',');
        }
    }

    function _recalculateFromGrossPrice() {
        const modal = DOMElements.mainModal;
        if (!modal) return;

        const purchaseNetInput = modal.querySelector('#change-price-purchase-net');
        const vatSelect = modal.querySelector('#change-price-vat');
        const sellGrossInput = modal.querySelector('#change-price-sell-gross');
        const marginPercentInput = modal.querySelector('#change-price-margin-percent');
        const marginAmountInput = modal.querySelector('#change-price-margin-amount');

        if (!purchaseNetInput || !vatSelect || !sellGrossInput || !marginPercentInput || !marginAmountInput) return;

        const purchasePrice = parseFloat(purchaseNetInput.value.replace(',', '.')) || 0;
        const vatRate = parseFloat(vatSelect.value) || 0;
        const grossSalePrice = parseFloat(sellGrossInput.value.replace(',', '.')) || 0;

        if (grossSalePrice > 0) {
            const netSalePrice = window.roundToTwoDecimals(grossSalePrice / (1 + vatRate / 100));
            const marginAmount = netSalePrice - purchasePrice;
            const marginPercent = purchasePrice > 0 ? ((netSalePrice / purchasePrice) - 1) * 100 : 0;

            marginPercentInput.value = marginPercent.toFixed(2).replace('.', ',');
            marginAmountInput.value = marginAmount.toFixed(2).replace('.', ',');
        }
    }

    function _recalculateFromMarginPercent() {
        const modal = DOMElements.mainModal;
        if (!modal) return;

        const purchaseNetInput = modal.querySelector('#change-price-purchase-net');
        const vatSelect = modal.querySelector('#change-price-vat');
        const marginPercentInput = modal.querySelector('#change-price-margin-percent');
        const sellGrossInput = modal.querySelector('#change-price-sell-gross');
        const marginAmountInput = modal.querySelector('#change-price-margin-amount');

        if (!purchaseNetInput || !vatSelect || !marginPercentInput || !sellGrossInput || !marginAmountInput) return;

        const purchasePrice = parseFloat(purchaseNetInput.value.replace(',', '.')) || 0;
        const vatRate = parseFloat(vatSelect.value) || 0;
        const marginPercent = parseFloat(marginPercentInput.value.replace(',', '.')) || 0;

        if (purchasePrice > 0) {
            const netSalePrice = window.roundToTwoDecimals(purchasePrice * (1 + marginPercent / 100));
            const grossSalePrice = window.roundToTwoDecimals(netSalePrice * (1 + vatRate / 100));
            const marginAmount = netSalePrice - purchasePrice;

            sellGrossInput.value = grossSalePrice.toFixed(2).replace('.', ',');
            marginAmountInput.value = marginAmount.toFixed(2).replace('.', ',');
        }
    }

    function _recalculateFromMarginAmount() {
        const modal = DOMElements.mainModal;
        if (!modal) return;

        const purchaseNetInput = modal.querySelector('#change-price-purchase-net');
        const vatSelect = modal.querySelector('#change-price-vat');
        const marginAmountInput = modal.querySelector('#change-price-margin-amount');
        const sellGrossInput = modal.querySelector('#change-price-sell-gross');
        const marginPercentInput = modal.querySelector('#change-price-margin-percent');

        if (!purchaseNetInput || !vatSelect || !marginAmountInput || !sellGrossInput || !marginPercentInput) return;

        const purchasePrice = parseFloat(purchaseNetInput.value.replace(',', '.')) || 0;
        const vatRate = parseFloat(vatSelect.value) || 0;
        const marginAmount = parseFloat(marginAmountInput.value.replace(',', '.')) || 0;

        if (purchasePrice > 0) {
            const netSalePrice = purchasePrice + marginAmount;
            const grossSalePrice = window.roundToTwoDecimals(netSalePrice * (1 + vatRate / 100));
            const marginPercent = ((netSalePrice / purchasePrice) - 1) * 100;

            sellGrossInput.value = grossSalePrice.toFixed(2).replace('.', ',');
            marginPercentInput.value = marginPercent.toFixed(2).replace('.', ',');
        }
    }

    // Debouncing dla walidacji
    let validationTimeouts = {
        'product-name': null,
        'ean': null,
        'name-on-pos': null
    };

    function _validateAndFormatPrice(input) {
        let value = input.value.trim();
        
        // Pozwól na puste pole
        if (value === '') {
            input.setAttribute('data-last-valid', '');
            return;
        }
        
        // Zamień przecinek na kropkę dla parsowania
        const normalizedValue = value.replace(',', '.');
        
        // Sprawdź czy to liczba (pozwól na znak minus na początku)
        if (normalizedValue === '-' || normalizedValue === '') {
            return; // Pozwól na znak minus podczas wpisywania
        }
        
        const numValue = parseFloat(normalizedValue);
        if (isNaN(numValue)) {
            // Jeśli nie jest liczbą, przywróć poprzednią wartość
            const previousValue = input.getAttribute('data-last-valid') || '';
            input.value = previousValue;
            return;
        }
        
        // Sprawdź liczbę miejsc po przecinku
        const decimalPart = normalizedValue.split('.')[1];
        if (decimalPart && decimalPart.length >= 3) {
            // Jeśli 3 lub więcej miejsc po przecinku, zaokrąglij do 2 miejsc
            const rounded = Math.round(numValue * 100) / 100;
            value = rounded.toFixed(2).replace('.', ',');
            input.value = value;
        } else {
            // Zachowaj wartość, ale upewnij się że używa przecinka
            value = normalizedValue.replace('.', ',');
            input.value = value;
        }
        
        input.setAttribute('data-last-valid', value);
    }

    function _validateProductName(name, trim = true) {
        if (!name) return '';

        // Usuń nieprawidłowe znaki (zostaw litery, cyfry, spacje, polskie znaki, niektóre znaki specjalne)
        // Dodano # do dozwolonych znaków
        let validated = name.replace(/[^\w\sąćęłńóśźżĄĆĘŁŃÓŚŹŻ.,\-_()#]/g, '');
        
        // Usuń wielokrotne spacje (ale zachowaj spacje na końcu jeśli trim = false)
        validated = validated.replace(/\s+/g, ' ');
        
        // Obetnij do rozsądnej długości (np. 200 znaków)
        if (validated.length > 200) {
            validated = validated.substring(0, 200);
        }
        
        // Usuń spacje na początku i końcu tylko jeśli trim = true
        if (trim) {
            validated = validated.trim();
        } else {
            // Usuń tylko spacje na początku, zachowaj na końcu
            validated = validated.replace(/^\s+/, '');
        }
        
        return validated;
    }

    function _initValidation() {
        const modal = DOMElements.mainModal;
        
        // Walidacja nazwy produktu
        const productNameInput = modal.querySelector('#change-price-product-name');
        if (productNameInput) {
            productNameInput.addEventListener('input', (e) => {
                const value = e.target.value.trim();
                const originalValue = currentProduct.Nazwa || '';
                
                // Ukryj ikonę jeśli wartość jest pusta lub taka sama jak oryginalna
                if (!value || value === originalValue) {
                    _updateValidationIcon('validation-product-name', null, null);
                    return;
                }
                
                // Debounce walidacji
                if (validationTimeouts['product-name']) {
                    clearTimeout(validationTimeouts['product-name']);
                }
                
                validationTimeouts['product-name'] = setTimeout(async () => {
                    await _validateField('product-name', value);
                }, 500);
            });
        }
        
        // Walidacja EAN
        const eanInput = modal.querySelector('#change-price-ean');
        if (eanInput) {
            eanInput.addEventListener('input', (e) => {
                const value = e.target.value.trim();
                const originalValue = currentProduct.Kod_EAN || '';
                
                // Ukryj ikonę jeśli wartość jest pusta lub taka sama jak oryginalna
                if (!value || value === originalValue) {
                    _updateValidationIcon('validation-ean', null, null);
                    return;
                }
                
                // Debounce walidacji
                if (validationTimeouts['ean']) {
                    clearTimeout(validationTimeouts['ean']);
                }
                
                validationTimeouts['ean'] = setTimeout(async () => {
                    await _validateField('ean', value);
                }, 500);
            });
        }
    }

    async function _validateField(fieldType, value) {
        const modal = DOMElements.mainModal;
        let iconId;
        let checkValue;
        
        if (fieldType === 'product-name') {
            iconId = 'validation-product-name';
            checkValue = { ean: '', productName: value, skrot: '' };
        } else if (fieldType === 'ean') {
            iconId = 'validation-ean';
            checkValue = { ean: value, productName: '', skrot: '' };
        } else if (fieldType === 'name-on-pos') {
            iconId = 'validation-name-on-pos';
            checkValue = { ean: '', productName: '', skrot: value };
        } else {
            return;
        }
        
        const result = await _checkForDuplicates(
            checkValue.ean, 
            checkValue.productName,
            checkValue.skrot,
            currentProduct.Id_Towaru
        );
        
        if (fieldType === 'product-name') {
            // Dla nazwy produktu sprawdzamy czy jest duplikat nazwy
            // isValid = true jeśli NIE ma duplikatu LUB duplikat dotyczy innego pola (EAN, Skrot)
            const isValid = !result.isDuplicate || (result.isDuplicate && result.field !== 'Nazwa');
            const message = (result.isDuplicate && result.field === 'Nazwa') ? result.message : null;
            _updateValidationIcon(iconId, isValid, message);
        } else if (fieldType === 'ean') {
            // Dla EAN sprawdzamy czy jest duplikat EAN
            // isValid = true jeśli NIE ma duplikatu LUB duplikat dotyczy innego pola (Nazwa, Skrot)
            const isValid = !result.isDuplicate || (result.isDuplicate && result.field !== 'EAN');
            const message = (result.isDuplicate && result.field === 'EAN') ? result.message : null;
            _updateValidationIcon(iconId, isValid, message);
        } else if (fieldType === 'name-on-pos') {
            // Dla nazwy na kasie sprawdzamy czy jest duplikat Skrot
            // isValid = true jeśli NIE ma duplikatu LUB duplikat dotyczy innego pola (Nazwa, EAN)
            const isValid = !result.isDuplicate || (result.isDuplicate && result.field !== 'Skrot');
            const message = (result.isDuplicate && result.field === 'Skrot') ? result.message : null;
            _updateValidationIcon(iconId, isValid, message);
        }
    }

    function _updateValidationIcon(iconId, isValid, message = null) {
        const modal = DOMElements.mainModal;
        const icon = modal.querySelector(`#${iconId}`);
        
        if (!icon) return;
        
        // Usuń wszystkie klasy i tooltip
        icon.className = 'validation-icon';
        icon.innerHTML = '';
        icon.removeAttribute('title');
        
        // Usuń istniejący tooltip jeśli istnieje
        const existingTooltip = icon.parentElement.querySelector('.validation-tooltip');
        if (existingTooltip) {
            existingTooltip.remove();
        }
        
        if (isValid === null) {
            // Ukryj ikonę
            icon.classList.remove('show');
            // Sprawdź czy są błędy walidacji i zaktualizuj przycisk zapisu
            _updateSaveButtonState();
            return;
        }
        
        // Pokaż ikonę
        icon.classList.add('show');
        
        if (isValid) {
            // Zielony ptaszek
            icon.classList.add('validation-valid');
            icon.innerHTML = '<i class="fas fa-check-circle"></i>';
            icon.setAttribute('title', 'Wartość jest dostępna');
        } else {
            // Czerwony X z tooltipem
            icon.classList.add('validation-invalid');
            icon.innerHTML = '<i class="fas fa-times-circle"></i>';
            
            // Dodaj tooltip z komunikatem błędu
            if (message) {
                icon.setAttribute('title', message);
                icon.style.pointerEvents = 'auto';
                icon.style.cursor = 'help';
                
                // Utwórz tooltip obok ikony
                const tooltip = document.createElement('div');
                tooltip.className = 'validation-tooltip';
                tooltip.textContent = message;
                icon.parentElement.appendChild(tooltip);
            }
        }
        
        // Sprawdź czy są błędy walidacji i zaktualizuj przycisk zapisu
        _updateSaveButtonState();
    }

    async function _checkForDuplicates(newEAN, newProductName, newSkrot = '', currentProductId) {
        // Sprawdź czy nowy EAN nie jest już używany przez inny produkt
        if (newEAN && newEAN.trim() !== '') {
            const eanSearchResult = await window.electronAPI.searchProducts({ 
                query: newEAN.trim(), 
                page: 1, 
                limit: 100 
            });
            
            if (eanSearchResult.success && eanSearchResult.products) {
                const duplicateByEAN = eanSearchResult.products.find(p => {
                    const productId = p.Id_Towaru || p.Kod_EAN || p.Kod_PLU;
                    const currentId = currentProductId || currentProduct.Id_Towaru;
                    // Sprawdź czy to inny produkt (nie ten sam) i ma identyczny EAN
                    return productId !== currentId && 
                           p.Kod_EAN && 
                           p.Kod_EAN.trim().toUpperCase() === newEAN.trim().toUpperCase();
                });
                
                if (duplicateByEAN) {
                    return {
                        isDuplicate: true,
                        field: 'EAN',
                        message: `Produkt z kodem EAN "${newEAN}" już istnieje w bazie (ID: ${duplicateByEAN.Id_Towaru || 'brak'}, Nazwa: ${duplicateByEAN.Nazwa || 'brak'}).`
                    };
                }
            }
        }

        // Sprawdź czy nowa nazwa produktu nie jest identyczna z nazwą innego produktu
        if (newProductName && newProductName.trim() !== '') {
            const nameSearchResult = await window.electronAPI.searchProducts({ 
                query: newProductName.trim(), 
                page: 1, 
                limit: 100 
            });
            
            if (nameSearchResult.success && nameSearchResult.products) {
                const duplicateByName = nameSearchResult.products.find(p => {
                    const productId = p.Id_Towaru || p.Kod_EAN || p.Kod_PLU;
                    const currentId = currentProductId || currentProduct.Id_Towaru;
                    // Sprawdź czy to inny produkt (nie ten sam) i ma identyczną nazwę
                    return productId !== currentId && 
                           p.Nazwa && 
                           p.Nazwa.trim().toLowerCase() === newProductName.trim().toLowerCase();
                });
                
                if (duplicateByName) {
                    return {
                        isDuplicate: true,
                        field: 'Nazwa',
                        message: `Produkt o nazwie "${newProductName}" już istnieje w bazie (ID: ${duplicateByName.Id_Towaru || 'brak'}, EAN: ${duplicateByName.Kod_EAN || 'brak'}).`
                    };
                }
            }
        }

        // Sprawdź czy nowa nazwa na kasie (Skrot) nie jest identyczna z nazwą na kasie innego produktu
        if (newSkrot && newSkrot.trim() !== '') {
            const skrotSearchResult = await window.electronAPI.searchProducts({ 
                query: newSkrot.trim(), 
                page: 1, 
                limit: 100 
            });
            
            if (skrotSearchResult.success && skrotSearchResult.products) {
                const duplicateBySkrot = skrotSearchResult.products.find(p => {
                    const productId = p.Id_Towaru || p.Kod_EAN || p.Kod_PLU;
                    const currentId = currentProductId || currentProduct.Id_Towaru;
                    // Sprawdź czy to inny produkt (nie ten sam) i ma identyczną nazwę na kasie
                    const productSkrot = p.Skrot || p.Nazwa || '';
                    return productId !== currentId && 
                           productSkrot && 
                           productSkrot.trim().toLowerCase() === newSkrot.trim().toLowerCase();
                });
                
                if (duplicateBySkrot) {
                    return {
                        isDuplicate: true,
                        field: 'Skrot',
                        message: `Produkt o nazwie na kasie "${newSkrot}" już istnieje w bazie (ID: ${duplicateBySkrot.Id_Towaru || 'brak'}, EAN: ${duplicateBySkrot.Kod_EAN || 'brak'}).`
                    };
                }
            }
        }

        return { isDuplicate: false };
    }

    function _updateSaveButtonState() {
        const modal = DOMElements.mainModal;
        if (!modal) return;
        
        // Sprawdź czy są błędy walidacji (zwraca tablicę błędów lub false)
        const validationErrors = _hasValidationErrors();
        const hasErrors = validationErrors !== false;
        
        // Znajdź przycisk zapisu
        const saveBtn = modal.querySelector('#price-modal-save-btn');
        
        if (saveBtn) {
            if (hasErrors) {
                // Zablokuj przycisk jeśli są błędy walidacji
                saveBtn.disabled = true;
                saveBtn.classList.add('disabled');
                saveBtn.style.opacity = '0.5';
                saveBtn.style.cursor = 'not-allowed';
                saveBtn.title = 'Popraw błędy walidacji przed zapisem';
            } else {
                // Odblokuj przycisk jeśli nie ma błędów
                saveBtn.disabled = false;
                saveBtn.classList.remove('disabled');
                saveBtn.style.opacity = '1';
                saveBtn.style.cursor = 'pointer';
                saveBtn.title = '';
            }
        }
    }

    function _hasValidationErrors() {
        const modal = (window.DOMElements && window.DOMElements.mainModal) || document.getElementById('main-modal');
        if (!modal) return false;
        
        // Lista ID ikon walidacji do sprawdzenia
        const validationIconIds = [
            'validation-product-name',
            'validation-ean',
            'validation-name-on-pos'
        ];
        
        const invalidFields = [];
        
        validationIconIds.forEach(iconId => {
            const icon = modal.querySelector(`#${iconId}`);
            if (icon) {
                // Sprawdź czy ikona jest widoczna (ma klasę 'show') i czy ma błąd (klasa 'validation-invalid')
                if (icon.classList.contains('show') && icon.classList.contains('validation-invalid')) {
                    // Pobierz nazwę pola z tooltipa lub tytułu
                    const tooltip = icon.parentElement.querySelector('.validation-tooltip');
                    const title = icon.getAttribute('title') || tooltip?.textContent || '';
                    
                    // Mapuj ID ikony na czytelną nazwę pola
                    let fieldName = '';
                    if (iconId === 'validation-product-name') fieldName = 'Nazwa produktu';
                    else if (iconId === 'validation-ean') fieldName = 'Kod EAN';
                    else if (iconId === 'validation-name-on-pos') fieldName = 'Nazwa na kasie';
                    
                    invalidFields.push({
                        field: fieldName,
                        message: title || `Pole "${fieldName}" zawiera błędy walidacji`
                    });
                }
            }
        });
        
        return invalidFields.length > 0 ? invalidFields : false;
    }

    async function _handleSave() {
        // WAŻNE: Musimy zebrać wartości PRZED wyświetleniem modala potwierdzenia,
        // ponieważ modal potwierdzenia zastępuje zawartość main-modal
        const modal = (window.DOMElements && window.DOMElements.mainModal) || document.getElementById('main-modal');
        
        if (!modal) {
            NotificationModule.error("Modal nie został znaleziony.", "Błąd");
            return;
        }
        
        // Sprawdź czy są błędy walidacji przed zapisem
        const validationErrors = _hasValidationErrors();
        if (validationErrors) {
            const errorMessages = validationErrors.map(err => `• ${err.field}: ${err.message}`).join('\n');
            NotificationModule.error(
                `Nie można zapisać produktu. Popraw następujące błędy walidacji:\n\n${errorMessages}`,
                "Błędy walidacji"
            );
            return; // Przerwij zapis
        }
        
        // Przelicz ostatni raz na podstawie ceny brutto PRZED zbieraniem wartości
        _recalculateFromGrossPrice();

        // Szukaj pól w modalu - szukamy bezpośrednio w document, bo modal może być ukryty
        const sellGrossInput = document.querySelector('#change-price-sell-gross');
        const vatSelect = document.querySelector('#change-price-vat');
        const purchaseNetInput = document.querySelector('#change-price-purchase-net');
        const eanInput = document.querySelector('#change-price-ean');
        const productNameInput = document.querySelector('#change-price-product-name');
        const nameOnPosInput = document.querySelector('#change-price-name-on-pos');
        const unitSelect = document.querySelector('#change-price-unit');
        const categorySelect = document.querySelector('#change-price-category');

        // Sprawdź które pola nie zostały znalezione
        const missingFields = [];
        if (!sellGrossInput) missingFields.push('change-price-sell-gross');
        if (!vatSelect) missingFields.push('change-price-vat');
        if (!purchaseNetInput) missingFields.push('change-price-purchase-net');
        if (!eanInput) missingFields.push('change-price-ean');
        if (!productNameInput) missingFields.push('change-price-product-name');
        if (!nameOnPosInput) missingFields.push('change-price-name-on-pos');
        if (!unitSelect) missingFields.push('change-price-unit');
        if (!categorySelect) missingFields.push('change-price-category');

        if (missingFields.length > 0) {
            console.error('[PriceChange] Brakujące pola formularza:', missingFields);
            NotificationModule.error(`Nie można znaleźć pól formularza: ${missingFields.join(', ')}`, "Błąd");
            return;
        }
        
        // Teraz zbierz wartości PRZED wyświetleniem modala potwierdzenia
        const grossSalePrice = parseFloat(sellGrossInput.value.replace(',', '.')) || 0;
        const vatRate = parseFloat(vatSelect.value) || 0;
        // WAŻNE: Nie zaokrąglaj ceny netto - zachowaj pełną precyzję (4 miejsca po przecinku dla Firestore/SQL)
        // Zaokrąglenie tylko do 2 miejsc jest używane tylko do wyświetlania w UI
        const netSalePrice = grossSalePrice / (1 + vatRate / 100);
        const purchasePrice = parseFloat(purchaseNetInput.value.replace(',', '.')) || 0;
        const marginPercent = purchasePrice > 0 ? ((netSalePrice / purchasePrice) - 1) * 100 : 0;

        const newEAN = eanInput.value.trim();
        const newProductName = productNameInput.value.trim();
        const newNameOnPos = nameOnPosInput.value.trim() || newProductName;
        
        // Potwierdzenie przed zapisem (PO zebraniu wartości)
        const confirmed = await NotificationModule.confirm(
            `Czy na pewno chcesz zapisać zmiany dla produktu "${newProductName || currentProduct.Nazwa || 'Brak nazwy'}"?`,
            "Potwierdź zapis"
        );
        
        if (!confirmed.value) {
            return; // Anulowano
        }

        // Sprawdź czy wartości się zmieniły
        const eanChanged = newEAN !== (currentProduct.Kod_EAN || '');
        const productNameChanged = newProductName !== (currentProduct.Nazwa || '');
        const nameOnPosChanged = newNameOnPos !== (currentProduct.Skrot || currentProduct.Nazwa || '');

        // Walidacja duplikatów tylko jeśli wartości się zmieniły
        if (eanChanged || productNameChanged || nameOnPosChanged) {
            const duplicateCheck = await _checkForDuplicates(newEAN, newProductName, newNameOnPos, currentProduct.Id_Towaru);
            
            if (duplicateCheck.isDuplicate) {
                NotificationModule.error(duplicateCheck.message, `Duplikat ${duplicateCheck.field}`);
                return; // Przerwij zapis
            }
        }

        const updatedData = {
            Id_Towaru: currentProduct.Id_Towaru,
            Nazwa: newProductName || currentProduct.Nazwa,
            Skrot: newNameOnPos || newProductName || currentProduct.Nazwa,
            Kod_EAN: newEAN || currentProduct.Kod_EAN,
            Kod_PLU: currentProduct.Kod_PLU,
            Jednostka: unitSelect.value,
            Asortyment: categorySelect.value,
            Cena_Netto_Zakupu: purchasePrice,
            Marza: marginPercent,
            Stawka_VAT: vatRate,
            Cena_Detaliczna: netSalePrice,
            Cena_Brutto_Calculated: grossSalePrice,
            source: 'Terminal', // Oznaczenie źródła zmiany
            updatedAt: new Date().toISOString(),
            terminalId: (await window.electronAPI.getPosConfig()).terminalId || 'unknown',
            syncedToSQL: false  // WAŻNE: Flaga oznaczająca, że produkt nie został jeszcze zsynchronizowany do SQL
        };

        console.log('[PriceChange] Wysyłane dane do aktualizacji:', {
            Id_Towaru: updatedData.Id_Towaru,
            Nazwa: updatedData.Nazwa,
            Cena_Brutto_Calculated: updatedData.Cena_Brutto_Calculated,
            Cena_Detaliczna: updatedData.Cena_Detaliczna,
            Stawka_VAT: updatedData.Stawka_VAT,
            'Stara cena brutto': currentProduct.Cena_Brutto_Calculated,
            'Nowa cena brutto': grossSalePrice
        });

        try {
            // Najpierw aktualizuj lokalną bazę
            const localResult = await window.electronAPI.updateProduct(updatedData);
            console.log('[PriceChange] Wynik aktualizacji lokalnej bazy:', localResult);
            if (!localResult.success) {
                console.error('[PriceChange] Błąd aktualizacji lokalnej bazy:', localResult.error);
                throw new Error(localResult.error);
            }
            
            if (localResult.changes === 0) {
                console.warn('[PriceChange] ⚠️ Lokalna baza zwróciła 0 zmian!');
                NotificationModule.error('Nie udało się zaktualizować produktu w bazie danych. Sprawdź konsolę.', "Błąd zapisu");
                return;
            }

            // Następnie wyślij do Firestore z informacją o źródle Terminal
            const firestoreResult = await window.electronAPI.updateProductInFirestore(updatedData);
            if (!firestoreResult.success) {
                // Jeśli błąd to duplikat, sprawdź czy to nie jest ten sam produkt
                if (firestoreResult.error && firestoreResult.error.includes('już istnieje')) {
                    // Wyciągnij ID z komunikatu błędu (jeśli istnieje)
                    const idMatch = firestoreResult.error.match(/ID:\s*(\d+)/);
                    const duplicateId = idMatch ? idMatch[1] : null;
                    const currentId = String(currentProduct.Id_Towaru);
                    
                    // Jeśli ID duplikatu to ID aktualnie edytowanego produktu, to nie jest to prawdziwy duplikat
                    if (duplicateId && duplicateId === currentId) {
                        console.log('[PriceChange] Duplikat w Firestore to ten sam produkt - kontynuuję zapis');
                        // To nie jest prawdziwy duplikat - kontynuuj
                    } else {
                        // To jest prawdziwy duplikat innego produktu
                        NotificationModule.error(firestoreResult.error, "Duplikat w Firestore");
                        return; // Przerwij zapis
                    }
                } else {
                    console.warn('[PriceChange] Ostrzeżenie: Nie udało się zaktualizować w Firestore:', firestoreResult.error);
                    // Nie przerywamy - lokalna aktualizacja się powiodła
                }
            }

            // Wyczyść walidację przed zamknięciem modala
            _cleanupValidation();
            ModalModule.hide();
            NotificationModule.success(`Zaktualizowano cenę produktu: ${currentProduct.Nazwa}`, "Zapisano");
            
            if (typeof onSaveCallback === 'function') {
                onSaveCallback();
            }
        } catch (err) {
            console.error('[PriceChange] Błąd zapisu:', err);
            NotificationModule.error(`Błąd zapisu: ${err.message}`, "Błąd");
        } finally {
            // Upewnij się, że zawsze czyścimy timeouty nawet przy błędzie
            Object.keys(validationTimeouts).forEach(key => {
                if (validationTimeouts[key]) {
                    clearTimeout(validationTimeouts[key]);
                    validationTimeouts[key] = null;
                }
            });
        }
    }

    return { open };
})();

// Eksportuj moduł do globalnego zakresu
window.PriceChangeModule = PriceChangeModule;


