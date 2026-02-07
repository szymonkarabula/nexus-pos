/**
 * Moduł zarządzania ekranem klienta
 * Zawiera ustawienia wygaszacza ekranu i wyświetlania
 */
const CustomerDisplaySettingsModule = (() => {
    let screensaverFiles = [];
    let screensaverSettings = {
        delayAfterTransaction: 30, // sekundy
        files: []
    };

    /**
     * Inline dialog potwierdzenia - nie zamyka głównego modala
     */
    function showInlineConfirm(message, targetElement) {
        return new Promise((resolve) => {
            // Znajdź kontener modala
            const modalContent = document.querySelector('.customer-display-settings') || 
                                 document.querySelector('.modal-dialog') ||
                                 document.body;
            
            // Utwórz overlay dialogu
            const overlay = document.createElement('div');
            overlay.className = 'cd-confirm-overlay';
            overlay.style.cssText = `
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: rgba(0, 0, 0, 0.7);
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 10000;
                border-radius: inherit;
            `;
            
            // Utwórz dialog
            const dialog = document.createElement('div');
            dialog.className = 'cd-confirm-dialog';
            dialog.style.cssText = `
                background: linear-gradient(135deg, #1e3a5f 0%, #0d1b2a 100%);
                border-radius: 16px;
                padding: 24px;
                max-width: 400px;
                width: 90%;
                box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
                border: 1px solid rgba(255, 255, 255, 0.1);
                text-align: center;
            `;
            
            dialog.innerHTML = `
                <div style="margin-bottom: 20px;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 48px; color: #f59e0b;"></i>
                </div>
                <p style="color: #e2e8f0; font-size: 16px; margin-bottom: 24px; line-height: 1.5;">${message}</p>
                <div style="display: flex; gap: 12px; justify-content: center;">
                    <button class="cd-confirm-cancel" style="
                        padding: 12px 24px;
                        border: none;
                        border-radius: 8px;
                        font-size: 14px;
                        font-weight: 600;
                        cursor: pointer;
                        background: rgba(255, 255, 255, 0.1);
                        color: #e2e8f0;
                        transition: all 0.2s;
                    ">Anuluj</button>
                    <button class="cd-confirm-ok" style="
                        padding: 12px 24px;
                        border: none;
                        border-radius: 8px;
                        font-size: 14px;
                        font-weight: 600;
                        cursor: pointer;
                        background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
                        color: white;
                        transition: all 0.2s;
                    ">Usuń</button>
                </div>
            `;
            
            overlay.appendChild(dialog);
            
            // Znajdź najbliższy modal-dialog lub użyj modalContent
            const modalDialog = modalContent.closest('.modal-dialog') || modalContent.closest('.modal-overlay')?.querySelector('.modal-dialog') || modalContent;
            modalDialog.style.position = 'relative';
            modalDialog.appendChild(overlay);
            
            // Funkcja zamykania
            const closeDialog = (result) => {
                overlay.remove();
                resolve(result);
            };
            
            // Event listenery
            overlay.querySelector('.cd-confirm-cancel').addEventListener('click', () => closeDialog(false));
            overlay.querySelector('.cd-confirm-ok').addEventListener('click', () => closeDialog(true));
            
            // Zamknij przy kliknięciu w tło
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) closeDialog(false);
            });
            
            // Zamknij przy ESC
            const handleEsc = (e) => {
                if (e.key === 'Escape') {
                    document.removeEventListener('keydown', handleEsc);
                    closeDialog(false);
                }
            };
            document.addEventListener('keydown', handleEsc);
        });
    }

    /**
     * Inline dialog input - nie zamyka głównego modala
     */
    function showInlineInput(title, message, defaultValue) {
        return new Promise((resolve) => {
            // Znajdź kontener modala
            const modalContent = document.querySelector('.customer-display-settings') || 
                                 document.querySelector('.modal-dialog') ||
                                 document.body;
            
            // Utwórz overlay dialogu
            const overlay = document.createElement('div');
            overlay.className = 'cd-input-overlay';
            overlay.style.cssText = `
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: rgba(0, 0, 0, 0.7);
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 10000;
                border-radius: inherit;
            `;
            
            // Utwórz dialog
            const dialog = document.createElement('div');
            dialog.className = 'cd-input-dialog';
            dialog.style.cssText = `
                background: linear-gradient(135deg, #1e3a5f 0%, #0d1b2a 100%);
                border-radius: 16px;
                padding: 24px;
                max-width: 400px;
                width: 90%;
                box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
                border: 1px solid rgba(255, 255, 255, 0.1);
            `;
            
            dialog.innerHTML = `
                <h3 style="color: #60a5fa; font-size: 18px; margin: 0 0 8px 0; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-clock"></i> ${title}
                </h3>
                <p style="color: #94a3b8; font-size: 14px; margin: 0 0 16px 0;">${message}</p>
                <input type="number" class="cd-input-field" value="${defaultValue}" min="1" max="300" style="
                    width: 100%;
                    padding: 12px 16px;
                    border: 2px solid rgba(96, 165, 250, 0.3);
                    border-radius: 8px;
                    background: rgba(255, 255, 255, 0.05);
                    color: #e2e8f0;
                    font-size: 16px;
                    margin-bottom: 20px;
                    outline: none;
                    box-sizing: border-box;
                ">
                <div style="display: flex; gap: 12px; justify-content: flex-end;">
                    <button class="cd-input-cancel" style="
                        padding: 10px 20px;
                        border: none;
                        border-radius: 8px;
                        font-size: 14px;
                        font-weight: 600;
                        cursor: pointer;
                        background: rgba(255, 255, 255, 0.1);
                        color: #e2e8f0;
                        transition: all 0.2s;
                    ">Anuluj</button>
                    <button class="cd-input-ok" style="
                        padding: 10px 20px;
                        border: none;
                        border-radius: 8px;
                        font-size: 14px;
                        font-weight: 600;
                        cursor: pointer;
                        background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
                        color: white;
                        transition: all 0.2s;
                    ">Zapisz</button>
                </div>
            `;
            
            overlay.appendChild(dialog);
            
            // Znajdź najbliższy modal-dialog
            const modalDialog = modalContent.closest('.modal-dialog') || modalContent.closest('.modal-overlay')?.querySelector('.modal-dialog') || modalContent;
            modalDialog.style.position = 'relative';
            modalDialog.appendChild(overlay);
            
            // Focus na input
            const inputField = overlay.querySelector('.cd-input-field');
            setTimeout(() => {
                inputField.focus();
                inputField.select();
            }, 50);
            
            // Funkcja zamykania
            const closeDialog = (result) => {
                document.removeEventListener('keydown', handleKeydown);
                overlay.remove();
                resolve(result);
            };
            
            // Event listenery
            overlay.querySelector('.cd-input-cancel').addEventListener('click', () => closeDialog(null));
            overlay.querySelector('.cd-input-ok').addEventListener('click', () => closeDialog(inputField.value));
            
            // Zamknij przy kliknięciu w tło
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) closeDialog(null);
            });
            
            // Obsługa klawiszy
            const handleKeydown = (e) => {
                if (e.key === 'Escape') {
                    closeDialog(null);
                } else if (e.key === 'Enter') {
                    closeDialog(inputField.value);
                }
            };
            document.addEventListener('keydown', handleKeydown);
        });
    }

    /**
     * Inicjalizacja modułu
     */
    async function init() {
        try {
            // Załaduj ustawienia wygaszacza
            const allSettings = await window.electronAPI.getSettings();
            // Ustawienia mogą być pod kluczem 'settings' lub bezpośrednio w obiekcie
            const settings = allSettings.settings || allSettings;
            
            if (settings.customerDisplay?.screensaver) {
                screensaverSettings = {
                    ...screensaverSettings,
                    ...settings.customerDisplay.screensaver
                };
            }
            
            // Załaduj pliki wygaszacza
            screensaverFiles = screensaverSettings.files || [];

            // Podepnij przycisk w ustawieniach (jeśli jeszcze nie podpięty)
            const btn = document.getElementById('manage-customer-display-btn');
            if (btn && !btn.dataset.listenerAttached) {
                btn.addEventListener('click', () => openEditorModal(true));
                btn.dataset.listenerAttached = 'true';
            }
        } catch (error) {
            console.error('[CustomerDisplaySettings] Błąd inicjalizacji:', error);
        }
    }

    /**
     * Otwarcie modala z ustawieniami
     */
    async function openEditorModal(refetch = true) {
        try {
            if (refetch) {
                await init();
            }
            
            const settingsWrapper = await window.electronAPI.getSettings();
            const currentSettings = settingsWrapper?.settings || {};
            
            const modalContent = document.createElement('div');
            modalContent.innerHTML = getModalTemplate();
            
            ModalModule.show({
                customContent: modalContent,
                title: "Zarządzaj Ekranem Klienta",
                icon: 'fas fa-desktop',
                size: 'large',
                onSave: saveAllSettings,
                saveLabel: 'Zapisz i Odśwież Ekran',
                onShown: () => {
                    initializeModal(currentSettings);
                }
            });
        } catch (error) {
            NotificationModule.error(`Błąd wczytywania ustawień: ${error.message}`, "Błąd");
        }
    }

    /**
     * Szablon modala
     */
    function getModalTemplate() {
        return `
            <div class="customer-display-settings">
                <!-- Informacja o gazetkach -->
                <div style="background: var(--bg-accent-light, rgba(255, 255, 255, 0.05)); padding: 1rem; border-radius: var(--border-radius-base, 8px); margin-bottom: 1.5rem; border-left: 4px solid var(--accent-neon-blue);">
                    <div style="display: flex; align-items: center; gap: 1rem;">
                        <i class="fas fa-info-circle" style="font-size: 2rem; color: var(--accent-neon-blue);"></i>
                        <div>
                            <strong style="display: block; margin-bottom: 0.25rem; color: var(--text-primary);">Gazetki reklamowe</strong>
                            <span style="color: var(--text-secondary); font-size: 0.9rem;">
                                Wygaszacz ekranu i gazetki reklamowe są teraz zarządzane w osobnym module. 
                                <br>Przejdź do <strong style="color: var(--accent-neon-blue);">Ustawienia → Gazetki Reklamowe</strong> aby je skonfigurować.
                            </span>
                        </div>
                    </div>
                </div>

                <!-- Zakładki -->
                <div class="cd-tabs">
                    <button class="cd-tab active" data-tab="display-settings">
                        <i class="fas fa-cog"></i> Ustawienia Wyświetlania
                    </button>
                </div>

                <!-- Zawartość zakładek -->
                <div class="cd-tab-content">
                    <!-- Zakładka: Ustawienia Wyświetlania -->
                    <div class="cd-tab-panel active" data-panel="display-settings">
                        <div class="cd-section">
                            <h3><i class="fas fa-palette"></i> Wygląd</h3>
                            <div class="cd-input-group">
                                <label>Rozmiar czcionki produktów:</label>
                                <select id="product-font-size-select" class="cd-select">
                                    <option value="small">Mały</option>
                                    <option value="medium" selected>Średni</option>
                                    <option value="large">Duży</option>
                                </select>
                            </div>
                            <div class="cd-input-group">
                                <label>Rozmiar czcionki sumy:</label>
                                <select id="total-font-size-select" class="cd-select">
                                    <option value="small">Mały</option>
                                    <option value="medium" selected>Średni</option>
                                    <option value="large">Duży</option>
                                </select>
                            </div>
                        </div>
                        <div class="cd-section">
                            <h3><i class="fas fa-sync-alt"></i> Orientacja Ekranu</h3>
                            <div class="cd-input-group">
                                <label>Orientacja ekranu:</label>
                                <select id="display-orientation-select" class="cd-select">
                                    <option value="landscape">Poziomy (Landscape)</option>
                                    <option value="landscape-rotated">Poziomy obrócony 180° (Landscape Rotated)</option>
                                    <option value="portrait">Pionowy (Portrait)</option>
                                    <option value="portrait-rotated">Pionowy obrócony 180° (Portrait Rotated)</option>
                                </select>
                                <span class="cd-hint">Wybierz orientację ekranu klienta - obrócone warianty są przydatne gdy ekran jest zamontowany odwrotnie</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Przycisk toggle klawiatury wirtualnej -->
                <div class="cd-keyboard-toggle-section" style="margin-top: 1rem; padding-top: 1rem; border-top: 1px solid rgba(255,255,255,0.1); text-align: center;">
                    <button id="cd-keyboard-toggle-btn" type="button" class="cd-btn-secondary" style="padding: 0.5rem 1rem; font-size: 0.85rem;">
                        <i class="fas fa-keyboard"></i> Pokaż klawiaturę ekranową
                    </button>
                </div>
                <!-- Kontener na rozsuwaną klawiaturę -->
                <div id="cd-keyboard-container" style="display: none; margin-top: 1rem;"></div>
            </div>
        `;
    }

    /**
     * Inicjalizacja modala
     */
    function initializeModal(currentSettings) {
        // Ustaw orientację ekranu
        const orientationSelect = document.getElementById('display-orientation-select');
        if (orientationSelect) {
            const orientation = currentSettings.customerDisplay?.orientation || 'landscape';
            orientationSelect.value = orientation;
        }

        // Event listenery dla zakładek - usuń stare i dodaj nowe
        document.querySelectorAll('.cd-tab').forEach(tab => {
            // Usuń stare listenery
            const newTab = tab.cloneNode(true);
            tab.parentNode.replaceChild(newTab, tab);
            // Dodaj nowy listener
            newTab.addEventListener('click', () => switchTab(newTab.dataset.tab));
        });

        // === OBSŁUGA KLAWIATURY WIRTUALNEJ ===
        initVirtualKeyboard();
    }

    /**
     * Inicjalizacja klawiatury wirtualnej dla głównego modala
     */
    function initVirtualKeyboard() {
        const keyboardToggleBtn = document.getElementById('cd-keyboard-toggle-btn');
        const keyboardContainer = document.getElementById('cd-keyboard-container');
        
        if (!keyboardToggleBtn || !keyboardContainer || !window.VirtualKeyboardModule) {
            console.warn('[CustomerDisplaySettings] Brak elementów klawiatury lub modułu VirtualKeyboardModule');
            return;
        }

        // Znajdź wszystkie inputy tekstowe w modalu
        const textInputs = document.querySelectorAll('.customer-display-settings input[type="text"], .customer-display-settings input[type="number"], .customer-display-settings textarea');
        let activeInputId = textInputs.length > 0 ? textInputs[0].id : null;

        // Dodaj event listenery dla focus na inputach
        textInputs.forEach(input => {
            if (input.id) {
                input.addEventListener('focus', () => {
                    activeInputId = input.id;
                    const keyboard = keyboardContainer.querySelector('.virtual-keyboard');
                    if (keyboard) {
                        keyboard.dataset.targetInput = input.id;
                    }
                });
            }
        });

        // Obsługa przycisku toggle klawiatury
        keyboardToggleBtn.addEventListener('click', () => {
            const isVisible = keyboardContainer.style.display !== 'none';
            
            if (isVisible) {
                keyboardContainer.style.display = 'none';
                keyboardToggleBtn.innerHTML = '<i class="fas fa-keyboard"></i> Pokaż klawiaturę ekranową';
                keyboardToggleBtn.classList.remove('active');
            } else {
                if (!keyboardContainer.querySelector('.virtual-keyboard-container')) {
                    if (activeInputId) {
                        const keyboard = VirtualKeyboardModule.createKeyboard(activeInputId);
                        keyboardContainer.appendChild(keyboard);
                    }
                } else {
                    const keyboard = keyboardContainer.querySelector('.virtual-keyboard');
                    if (keyboard && activeInputId) {
                        keyboard.dataset.targetInput = activeInputId;
                    }
                }
                keyboardContainer.style.display = 'block';
                keyboardToggleBtn.innerHTML = '<i class="fas fa-keyboard"></i> Ukryj klawiaturę ekranową';
                keyboardToggleBtn.classList.add('active');
            }
        });
    }

    /**
     * Przełączanie zakładek
     */
    function switchTab(tabName) {
        // Ukryj wszystkie panele
        document.querySelectorAll('.cd-tab-panel').forEach(panel => {
            panel.classList.remove('active');
        });
        document.querySelectorAll('.cd-tab').forEach(tab => {
            tab.classList.remove('active');
        });

        // Pokaż wybrany panel
        document.querySelector(`[data-panel="${tabName}"]`)?.classList.add('active');
        document.querySelector(`[data-tab="${tabName}"]`)?.classList.add('active');
    }

    /**
     * Renderowanie listy promocji
     */
    function renderPromoList() {
        const container = document.getElementById('promo-items-list-container');
        if (!container) return;

        if (promoList.length === 0) {
            container.innerHTML = `<p class="cd-placeholder">Brak promocji. Kliknij "Dodaj Nową", aby zacząć.</p>`;
            return;
        }

        container.innerHTML = promoList.map((promo, index) => `
            <div class="cd-list-item" data-index="${index}">
                <div class="cd-list-item-icon ${promo.type === 'custom' ? 'custom' : ''}">
                    <i class="fas ${promo.type === 'custom' ? 'fa-ad' : 'fa-tag'}"></i>
                </div>
                <div class="cd-list-item-details">
                    <div class="cd-list-item-name">${promo.name}</div>
                    <div class="cd-list-item-price">${promo.price}</div>
                </div>
                <div class="cd-list-item-actions">
                    <button class="cd-btn-icon" data-action="edit-promo" title="Edytuj">
                        <i class="fas fa-pen"></i>
                    </button>
                    <button class="cd-btn-icon" data-action="delete-promo" title="Usuń">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `).join('');

        // Event listenery
        container.querySelectorAll('[data-action="edit-promo"]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const index = parseInt(e.target.closest('.cd-list-item').dataset.index, 10);
                openPromoItemForm(index);
            });
        });

        container.querySelectorAll('[data-action="delete-promo"]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const listItem = e.target.closest('.cd-list-item');
                const index = parseInt(listItem.dataset.index, 10);
                const promoToDelete = promoList[index];

                const confirmed = await NotificationModule.confirm(
                    `Czy na pewno chcesz usunąć promocję "${promoToDelete.name}"?`,
                    "Potwierdź Usunięcie"
                );

                if (confirmed.value) {
                    promoList.splice(index, 1);
                    renderPromoList();
                }
            });
        });
    }

    /**
     * Renderowanie listy plików wygaszacza
     */
    function renderScreensaverFiles() {
        const container = document.getElementById('screensaver-files-list');
        if (!container) {
            console.warn('[CustomerDisplaySettings] renderScreensaverFiles - kontener nie istnieje (modal może być zamknięty lub zakładka zmieniona)');
            return;
        }
        
        // Sprawdź czy jesteśmy na właściwej zakładce
        const screensaverPanel = document.querySelector('[data-panel="screensaver"]');
        if (screensaverPanel && !screensaverPanel.classList.contains('active')) {
            console.warn('[CustomerDisplaySettings] renderScreensaverFiles - zakładka wygaszacza nie jest aktywna, ale kontener istnieje - renderuję mimo to');
        }

        console.log('[CustomerDisplaySettings] renderScreensaverFiles - liczba plików:', screensaverFiles.length);

        // Wyczyść kontener całkowicie
        while (container.firstChild) {
            container.removeChild(container.firstChild);
        }

        if (screensaverFiles.length === 0) {
            const placeholder = document.createElement('p');
            placeholder.className = 'cd-placeholder';
            placeholder.textContent = 'Brak plików. Kliknij "Dodaj Plik", aby dodać wygaszacz ekranu.';
            container.appendChild(placeholder);
            console.log('[CustomerDisplaySettings] renderScreensaverFiles - wyświetlono placeholder (brak plików)');
            return;
        }

        // Utwórz elementy dla każdego pliku
        screensaverFiles.forEach((file, index) => {
            if (!file || !file.path) {
                console.warn(`[CustomerDisplaySettings] Pomijam nieprawidłowy plik o indeksie ${index}:`, file);
                return;
            }
            
            const fileType = getFileType(file.path);
            const icon = getFileIcon(fileType);
            const pagesInfo = file.pages ? ` (${file.pages} ${file.pages === 1 ? 'strona' : 'stron'})` : '';
            
            const listItem = document.createElement('div');
            listItem.className = 'cd-list-item';
            listItem.dataset.index = index;
            listItem.innerHTML = `
                <div class="cd-list-item-icon">
                    <i class="fas ${icon}"></i>
                </div>
                <div class="cd-list-item-details">
                    <div class="cd-list-item-name">${file.name || 'Bez nazwy'}${pagesInfo}</div>
                    <div class="cd-list-item-meta">
                        <span><i class="fas fa-clock"></i> ${file.duration || 5}s</span>
                        <span><i class="fas fa-file"></i> ${fileType.toUpperCase()}</span>
                    </div>
                </div>
                <div class="cd-list-item-actions">
                    <button class="cd-btn-icon" data-action="edit-screensaver" title="Edytuj czas">
                        <i class="fas fa-pen"></i>
                    </button>
                    <button class="cd-btn-icon" data-action="delete-screensaver" title="Usuń">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
            
            container.appendChild(listItem);
        });

        // Event listenery
        container.querySelectorAll('[data-action="edit-screensaver"]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const listItem = e.target.closest('.cd-list-item');
                if (!listItem) return;
                
                const index = parseInt(listItem.dataset.index, 10);
                if (isNaN(index) || index < 0 || index >= screensaverFiles.length) {
                    console.error('[CustomerDisplaySettings] Nieprawidłowy indeks:', index);
                    return;
                }
                
                try {
                    await editScreensaverFile(index);
                } catch (error) {
                    console.error('[CustomerDisplaySettings] Błąd podczas edycji pliku:', error);
                    NotificationModule.error(`Błąd podczas edycji pliku: ${error.message}`, "Błąd");
                }
            });
        });

        container.querySelectorAll('[data-action="delete-screensaver"]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const listItem = e.target.closest('.cd-list-item');
                if (!listItem) {
                    console.error('[CustomerDisplaySettings] Nie znaleziono elementu listy');
                    return;
                }
                
                const index = parseInt(listItem.dataset.index, 10);
                if (isNaN(index) || index < 0 || index >= screensaverFiles.length) {
                    console.error('[CustomerDisplaySettings] Nieprawidłowy indeks:', index);
                    NotificationModule.error('Nieprawidłowy indeks pliku.', "Błąd");
                    return;
                }
                
                const fileToDelete = screensaverFiles[index];
                if (!fileToDelete) {
                    console.error('[CustomerDisplaySettings] Plik nie istnieje:', index);
                    return;
                }

                // Użyj inline dialogu potwierdzenia (nie zamyka głównego modala)
                const confirmed = await showInlineConfirm(
                    `Czy na pewno chcesz usunąć plik "${fileToDelete.name}"?`,
                    listItem
                );

                if (confirmed) {
                    console.log('[CustomerDisplaySettings] Usuwanie pliku:', fileToDelete.name);
                    
                    // Usuń plik z tablicy
                    screensaverFiles.splice(index, 1);
                    
                    // WAŻNE: Zaktualizuj również screensaverSettings.files
                    screensaverSettings.files = [...screensaverFiles];
                    
                    console.log('[CustomerDisplaySettings] Po usunięciu:', screensaverFiles.length, 'plików');
                    
                    // Renderuj listę
                    renderScreensaverFiles();
                }
            });
        });
    }

    /**
     * Określenie typu pliku
     */
    function getFileType(filePath) {
        const ext = filePath.split('.').pop().toLowerCase();
        if (['pdf'].includes(ext)) return 'pdf';
        if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image';
        return 'unknown';
    }

    /**
     * Ikona dla typu pliku
     */
    function getFileIcon(fileType) {
        switch (fileType) {
            case 'pdf': return 'fa-file-pdf';
            case 'image': return 'fa-file-image';
            default: return 'fa-file';
        }
    }

    /**
     * Otwarcie dialogu dodawania pliku wygaszacza
     */
    async function openScreensaverFileDialog() {
        try {
            console.log('[CustomerDisplaySettings] openScreensaverFileDialog - start');
            
            if (!window.electronAPI || !window.electronAPI.selectFiles) {
                console.error('[CustomerDisplaySettings] electronAPI.selectFiles nie jest dostępne');
                NotificationModule.error('Funkcja wyboru plików nie jest dostępna.', "Błąd");
                return;
            }
            
            console.log('[CustomerDisplaySettings] Wywołuję electronAPI.selectFiles');
            const result = await window.electronAPI.selectFiles({
                filters: [
                    { name: 'Obrazy i PDF', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp'] },
                    { name: 'PDF', extensions: ['pdf'] },
                    { name: 'Obrazy', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }
                ],
                properties: ['openFile', 'multiSelections']
            });

            console.log('[CustomerDisplaySettings] Wynik selectFiles:', result);

            if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
                console.log('[CustomerDisplaySettings] Użytkownik anulował wybór plików');
                return;
            }

            console.log('[CustomerDisplaySettings] Dodawanie plików:', result.filePaths.length);

            // Dla każdego wybranego pliku
            for (const filePath of result.filePaths) {
                const fileName = filePath.split(/[\\/]/).pop();
                const fileType = getFileType(filePath);
                
                console.log('[CustomerDisplaySettings] Przetwarzam plik:', fileName, fileType);
                
                // Dla PDF sprawdź liczbę stron
                let pages = 1;
                if (fileType === 'pdf') {
                    try {
                        if (window.electronAPI.getPDFPageCount) {
                            console.log('[CustomerDisplaySettings] Pobieram liczbę stron PDF:', filePath);
                            pages = await window.electronAPI.getPDFPageCount(filePath);
                            console.log('[CustomerDisplaySettings] Pobrano liczbę stron PDF:', pages);
                            if (!pages || pages < 1) pages = 1;
                        }
                    } catch (error) {
                        console.error('[CustomerDisplaySettings] Błąd odczytu PDF:', error);
                        pages = 1;
                    }
                }

                // Dodaj plik do listy
                screensaverFiles.push({
                    path: filePath,
                    name: fileName,
                    type: fileType,
                    pages: pages,
                    duration: 5 // Domyślny czas 5 sekund
                });
                
                console.log('[CustomerDisplaySettings] Dodano plik do listy:', fileName);
            }

            // Synchronizuj screensaverSettings.files
            screensaverSettings.files = [...screensaverFiles];

            console.log('[CustomerDisplaySettings] Renderuję listę plików, łączna liczba:', screensaverFiles.length);
            renderScreensaverFiles();
        } catch (error) {
            console.error('[CustomerDisplaySettings] Błąd w openScreensaverFileDialog:', error);
            NotificationModule.error(`Błąd dodawania pliku: ${error.message}`, "Błąd");
        }
    }

    /**
     * Edycja czasu wyświetlania pliku wygaszacza
     */
    async function editScreensaverFile(index) {
        const file = screensaverFiles[index];
        if (!file) {
            console.error('[CustomerDisplaySettings] Plik nie istnieje:', index);
            return;
        }
        
        // Użyj inline dialogu (nie zamyka głównego modala)
        const result = await showInlineInput(
            `Czas wyświetlania: ${file.name}`,
            'Podaj czas wyświetlania (1-300 sekund):',
            file.duration || 5
        );
        
        if (result === null) {
            // Użytkownik anulował
            return;
        }
        
        const duration = parseInt(result, 10);
        if (isNaN(duration) || duration < 1 || duration > 300) {
            NotificationModule.error('Czas musi być liczbą między 1 a 300 sekundami.', 'Błąd');
            return;
        }
        
        // Zaktualizuj czas
        screensaverFiles[index].duration = duration;
        screensaverSettings.files = [...screensaverFiles];
        
        console.log('[CustomerDisplaySettings] Zmieniono czas wyświetlania:', file.name, '->', duration, 's');
        
        // Renderuj listę
        renderScreensaverFiles();
    }

    /**
     * Otwarcie formularza promocji
     */
    function openPromoItemForm(index = null, productToFill = null) {
        const isEditing = Number.isInteger(index);
        let promo = isEditing
            ? { ...promoList[index] }
            : {
                  type: 'custom',
                  name: '',
                  price: '',
                  description: '',
                  imageUrl: '',
                  bgUrl: ''
              };

        if (productToFill) {
            promo = {
                ...promo,
                type: 'product',
                name: productToFill.Nazwa || promo.name,
                price: productToFill.Cena_Brutto_Calculated
                    ? formatPrice(productToFill.Cena_Brutto_Calculated)
                    : promo.price
            };
        }

        const modalContent = document.createElement('div');
        modalContent.innerHTML = `
            <div class="cd-form">
                <div class="cd-form-row">
                    <label for="promo-type-select">Typ promocji</label>
                    <select id="promo-type-select" class="cd-select">
                        <option value="custom" ${promo.type === 'custom' ? 'selected' : ''}>Niestandardowa reklama</option>
                        <option value="product" ${promo.type === 'product' ? 'selected' : ''}>Produkt z bazy</option>
                    </select>
                </div>

                <div class="cd-form-row" id="promo-product-search" style="${promo.type === 'product' ? 'display:flex' : 'display:none'};">
                    <button class="cd-btn-primary" id="search-product-for-promo"><i class="fas fa-search"></i> Wybierz produkt</button>
                </div>

                <div class="cd-form-row">
                    <label for="promo-name-input">Nazwa wyświetlana</label>
                    <input type="text" id="promo-name-input" class="cd-input" value="${promo.name || ''}" placeholder="Np. Tyskobranie">
                </div>

                <div class="cd-form-row">
                    <label for="promo-price-input">Cena / komunikat</label>
                    <input type="text" id="promo-price-input" class="cd-input" value="${promo.price || ''}" placeholder="np. 9,99 zł / szt.">
                </div>

                <div class="cd-form-row">
                    <label for="promo-description-input">Opis (opcjonalnie)</label>
                    <textarea id="promo-description-input" class="cd-input" rows="2" placeholder="Krótki opis oferty">${promo.description || ''}</textarea>
                </div>

                <div class="cd-form-row">
                    <label for="promo-image-input">Obraz główny</label>
                    <div class="cd-input-with-button">
                        <input type="text" id="promo-image-input" class="cd-input" value="${promo.imageUrl || ''}" placeholder="Ścieżka do obrazu lub DataURL">
                        <button class="cd-btn-icon" id="select-promo-image-btn" title="Wybierz plik"><i class="fas fa-folder-open"></i></button>
                    </div>
                </div>

                <div class="cd-form-row">
                    <label for="promo-bg-input">Tło (dla pokazu slajdów)</label>
                    <input type="text" id="promo-bg-input" class="cd-input" value="${promo.bgUrl || ''}" placeholder="Ścieżka do tła">
                </div>

                <!-- Przycisk toggle klawiatury -->
                <div class="cd-keyboard-toggle-section" style="margin-top: 1rem; padding-top: 1rem; border-top: 1px solid rgba(255,255,255,0.1); text-align: center;">
                    <button id="promo-keyboard-toggle-btn" type="button" class="cd-btn-secondary" style="padding: 0.5rem 1rem; font-size: 0.85rem;">
                        <i class="fas fa-keyboard"></i> Pokaż klawiaturę ekranową
                    </button>
                </div>
                <!-- Kontener na klawiaturę -->
                <div id="promo-keyboard-container" style="display: none; margin-top: 1rem;"></div>
            </div>
        `;

        ModalModule.show({
            title: isEditing ? 'Edytuj promocję' : 'Dodaj promocję',
            icon: 'fas fa-bullhorn',
            size: 'large',
            customContent: modalContent,
            saveLabel: isEditing ? 'Zapisz' : 'Dodaj',
            onSave: () => {
                const updatedPromo = {
                    type: document.getElementById('promo-type-select').value,
                    name: document.getElementById('promo-name-input').value.trim(),
                    price: document.getElementById('promo-price-input').value.trim(),
                    description: document.getElementById('promo-description-input').value.trim(),
                    imageUrl: document.getElementById('promo-image-input').value.trim(),
                    bgUrl: document.getElementById('promo-bg-input').value.trim()
                };

                if (!updatedPromo.name) {
                    NotificationModule.error('Nazwa promocji jest wymagana.', 'Błąd');
                    return false;
                }

                if (!updatedPromo.price) {
                    NotificationModule.error('Komunikat ceny jest wymagany.', 'Błąd');
                    return false;
                }

                if (isEditing) {
                    promoList[index] = updatedPromo;
                } else {
                    promoList.push(updatedPromo);
                }

                renderPromoList();
                return true;
            }
        });

        // Obsługa zmiany typu promocji
        const typeSelect = document.getElementById('promo-type-select');
        const searchRow = document.getElementById('promo-product-search');
        typeSelect?.addEventListener('change', (e) => {
            searchRow.style.display = e.target.value === 'product' ? 'flex' : 'none';
        });

        // Wybór produktu z bazy (jeśli moduł dostępny)
        const searchButton = document.getElementById('search-product-for-promo');
        if (searchButton) {
            if (window.ActionButtonsModule?.openProductSearchModal) {
                searchButton.addEventListener('click', () => {
                    window.ActionButtonsModule.openProductSearchModal((selectedProduct) => {
                        ModalModule.hide();
                        openPromoItemForm(index, selectedProduct);
                    });
                });
            } else {
                searchButton.addEventListener('click', () => {
                    NotificationModule.warning('Wyszukiwarka produktów jest chwilowo niedostępna.', 'Info');
                });
            }
        }

        // Wybór obrazu
        const selectImageButton = document.getElementById('select-promo-image-btn');
        selectImageButton?.addEventListener('click', async () => {
            try {
                const result = await window.electronAPI.selectPromoImage();
                if (result?.success && result.dataUrl) {
                    document.getElementById('promo-image-input').value = result.dataUrl;
                }
            } catch (err) {
                NotificationModule.error(`Nie udało się wczytać obrazu: ${err.message}`, 'Błąd');
            }
        });

        // === OBSŁUGA KLAWIATURY WIRTUALNEJ DLA FORMULARZA PROMOCJI ===
        initPromoFormKeyboard();
    }

    /**
     * Inicjalizacja klawiatury wirtualnej dla formularza promocji
     */
    function initPromoFormKeyboard() {
        const keyboardToggleBtn = document.getElementById('promo-keyboard-toggle-btn');
        const keyboardContainer = document.getElementById('promo-keyboard-container');
        
        if (!keyboardToggleBtn || !keyboardContainer || !window.VirtualKeyboardModule) {
            console.warn('[CustomerDisplaySettings] Brak elementów klawiatury promocji lub modułu VirtualKeyboardModule');
            return;
        }

        // Lista inputów w formularzu promocji
        const inputIds = ['promo-name-input', 'promo-price-input', 'promo-description-input', 'promo-image-input', 'promo-bg-input'];
        let activeInputId = 'promo-name-input';

        // Dodaj event listenery dla focus na inputach
        inputIds.forEach(inputId => {
            const input = document.getElementById(inputId);
            if (input) {
                input.addEventListener('focus', () => {
                    activeInputId = inputId;
                    const keyboard = keyboardContainer.querySelector('.virtual-keyboard');
                    if (keyboard) {
                        keyboard.dataset.targetInput = inputId;
                    }
                });
            }
        });

        // Obsługa przycisku toggle klawiatury
        keyboardToggleBtn.addEventListener('click', () => {
            const isVisible = keyboardContainer.style.display !== 'none';
            
            if (isVisible) {
                keyboardContainer.style.display = 'none';
                keyboardToggleBtn.innerHTML = '<i class="fas fa-keyboard"></i> Pokaż klawiaturę ekranową';
                keyboardToggleBtn.classList.remove('active');
            } else {
                if (!keyboardContainer.querySelector('.virtual-keyboard-container')) {
                    const keyboard = VirtualKeyboardModule.createKeyboard(activeInputId);
                    keyboardContainer.appendChild(keyboard);
                } else {
                    const keyboard = keyboardContainer.querySelector('.virtual-keyboard');
                    if (keyboard) {
                        keyboard.dataset.targetInput = activeInputId;
                    }
                }
                keyboardContainer.style.display = 'block';
                keyboardToggleBtn.innerHTML = '<i class="fas fa-keyboard"></i> Ukryj klawiaturę ekranową';
                keyboardToggleBtn.classList.add('active');
            }
        });
    }

    /**
     * Zapisanie wszystkich ustawień
     */
    async function saveAllSettings() {
        try {
            console.log('[CustomerDisplaySettings] saveAllSettings start');

            // Zapisz ustawienia wyświetlania
            const allSettings = await window.electronAPI.getSettings();
            console.log('[CustomerDisplaySettings] załadowane ustawienia przed zapisem:', allSettings);
            
            // Ustawienia mogą być pod kluczem 'settings' lub bezpośrednio w obiekcie
            const currentSettings = allSettings.settings || allSettings;
            
            if (!currentSettings.customerDisplay) {
                currentSettings.customerDisplay = {};
            }

            // Zapisz orientację ekranu
            const orientationSelect = document.getElementById('display-orientation-select');
            if (orientationSelect) {
                currentSettings.customerDisplay.orientation = orientationSelect.value || 'landscape';
                console.log('[CustomerDisplaySettings] Ustawiono orientację:', orientationSelect.value);
            }

            console.log('[CustomerDisplaySettings] ustawienia do zapisania:', currentSettings);
            console.log('[CustomerDisplaySettings] customerDisplay.screensaver:', currentSettings.customerDisplay.screensaver);

            await window.electronAPI.saveSettings(currentSettings);
            
            console.log('[CustomerDisplaySettings] ustawienia zapisane, odświeżam ekran klienta');
            
            // Odśwież ekran klienta
            if (window.electronAPI.reloadCustomerDisplay) {
                await window.electronAPI.reloadCustomerDisplay();
            }

            NotificationModule.success("Ustawienia zostały zapisane.", "Sukces");
            ModalModule.hide();
        } catch (error) {
            console.error('[CustomerDisplaySettings] Błąd zapisywania:', error);
            NotificationModule.error(`Błąd zapisywania: ${error.message}`, "Błąd");
        }
    }

    return {
        init,
        openEditorModal
    };
})();

// Eksport do globalnego scope
window.CustomerDisplaySettingsModule = CustomerDisplaySettingsModule;

