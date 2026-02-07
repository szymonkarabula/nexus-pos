// === MODUŁ DO DODAWANIA NOWEGO PRODUKTU ===
const AddProductModule = (() => {
    let onSaveCallback = null;
    const validationTimeouts = {};
    let savedModalContent = null; // Zmienna do przechowywania zawartości modala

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

    function open(callback) {
        onSaveCallback = callback;
        
        // Wyczyść poprzednie tooltippy i timeouty przed otwarciem nowego modala
        _cleanupValidation();

        ModalModule.show({
            customContent: document.getElementById('change-price-form-content').cloneNode(true),
            title: "Dodaj Nowy Produkt",
            icon: 'fas fa-plus-circle',
            actions: [
                ModalModule.createModalButton("Anuluj", "cancel-add-product", false, "fas fa-times", () => {
                    _cleanupValidation();
                    ModalModule.hide();
                }),
                ModalModule.createModalButton("Dodaj Produkt", "save-add-product", true, "fas fa-check", _handleSave)
            ],
            onShown: () => {
                _initForm();
                // Inicjalizuj przycisk klawiatury w prawym górnym rogu
                _initKeyboardToggle();
                // Ukryj numpad sidebar domyślnie (można go pokazać przez przycisk)
                const modal = DOMElements.mainModal;
                const keyboardSidebar = modal.querySelector('#price-modal-keyboard-sidebar');
                if (keyboardSidebar) {
                    keyboardSidebar.style.display = 'block'; // Pozwól na wyświetlanie, ale ukryj przez CSS
                    keyboardSidebar.classList.remove('active');
                }
                // Zapisz zawartość modala
                if (modal) {
                    const modalContentArea = modal.querySelector('.modal-content-area');
                    if (modalContentArea) {
                        savedModalContent = modalContentArea.innerHTML;
                    }
                }
                // Zaktualizuj stan przycisku zapisu po inicjalizacji
                _updateSaveButtonState();
            },
            onHide: () => {
                _cleanupValidation();
                savedModalContent = null;
            }
        });
    }

    function _restoreModalContent() {
        // Przywróć zawartość modala dodawania produktu
        const modal = DOMElements.mainModal;
        if (modal && savedModalContent) {
            const modalContentArea = modal.querySelector('.modal-content-area');
            if (modalContentArea) {
                modalContentArea.innerHTML = savedModalContent;
                // Ponownie zainicjalizuj formularz
                _initForm();
                // Ponownie zainicjalizuj przycisk klawiatury
                _initKeyboardToggle();
                // Zaktualizuj stan przycisku zapisu
                setTimeout(() => _updateSaveButtonState(), 100);
            }
        }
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
            toggleBtn.title = 'Pokaż/Ukryj klawiaturę numeryczną';
            toggleBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                _toggleKeyboard();
            });
            header.appendChild(toggleBtn);
        }
    }

    function _toggleKeyboard() {
        const modal = DOMElements.mainModal;
        const keyboardSidebar = modal.querySelector('#price-modal-keyboard-sidebar');
        const toggleBtn = modal.querySelector('.price-keyboard-toggle-btn');
        
        if (!keyboardSidebar) return;
        
        const isActive = keyboardSidebar.classList.contains('active');
        
        if (isActive) {
            // Ukryj klawiaturę
            keyboardSidebar.classList.remove('active');
            if (toggleBtn) toggleBtn.classList.remove('active');
        } else {
            // Pokaż klawiaturę
            keyboardSidebar.style.display = 'block';
            keyboardSidebar.classList.add('active');
            if (toggleBtn) toggleBtn.classList.add('active');
            
            // Sprawdź aktywne pole - jeśli to pole numeryczne użyj numpad, inaczej QWERTY
            const activeField = document.activeElement;
            const fieldId = activeField && activeField.id ? activeField.id : 'change-price-product-name';
            
            // Pola numeryczne (ceny, marże) - użyj numpad
            const numericFields = ['change-price-purchase-net', 'change-price-sell-gross', 'change-price-margin-percent', 'change-price-margin-amount'];
            const isNumericField = numericFields.includes(fieldId);
            
            // Wyczyść poprzednią klawiaturę
            const oldKeyboard = keyboardSidebar.querySelector('.virtual-keyboard, .numpad-modern-grid');
            if (oldKeyboard) oldKeyboard.remove();
            
            if (isNumericField) {
                // Użyj numpad dla pól numerycznych
                if (window.NumpadInputModule) {
                    const numpad = window.NumpadInputModule.createNumpad(fieldId);
                    keyboardSidebar.appendChild(numpad);
                }
            } else {
                // Użyj klawiatury QWERTY dla pól tekstowych (nazwa produktu, EAN, itp.)
                if (window.VirtualKeyboardModule) {
                    const keyboard = window.VirtualKeyboardModule.createKeyboard(fieldId);
                    keyboardSidebar.appendChild(keyboard);
                    
                    // Inicjalizuj klawiaturę
                    if (window.VirtualKeyboardModule.initForModal) {
                        window.VirtualKeyboardModule.initForModal(keyboardSidebar);
                    }
                } else if (window.NumpadInputModule) {
                    // Fallback do numpad jeśli VirtualKeyboardModule nie istnieje
                    const numpad = window.NumpadInputModule.createNumpad(fieldId);
                    keyboardSidebar.appendChild(numpad);
                }
            }
        }
    }

    function _validateProductName(name, trim = true) {
        if (!name) return '';

        // Usuń nieprawidłowe znaki (zostaw litery, cyfry, spacje, polskie znaki, niektóre znaki specjalne)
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

    function _validateEAN(ean) {
        if (!ean) return '';
        
        // Usuń wszystkie znaki, które nie są cyframi
        let validated = ean.replace(/[^\d]/g, '');
        
        // Ogranicz długość do 13 znaków (standardowy EAN-13)
        if (validated.length > 13) {
            validated = validated.substring(0, 13);
        }
        
        return validated;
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
        
        const result = await _checkForDuplicates(checkValue.ean, checkValue.productName, checkValue.skrot);
        
        if (fieldType === 'product-name') {
            // Dla nazwy produktu sprawdzamy czy jest duplikat nazwy
            // isValid = true jeśli NIE ma duplikatu
            const isValid = !result.isDuplicate || (result.isDuplicate && result.field !== 'Nazwa');
            const message = (result.isDuplicate && result.field === 'Nazwa') ? result.message : null;
            _updateValidationIcon(iconId, isValid, message);
        } else if (fieldType === 'ean') {
            // Dla EAN sprawdzamy czy jest duplikat EAN
            // isValid = true jeśli NIE ma duplikatu
            const isValid = !result.isDuplicate || (result.isDuplicate && result.field !== 'EAN');
            const message = (result.isDuplicate && result.field === 'EAN') ? result.message : null;
            _updateValidationIcon(iconId, isValid, message);
        } else if (fieldType === 'name-on-pos') {
            // Dla nazwy na kasie sprawdzamy czy jest duplikat Skrot
            // isValid = true jeśli NIE ma duplikatu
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

    function _updateSaveButtonState() {
        const modal = DOMElements.mainModal;
        if (!modal) return;
        
        // Sprawdź czy są błędy walidacji
        const hasErrors = _hasValidationErrors();
        
        // Znajdź przycisk zapisu
        const saveBtn = modal.querySelector('#save-add-product, button[data-action="save"], .modal-btn[data-action="save"], .modal-actions button:last-child, .modal-button:not(.secondary)');
        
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

    function _initForm() {
        const modal = DOMElements.mainModal;
        
        // Wyczyść wszystkie pola (pusty formularz dla nowego produktu)
        const productNameInput = modal.querySelector('#change-price-product-name');
        const nameOnPosInput = modal.querySelector('#change-price-name-on-pos');
        const eanInput = modal.querySelector('#change-price-ean');
        
        if (productNameInput) productNameInput.value = 'Nowy produkt';
        if (nameOnPosInput) nameOnPosInput.value = '';
        modal.querySelector('#change-price-purchase-net').value = '0,00';
        modal.querySelector('#change-price-vat').value = '23.00';
        modal.querySelector('#change-price-sell-gross').value = '0,00';
        if (eanInput) eanInput.value = '';
        modal.querySelector('#change-price-unit').value = 'szt';
        modal.querySelector('#change-price-margin-percent').value = '0,00';
        modal.querySelector('#change-price-margin-amount').value = '0,00';
        
        // Upewnij się, że pola tekstowe mogą przyjmować input z fizycznej klawiatury
        const textFields = [productNameInput, nameOnPosInput, eanInput];
        textFields.forEach(input => {
            if (input) {
                input.removeAttribute('readonly');
                input.readOnly = false;
                input.removeAttribute('disabled');
                input.disabled = false;
                input.inputMode = 'text';
                
                // Dodaj obsługę focus - zmień klawiaturę na QWERTY dla pól tekstowych
                input.addEventListener('focus', (e) => {
                    const keyboardSidebar = modal.querySelector('#price-modal-keyboard-sidebar');
                    if (keyboardSidebar && keyboardSidebar.classList.contains('active')) {
                        const oldKeyboard = keyboardSidebar.querySelector('.numpad-modern-grid, .virtual-keyboard');
                        if (oldKeyboard) oldKeyboard.remove();
                        
                        // To jest pole tekstowe - użyj QWERTY
                        if (window.VirtualKeyboardModule) {
                            const keyboard = window.VirtualKeyboardModule.createKeyboard(input.id);
                            keyboardSidebar.appendChild(keyboard);
                            if (window.VirtualKeyboardModule.initForModal) {
                                window.VirtualKeyboardModule.initForModal(keyboardSidebar);
                            }
                        }
                    }
                });
            }
        });

        // Wypełnianie listy asortymentów
        const categorySelect = modal.querySelector('#change-price-category') || 
                               modal.querySelector('#new-product-category-select') ||
                               modal.querySelector('#edit-product-category-select');
        
        if (categorySelect) {
            categorySelect.innerHTML = AppState.knownCategories.map(cat => `<option value="${cat}">${cat}</option>`).join('');
            if (AppState.knownCategories.length > 0) {
                categorySelect.value = AppState.knownCategories[0];
            }
        }

        // Listener dla dodawania nowego asortymentu
        const addCategoryBtn = modal.querySelector('#change-price-add-category-btn') || 
                               modal.querySelector('#new-product-add-category-btn') ||
                               modal.querySelector('#edit-product-add-category-btn') ||
                               modal.querySelector('#add-new-category-btn');
        if (addCategoryBtn) {
            // Usuń stare listenery jeśli istnieją
            const newBtn = addCategoryBtn.cloneNode(true);
            addCategoryBtn.parentNode.replaceChild(newBtn, addCategoryBtn);
            
            newBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                _handleAddNewCategory(modal);
            });
        }

        // Ustaw pola numeryczne - pozwól na wpisywanie z klawiatury fizycznej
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
                
                // Upewnij się, że pole może przyjmować input
                input.addEventListener('focus', (e) => {
                    e.target.readOnly = false;
                    e.target.removeAttribute('readonly');
                    // Jeśli klawiatura jest aktywna, zaktualizuj ją dla tego pola (numpad dla pól numerycznych)
                    const keyboardSidebar = modal.querySelector('#price-modal-keyboard-sidebar');
                    if (keyboardSidebar && keyboardSidebar.classList.contains('active')) {
                        const oldKeyboard = keyboardSidebar.querySelector('.numpad-modern-grid, .virtual-keyboard');
                        if (oldKeyboard) oldKeyboard.remove();
                        
                        // To jest pole numeryczne - użyj numpad
                        if (window.NumpadInputModule) {
                            const numpad = window.NumpadInputModule.createNumpad(fieldId);
                            keyboardSidebar.appendChild(numpad);
                        }
                    }
                });
                // Przy kliknięciu upewnij się, że pole jest gotowe do edycji
                input.addEventListener('click', (e) => {
                    e.target.readOnly = false;
                    e.target.removeAttribute('readonly');
                });
            }
        });

        // Inicjalizuj przyciski akcji (usunięto inicjalizację numpada)
        _initActionButtons(modal);

        // Listenery do dynamicznego przeliczania
        modal.querySelector('#change-price-purchase-net').addEventListener('input', () => _recalculateFromPurchaseOrVAT());
        modal.querySelector('#change-price-vat').addEventListener('change', () => _recalculateFromPurchaseOrVAT());
        modal.querySelector('#change-price-sell-gross').addEventListener('input', () => _recalculateFromGrossPrice());
        modal.querySelector('#change-price-margin-percent').addEventListener('input', () => _recalculateFromMarginPercent());
        modal.querySelector('#change-price-margin-amount').addEventListener('input', () => _recalculateFromMarginAmount());

        // Dodaj ikonę walidacji dla nazwy produktu (jeśli nie istnieje)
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

        // Walidacja i synchronizacja nazwy produktu -> nazwa na kasie
        if (productNameInput && nameOnPosInput) {
            productNameInput.addEventListener('input', (e) => {
                // Podczas pisania pozwól na spacje na końcu - nie używaj trim
                const validatedValue = _validateProductName(e.target.value, false);
                e.target.value = validatedValue;
                nameOnPosInput.value = validatedValue.trim();
                
                // Walidacja duplikatów dla nazwy produktu
                const value = validatedValue.trim();
                if (!value) {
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
            productNameInput.addEventListener('blur', (e) => {
                // Podczas blur usuń spacje na początku i końcu
                const validatedValue = _validateProductName(e.target.value, true);
                e.target.value = validatedValue;
                nameOnPosInput.value = validatedValue;
                
                // Walidacja po blur
                if (validatedValue.trim()) {
                    _validateField('product-name', validatedValue.trim());
                }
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
                if (!value) {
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
                if (validatedValue.trim()) {
                    _validateField('name-on-pos', validatedValue.trim());
                } else {
                    _updateValidationIcon('validation-name-on-pos', null, null);
                }
            });
        }

        // Walidacja EAN z wizualną ikoną
        if (eanInput) {
            eanInput.addEventListener('input', (e) => {
                const validatedValue = _validateEAN(e.target.value);
                e.target.value = validatedValue;
                
                // Walidacja duplikatów dla EAN
                if (!validatedValue) {
                    _updateValidationIcon('validation-ean', null, null);
                    return;
                }
                
                // Debounce walidacji
                if (validationTimeouts['ean']) {
                    clearTimeout(validationTimeouts['ean']);
                }
                
                validationTimeouts['ean'] = setTimeout(async () => {
                    await _validateField('ean', validatedValue);
                }, 500);
            });
            eanInput.addEventListener('blur', (e) => {
                const validatedValue = _validateEAN(e.target.value);
                e.target.value = validatedValue;
                
                // Walidacja po blur
                if (validatedValue) {
                    _validateField('ean', validatedValue);
                }
            });
        }
    }

    function _initNumpadToggle(modal) {
        // Sprawdź czy istnieje kontener klawiatury
        const keyboardSidebar = modal.querySelector('#price-modal-keyboard-sidebar');
        
        // Jeśli nie ma kontenera, utwórz go i dodaj przycisk toggle
        if (keyboardSidebar && !modal.querySelector('.price-modal-keyboard-toggle')) {
            const toggleBtn = document.createElement('button');
            toggleBtn.className = 'price-modal-keyboard-toggle';
            toggleBtn.innerHTML = '<i class="fas fa-keyboard"></i>';
            toggleBtn.title = 'Pokaż/ukryj klawiaturę wirtualną';
            toggleBtn.style.cssText = `
                position: fixed;
                bottom: 20px;
                right: 20px;
                width: 50px;
                height: 50px;
                border-radius: 50%;
                background: var(--nexus-blue);
                color: white;
                border: none;
                font-size: 1.2rem;
                cursor: pointer;
                z-index: 10000;
                box-shadow: 0 4px 12px rgba(0, 110, 255, 0.4);
                transition: all 0.3s ease;
            `;
            
            toggleBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                keyboardSidebar.classList.toggle('active');
                
                if (keyboardSidebar.classList.contains('active') && !keyboardSidebar.querySelector('.virtual-keyboard')) {
                    // Utwórz klawiaturę QWERTY (zamiast numpada)
                    if (window.VirtualKeyboardModule) {
                        const activeField = document.activeElement;
                        const fieldId = activeField && activeField.id ? activeField.id : 'new-product-name';
                        const keyboard = window.VirtualKeyboardModule.createKeyboard(fieldId);
                        keyboardSidebar.appendChild(keyboard);
                        
                        // Inicjalizuj klawiaturę
                        if (window.VirtualKeyboardModule.initForModal) {
                            window.VirtualKeyboardModule.initForModal(keyboardSidebar);
                        }
                    }
                }
            });
            
            modal.appendChild(toggleBtn);
        }
    }

    function _handleAddNewCategory(modal) {
        if (!window.NotificationModule) {
            console.error('[AddProduct] NotificationModule nie jest dostępny');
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
                                console.warn('[AddProduct] Nie udało się zapisać asortymentów:', err);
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
                    // Jeśli anulowano, po prostu przywróć poprzedni stan
                    _restoreModalWithValues(currentValues);
                }
            });
    }

    function _restoreModalWithValues(values, newCategory = null) {
        // NotificationModule.show nadpisuje CAŁY modal (tytuł, ikona, treść, przyciski)
        // i ukrywa go po zamknięciu. Musimy ponownie otworzyć modal od zera.
        ModalModule.show({
            customContent: document.getElementById('change-price-form-content').cloneNode(true),
            title: "Dodaj Nowy Produkt",
            icon: 'fas fa-plus-circle',
            actions: [
                ModalModule.createModalButton("Anuluj", "cancel-add-product", false, "fas fa-times", () => {
                    _cleanupValidation();
                    ModalModule.hide();
                }),
                ModalModule.createModalButton("Dodaj Produkt", "save-add-product", true, "fas fa-check", _handleSave)
            ],
            onShown: () => {
                _initForm();
                _initKeyboardToggle();
                
                // Zapisz zawartość modala ponownie
                const modal = DOMElements.mainModal;
                if (modal) {
                    const modalContentArea = modal.querySelector('.modal-content-area');
                    if (modalContentArea) {
                        savedModalContent = modalContentArea.innerHTML;
                    }
                }
                
                // Po krótkim opóźnieniu przywróć wartości użytkownika
                setTimeout(() => {
                    const modal = DOMElements.mainModal;
                    if (!modal) return;

                    if (values.name !== undefined) {
                        const el = modal.querySelector('#change-price-product-name');
                        if (el) el.value = values.name;
                    }
                    if (values.posName !== undefined) {
                        const el = modal.querySelector('#change-price-name-on-pos');
                        if (el) el.value = values.posName;
                    }
                    if (values.ean !== undefined) {
                        const el = modal.querySelector('#change-price-ean');
                        if (el) el.value = values.ean;
                    }
                    if (values.purchase !== undefined) {
                        const el = modal.querySelector('#change-price-purchase-net');
                        if (el) el.value = values.purchase;
                    }
                    if (values.vat !== undefined) {
                        const el = modal.querySelector('#change-price-vat');
                        if (el) el.value = values.vat;
                    }
                    if (values.unit !== undefined) {
                        const el = modal.querySelector('#change-price-unit');
                        if (el) el.value = values.unit;
                    }
                    if (values.marginPercent !== undefined) {
                        const el = modal.querySelector('#change-price-margin-percent');
                        if (el) el.value = values.marginPercent;
                    }
                    if (values.marginAmount !== undefined) {
                        const el = modal.querySelector('#change-price-margin-amount');
                        if (el) el.value = values.marginAmount;
                    }
                    if (values.gross !== undefined) {
                        const el = modal.querySelector('#change-price-sell-gross');
                        if (el) el.value = values.gross;
                    }

                    // Odśwież listę asortymentów
                    const categorySelect = modal.querySelector('#change-price-category') || 
                                         modal.querySelector('#new-product-category-select') ||
                                         modal.querySelector('#edit-product-category-select');
                    
                    if (categorySelect) {
                        categorySelect.innerHTML = AppState.knownCategories.map(cat => `<option value="${cat}">${cat}</option>`).join('');
                        if (newCategory) {
                            categorySelect.value = newCategory;
                        } else if (values.category) {
                            categorySelect.value = values.category;
                        }
                    }
                    
                    _updateSaveButtonState();
                }, 50);
            },
            onHide: () => {
                _cleanupValidation();
                savedModalContent = null;
            }
        });
    }

    function _initActionButtons(modal) {
        // Znajdź przyciski utworzone przez ModalModule (mogą być w modal-actions lub modal-footer)
        const cancelBtn = modal.querySelector('#cancel-add-product, button[data-action="cancel"], .modal-btn[data-action="cancel"], .modal-actions button:first-child');
        const saveBtn = modal.querySelector('#save-add-product, button[data-action="save"], .modal-btn[data-action="save"], .modal-actions button:last-child');
        
        // Jeśli nie ma przycisków ModalModule, użyj przycisków z szablonu
        const templateCancelBtn = modal.querySelector('#price-modal-cancel-btn');
        const templateSaveBtn = modal.querySelector('#price-modal-save-btn');
        
        const handleCancel = (e) => {
            e.preventDefault();
            e.stopPropagation();
            _cleanupValidation();
            ModalModule.hide();
        };
        
        const handleSave = (e) => {
            e.preventDefault();
            e.stopPropagation();
            _handleSave();
        };
        
        if (cancelBtn) {
            cancelBtn.removeEventListener('click', handleCancel); // Usuń stary listener jeśli istnieje
            cancelBtn.addEventListener('click', handleCancel);
        }
        if (templateCancelBtn) {
            templateCancelBtn.removeEventListener('click', handleCancel);
            templateCancelBtn.addEventListener('click', handleCancel);
        }
        
        if (saveBtn) {
            saveBtn.removeEventListener('click', handleSave);
            saveBtn.addEventListener('click', handleSave);
        }
        if (templateSaveBtn) {
            templateSaveBtn.removeEventListener('click', handleSave);
            templateSaveBtn.addEventListener('click', handleSave);
        }
    }

    function _showNumpadForField(fieldId) {
        // Funkcja wyłączona - numpad jest kontrolowany przez przycisk w prawym górnym rogu
        // Użytkownik może używać przycisku do pokazania/ukrycia numpada
        return;
        
        // Kod poniżej nie jest używany (zakomentowany dla bezpieczeństwa):
        /*
        const modal = DOMElements.mainModal;
        const keyboardSidebar = modal.querySelector('#price-modal-keyboard-sidebar');
        
        if (keyboardSidebar) {
            // Rozwiń klawiaturę jeśli jest zwinięta
            if (!keyboardSidebar.classList.contains('active')) {
                keyboardSidebar.classList.add('active');
            }
            
            // Usuń stary numpad i utwórz nowy dla wybranego pola
            const oldNumpad = keyboardSidebar.querySelector('.numpad-modern-grid');
            if (oldNumpad) {
                oldNumpad.remove();
            }
            
            if (window.NumpadInputModule) {
                const numpad = window.NumpadInputModule.createNumpad(fieldId);
                keyboardSidebar.appendChild(numpad);
            }
        }
        */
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
        const purchasePrice = parseFloat(modal.querySelector('#change-price-purchase-net').value.replace(',', '.')) || 0;
        const vatRate = parseFloat(modal.querySelector('#change-price-vat').value);
        const grossSalePrice = parseFloat(modal.querySelector('#change-price-sell-gross').value.replace(',', '.')) || 0;

        if (grossSalePrice > 0) {
            const netSalePrice = window.roundToTwoDecimals(grossSalePrice / (1 + vatRate / 100));
            const marginAmount = netSalePrice - purchasePrice;
            const marginPercent = purchasePrice > 0 ? ((netSalePrice / purchasePrice) - 1) * 100 : 0;

            modal.querySelector('#change-price-margin-percent').value = marginPercent.toFixed(2).replace('.', ',');
            modal.querySelector('#change-price-margin-amount').value = marginAmount.toFixed(2).replace('.', ',');
        }
    }

    function _recalculateFromMarginPercent() {
        const modal = DOMElements.mainModal;
        const purchasePrice = parseFloat(modal.querySelector('#change-price-purchase-net').value.replace(',', '.')) || 0;
        const vatRate = parseFloat(modal.querySelector('#change-price-vat').value);
        const marginPercent = parseFloat(modal.querySelector('#change-price-margin-percent').value.replace(',', '.')) || 0;

        if (purchasePrice > 0) {
            const netSalePrice = window.roundToTwoDecimals(purchasePrice * (1 + marginPercent / 100));
            const grossSalePrice = window.roundToTwoDecimals(netSalePrice * (1 + vatRate / 100));
            const marginAmount = netSalePrice - purchasePrice;

            modal.querySelector('#change-price-sell-gross').value = grossSalePrice.toFixed(2).replace('.', ',');
            modal.querySelector('#change-price-margin-amount').value = marginAmount.toFixed(2).replace('.', ',');
        }
    }

    function _recalculateFromMarginAmount() {
        const modal = DOMElements.mainModal;
        const purchasePrice = parseFloat(modal.querySelector('#change-price-purchase-net').value.replace(',', '.')) || 0;
        const vatRate = parseFloat(modal.querySelector('#change-price-vat').value);
        const marginAmount = parseFloat(modal.querySelector('#change-price-margin-amount').value.replace(',', '.')) || 0;

        if (purchasePrice > 0) {
            const netSalePrice = purchasePrice + marginAmount;
            const grossSalePrice = window.roundToTwoDecimals(netSalePrice * (1 + vatRate / 100));
            const marginPercent = ((netSalePrice / purchasePrice) - 1) * 100;

            modal.querySelector('#change-price-sell-gross').value = grossSalePrice.toFixed(2).replace('.', ',');
            modal.querySelector('#change-price-margin-percent').value = marginPercent.toFixed(2).replace('.', ',');
        }
    }

    async function _checkForDuplicates(newEAN, newProductName, newSkrot = '') {
        // Sprawdź czy nowy EAN nie jest już używany przez inny produkt
        if (newEAN && newEAN.trim() !== '') {
            const eanSearchResult = await window.electronAPI.searchProducts({ 
                query: newEAN.trim(), 
                page: 1, 
                limit: 100 
            });
            
            if (eanSearchResult.success && eanSearchResult.products) {
                const duplicateByEAN = eanSearchResult.products.find(p => 
                    p.Kod_EAN && 
                    p.Kod_EAN.trim().toUpperCase() === newEAN.trim().toUpperCase()
                );
                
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
                const duplicateByName = nameSearchResult.products.find(p => 
                    p.Nazwa && 
                    p.Nazwa.trim().toLowerCase() === newProductName.trim().toLowerCase()
                );
                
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
                    const productSkrot = p.Skrot || p.Nazwa || '';
                    return productSkrot && 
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

    function _hasValidationErrors() {
        const modal = DOMElements.mainModal;
        if (!modal) return false;
        
        // Lista ID ikon walidacji do sprawdzenia
        const validationIconIds = [
            'validation-product-name',
            'validation-ean',
            'validation-name-on-pos'
        ];
        
        // Sprawdź czy są widoczne błędy walidacji (ikony z klasą 'validation-invalid')
        for (const iconId of validationIconIds) {
            const icon = modal.querySelector(`#${iconId}`);
            if (icon && icon.classList.contains('show') && icon.classList.contains('validation-invalid')) {
                return true; // Znaleziono błąd walidacji
            }
        }
        
        return false; // Brak błędów walidacji
    }

    function _getValidationErrors() {
        const modal = DOMElements.mainModal;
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
        const modal = DOMElements.mainModal;
        
        // Sprawdź czy są błędy walidacji przed zapisem
        const validationErrors = _getValidationErrors();
        if (validationErrors) {
            const errorMessages = validationErrors.map(err => `• ${err.field}: ${err.message}`).join('\n');
            
            // Użyj confirm zamiast error, aby użytkownik mógł wrócić do modala
            await NotificationModule.confirm(
                `Nie można dodać produktu. Popraw następujące błędy walidacji:\n\n${errorMessages}`,
                "Błędy walidacji"
            );
            
            // Przywróć zawartość modala po zamknięciu modala z błędem
            _restoreModalContent();
            return; // Przerwij zapis
        }
        
        // Przelicz ostatni raz na podstawie ceny brutto
        _recalculateFromGrossPrice();

        const grossSalePrice = parseFloat(modal.querySelector('#change-price-sell-gross').value.replace(',', '.')) || 0;
        const vatRate = parseFloat(modal.querySelector('#change-price-vat').value);
        const netSalePrice = window.roundToTwoDecimals(grossSalePrice / (1 + vatRate / 100));
        const purchasePrice = parseFloat(modal.querySelector('#change-price-purchase-net').value.replace(',', '.')) || 0;
        const marginPercent = purchasePrice > 0 ? ((netSalePrice / purchasePrice) - 1) * 100 : 0;

        // Pobierz i zwaliduj wartości
        const productNameInput = modal.querySelector('#change-price-product-name');
        const nameOnPosInput = modal.querySelector('#change-price-name-on-pos');
        const eanInput = modal.querySelector('#change-price-ean');

        if (!productNameInput || !nameOnPosInput || !eanInput) {
            NotificationModule.error("Nie można znaleźć pól formularza.", "Błąd");
            return;
        }

        const newProductName = _validateProductName(productNameInput.value, true);
        const newNameOnPos = _validateProductName(nameOnPosInput.value, true);
        const newEAN = _validateEAN(eanInput.value);
        const newName = newProductName || newNameOnPos || 'Nowy produkt';

        // Walidacja wymaganych pól
        const errors = [];
        
        if (!newProductName || newProductName.trim() === '' || newProductName.trim() === 'Nowy produkt') {
            errors.push({ field: 'Nazwa produktu', input: productNameInput });
        }

        if (!newNameOnPos || newNameOnPos.trim() === '') {
            errors.push({ field: 'Nazwa na kasie', input: nameOnPosInput });
        }

        // Walidacja Ceny Zakupu Netto
        if (purchasePrice <= 0) {
            errors.push({ field: 'Cena Zakupu Netto', input: modal.querySelector('#change-price-purchase-net') });
        }

        // Walidacja Ceny Brutto Sprzedaży
        if (grossSalePrice <= 0) {
            errors.push({ field: 'Cena Brutto Sprzedaży', input: modal.querySelector('#change-price-sell-gross') });
        }

        // Walidacja Stawki VAT
        const vatSelect = modal.querySelector('#change-price-vat');
        if (!vatSelect || !vatSelect.value) {
            errors.push({ field: 'Stawka VAT', input: vatSelect });
        }

        // Walidacja Asortymentu
        const categorySelect = modal.querySelector('#change-price-category');
        if (!categorySelect || !categorySelect.value) {
            errors.push({ field: 'Asortyment', input: categorySelect });
        }

        // Walidacja Jednostki
        const unitSelect = modal.querySelector('#change-price-unit');
        if (!unitSelect || !unitSelect.value) {
            errors.push({ field: 'Jednostka', input: unitSelect });
        }

        // Jeśli są błędy, wyświetl komunikaty i ustaw focus na pierwsze pole
        if (errors.length > 0) {
            const errorFields = errors.map(err => err.field).join(', ');
            
            await NotificationModule.confirm(
                `Wypełnij wszystkie wymagane pola:\n\n${errorFields}`,
                "Błąd Walidacji"
            );
            
            // Przywróć zawartość modala po zamknięciu modala z błędem
            _restoreModalContent();
            // Ustaw focus na pierwsze pole z błędem
            if (errors[0].input) {
                setTimeout(() => {
                    const input = modal.querySelector(`#${errors[0].input.id}`);
                    if (input) input.focus();
                }, 100);
            }
            return;
        }

        // Walidacja EAN (opcjonalna, ale jeśli jest podany, sprawdź format)
        if (newEAN && newEAN.length > 0 && newEAN.length < 8) {
            await NotificationModule.confirm(
                "Kod EAN musi mieć co najmniej 8 cyfr.",
                "Błąd Walidacji"
            );
            
            // Przywróć zawartość modala po zamknięciu modala z błędem
            _restoreModalContent();
            setTimeout(() => {
                const input = modal.querySelector('#change-price-ean');
                if (input) input.focus();
            }, 100);
            return;
        }

        // Walidacja duplikatów
        const duplicateCheck = await _checkForDuplicates(newEAN, newProductName, newNameOnPos);
        
        if (duplicateCheck.isDuplicate) {
            await NotificationModule.confirm(
                duplicateCheck.message,
                `Duplikat ${duplicateCheck.field}`
            );
            
            // Przywróć zawartość modala po zamknięciu modala z błędem
            _restoreModalContent();
            return; // Przerwij zapis
        }

        // Generuj unikalne ID produktu
        const productId = newEAN || `PROD_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        // Pobierz konfigurację
        const config = await window.electronAPI.getPosConfig();
        const unit = modal.querySelector('#change-price-unit').value;
        
        // Mapuj jednostkę na jMId (Firestore używa jMId, nie nazwy jednostki)
        const unitToJMId = { 'szt': '1', 'kg': '2', 'l': '3', 'op.': '4' };
        const jMId = unitToJMId[unit] || '1';
        
        // Oblicz stawka (stawkaVat_Procent * 100 dla Firestore)
        const stawka = Math.round(vatRate * 100);
        
        // Formatuj ceny jako stringi z 4 miejscami po przecinku (jak w Firestore)
        const formatPrice = (price) => parseFloat(price || 0).toFixed(4);
        
        // Utwórz pełną strukturę produktu zgodną z Firestore
        // Wszystkie pola muszą być obecne, aby skrypt synchronizacyjny SQL mógł je poprawnie przetworzyć
        const now = new Date().toISOString();
        const newProductData = {
            // === IDENTYFIKATORY ===
            towId: productId,
            kod: newEAN || '',
            kodPLU: null,
            clientId: config.clientId || '',
            storeId: config.storeId || '',
            
            // === NAZWY ===
            nazwa: newProductName,
            skrot: newNameOnPos,
            
            // === CENY (jako stringi z 4 miejscami) ===
            cenaDet: formatPrice(netSalePrice),
            cenaEw: formatPrice(purchasePrice),
            cenaHurt: formatPrice(netSalePrice),
            cenaKaucji: '0.0000',
            cenaNoc: formatPrice(netSalePrice),
            cenaDod: '0.0000',
            
            // === VAT I MARŻA ===
            stawkaVat_Procent: vatRate,
            stawka: stawka,
            marza: formatPrice(marginPercent),
            
            // === KATEGORIE I KLASYFIKACJA ===
            asortyment: modal.querySelector('#change-price-category').value || '',
            asId: '',
            
            // === JEDNOSTKI ===
            jMId: jMId,
            
            // === STAN I STATUS ===
            aktualnyStanMagazynowy: 0,
            aktywny: 1,
            ukrycNaKasie: 0,
            
            // === BLOKADY ===
            blokCenSp: 0,
            blokCenyZak: 0,
            blokDostawcow: 0,
            blokZmian: 0,
            
            // === OPCJE ===
            opcjaMarzy: 1,
            opcjaNarzutu: 1,
            opcjaRabatu: 0,
            cenaOtwarta: 1,
            
            // === DODATKOWE KODY ===
            kodSklepu: '',
            kodZgrzewki: '',
            kodCN: '',
            prefPLU: 0,
            
            // === WYMIARY I WAGA ===
            waga: 0,
            szerokosc: 0,
            wysokosc: 0,
            glebokosc: 0,
            
            // === INNE ===
            akcyzowy: 0,
            zywnosc: 0,
            typTowaru: 0,
            przeznaczenie: 3,
            poziomCen: 0,
            sledzPartii: 0,
            termWazn: 0,
            statusZam: 0,
            wysylacNaSklepInternetowy: 0,
            
            // === RABATY I NARZUTY ===
            hurtRabat: '0.0000',
            nocNarzut: '0.0000',
            ileWCalosci: '0.0000',
            ileWZgrzewce: '0.0000',
            
            // === OПИСY ===
            opis1: '',
            opis2: '',
            opis3: '',
            opis4: '',
            
            // === INDEKSY ===
            indeks1: '',
            indeks2: '',
            
            // === GRUPY ===
            grupaGTU: '',
            cKU: '',
            
            // === REZERWY ===
            rezerwa1: '0;1.0;',
            rezerwa2: '0.0;0.0;0.0;0.0',
            
            // === DATY ===
            nowoscOd: '1899-12-30T00:00:00',
            zmiana: now,
            zmianaIstotna: now,
            
            // === POLA DODANE PRZEZ TERMINAL ===
            source: 'Terminal',
            updatedAt: now,
            terminalId: config.terminalId || 'unknown',
            updatedBy: 'terminal',
            syncedToSQL: false  // WAŻNE: Flaga oznaczająca, że produkt nie został jeszcze zsynchronizowany do SQL
        };

        // Przygotuj dane dla lokalnej bazy SQL (używa innych nazw pól)
        const localProductData = {
            Id_Towaru: productId,
            Nazwa: newProductName,
            Skrot: newNameOnPos,
            Kod_EAN: newEAN || null,
            Kod_PLU: null,
            Jednostka: unit,
            Asortyment: modal.querySelector('#change-price-category').value,
            Cena_Netto_Zakupu: purchasePrice,
            Marza: marginPercent,
            Stawka_VAT: vatRate,
            Cena_Detaliczna: netSalePrice,
            Cena_Brutto_Calculated: grossSalePrice,
            source: 'Terminal',
            updatedAt: now,
            terminalId: config.terminalId || 'unknown'
        };

        try {
            // Najpierw zapisz do lokalnej bazy SQL
            const localResult = await window.electronAPI.addProduct(localProductData);
            if (!localResult.success) {
                throw new Error(localResult.error);
            }

            // Następnie wyślij pełną strukturę do Firestore (używa innych nazw pól)
            const firestoreResult = await window.electronAPI.updateProductInFirestore(newProductData);
            if (!firestoreResult.success) {
                console.warn('[AddProduct] Ostrzeżenie: Nie udało się zapisać w Firestore:', firestoreResult.error);
                // Nie przerywamy - lokalna aktualizacja się powiodła
            }

            // === KLUCZOWE: Dodaj nowy produkt do AppState.posProductDatabase ===
            // To umożliwia natychmiastowe użycie produktu w kafelkach szybkiej sprzedaży
            if (typeof AppState !== 'undefined' && Array.isArray(AppState.posProductDatabase)) {
                AppState.posProductDatabase.push(localProductData);
                console.log('[AddProduct] ✅ Produkt dodany do AppState.posProductDatabase. Nowa liczba produktów:', AppState.posProductDatabase.length);
            }

            // Wyczyść walidację przed zamknięciem modala
            _cleanupValidation();
            
            ModalModule.hide();
            NotificationModule.success(`Dodano nowy produkt: ${newProductName}`, "Sukces");
            
            if (typeof onSaveCallback === 'function') {
                onSaveCallback();
            }
        } catch (err) {
            console.error('[AddProduct] Błąd zapisu:', err);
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
window.AddProductModule = AddProductModule;


