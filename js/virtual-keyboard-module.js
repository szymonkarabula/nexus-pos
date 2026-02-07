/**
 * ================================================
 * MODUŁ: Wirtualna Klawiatura Tekstowa QWERTY
 * ================================================
 * Tworzy pełną wirtualną klawiaturę QWERTY identyczną z prawdziwą klawiaturą
 */

const VirtualKeyboardModule = (() => {
    'use strict';

    /**
     * Tworzy pełną wirtualną klawiaturę QWERTY
     * @param {string} targetInputId - ID inputa, do którego klawiatura będzie wpisywać
     * @returns {HTMLElement} - Kontener z klawiaturą
     */
    function createKeyboard(targetInputId) {
        const container = document.createElement('div');
        container.className = 'virtual-keyboard-container';
        
        const keyboard = document.createElement('div');
        keyboard.className = 'virtual-keyboard';
        keyboard.dataset.targetInput = targetInputId;
        keyboard.dataset.shiftMode = 'false';
        keyboard.dataset.capsLock = 'false';
        
        // Pełny układ QWERTY - identyczny z prawdziwą klawiaturą
        
        // Rząd 1: Funkcyjne i numeryczne
        const row1 = createRow([
            { key: '`', label: '`', shift: '~' },
            { key: '1', label: '1', shift: '!' },
            { key: '2', label: '2', shift: '@' },
            { key: '3', label: '3', shift: '#' },
            { key: '4', label: '4', shift: '$' },
            { key: '5', label: '5', shift: '%' },
            { key: '6', label: '6', shift: '^' },
            { key: '7', label: '7', shift: '&' },
            { key: '8', label: '8', shift: '*' },
            { key: '9', label: '9', shift: '(' },
            { key: '0', label: '0', shift: ')' },
            { key: '-', label: '-', shift: '_' },
            { key: '=', label: '=', shift: '+' },
            { key: 'backspace', label: '⌫', special: true, class: 'keyboard-key-backspace', width: 'wide' }
        ], keyboard);
        keyboard.appendChild(row1);
        
        // Rząd 2: QWERTY
        const row2 = createRow([
            { key: 'tab', label: 'Tab', special: true, class: 'keyboard-key-special', width: 'medium' },
            { key: 'q', label: 'Q' },
            { key: 'w', label: 'W' },
            { key: 'e', label: 'E' },
            { key: 'r', label: 'R' },
            { key: 't', label: 'T' },
            { key: 'y', label: 'Y' },
            { key: 'u', label: 'U' },
            { key: 'i', label: 'I' },
            { key: 'o', label: 'O' },
            { key: 'p', label: 'P' },
            { key: '[', label: '[', shift: '{' },
            { key: ']', label: ']', shift: '}' },
            { key: '\\', label: '\\', shift: '|', width: 'medium' }
        ], keyboard);
        keyboard.appendChild(row2);
        
        // Rząd 3: ASDF
        const row3 = createRow([
            { key: 'capslock', label: 'Caps', special: true, class: 'keyboard-key-caps', width: 'wide' },
            { key: 'a', label: 'A' },
            { key: 's', label: 'S' },
            { key: 'd', label: 'D' },
            { key: 'f', label: 'F' },
            { key: 'g', label: 'G' },
            { key: 'h', label: 'H' },
            { key: 'j', label: 'J' },
            { key: 'k', label: 'K' },
            { key: 'l', label: 'L' },
            { key: ';', label: ';', shift: ':' },
            { key: "'", label: "'", shift: '"' },
            { key: 'enter', label: 'Enter', special: true, class: 'keyboard-key-enter', width: 'wide' }
        ], keyboard);
        keyboard.appendChild(row3);
        
        // Rząd 4: ZXCV
        const row4 = createRow([
            { key: 'shift', label: '⇧ Shift', special: true, class: 'keyboard-key-shift', width: 'wide' },
            { key: 'z', label: 'Z' },
            { key: 'x', label: 'X' },
            { key: 'c', label: 'C' },
            { key: 'v', label: 'V' },
            { key: 'b', label: 'B' },
            { key: 'n', label: 'N' },
            { key: 'm', label: 'M' },
            { key: ',', label: ',', shift: '<' },
            { key: '.', label: '.', shift: '>' },
            { key: '/', label: '/', shift: '?' },
            { key: 'shift', label: '⇧ Shift', special: true, class: 'keyboard-key-shift', width: 'wide' }
        ], keyboard);
        keyboard.appendChild(row4);
        
        // Rząd 5: Spacja i modyfikatory
        const row5 = createRow([
            { key: 'ctrl', label: 'Ctrl', special: true, class: 'keyboard-key-special', width: 'medium', noInput: true },
            { key: 'alt', label: 'Alt', special: true, class: 'keyboard-key-special', width: 'medium', noInput: true },
            { key: ' ', label: 'Spacja', special: true, class: 'keyboard-key-space', width: 'space' },
            { key: 'altgr', label: 'Alt Gr', special: true, class: 'keyboard-key-special', width: 'medium', noInput: true },
            { key: 'ctrl', label: 'Ctrl', special: true, class: 'keyboard-key-special', width: 'medium', noInput: true }
        ], keyboard);
        keyboard.appendChild(row5);
        
        // Rząd 6: Polskie znaki
        const polishRow = document.createElement('div');
        polishRow.className = 'keyboard-row keyboard-row-polish';
        polishRow.innerHTML = '<div class="keyboard-row-label">Polskie znaki:</div>';
        
        const polishChars = [
            { key: 'ą', label: 'ą' },
            { key: 'ć', label: 'ć' },
            { key: 'ę', label: 'ę' },
            { key: 'ł', label: 'ł' },
            { key: 'ń', label: 'ń' },
            { key: 'ó', label: 'ó' },
            { key: 'ś', label: 'ś' },
            { key: 'ź', label: 'ź' },
            { key: 'ż', label: 'ż' }
        ];
        
        polishChars.forEach(char => {
            const btn = createKeyButton(char.key, keyboard, char.label);
            btn.className = 'keyboard-key keyboard-key-polish';
            // Zapobiegnij utracie focus - już obsługiwane w createKeyButton
            polishRow.appendChild(btn);
        });
        
        keyboard.appendChild(polishRow);
        
        container.appendChild(keyboard);
        return container;
    }
    
    /**
     * Tworzy rząd klawiszy
     */
    function createRow(keys, keyboard) {
        const row = document.createElement('div');
        row.className = 'keyboard-row';
        
        keys.forEach(keyConfig => {
            let btn;
            
            if (keyConfig.special) {
                btn = document.createElement('button');
                btn.className = `keyboard-key ${keyConfig.class || 'keyboard-key-special'}`;
                btn.textContent = keyConfig.label;
                btn.type = 'button';
                
                // Zapobiegnij utracie focus z pola input podczas kliknięcia na klawiaturę
                btn.addEventListener('mousedown', (e) => {
                    e.preventDefault(); // Zapobiega przeniesieniu focus na przycisk
                });
                
                // Obsługa specjalnych klawiszy
                if (keyConfig.key === 'shift') {
                    btn.addEventListener('click', () => {
                        toggleShift(keyboard);
                    });
                } else if (keyConfig.key === 'capslock') {
                    btn.addEventListener('click', () => {
                        toggleCapsLock(keyboard);
                    });
                } else if (keyConfig.key === 'tab') {
                    btn.addEventListener('click', () => {
                        handleKeyPress('\t', keyboard);
                    });
                } else if (keyConfig.key === 'enter') {
                    btn.addEventListener('click', () => {
                        handleKeyPress('\n', keyboard);
                    });
                } else if (keyConfig.key === 'backspace') {
                    btn.addEventListener('click', () => {
                        handleKeyPress('backspace', keyboard);
                    });
                } else if (keyConfig.key === ' ') {
                    btn.addEventListener('click', () => {
                        handleKeyPress(' ', keyboard);
                    });
                } else if (keyConfig.key === 'ctrl' || keyConfig.key === 'alt' || keyConfig.key === 'altgr') {
                    // Ctrl, Alt, AltGr - nie wpisują tekstu, tylko pełnią funkcję modyfikatora
                    btn.addEventListener('click', () => {
                        // Można dodać funkcjonalność modyfikatora w przyszłości
                        // Na razie ignorujemy kliknięcie
                    });
                } else {
                    btn.addEventListener('click', () => {
                        handleKeyPress(keyConfig.key, keyboard);
                    });
                }
            } else {
                btn = createKeyButton(keyConfig.key, keyboard, keyConfig.label);
                if (keyConfig.shift) {
                    btn.dataset.shift = keyConfig.shift;
                }
            }
            
            // Ustaw szerokość
            if (keyConfig.width === 'wide') {
                btn.style.flex = '1.5';
            } else if (keyConfig.width === 'medium') {
                btn.style.flex = '1.2';
            } else if (keyConfig.width === 'space') {
                btn.style.flex = '3';
            }
            
            row.appendChild(btn);
        });
        
        return row;
    }
    
    /**
     * Tworzy przycisk klawisza
     */
    function createKeyButton(key, keyboard, label = null) {
        const btn = document.createElement('button');
        btn.className = 'keyboard-key';
        btn.textContent = label || key.toUpperCase();
        btn.type = 'button';
        btn.dataset.key = key;
        
        // Zapobiegnij utracie focus z pola input podczas kliknięcia na klawiaturę
        btn.addEventListener('mousedown', (e) => {
            e.preventDefault(); // Zapobiega przeniesieniu focus na przycisk
        });
        
        btn.addEventListener('click', () => {
            handleKeyPress(key, keyboard);
        });
        
        return btn;
    }
    
    /**
     * Przełącza Shift
     */
    function toggleShift(keyboard) {
        const isShift = keyboard.dataset.shiftMode === 'true';
        keyboard.dataset.shiftMode = (!isShift).toString();
        
        const shiftBtns = keyboard.querySelectorAll('.keyboard-key-shift');
        shiftBtns.forEach(btn => {
            btn.classList.toggle('active', !isShift);
        });
        
        updateKeyboardDisplay(keyboard);
    }
    
    /**
     * Przełącza Caps Lock
     */
    function toggleCapsLock(keyboard) {
        const isCaps = keyboard.dataset.capsLock === 'true';
        keyboard.dataset.capsLock = (!isCaps).toString();
        
        const capsBtn = keyboard.querySelector('.keyboard-key-caps');
        if (capsBtn) {
            capsBtn.classList.toggle('active', !isCaps);
        }
        
        updateKeyboardDisplay(keyboard);
    }
    
    /**
     * Aktualizuje wyświetlanie klawiatury (wielkie/małe litery)
     */
    function updateKeyboardDisplay(keyboard) {
        const isShift = keyboard.dataset.shiftMode === 'true';
        const isCaps = keyboard.dataset.capsLock === 'true';
        const shouldUpperCase = isShift !== isCaps; // XOR
        
        // Mapowanie znaków Shift
        const shiftMap = {
            '`': '~', '1': '!', '2': '@', '3': '#', '4': '$', '5': '%',
            '6': '^', '7': '&', '8': '*', '9': '(', '0': ')',
            '-': '_', '=': '+',
            '[': '{', ']': '}', '\\': '|',
            ';': ':', "'": '"',
            ',': '<', '.': '>', '/': '?'
        };
        
        const reverseShiftMap = {};
        Object.entries(shiftMap).forEach(([key, shift]) => {
            reverseShiftMap[shift] = key;
        });
        
        const keys = keyboard.querySelectorAll('.keyboard-key[data-key]:not(.keyboard-key-shift):not(.keyboard-key-caps):not(.keyboard-key-backspace):not(.keyboard-key-enter):not(.keyboard-key-space):not(.keyboard-key-special):not(.keyboard-key-polish)');
        
        keys.forEach(keyBtn => {
            const key = keyBtn.dataset.key;
            
            if (/[a-z]/.test(key)) {
                keyBtn.textContent = shouldUpperCase ? key.toUpperCase() : key.toLowerCase();
            } else if (shiftMap[key]) {
                // Znak ma wariant Shift
                if (isShift) {
                    keyBtn.textContent = shiftMap[key];
                } else {
                    keyBtn.textContent = key;
                }
            }
        });
    }
    
    /**
     * Obsługuje naciśnięcie klawisza
     */
    function handleKeyPress(key, keyboard) {
        const targetInputId = keyboard.dataset.targetInput;
        const targetInput = document.getElementById(targetInputId);
        
        if (!targetInput) {
            console.error(`[VirtualKeyboard] Nie znaleziono inputa o ID: ${targetInputId}`);
            return;
        }
        
        const isShift = keyboard.dataset.shiftMode === 'true';
        const isCaps = keyboard.dataset.capsLock === 'true';
        const currentValue = targetInput.value || '';
        let cursorPos = targetInput.selectionStart || 0;
        let selectionEnd = targetInput.selectionEnd || currentValue.length;
        
        // Jeśli jest zaznaczenie (selection), usuń zaznaczoną część
        const hasSelection = (selectionEnd - cursorPos) > 0;
        
        if (key === 'backspace') {
            if (hasSelection) {
                // Usuń zaznaczony tekst
                const newValue = currentValue.slice(0, cursorPos) + currentValue.slice(selectionEnd);
                targetInput.value = newValue;
                targetInput.setSelectionRange(cursorPos, cursorPos);
            } else if (cursorPos > 0) {
                // Usuń znak przed kursorem
                const newValue = currentValue.slice(0, cursorPos - 1) + currentValue.slice(cursorPos);
                targetInput.value = newValue;
                targetInput.setSelectionRange(cursorPos - 1, cursorPos - 1);
            }
        } else if (key === '\t') {
            // Tab - dodaj 4 spacje (nadpisz zaznaczenie jeśli istnieje)
            const newValue = currentValue.slice(0, cursorPos) + '    ' + currentValue.slice(selectionEnd);
            targetInput.value = newValue;
            targetInput.setSelectionRange(cursorPos + 4, cursorPos + 4);
        } else if (key === '\n') {
            // Enter - dla textarea, dla input ignorujemy
            if (targetInput.tagName === 'TEXTAREA') {
                const newValue = currentValue.slice(0, cursorPos) + '\n' + currentValue.slice(selectionEnd);
                targetInput.value = newValue;
                targetInput.setSelectionRange(cursorPos + 1, cursorPos + 1);
            }
        } else {
            let charToInsert = key;
            
            // Mapowanie znaków Shift
            const shiftMap = {
                '`': '~', '1': '!', '2': '@', '3': '#', '4': '$', '5': '%',
                '6': '^', '7': '&', '8': '*', '9': '(', '0': ')',
                '-': '_', '=': '+',
                '[': '{', ']': '}', '\\': '|',
                ';': ':', "'": '"',
                ',': '<', '.': '>', '/': '?'
            };
            
            // Obsługa wielkich liter
            if (/[a-z]/.test(key)) {
                const shouldUpperCase = isShift !== isCaps; // XOR
                charToInsert = shouldUpperCase ? key.toUpperCase() : key.toLowerCase();
            } else if (isShift && shiftMap[key]) {
                // Użyj znaku Shift
                charToInsert = shiftMap[key];
            }
            
            // Wstaw znak (nadpisz zaznaczenie jeśli istnieje)
            const newValue = currentValue.slice(0, cursorPos) + charToInsert + currentValue.slice(selectionEnd);
            targetInput.value = newValue;
            targetInput.setSelectionRange(cursorPos + 1, cursorPos + 1);
            
            // Automatyczne wyłączenie Shift po wpisaniu (jeśli nie jest Caps Lock)
            if (isShift && !isCaps && /[a-z]/.test(key)) {
                keyboard.dataset.shiftMode = 'false';
                const shiftBtns = keyboard.querySelectorAll('.keyboard-key-shift');
                shiftBtns.forEach(btn => btn.classList.remove('active'));
                updateKeyboardDisplay(keyboard);
            }
        }
        
        // Wywołaj event input
        targetInput.dispatchEvent(new Event('input', { bubbles: true }));
        
        // Upewnij się, że pole ma focus (tylko jeśli go nie ma)
        // Dzięki preventDefault na mousedown, pole nie powinno tracić focus
        if (document.activeElement !== targetInput) {
            targetInput.focus();
        }
    }
    
    /**
     * Inicjalizuje klawiaturę dla modala
     * WAŻNE: Nie ustawiamy readonly, aby umożliwić wprowadzanie z fizycznej klawiatury
     */
    function initForModal(modalElement) {
        const keyboard = modalElement.querySelector('.virtual-keyboard');
        if (!keyboard) return;
        
        const targetInputId = keyboard.dataset.targetInput;
        const targetInput = document.getElementById(targetInputId);
        
        if (targetInput) {
            // NIE ustawiamy readonly - użytkownik może pisać z fizycznej i wirtualnej klawiatury
            // targetInput.setAttribute('readonly', 'readonly'); // USUNIĘTO
            // targetInput.addEventListener('focus', (e) => {
            //     e.target.setAttribute('readonly', 'readonly');
            // }); // USUNIĘTO
        }
    }
    
    /**
     * Czyści klawiaturę z modala
     */
    function cleanup(modalElement) {
        const keyboard = modalElement.querySelector('.virtual-keyboard');
        if (keyboard) {
            const targetInputId = keyboard.dataset.targetInput;
            const targetInput = document.getElementById(targetInputId);
            if (targetInput) {
                targetInput.removeAttribute('readonly');
            }
        }
    }
    
    return {
        createKeyboard,
        initForModal,
        cleanup
    };
})();

// Eksportuj globalnie
window.VirtualKeyboardModule = VirtualKeyboardModule;
