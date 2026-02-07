/**
 * ================================================
 * MODUŁ: Wygląd i Personalizacja
 * ================================================
 * Zarządzanie wszystkimi ustawieniami wyglądu interfejsu
 */

const AppearanceSettingsModule = (() => {
    'use strict';

    let currentZoom = 1.0;
    let saveTimeout = null;

    // Funkcja debounce do zapisywania w czasie rzeczywistym
    function debounceSave() {
        if (saveTimeout) clearTimeout(saveTimeout);
        saveTimeout = setTimeout(async () => {
            try {
                // Zbierz aktualne wartości z modala (podobnie jak w funkcji save)
                const modal = window.DOMElements?.mainModal || document.getElementById('main-modal');
                if (!modal) return;

                // Zaktualizuj AppState.settings.appearance z aktualnych wartości kontrolek
                if (!AppState.settings.appearance) {
                    AppState.settings.appearance = {};
                }

                const settings = AppState.settings.appearance;
                const root = document.documentElement;

                // 1. Zoom
                settings.zoomLevel = currentZoom;

                // 2. Rozdzielczość
                const resSelect = modal.querySelector('#resolution-select');
                if (resSelect) {
                    if (resSelect.value === 'custom') {
                        const customFontSize = modal.querySelector('#custom-font-size-input')?.value || 15.5;
                        settings.resolution = `custom_${customFontSize}`;
                        settings.customResolution = settings.resolution;
                    } else {
                        settings.resolution = resSelect.value;
                    }
                }

                // 3. Układ paneli
                const receiptSlider = modal.querySelector('#receipt-panel-width-slider');
                const actionSlider = modal.querySelector('#action-panel-width-slider');
                if (receiptSlider) settings.receiptPanelWidth = parseInt(receiptSlider.value, 10);
                if (actionSlider) settings.actionPanelWidth = parseInt(actionSlider.value, 10);

                // 4. Skalowanie elementów
                const salesFuncSlider = modal.querySelector('#sales-functions-tile-size-slider');
                const numpadSlider = modal.querySelector('#numpad-btn-height-slider');
                const quickItemsSlider = modal.querySelector('#quick-items-tile-size-slider');
                const quickItemsFontSlider = modal.querySelector('#quick-items-font-size-slider');
                if (salesFuncSlider) settings.salesFunctionsTileSize = parseInt(salesFuncSlider.value, 10);
                if (numpadSlider) settings.numpadBtnHeight = parseInt(numpadSlider.value, 10);
                if (quickItemsSlider) settings.quickItemsTileSize = parseInt(quickItemsSlider.value, 10);
                if (quickItemsFontSlider) settings.quickItemsFontSize = parseInt(quickItemsFontSlider.value, 10);

                // 5. Motyw i wygląd
                const darkModeToggle = modal.querySelector('#dark-mode-toggle');
                const fullscreenToggle = modal.querySelector('#fullscreen-toggle');
                const numpadToggle = modal.querySelector('#modal-numpad-toggle');
                const modalOskToggle = modal.querySelector('#show-modal-osk-toggle');
                const uiSoundsToggle = modal.querySelector('#enable-ui-sounds-toggle');
                const posLayoutToggle = modal.querySelector('#pos-layout-toggle');
                const hideScheduleToggle = modal.querySelector('#hide-schedule-module-toggle');
                const hideGoalsToggle = modal.querySelector('#hide-goals-module-toggle');

                if (darkModeToggle) settings.darkMode = darkModeToggle.checked;
                if (fullscreenToggle) settings.fullscreen = fullscreenToggle.checked;
                if (numpadToggle) settings.showModalNumpad = numpadToggle.checked;
                if (modalOskToggle) settings.showModalOsk = modalOskToggle.checked;
                if (uiSoundsToggle) settings.enableUiSounds = uiSoundsToggle.checked;
                if (posLayoutToggle) settings.posLayout = posLayoutToggle.checked;
                if (hideScheduleToggle) settings.hideScheduleModule = hideScheduleToggle.checked;
                if (hideGoalsToggle) settings.hideGoalsModule = hideGoalsToggle.checked;

                // 6. Opcje okna
                const windowWidthInput = modal.querySelector('#app-window-width-input');
                const windowHeightInput = modal.querySelector('#app-window-height-input');
                if (windowWidthInput) settings.windowWidth = parseInt(windowWidthInput.value, 10);
                if (windowHeightInput) settings.windowHeight = parseInt(windowHeightInput.value, 10);

                // 7. Tryb układu
                const selectedLayout = modal.querySelector('input[name="layout-mode"]:checked');
                if (selectedLayout) {
                    settings.layoutMode = selectedLayout.value;
                }

                // Zapisz do backendu (który zsynchronizuje do Firestore)
                await window.electronAPI.saveSettings(AppState.settings);
                console.log('[AppearanceSettings] ✅ Zapisano zmiany w czasie rzeczywistym');
            } catch (error) {
                console.error('[AppearanceSettings] Błąd zapisu w czasie rzeczywistym:', error);
            }
        }, 500); // Debounce 500ms
    }

    /**
     * Inicjalizacja modału ustawień wyglądu
     */
    function init(modal) {
        console.log('[AppearanceSettings] Inicjalizacja modułu...');

        // Jeśli modal nie został przekazany, pobierz go z DOM
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[AppearanceSettings] Nie można znaleźć modala');
                return;
            }
        }

        const appearanceSettings = AppState.settings.appearance || {};
        const root = document.documentElement;

        // 1. Powiększenie Interfejsu (Zoom)
        initZoomControls(modal, appearanceSettings);

        // 2. Skalowanie Interfejsu (Rozdzielczość)
        initResolutionSettings(modal, appearanceSettings);

        // 3. Układ Paneli
        initPanelLayout(modal, appearanceSettings, root);

        // 4. Skalowanie Elementów
        initElementScaling(modal, appearanceSettings, root);

        // 5. Motyw i Wygląd
        initThemeSettings(modal, appearanceSettings);

        // 6. Opcje Okna
        initWindowSettings(modal, appearanceSettings);

        // 7. Układ Interfejsu
        initLayoutMode(modal, appearanceSettings);

        // 8. Przywracanie Domyślnych
        initRestoreDefaults(modal);
    }

    /**
     * Inicjalizacja kontrolek zoomu
     */
    function initZoomControls(modal, settings) {
        const zoomOutBtn = modal.querySelector('#zoom-out-btn');
        const zoomInBtn = modal.querySelector('#zoom-in-btn');
        const zoomResetBtn = modal.querySelector('#zoom-reset-btn');
        const zoomDisplay = modal.querySelector('#zoom-level-display');

        currentZoom = settings.zoomLevel || 1.0;

        const updateZoomUI = () => {
            zoomDisplay.textContent = `${Math.round(currentZoom * 100)}%`;
            if (window.electronAPI && window.electronAPI.setZoom) {
                window.electronAPI.setZoom(currentZoom);
            }
        };

        if (zoomInBtn) {
            zoomInBtn.onclick = () => {
                currentZoom = Math.min(2.0, currentZoom + 0.1);
                updateZoomUI();
                debounceSave(); // Zapisz w czasie rzeczywistym
            };
        }

        if (zoomOutBtn) {
            zoomOutBtn.onclick = () => {
                currentZoom = Math.max(0.7, currentZoom - 0.1);
                updateZoomUI();
                debounceSave(); // Zapisz w czasie rzeczywistym
            };
        }

        if (zoomResetBtn) {
            zoomResetBtn.onclick = () => {
                currentZoom = 1.0;
                updateZoomUI();
                debounceSave(); // Zapisz w czasie rzeczywistym
            };
        }

        // Zapisz funkcję do modala dla późniejszego użycia
        modal.getCurrentZoom = () => currentZoom;
        updateZoomUI();
    }

    /**
     * Inicjalizacja ustawień rozdzielczości
     */
    /**
     * Aplikuje skalowanie na podstawie rozdzielczości
     */
    function applyResolutionScale(res) {
        const root = document.documentElement;
        if (!res || res === 'system') {
            root.style.removeProperty('font-size');
            return;
        }

        if (String(res).startsWith('custom_')) {
            const size = res.split('_')[1];
            if (size) root.style.fontSize = `${size}px`;
            return;
        }

        const resolutionMap = {
            '800x600': '11px',
            '1024x600': '12.5px',
            '1024x768': '13.5px',
            '1280x768': '15.5px',
            '1366x768': '16px',
            '1440x900': '17px',
            '1600x900': '19px',
            '1920x1080': '22px',
            '2560x1440': '28px'
        };

        if (resolutionMap[res]) {
            root.style.fontSize = resolutionMap[res];
        }
    }

    /**
     * Inicjalizacja ustawień rozdzielczości
     */
    function initResolutionSettings(modal, settings) {
        const resSelect = modal.querySelector('#resolution-select');
        const customResContainer = modal.querySelector('#custom-resolution-container');
        const customFontInput = modal.querySelector('#custom-font-size-input');

        if (!resSelect) return;

        // Ustaw wartość
        const savedResolution = settings.resolution || 'system';
        resSelect.value = savedResolution;

        // Fallback dla starych ustawień
        if (!resSelect.value) resSelect.value = 'system';

        const handleResolutionChange = () => {
            const isCustom = resSelect.value === 'custom';
            if (customResContainer) {
                customResContainer.style.display = isCustom ? 'block' : 'none';
            }

            let valToApply = resSelect.value;
            if (isCustom && customFontInput) {
                const customValue = settings.customResolution || 'custom_15.5';
                customFontInput.value = parseFloat(customValue.split('_')[1] || 15.5);
                valToApply = customValue;
            }

            applyResolutionScale(valToApply);
        };

        resSelect.onchange = () => {
            handleResolutionChange();
            debounceSave();
        };

        if (customFontInput) {
            customFontInput.oninput = () => {
                const val = `custom_${customFontInput.value}`;
                settings.customResolution = val;
                if (resSelect.value === 'custom') {
                    settings.resolution = val;
                    applyResolutionScale(val);
                }
                debounceSave();
            };
        }
        handleResolutionChange();
    }

    /**
     * Inicjalizacja układu paneli
     */
    function initPanelLayout(modal, settings, root) {
        const receiptSlider = modal.querySelector('#receipt-panel-width-slider');
        const actionSlider = modal.querySelector('#action-panel-width-slider');
        const receiptValueSpan = modal.querySelector('#receipt-panel-width-value');
        const actionValueSpan = modal.querySelector('#action-panel-width-value');

        if (!receiptSlider || !actionSlider) return;

        // Ustaw wartości
        const receiptWidth = settings.receiptPanelWidth || 48;
        const actionWidth = settings.actionPanelWidth || 52;
        receiptSlider.value = receiptWidth;
        actionSlider.value = actionWidth;
        receiptValueSpan.textContent = `${receiptWidth}%`;
        actionValueSpan.textContent = `${actionWidth}%`;

        // Synchronizacja paneli
        const syncPanelWidths = (sourceSlider) => {
            let receiptWidth, actionWidth;
            if (sourceSlider === receiptSlider) {
                receiptWidth = parseInt(receiptSlider.value, 10);
                actionWidth = 100 - receiptWidth;
                actionSlider.value = actionWidth;
            } else {
                actionWidth = parseInt(actionSlider.value, 10);
                receiptWidth = 100 - actionWidth;
                receiptSlider.value = receiptWidth;
            }
            receiptValueSpan.textContent = `${receiptWidth}%`;
            actionValueSpan.textContent = `${actionWidth}%`;
            root.style.setProperty('--receipt-panel-width', `${receiptWidth}%`);
            root.style.setProperty('--action-panel-width', `${actionWidth}%`);
        };

        receiptSlider.oninput = () => {
            syncPanelWidths(receiptSlider);
            debounceSave(); // Zapisz w czasie rzeczywistym
        };
        actionSlider.oninput = () => {
            syncPanelWidths(actionSlider);
            debounceSave(); // Zapisz w czasie rzeczywistym
        };

        // Zastosuj na starcie
        root.style.setProperty('--receipt-panel-width', `${receiptWidth}%`);
        root.style.setProperty('--action-panel-width', `${actionWidth}%`);
    }

    /**
     * Inicjalizacja skalowania elementów
     */
    function initElementScaling(modal, settings, root) {
        // Funkcje Sprzedaży
        const salesFuncSlider = modal.querySelector('#sales-functions-tile-size-slider');
        const salesFuncValueSpan = modal.querySelector('#sales-functions-tile-size-value');
        if (salesFuncSlider && salesFuncValueSpan) {
            const value = settings.salesFunctionsTileSize || 100;
            salesFuncSlider.value = value;
            salesFuncValueSpan.textContent = `${value}px`;
            salesFuncSlider.oninput = () => {
                const val = `${salesFuncSlider.value}px`;
                salesFuncValueSpan.textContent = val;
                root.style.setProperty('--sales-functions-tile-size', val);
                debounceSave(); // Zapisz w czasie rzeczywistym
            };
            root.style.setProperty('--sales-functions-tile-size', `${value}px`);
        }

        // Klawiatura numeryczna
        const numpadSlider = modal.querySelector('#numpad-btn-height-slider');
        const numpadValueSpan = modal.querySelector('#numpad-btn-height-value');
        if (numpadSlider && numpadValueSpan) {
            const value = settings.numpadBtnHeight || 60;
            numpadSlider.value = value;
            numpadValueSpan.textContent = `${value}px`;
            numpadSlider.oninput = () => {
                const val = `${numpadSlider.value}px`;
                numpadValueSpan.textContent = val;
                root.style.setProperty('--numpad-grid-height', val);
                debounceSave(); // Zapisz w czasie rzeczywistym
            };
            root.style.setProperty('--numpad-grid-height', `${value}px`);
        }

        // Szybkie Towary
        const quickItemsSlider = modal.querySelector('#quick-items-tile-size-slider');
        const quickItemsValueSpan = modal.querySelector('#quick-items-tile-size-value');
        if (quickItemsSlider && quickItemsValueSpan) {
            const value = settings.quickItemsTileSize || 100;
            quickItemsSlider.value = value;
            quickItemsValueSpan.textContent = `${value}px`;
            quickItemsSlider.oninput = () => {
                const val = `${quickItemsSlider.value}px`;
                quickItemsValueSpan.textContent = val;
                root.style.setProperty('--quick-items-tile-size', val);
                debounceSave(); // Zapisz w czasie rzeczywistym
            };
            root.style.setProperty('--quick-items-tile-size', `${value}px`);
        }

        // Czcionka kafelków szybkich towarów
        const quickItemsFontSlider = modal.querySelector('#quick-items-font-size-slider');
        const quickItemsFontValueSpan = modal.querySelector('#quick-items-font-size-value');
        if (quickItemsFontSlider && quickItemsFontValueSpan) {
            const value = settings.quickItemsFontSize || 100;
            quickItemsFontSlider.value = value;
            quickItemsFontValueSpan.textContent = `${value}%`;
            quickItemsFontSlider.oninput = () => {
                const val = parseInt(quickItemsFontSlider.value, 10);
                quickItemsFontValueSpan.textContent = `${val}%`;
                root.style.setProperty('--quick-items-font-size-multiplier', val / 100);
                debounceSave(); // Zapisz w czasie rzeczywistym
            };
            root.style.setProperty('--quick-items-font-size-multiplier', value / 100);
        }
    }

    /**
     * Inicjalizacja ustawień motywu
     */
    function initThemeSettings(modal, settings) {
        const darkModeToggle = modal.querySelector('#dark-mode-toggle');
        const fullscreenToggle = modal.querySelector('#fullscreen-toggle');
        const numpadToggle = modal.querySelector('#modal-numpad-toggle');
        const modalOskToggle = modal.querySelector('#show-modal-osk-toggle');
        const uiSoundsToggle = modal.querySelector('#enable-ui-sounds-toggle');
        const posLayoutToggle = modal.querySelector('#pos-layout-toggle');
        const hideScheduleToggle = modal.querySelector('#hide-schedule-module-toggle');
        const hideGoalsToggle = modal.querySelector('#hide-goals-module-toggle');

        if (darkModeToggle) {
            darkModeToggle.checked = settings.darkMode !== undefined ? settings.darkMode : true;
            darkModeToggle.onchange = () => debounceSave();
        }
        if (fullscreenToggle) {
            fullscreenToggle.checked = settings.fullscreen !== undefined ? settings.fullscreen : true;
            fullscreenToggle.onchange = () => debounceSave();
        }
        if (numpadToggle) {
            numpadToggle.checked = settings.showModalNumpad !== false;
            numpadToggle.onchange = () => debounceSave();
        }
        if (modalOskToggle) {
            modalOskToggle.checked = settings.showModalOsk !== false;
            modalOskToggle.onchange = () => debounceSave();
        }
        if (uiSoundsToggle) {
            uiSoundsToggle.checked = settings.enableUiSounds !== false;
            uiSoundsToggle.onchange = () => debounceSave();
        }
        if (posLayoutToggle) {
            posLayoutToggle.checked = settings.posLayout || false;
            posLayoutToggle.onchange = () => debounceSave();
        }
        if (hideScheduleToggle) {
            hideScheduleToggle.checked = settings.hideScheduleModule !== undefined ? settings.hideScheduleModule : true;
            hideScheduleToggle.onchange = () => debounceSave();
        }
        if (hideGoalsToggle) {
            hideGoalsToggle.checked = settings.hideGoalsModule !== undefined ? settings.hideGoalsModule : true;
            hideGoalsToggle.onchange = () => debounceSave();
        }
    }

    /**
     * Inicjalizacja ustawień okna
     */
    function initWindowSettings(modal, settings) {
        const windowWidthInput = modal.querySelector('#app-window-width-input');
        const windowHeightInput = modal.querySelector('#app-window-height-input');

        if (windowWidthInput) {
            windowWidthInput.value = settings.windowWidth || 1280;
            windowWidthInput.onchange = () => debounceSave();
        }
        if (windowHeightInput) {
            windowHeightInput.value = settings.windowHeight || 768;
            windowHeightInput.onchange = () => debounceSave();
        }
    }

    /**
     * Inicjalizacja trybu układu
     */
    function initLayoutMode(modal, settings) {
        const layoutModeRadios = modal.querySelectorAll('input[name="layout-mode"]');
        const savedMode = settings.layoutMode || 'market';

        layoutModeRadios.forEach(radio => {
            if (radio.value === savedMode) {
                radio.checked = true;
            }
            radio.onchange = () => debounceSave();
        });
    }

    /**
     * Inicjalizacja przycisku przywracania domyślnych
     */
    function initRestoreDefaults(modal) {
        const restoreBtn = modal.querySelector('#restore-appearance-defaults-btn');
        if (!restoreBtn) return;

        restoreBtn.onclick = async () => {
            const confirmed = await NotificationModule.confirm(
                "Czy na pewno chcesz przywrócić domyślne ustawienia wyglądu?",
                "Potwierdź Reset"
            );

            if (confirmed.value) {
                const defaultSettings = {
                    resolution: '1280x768',
                    receiptPanelWidth: 48,
                    actionPanelWidth: 52,
                    darkMode: true,
                    fullscreen: false,
                    posLayout: false,
                    layoutMode: 'market',
                    largeReportPreview: false,
                    zoomLevel: 1.0,
                    showModalNumpad: true,
                    windowWidth: 1280,
                    windowHeight: 768,
                    salesFunctionsTileSize: 100,
                    numpadBtnHeight: 60,
                    quickItemsTileSize: 100,
                    quickItemsFontSize: 100,
                    enableUiSounds: true,
                    showModalOsk: false,
                    hideScheduleModule: true,
                    hideGoalsModule: true
                };

                // Zastosuj ustawienia
                applyAppearanceSettings(defaultSettings);

                // Zaktualizuj UI
                init(modal);

                if (window.NotificationModule) {
                    NotificationModule.success("Ustawienia wyglądu zostały zresetowane.", "Przywrócono Domyślne");
                }
            }
        };
    }

    /**
     * Zastosowanie ustawień wyglądu
     */
    function applyAppearanceSettings(settings) {
        if (!AppState.settings.appearance) {
            AppState.settings.appearance = {};
        }
        Object.assign(AppState.settings.appearance, settings);

        const root = document.documentElement;

        // 1. Skalowanie rozdzielczości
        if (settings.resolution) {
            applyResolutionScale(settings.resolution);
        }

        // 2. Zmienne CSS layoutu - aplikuj przy starcie
        if (settings.receiptPanelWidth) root.style.setProperty('--receipt-panel-width', `${settings.receiptPanelWidth}%`);
        if (settings.actionPanelWidth) root.style.setProperty('--action-panel-width', `${settings.actionPanelWidth}%`);

        // 3. Zmienne CSS elementów
        if (settings.salesFunctionsTileSize) root.style.setProperty('--sales-functions-tile-size', `${settings.salesFunctionsTileSize}px`);
        if (settings.numpadBtnHeight) root.style.setProperty('--numpad-grid-height', `${settings.numpadBtnHeight}px`);
        if (settings.quickItemsTileSize) root.style.setProperty('--quick-items-tile-size', `${settings.quickItemsTileSize}px`);
        if (settings.quickItemsFontSize) root.style.setProperty('--quick-items-font-size-multiplier', settings.quickItemsFontSize / 100);

        if (typeof window.applyAppearanceSettings === 'function') {
            window.applyAppearanceSettings(settings);
        }
    }

    /**
     * Zapis ustawień wyglądu
     */
    async function save(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[AppearanceSettings] Nie można znaleźć modala do zapisu');
                return;
            }
        }

        if (!AppState.settings.appearance) {
            AppState.settings.appearance = {};
        }

        const settings = AppState.settings.appearance;
        const root = document.documentElement;

        // 1. Zoom
        settings.zoomLevel = currentZoom;

        // 2. Rozdzielczość
        const resSelect = modal.querySelector('#resolution-select');
        if (resSelect) {
            if (resSelect.value === 'custom') {
                const customFontSize = modal.querySelector('#custom-font-size-input')?.value || 15.5;
                settings.resolution = `custom_${customFontSize}`;
                settings.customResolution = settings.resolution;
            } else {
                settings.resolution = resSelect.value;
            }
        }

        // 3. Układ paneli
        const receiptSlider = modal.querySelector('#receipt-panel-width-slider');
        const actionSlider = modal.querySelector('#action-panel-width-slider');
        if (receiptSlider) settings.receiptPanelWidth = parseInt(receiptSlider.value, 10);
        if (actionSlider) settings.actionPanelWidth = parseInt(actionSlider.value, 10);

        // 4. Skalowanie elementów
        const salesFuncSlider = modal.querySelector('#sales-functions-tile-size-slider');
        const numpadSlider = modal.querySelector('#numpad-btn-height-slider');
        const quickItemsSlider = modal.querySelector('#quick-items-tile-size-slider');
        const quickItemsFontSlider = modal.querySelector('#quick-items-font-size-slider');
        if (salesFuncSlider) settings.salesFunctionsTileSize = parseInt(salesFuncSlider.value, 10);
        if (numpadSlider) settings.numpadBtnHeight = parseInt(numpadSlider.value, 10);
        if (quickItemsSlider) settings.quickItemsTileSize = parseInt(quickItemsSlider.value, 10);
        if (quickItemsFontSlider) settings.quickItemsFontSize = parseInt(quickItemsFontSlider.value, 10);

        // 5. Motyw i wygląd
        const darkModeToggle = modal.querySelector('#dark-mode-toggle');
        const fullscreenToggle = modal.querySelector('#fullscreen-toggle');
        const numpadToggle = modal.querySelector('#modal-numpad-toggle');
        const modalOskToggle = modal.querySelector('#show-modal-osk-toggle');
        const uiSoundsToggle = modal.querySelector('#enable-ui-sounds-toggle');
        const posLayoutToggle = modal.querySelector('#pos-layout-toggle');
        const hideScheduleToggle = modal.querySelector('#hide-schedule-module-toggle');
        const hideGoalsToggle = modal.querySelector('#hide-goals-module-toggle');

        if (darkModeToggle) settings.darkMode = darkModeToggle.checked;
        if (fullscreenToggle) settings.fullscreen = fullscreenToggle.checked;
        if (numpadToggle) settings.showModalNumpad = numpadToggle.checked;
        if (modalOskToggle) settings.showModalOsk = modalOskToggle.checked;
        if (uiSoundsToggle) settings.enableUiSounds = uiSoundsToggle.checked;
        if (posLayoutToggle) settings.posLayout = posLayoutToggle.checked;
        if (hideScheduleToggle) settings.hideScheduleModule = hideScheduleToggle.checked;
        if (hideGoalsToggle) settings.hideGoalsModule = hideGoalsToggle.checked;

        // 6. Opcje okna
        const windowWidthInput = modal.querySelector('#app-window-width-input');
        const windowHeightInput = modal.querySelector('#app-window-height-input');
        if (windowWidthInput) settings.windowWidth = parseInt(windowWidthInput.value, 10);
        if (windowHeightInput) settings.windowHeight = parseInt(windowHeightInput.value, 10);

        // 7. Tryb układu
        const selectedLayout = modal.querySelector('input[name="layout-mode"]:checked');
        if (selectedLayout) {
            settings.layoutMode = selectedLayout.value;
        }

        // Zapisz do backendu
        try {
            await window.electronAPI.saveSettings(AppState.settings);

            // Zastosuj ustawienia
            if (typeof window.applyAppearanceSettings === 'function') {
                window.applyAppearanceSettings(settings);
            }

            if (window.NotificationModule) {
                NotificationModule.success('Ustawienia wyglądu zostały zapisane');
            }

            if (window.ModalModule) ModalModule.hide();
        } catch (error) {
            console.error('[AppearanceSettings] Błąd zapisu:', error);
            if (window.NotificationModule) {
                NotificationModule.error('Błąd zapisu ustawień: ' + error.message);
            }
        }
    }

    return {
        init,
        save,
        getCurrentZoom: () => currentZoom
    };
})();

window.AppearanceSettingsModule = AppearanceSettingsModule;

