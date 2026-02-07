
const NumpadInputModule = {
    /**
     * Tworzy pole input z numpadem, które nie wywołuje klawiatury Windows
     * @param {string} inputId - ID pola input
     * @param {string} placeholder - Tekst placeholder
     * @param {string} initialValue - Początkowa wartość
     * @returns {HTMLElement} - Element input
     */
    createInput(inputId, placeholder = '0,00', initialValue = '') {
        const input = document.createElement('input');
        input.type = 'text';
        input.id = inputId;
        input.className = 'numpad-input-modern';
        input.value = initialValue || placeholder;
        input.placeholder = placeholder;
        
        // Zapobieganie otwieraniu klawiatury Windows
        input.readOnly = true;
        input.inputMode = 'none';
        input.setAttribute('readonly', 'readonly');
        input.setAttribute('tabindex', '-1');
        
        // Zapobieganie fokusowi przez klawiaturę
        input.addEventListener('focus', (e) => {
            e.preventDefault();
            e.target.blur();
        });
        
        // Kliknięcie w input - nie otwiera klawiatury, tylko fokusuje numpad
        input.addEventListener('click', (e) => {
            e.preventDefault();
            const numpad = document.querySelector(`[data-target-input="${inputId}"]`);
            if (numpad) {
                numpad.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        });
        
        return input;
    },

    /**
     * Tworzy nowoczesny numpad
     * @param {string} targetInputId - ID pola input, do którego numpad ma wpisywać
     * @returns {HTMLElement} - Kontener z numpadem
     */
    createNumpad(targetInputId) {
        const container = document.createElement('div');
        container.className = 'numpad-modern-container';
        
        const grid = document.createElement('div');
        grid.className = 'numpad-modern-grid';
        grid.dataset.targetInput = targetInputId;
        grid.dataset.overwriteMode = 'true';

        const keys = [
            { value: '7', label: '7' },
            { value: '8', label: '8' },
            { value: '9', label: '9' },
            { value: '4', label: '4' },
            { value: '5', label: '5' },
            { value: '6', label: '6' },
            { value: '1', label: '1' },
            { value: '2', label: '2' },
            { value: '3', label: '3' },
            { value: 'clear', label: 'C', icon: 'fas fa-eraser', class: 'numpad-btn-clear' },
            { value: '0', label: '0' },
            { value: ',', label: ',', class: 'numpad-btn-comma' }
        ];

        keys.forEach(key => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'numpad-modern-btn';
            if (key.class) button.classList.add(key.class);
            
            if (key.icon) {
                button.innerHTML = `<i class="${key.icon}"></i>`;
            } else {
                button.textContent = key.label;
            }
            
            button.dataset.action = key.value;
            button.setAttribute('tabindex', '0');
            
            // Efekt wizualny przy naciśnięciu
            button.addEventListener('mousedown', (e) => {
                e.preventDefault();
                button.classList.add('numpad-btn-active');
            });
            
            button.addEventListener('mouseup', () => {
                button.classList.remove('numpad-btn-active');
            });
            
            button.addEventListener('mouseleave', () => {
                button.classList.remove('numpad-btn-active');
            });
            
            grid.appendChild(button);
        });

        container.appendChild(grid);
        return container;
    },

    /**
     * Obsługuje kliknięcia w numpad
     * @param {Event} event - Event kliknięcia
     */
    handleNumpadClick(event) {
        const button = event.target.closest('.numpad-modern-btn');
        if (!button) return;

        const grid = button.closest('.numpad-modern-grid');
        if (!grid) return;
        
        // Sprawdź czy numpad jest w modalu - jeśli nie, to nie obsługuj (to jest główny numpad)
        const modal = grid.closest('#main-modal');
        if (!modal) return;

        // Zatrzymaj propagację NATYCHMIAST, aby kliknięcia numpada nie trafiały do innych handlerów
        event.stopPropagation();
        event.preventDefault();
        event.stopImmediatePropagation();

        // Sprawdź, czy ten event nie został już obsłużony (zabezpieczenie przed podwójnym wywołaniem)
        if (event._numpadHandled) return;
        event._numpadHandled = true;

        const targetInputId = grid.dataset.targetInput;
        const targetInput = document.getElementById(targetInputId);
        if (!targetInput) return;

        const action = button.dataset.action;
        const overwriteMode = grid.dataset.overwriteMode === 'true';
        let currentValue = targetInput.value || '0,00';

        if (action === 'clear') {
            targetInput.value = '0,00';
            grid.dataset.overwriteMode = 'true';
        } else if (action === ',' || action === '.') {
            if (!currentValue.includes(',')) {
                targetInput.value = currentValue + ',';
            }
            grid.dataset.overwriteMode = 'false';
        } else if (/^\d$/.test(action)) {
            // Usuń formatowanie (spacje, znaki walutowe)
            const cleanValue = currentValue.replace(/[^\d,]/g, '');
            
            // Jeśli jesteśmy w trybie nadpisywania LUB wartość to puste "0" (ale nie "0," - to ważne!)
            // Jeśli użytkownik wpisał "0", a potem "," -> mamy "0,". Wtedy NIE nadpisujemy.
            if (overwriteMode || (cleanValue === '0,00' && action !== '0' && action !== ',')) {
                targetInput.value = action;
                grid.dataset.overwriteMode = 'false';
            } else {
                const parts = cleanValue.split(',');
                if (parts.length === 1) {
                    // Brak przecinka
                    // Jeśli wartość to "0" i wpisujemy cyfrę, zamień "0" na cyfrę (chyba że wpisujemy przecinek)
                    if (cleanValue === '0' && action !== ',') {
                        targetInput.value = action;
                    } else {
                        targetInput.value = cleanValue + action;
                    }
                } else if (parts.length === 2) {
                    // Jest przecinek
                    if (parts[1].length < 2) {
                         // Mniej niż 2 cyfry po przecinku - dodaj
                         targetInput.value = parts[0] + ',' + parts[1] + action;
                    }
                    // Jeśli już są 2 cyfry - ignoruj (chyba że chcesz edytować, ale tu numpad tylko dodaje na koniec)
                }
                grid.dataset.overwriteMode = 'false';
            }
        }

        // Wywołaj event input, aby inne moduły mogły reagować
        // Użyj setTimeout, aby uniknąć wielokrotnego wywołania
        setTimeout(() => {
            targetInput.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
        }, 0);
    },

    /**
     * Formatuje wartość do wyświetlenia
     * @param {string|number} value - Wartość do sformatowania
     * @returns {string} - Sformatowana wartość
     */
    formatValue(value) {
        if (typeof value === 'string') {
            value = value.replace(',', '.');
        }
        
        const numValue = parseFloat(value) || 0;
        
        // Jeśli wartość jest całkowita, pokaż z dwoma miejscami po przecinku
        if (Number.isInteger(numValue)) {
            return numValue.toFixed(2).replace('.', ',');
        }
        
        // W przeciwnym razie sformatuj z maksymalnie 2 miejscami po przecinku
        const parts = numValue.toString().split('.');
        if (parts.length === 2) {
            const decimals = parts[1].substring(0, 2);
            return `${parts[0]},${decimals.padEnd(2, '0')}`;
        }
        
        return numValue.toFixed(2).replace('.', ',');
    },

    /**
     * Inicjalizuje numpad dla modala
     * @param {HTMLElement} modalElement - Element modala
     * @param {string} inputId - ID pola input (opcjonalne, jeśli numpad już ma data-target-input)
     */
    initForModal(modalElement, inputId) {
        if (!modalElement) return;

        // Znajdź wszystkie numpady w modalu
        const numpadGrids = modalElement.querySelectorAll('.numpad-modern-grid');
        
        numpadGrids.forEach(grid => {
            // Usuń poprzednie listenery z tego numpada
            if (grid._numpadHandler) {
                grid.removeEventListener('click', grid._numpadHandler);
                delete grid._numpadHandler;
            }
            
            // Utwórz nowy handler dla tego konkretnego numpada
            const handler = (e) => {
                // Sprawdź czy kliknięcie jest w tym numpadzie
                const button = e.target.closest('.numpad-modern-btn');
                if (!button || button.closest('.numpad-modern-grid') !== grid) return;
                
                // Wywołaj główny handler
                this.handleNumpadClick(e);
            };
            
            grid._numpadHandler = handler;
            grid.addEventListener('click', handler, { passive: false, capture: true });
        });
    },

    /**
     * Czyści listenery
     * @param {HTMLElement} modalElement - Element modala
     */
    cleanup(modalElement) {
        if (modalElement) {
            // Usuń listenery ze wszystkich numpadów w modalu
            const numpadGrids = modalElement.querySelectorAll('.numpad-modern-grid');
            numpadGrids.forEach(grid => {
                if (grid._numpadHandler) {
                    grid.removeEventListener('click', grid._numpadHandler, { capture: true });
                    delete grid._numpadHandler;
                }
            });
        }
    }
};

// Eksportuj globalnie
window.NumpadInputModule = NumpadInputModule;
