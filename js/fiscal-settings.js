/**
 * ================================================
 * MODUŁ: Ustawienia Fiskalne
 * ================================================
 * Zarządzanie wszystkimi ustawieniami związanymi z drukarką fiskalną
 */

const FiscalSettingsModule = (() => {
    'use strict';

    let firestoreListenerActive = false;
    let currentFirestorePath = null;
    let isProcessingFirestoreUpdate = false; // Flaga zapobiegająca pętli
    let isInitializing = false; // Flaga zapobiegająca wielokrotnej inicjalizacji

    /**
     * Pobiera ścieżkę Firestore dla ustawień fiskalnych
     */
    async function getFiscalSettingsFirestorePath() {
        try {
            const config = await window.electronAPI.getPosConfig();
            if (!config.clientId || !config.storeId || !config.terminalId) {
                console.warn('[FiscalSettings] Brak konfiguracji terminala - nie można utworzyć ścieżki Firestore');
                return null;
            }
            return `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/settings/fiscal`;
        } catch (error) {
            console.error('[FiscalSettings] Błąd pobierania ścieżki Firestore:', error);
            return null;
        }
    }

    /**
     * Ładuje początkową wartość z Firestore
     */
    async function loadInitialDataFromFirestore() {
        try {
            const path = await getFiscalSettingsFirestorePath();
            if (!path) {
                console.warn('[FiscalSettings] Nie można załadować danych - brak ścieżki Firestore');
                return;
            }

            // Użyj firestore:get-doc jeśli dostępne, lub pobierz przez syncToFirebase z opcją read
            // Dla uproszczenia, poczekamy na pierwszy snapshot z listenera
            console.log('[FiscalSettings] Oczekiwanie na dane z Firestore...');
        } catch (error) {
            console.error('[FiscalSettings] Błąd ładowania początkowych danych z Firestore:', error);
        }
    }

    /**
     * Inicjalizuje nasłuchiwanie na zmiany w Firestore
     */
    async function initFirestoreListener() {
        if (firestoreListenerActive) {
            console.log('[FiscalSettings] ⚠️ Nasłuchiwanie Firestore już aktywne');
            return;
        }

        // Sprawdź czy electronAPI jest dostępne
        if (!window.electronAPI || !window.electronAPI.firestoreListenDoc) {
            console.warn('[FiscalSettings] ⚠️ electronAPI.firestoreListenDoc nie jest dostępne');
            return;
        }

        const path = await getFiscalSettingsFirestorePath();
        if (!path) {
            console.warn('[FiscalSettings] ⚠️ Nie można zainicjalizować nasłuchiwania - brak ścieżki Firestore');
            return;
        }

        currentFirestorePath = path;
        console.log('[FiscalSettings] 🎧 Uruchamiam nasłuchiwanie na zmiany w Firestore:', path);

        try {
            // Rozpocznij nasłuchiwanie
            window.electronAPI.firestoreListenDoc(path);
            console.log('[FiscalSettings] ✅ Wywołano firestoreListenDoc dla ścieżki:', path);

            // Obsługa aktualizacji z Firestore
            window.electronAPI.onFirestoreDocUpdate((update) => {
                console.log('[FiscalSettings] 📨 Otrzymano update z Firestore:', {
                    path: update.path,
                    expectedPath: path,
                    hasData: !!update.data,
                    data: update.data
                });
                
                if (update.path === path) {
                    if (update.data) {
                        console.log('[FiscalSettings] ✅ Ścieżka się zgadza, przetwarzam dane:', update.data);
                        handleFirestoreUpdate(update.data);
                    } else {
                        console.log('[FiscalSettings] ⚠️ Dokument nie istnieje jeszcze w Firestore');
                        // Dokument nie istnieje - to normalne przy pierwszym uruchomieniu
                    }
                } else {
                    console.log('[FiscalSettings] ⚠️ Update z innej ścieżki:', {
                        receivedPath: update.path,
                        expectedPath: path,
                        pathsMatch: update.path === path
                    });
                }
            });

            firestoreListenerActive = true;
            console.log('[FiscalSettings] ✅ Nasłuchiwanie Firestore aktywne');
            
            // Załaduj początkową wartość
            await loadInitialDataFromFirestore();
        } catch (error) {
            console.error('[FiscalSettings] ❌ Błąd inicjalizacji nasłuchiwania Firestore:', error);
            firestoreListenerActive = false;
        }
    }

    /**
     * Obsługuje aktualizację z Firestore
     */
    async function handleFirestoreUpdate(fiscalData) {
        // Zapobiegaj pętli - jeśli już przetwarzamy update z Firestore, nie przetwarzaj ponownie
        if (isProcessingFirestoreUpdate) {
            console.log('[FiscalSettings] ⚠️ Pomijam update - już przetwarzam aktualizację z Firestore');
            return;
        }

        try {
            isProcessingFirestoreUpdate = true;
            console.log('[FiscalSettings] 🔄 Otrzymano aktualizację z Firestore:', fiscalData);
            
            // Sprawdź czy zmienił się port COM - jeśli tak, wykonaj akcję połączenia/rozłączenia
            const previousFiscalPrinter = window.AppState?.settings?.fiscal?.fiscalPrinter || '';
            const newFiscalPrinter = fiscalData?.fiscalPrinter || '';
            
            if (previousFiscalPrinter !== newFiscalPrinter) {
                console.log('[FiscalSettings] 🔌 Zmiana portu COM wykryta:', {
                    previous: previousFiscalPrinter,
                    new: newFiscalPrinter
                });
                
                // Jeśli nowy port jest pusty, rozłącz
                // UWAGA: Nie wyświetlamy powiadomień tutaj, bo to jest automatyczna synchronizacja z Firestore
                // Powiadomienia powinny być wyświetlane tylko gdy użytkownik bezpośrednio wykonuje akcję w Nexus POS
                if (!newFiscalPrinter || newFiscalPrinter.trim() === '') {
                    console.log('[FiscalSettings] 🔌 Rozłączanie drukarki fiskalnej (synchronizacja z Firestore)...');
                    try {
                        await window.electronAPI.fiscalDisconnect();
                        
                        // Zapisz status rozłączenia do Firestore
                        const firestorePath = await getFiscalSettingsFirestorePath();
                        if (firestorePath && window.electronAPI.syncToFirebase) {
                            try {
                                const connectionStatus = {
                                    isConnected: false,
                                    portName: null,
                                    error: null,
                                    lastConnectionAttempt: new Date().toISOString(),
                                    message: 'Rozłączono z drukarką fiskalną'
                                };
                                await window.electronAPI.syncToFirebase(firestorePath, {
                                    connectionStatus: connectionStatus
                                });
                            } catch (statusError) {
                                console.error('[FiscalSettings] ❌ Błąd zapisu statusu rozłączenia do Firestore:', statusError);
                            }
                        }
                        
                        console.log('[FiscalSettings] ✅ Rozłączono drukarkę fiskalną (bez powiadomienia - synchronizacja)');
                    } catch (error) {
                        console.error('[FiscalSettings] ❌ Błąd rozłączania:', error);
                    }
                } else {
                    // Jeśli nowy port jest ustawiony, połącz
                    console.log('[FiscalSettings] 🔌 Łączenie z drukarką fiskalną na porcie:', newFiscalPrinter, '(synchronizacja z Firestore)');
                    try {
                        // Pobierz pnpId z deviceInstanceId (zapisanego w Firestore) lub spróbuj znaleźć w liście portów
                        let pnpId = fiscalData?.deviceInstanceId || '';
                        
                        // Jeśli nie ma deviceInstanceId, spróbuj znaleźć port w liście i pobrać pnpId
                        if (!pnpId && modal) {
                            const fiscalPrinterSelect = modal.querySelector('#fiscal-printer-select');
                            if (fiscalPrinterSelect) {
                                const selectedOption = Array.from(fiscalPrinterSelect.options).find(
                                    opt => opt.value === newFiscalPrinter
                                );
                                if (selectedOption && selectedOption.dataset.pnpId) {
                                    pnpId = selectedOption.dataset.pnpId;
                                    console.log('[FiscalSettings] Znaleziono pnpId z listy portów:', pnpId);
                                }
                            }
                        }
                        
                        if (!pnpId) {
                            console.warn('[FiscalSettings] ⚠️ Brak pnpId dla portu', newFiscalPrinter, '- próba połączenia bez resetu');
                            // Jeśli nie ma pnpId, możemy spróbować użyć starego handlera lub zwrócić błąd
                            // Na razie zwrócimy błąd, aby użytkownik wiedział, że trzeba odświeżyć listę portów
                            throw new Error('Brak identyfikatora urządzenia (pnpId). Odśwież listę portów COM i spróbuj ponownie.');
                        }
                        
                        const result = await window.electronAPI.fiscalResetAndConnect({
                            portName: newFiscalPrinter,
                            pnpId: pnpId
                        });
                        
                        // Zapisz status połączenia do Firestore, aby portal mógł wyświetlić powiadomienie
                        const firestorePath = await getFiscalSettingsFirestorePath();
                        if (firestorePath && window.electronAPI.syncToFirebase) {
                            try {
                                const connectionStatus = {
                                    isConnected: result.success || false,
                                    portName: result.success ? newFiscalPrinter : null,
                                    error: result.error || null,
                                    lastConnectionAttempt: new Date().toISOString(),
                                    message: result.success ? `Połączono z drukarką fiskalną na porcie ${newFiscalPrinter}` : (result.error || 'Błąd połączenia')
                                };
                                
                                // Zapisz status do Firestore (jako osobne pole, aby portal mógł nasłuchiwać)
                                await window.electronAPI.syncToFirebase(firestorePath, {
                                    connectionStatus: connectionStatus
                                });
                                
                                if (result.success) {
                                    console.log('[FiscalSettings] ✅ Połączono z drukarką fiskalną i zapisano status do Firestore');
                                } else {
                                    console.error('[FiscalSettings] ❌ Błąd połączenia, zapisano status do Firestore:', result.error);
                                }
                            } catch (statusError) {
                                console.error('[FiscalSettings] ❌ Błąd zapisu statusu połączenia do Firestore:', statusError);
                            }
                        }
                        
                        if (result.success) {
                            console.log('[FiscalSettings] ✅ Połączono z drukarką fiskalną (bez powiadomienia - synchronizacja)');
                        } else {
                            console.error('[FiscalSettings] ❌ Błąd połączenia:', result.error);
                        }
                    } catch (error) {
                        console.error('[FiscalSettings] ❌ Błąd połączenia:', error);
                        
                        // Zapisz błąd do Firestore
                        const firestorePath = await getFiscalSettingsFirestorePath();
                        if (firestorePath && window.electronAPI.syncToFirebase) {
                            try {
                                const connectionStatus = {
                                    isConnected: false,
                                    portName: null,
                                    error: error.message || 'Nieznany błąd',
                                    lastConnectionAttempt: new Date().toISOString(),
                                    message: `Błąd połączenia: ${error.message || 'Nieznany błąd'}`
                                };
                                await window.electronAPI.syncToFirebase(firestorePath, {
                                    connectionStatus: connectionStatus
                                });
                            } catch (statusError) {
                                console.error('[FiscalSettings] ❌ Błąd zapisu statusu błędu do Firestore:', statusError);
                            }
                        }
                    }
                }
            }
            
            // Aktualizuj window.AppState (tylko w pamięci, bez zapisu do bazy)
            if (!window.AppState.settings) {
                window.AppState.settings = {};
            }
            window.AppState.settings.fiscal = fiscalData;

            // WAŻNE: NIE zapisuj do lokalnej bazy przez saveSettings, bo to wywoła syncFiscalSettings
            // i stworzy pętlę: Firestore -> handleFirestoreUpdate -> saveSettings -> syncFiscalSettings -> Firestore
            // Zamiast tego tylko zaktualizuj window.AppState i UI. Lokalna baza zostanie zaktualizowana przy następnym normalnym zapisie.

            // Jeśli modal jest otwarty, zaktualizuj tylko zmienione pola (bez odświeżania listy portów COM)
            const modal = window.DOMElements?.mainModal || document.getElementById('main-modal');
            if (modal && modal.classList.contains('active')) {
                const fiscalContent = modal.querySelector('#fiscal-settings-content');
                if (fiscalContent) {
                    console.log('[FiscalSettings] Aktualizuję modal po zmianie w Firestore (bez odświeżania portów COM)');
                    await updateModalFromFirestore(modal, fiscalData);
                }
            } else {
                console.log('[FiscalSettings] Modal nie jest otwarty - ustawienia zaktualizowane w tle');
            }

        } catch (error) {
            console.error('[FiscalSettings] ❌ Błąd podczas obsługi aktualizacji z Firestore:', error);
        } finally {
            // Zwolnij flagę po krótkim opóźnieniu, aby uniknąć natychmiastowych duplikatów
            setTimeout(() => {
                isProcessingFirestoreUpdate = false;
            }, 500);
        }
    }

    /**
     * Zatrzymuje nasłuchiwanie na zmiany w Firestore
     */
    function stopFirestoreListener() {
        if (currentFirestorePath && firestoreListenerActive) {
            window.electronAPI.firestoreStopListening(currentFirestorePath);
            firestoreListenerActive = false;
            currentFirestorePath = null;
            console.log('[FiscalSettings] Zatrzymano nasłuchiwanie Firestore');
        }
    }

    /**
     * Aktualizuje tylko zmienione pola w modalu bez odświeżania listy portów COM
     * (używane przy aktualizacji z Firestore, aby nie przerywać innych operacji)
     */
    async function updateModalFromFirestore(modal, fiscalData) {
        if (!modal || !fiscalData) return;

        try {
            console.log('[FiscalSettings] Aktualizuję tylko zmienione pola w modalu (bez odświeżania portów COM)...');

            // 1. Tryb fiskalny
            const enabledToggle = modal.querySelector('#fiscal-mode-enabled-toggle');
            const statusText = modal.querySelector('#fiscal-modal-status-text');
            if (enabledToggle && statusText) {
                if (enabledToggle.checked !== (fiscalData.enabled || false)) {
                    enabledToggle.checked = fiscalData.enabled || false;
                    updateStatusText(enabledToggle.checked, statusText);
                }
            }

            // 2. Auto-łączenie
            const autoConnectToggle = modal.querySelector('#fiscal-autoconnect-enabled-toggle');
            if (autoConnectToggle) {
                if (autoConnectToggle.checked !== (fiscalData.autoConnectEnabled !== false)) {
                    autoConnectToggle.checked = fiscalData.autoConnectEnabled !== false;
                }
            }

            // 3. Metody płatności
            const methodCheckboxes = modal.querySelectorAll('[data-method]');
            if (fiscalData.fiscalMethods) {
                methodCheckboxes.forEach(cb => {
                    const method = cb.dataset.method;
                    const newValue = fiscalData.fiscalMethods[method] || false;
                    if (cb.checked !== newValue) {
                        cb.checked = newValue;
                    }
                });
            }

            // 4. NIP forces fiscal
            const nipToggle = modal.querySelector('#nip-forces-fiscal-toggle');
            if (nipToggle) {
                if (nipToggle.checked !== (fiscalData.nipForcesFiscal || false)) {
                    nipToggle.checked = fiscalData.nipForcesFiscal || false;
                }
            }

            // 5. Wydruki potwierdzeń
            const printOnLoginToggle = modal.querySelector('#print-on-login-toggle');
            const printOnOpenShiftToggle = modal.querySelector('#print-on-open-shift-toggle');
            if (printOnLoginToggle && fiscalData.printConfirmations) {
                if (printOnLoginToggle.checked !== (fiscalData.printConfirmations.onLogin !== false)) {
                    printOnLoginToggle.checked = fiscalData.printConfirmations.onLogin !== false;
                }
            }
            if (printOnOpenShiftToggle && fiscalData.printConfirmations) {
                if (printOnOpenShiftToggle.checked !== (fiscalData.printConfirmations.onOpenShift !== false)) {
                    printOnOpenShiftToggle.checked = fiscalData.printConfirmations.onOpenShift !== false;
                }
            }

            // 5a. Raport dobowy przez drukarkę fiskalną
            const fiscalDailyReportToggle = modal.querySelector('#fiscal-daily-report-toggle');
            if (fiscalDailyReportToggle && fiscalData.fiscalActions) {
                const newValue = fiscalData.fiscalActions.dailyReport === true;
                if (fiscalDailyReportToggle.checked !== newValue) {
                    fiscalDailyReportToggle.checked = newValue;
                }
            }

            // 5b. Pomiń auto-logowanie kasjera przed paragonem
            const skipAutoLoginToggle = modal.querySelector('#skip-auto-login-before-receipt-toggle');
            if (skipAutoLoginToggle) {
                const newValue = fiscalData.skipAutoLoginBeforeReceipt === true;
                if (skipAutoLoginToggle.checked !== newValue) {
                    skipAutoLoginToggle.checked = newValue;
                }
            }

            // 6. Sterownik
            const driverSelect = modal.querySelector('#fiscal-driver-select');
            if (driverSelect) {
                const newDriver = fiscalData.driver || 'NOVITUS';
                if (driverSelect.value !== newDriver) {
                    driverSelect.value = newDriver;
                }
            }

            // 7. Port COM - aktualizuj tylko jeśli się zmienił, ale NIE odświeżaj całej listy portów
            const fiscalPrinterSelect = modal.querySelector('#fiscal-printer-select');
            if (fiscalPrinterSelect && fiscalData.fiscalPrinter) {
                // Sprawdź czy wybrany port jest już w liście
                const currentValue = fiscalPrinterSelect.value;
                const newValue = fiscalData.fiscalPrinter;
                
                if (currentValue !== newValue) {
                    // Sprawdź czy nowy port jest w liście opcji
                    const optionExists = Array.from(fiscalPrinterSelect.options).some(
                        opt => opt.value === newValue
                    );
                    
                    if (optionExists) {
                        // Port jest w liście - po prostu go wybierz
                        fiscalPrinterSelect.value = newValue;
                    } else {
                        // Port nie jest w liście - dodaj go jako opcję (ale nie odświeżaj całej listy)
                        const option = document.createElement('option');
                        option.value = newValue;
                        option.textContent = newValue;
                        fiscalPrinterSelect.appendChild(option);
                        fiscalPrinterSelect.value = newValue;
                    }
                }
            }

            // 8. Status połączenia (tylko jeśli port COM się zmienił)
            const previousFiscalPrinter = window.AppState.settings?.fiscal?.fiscalPrinter || '';
            if (fiscalData.fiscalPrinter !== previousFiscalPrinter) {
                await updateConnectionStatus(modal);
            }

            console.log('[FiscalSettings] ✅ Zaktualizowano modal bez odświeżania listy portów COM');
        } catch (error) {
            console.error('[FiscalSettings] ❌ Błąd aktualizacji modala z Firestore:', error);
        }
    }

    /**
     * Inicjalizacja modału ustawień fiskalnych
     */
    async function init(modal) {
        // Zapobiegaj wielokrotnej inicjalizacji jednocześnie
        if (isInitializing) {
            console.log('[FiscalSettings] ⚠️ Pomijam inicjalizację - już trwa inna inicjalizacja');
            return;
        }

        try {
            isInitializing = true;
            console.log('[FiscalSettings] Inicjalizacja modułu...');
            
            // Jeśli modal nie został przekazany, pobierz go z DOM
            if (!modal) {
                if (window.DOMElements && window.DOMElements.mainModal) {
                    modal = window.DOMElements.mainModal;
                } else {
                    modal = document.getElementById('main-modal');
                }
                if (!modal) {
                    console.error('[FiscalSettings] Nie można znaleźć modala');
                    return;
                }
            }

            // Czekaj na renderowanie DOM (jeśli modal został właśnie otwarty)
            await new Promise(resolve => setTimeout(resolve, 50));

        const fiscalSettings = window.AppState.settings.fiscal || {};

        // 1. Włączanie/wyłączanie trybu fiskalnego
        const enabledToggle = modal.querySelector('#fiscal-mode-enabled-toggle');
        const statusText = modal.querySelector('#fiscal-modal-status-text');
        
        if (enabledToggle && statusText) {
            enabledToggle.checked = fiscalSettings.enabled || false;
            updateStatusText(enabledToggle.checked, statusText);
            
            // Usuń stare listenery jeśli istnieją i dodaj nowy
            if (modal._fiscalEnabledChangeHandler) {
                enabledToggle.removeEventListener('change', modal._fiscalEnabledChangeHandler);
            }
            
            modal._fiscalEnabledChangeHandler = async () => {
                updateStatusText(enabledToggle.checked, statusText);
                
                // Automatycznie zapisz do Firestore w czasie rzeczywistym
                if (!window.AppState.settings.fiscal) {
                    window.AppState.settings.fiscal = {};
                }
                window.AppState.settings.fiscal.enabled = enabledToggle.checked;
                
                // Zapisz do Firestore (bezpośrednio, bez zapisu lokalnego aby uniknąć pętli)
                const firestorePath = await getFiscalSettingsFirestorePath();
                if (firestorePath && window.electronAPI.syncToFirebase) {
                    try {
                        // Pobierz aktualne ustawienia fiskalne z Firestore
                        const currentFiscal = window.AppState.settings.fiscal || {};
                        currentFiscal.enabled = enabledToggle.checked;
                        
                        // Filtruj tylko ustawienia fiskalne
                        const allowedFiscalFields = [
                            'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
                            'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
                            'connectionStatus', 'skipAutoLoginBeforeReceipt'
                        ];
                        const fiscalDataToSave = Object.keys(currentFiscal).reduce((acc, key) => {
                            if (allowedFiscalFields.includes(key) || typeof currentFiscal[key] === 'object') {
                                acc[key] = currentFiscal[key];
                            }
                            return acc;
                        }, {});
                        
                        await window.electronAPI.syncToFirebase(firestorePath, fiscalDataToSave);
                        console.log('[FiscalSettings] ✅ Zapisano tryb fiskalny do Firestore:', enabledToggle.checked);
                    } catch (error) {
                        console.error('[FiscalSettings] ❌ Błąd zapisu trybu fiskalnego do Firestore:', error);
                    }
                }
            };
            enabledToggle.addEventListener('change', modal._fiscalEnabledChangeHandler);
        }

        // 2. Automatyczne łączenie
        const autoConnectToggle = modal.querySelector('#fiscal-autoconnect-enabled-toggle');
        if (autoConnectToggle) {
            autoConnectToggle.checked = fiscalSettings.autoConnectEnabled !== false;
            
            // Usuń stare listenery jeśli istnieją i dodaj nowy
            if (modal._fiscalAutoConnectChangeHandler) {
                autoConnectToggle.removeEventListener('change', modal._fiscalAutoConnectChangeHandler);
            }
            
            modal._fiscalAutoConnectChangeHandler = async () => {
                // Automatycznie zapisz do Firestore w czasie rzeczywistym
                if (!window.AppState.settings.fiscal) {
                    window.AppState.settings.fiscal = {};
                }
                window.AppState.settings.fiscal.autoConnectEnabled = autoConnectToggle.checked;
                
                // Zapisz do Firestore (bezpośrednio, bez zapisu lokalnego aby uniknąć pętli)
                const firestorePath = await getFiscalSettingsFirestorePath();
                if (firestorePath && window.electronAPI.syncToFirebase) {
                    try {
                        const currentFiscal = window.AppState.settings.fiscal || {};
                        currentFiscal.autoConnectEnabled = autoConnectToggle.checked;
                        
                        const allowedFiscalFields = [
                            'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
                            'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
                            'connectionStatus', 'skipAutoLoginBeforeReceipt'
                        ];
                        const fiscalDataToSave = Object.keys(currentFiscal).reduce((acc, key) => {
                            if (allowedFiscalFields.includes(key) || typeof currentFiscal[key] === 'object') {
                                acc[key] = currentFiscal[key];
                            }
                            return acc;
                        }, {});
                        
                        await window.electronAPI.syncToFirebase(firestorePath, fiscalDataToSave);
                        console.log('[FiscalSettings] ✅ Zapisano auto-łączenie do Firestore:', autoConnectToggle.checked);
                    } catch (error) {
                        console.error('[FiscalSettings] ❌ Błąd zapisu auto-łączenia do Firestore:', error);
                    }
                }
            };
            autoConnectToggle.addEventListener('change', modal._fiscalAutoConnectChangeHandler);
        }

        // 3. Formy płatności + paragon z NIP
        const methodCheckboxes = modal.querySelectorAll('[data-method]');
        const nipToggle = modal.querySelector('#nip-forces-fiscal-toggle');
        
        // Debouncing dla checkboxów metod płatności (aby uniknąć problemu z szybkim klikaniem)
        let fiscalMethodsDebounceTimer = null;
        
        if (fiscalSettings.fiscalMethods) {
            methodCheckboxes.forEach(cb => {
                const method = cb.dataset.method;
                cb.checked = fiscalSettings.fiscalMethods[method] || false;
                
                // Automatyczne zapisywanie przy zmianie (z debouncingiem)
                if (!cb._autoSaveAttached) {
                    cb._autoSaveAttached = true;
                    cb.addEventListener('change', async () => {
                        // Anuluj poprzedni timer jeśli istnieje
                        if (fiscalMethodsDebounceTimer) {
                            clearTimeout(fiscalMethodsDebounceTimer);
                        }
                        
                        // Ustaw nowy timer - zapis po 300ms od ostatniej zmiany
                        fiscalMethodsDebounceTimer = setTimeout(async () => {
                            if (!window.AppState.settings.fiscal) {
                                window.AppState.settings.fiscal = {};
                            }
                            if (!window.AppState.settings.fiscal.fiscalMethods) {
                                window.AppState.settings.fiscal.fiscalMethods = {};
                            }
                            
                            // Zbierz wszystkie aktualne wartości checkboxów
                            const fiscalMethods = {};
                            methodCheckboxes.forEach(checkbox => {
                                const method = checkbox.dataset.method;
                                fiscalMethods[method] = checkbox.checked;
                            });
                            
                            window.AppState.settings.fiscal.fiscalMethods = fiscalMethods;
                            
                            const firestorePath = await getFiscalSettingsFirestorePath();
                            if (firestorePath && window.electronAPI.syncToFirebase) {
                                try {
                                    const currentFiscal = window.AppState.settings.fiscal || {};
                                    currentFiscal.fiscalMethods = fiscalMethods;
                                    
                        const allowedFiscalFields = [
                            'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
                            'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
                            'connectionStatus', 'skipAutoLoginBeforeReceipt'
                        ];
                                    const fiscalDataToSave = Object.keys(currentFiscal).reduce((acc, key) => {
                                        if (allowedFiscalFields.includes(key) || typeof currentFiscal[key] === 'object') {
                                            acc[key] = currentFiscal[key];
                                        }
                                        return acc;
                                    }, {});
                                    
                                    await window.electronAPI.syncToFirebase(firestorePath, fiscalDataToSave);
                                    console.log('[FiscalSettings] ✅ Zapisano metody płatności do Firestore:', fiscalMethods);
                                } catch (error) {
                                    console.error('[FiscalSettings] ❌ Błąd zapisu metod płatności:', error);
                                }
                            }
                        }, 300);
                    });
                }
            });
        }
        
        if (nipToggle) {
            nipToggle.checked = fiscalSettings.nipForcesFiscal || false;
            
            // Automatyczne zapisywanie przy zmianie
            if (!nipToggle._autoSaveAttached) {
                nipToggle._autoSaveAttached = true;
                nipToggle.addEventListener('change', async () => {
                    if (!window.AppState.settings.fiscal) {
                        window.AppState.settings.fiscal = {};
                    }
                    window.AppState.settings.fiscal.nipForcesFiscal = nipToggle.checked;
                    
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const currentFiscal = window.AppState.settings.fiscal || {};
                            currentFiscal.nipForcesFiscal = nipToggle.checked;
                            
                        const allowedFiscalFields = [
                            'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
                            'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
                            'connectionStatus', 'skipAutoLoginBeforeReceipt'
                        ];
                            const fiscalDataToSave = Object.keys(currentFiscal).reduce((acc, key) => {
                                if (allowedFiscalFields.includes(key) || typeof currentFiscal[key] === 'object') {
                                    acc[key] = currentFiscal[key];
                                }
                                return acc;
                            }, {});
                            
                            await window.electronAPI.syncToFirebase(firestorePath, fiscalDataToSave);
                            console.log('[FiscalSettings] ✅ Zapisano NIP forces fiscal do Firestore:', nipToggle.checked);
                        } catch (error) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu NIP forces fiscal:', error);
                        }
                    }
                });
            }
        }

        // 4. Wydruki niefiskalnych potwierdzeń
        const printOnLoginToggle = modal.querySelector('#print-on-login-toggle');
        const printOnOpenShiftToggle = modal.querySelector('#print-on-open-shift-toggle');
        
        if (printOnLoginToggle) {
            printOnLoginToggle.checked = fiscalSettings.printConfirmations?.onLogin !== false;
            
            // Automatyczne zapisywanie przy zmianie
            if (!printOnLoginToggle._autoSaveAttached) {
                printOnLoginToggle._autoSaveAttached = true;
                printOnLoginToggle.addEventListener('change', async () => {
                    if (!window.AppState.settings.fiscal) {
                        window.AppState.settings.fiscal = {};
                    }
                    if (!window.AppState.settings.fiscal.printConfirmations) {
                        window.AppState.settings.fiscal.printConfirmations = {};
                    }
                    window.AppState.settings.fiscal.printConfirmations.onLogin = printOnLoginToggle.checked;
                    
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const currentFiscal = window.AppState.settings.fiscal || {};
                            if (!currentFiscal.printConfirmations) {
                                currentFiscal.printConfirmations = {};
                            }
                            currentFiscal.printConfirmations.onLogin = printOnLoginToggle.checked;
                            
                        const allowedFiscalFields = [
                            'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
                            'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
                            'connectionStatus', 'skipAutoLoginBeforeReceipt'
                        ];
                            const fiscalDataToSave = Object.keys(currentFiscal).reduce((acc, key) => {
                                if (allowedFiscalFields.includes(key) || typeof currentFiscal[key] === 'object') {
                                    acc[key] = currentFiscal[key];
                                }
                                return acc;
                            }, {});
                            
                            await window.electronAPI.syncToFirebase(firestorePath, fiscalDataToSave);
                            console.log('[FiscalSettings] ✅ Zapisano print on login do Firestore:', printOnLoginToggle.checked);
                        } catch (error) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu print on login:', error);
                        }
                    }
                });
            }
        }
        
        if (printOnOpenShiftToggle) {
            printOnOpenShiftToggle.checked = fiscalSettings.printConfirmations?.onOpenShift !== false;
            
            // Automatyczne zapisywanie przy zmianie
            if (!printOnOpenShiftToggle._autoSaveAttached) {
                printOnOpenShiftToggle._autoSaveAttached = true;
                printOnOpenShiftToggle.addEventListener('change', async () => {
                    if (!window.AppState.settings.fiscal) {
                        window.AppState.settings.fiscal = {};
                    }
                    if (!window.AppState.settings.fiscal.printConfirmations) {
                        window.AppState.settings.fiscal.printConfirmations = {};
                    }
                    window.AppState.settings.fiscal.printConfirmations.onOpenShift = printOnOpenShiftToggle.checked;
                    
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const currentFiscal = window.AppState.settings.fiscal || {};
                            if (!currentFiscal.printConfirmations) {
                                currentFiscal.printConfirmations = {};
                            }
                            currentFiscal.printConfirmations.onOpenShift = printOnOpenShiftToggle.checked;
                            
                        const allowedFiscalFields = [
                            'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
                            'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
                            'connectionStatus', 'skipAutoLoginBeforeReceipt'
                        ];
                            const fiscalDataToSave = Object.keys(currentFiscal).reduce((acc, key) => {
                                if (allowedFiscalFields.includes(key) || typeof currentFiscal[key] === 'object') {
                                    acc[key] = currentFiscal[key];
                                }
                                return acc;
                            }, {});
                            
                            await window.electronAPI.syncToFirebase(firestorePath, fiscalDataToSave);
                            console.log('[FiscalSettings] ✅ Zapisano print on open shift do Firestore:', printOnOpenShiftToggle.checked);
                        } catch (error) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu print on open shift:', error);
                        }
                    }
                });
            }
        }

        // 4a. Raport dobowy przez drukarkę fiskalną
        const fiscalDailyReportToggle = modal.querySelector('#fiscal-daily-report-toggle');
        if (fiscalDailyReportToggle) {
            fiscalDailyReportToggle.checked = fiscalSettings.fiscalActions?.dailyReport === true;
            
            // Automatyczne zapisywanie przy zmianie
            if (!fiscalDailyReportToggle._autoSaveAttached) {
                fiscalDailyReportToggle._autoSaveAttached = true;
                fiscalDailyReportToggle.addEventListener('change', async () => {
                    if (!window.AppState.settings.fiscal) {
                        window.AppState.settings.fiscal = {};
                    }
                    if (!window.AppState.settings.fiscal.fiscalActions) {
                        window.AppState.settings.fiscal.fiscalActions = {};
                    }
                    window.AppState.settings.fiscal.fiscalActions.dailyReport = fiscalDailyReportToggle.checked;
                    
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const currentFiscal = window.AppState.settings.fiscal || {};
                            if (!currentFiscal.fiscalActions) {
                                currentFiscal.fiscalActions = {};
                            }
                            currentFiscal.fiscalActions.dailyReport = fiscalDailyReportToggle.checked;
                            
                            const allowedFiscalFields = [
                                'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
                                'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
                                'connectionStatus', 'skipAutoLoginBeforeReceipt', 'fiscalActions'
                            ];
                            const fiscalDataToSave = Object.keys(currentFiscal).reduce((acc, key) => {
                                if (allowedFiscalFields.includes(key) || typeof currentFiscal[key] === 'object') {
                                    acc[key] = currentFiscal[key];
                                }
                                return acc;
                            }, {});
                            
                            await window.electronAPI.syncToFirebase(firestorePath, fiscalDataToSave);
                            console.log('[FiscalSettings] ✅ Zapisano fiscalActions.dailyReport do Firestore:', fiscalDailyReportToggle.checked);
                        } catch (error) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu fiscalActions.dailyReport:', error);
                        }
                    }
                    
                    // Zapisz również lokalnie
                    await window.electronAPI.saveSettings(window.AppState.settings);
                });
            }
        }

        // 4b. Pomiń auto-logowanie kasjera przed paragonem
        const skipAutoLoginToggle = modal.querySelector('#skip-auto-login-before-receipt-toggle');
        if (skipAutoLoginToggle) {
            skipAutoLoginToggle.checked = fiscalSettings.skipAutoLoginBeforeReceipt === true;
            
            // Automatyczne zapisywanie przy zmianie
            if (!skipAutoLoginToggle._autoSaveAttached) {
                skipAutoLoginToggle._autoSaveAttached = true;
                skipAutoLoginToggle.addEventListener('change', async () => {
                    if (!window.AppState.settings.fiscal) {
                        window.AppState.settings.fiscal = {};
                    }
                    window.AppState.settings.fiscal.skipAutoLoginBeforeReceipt = skipAutoLoginToggle.checked;
                    
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const currentFiscal = window.AppState.settings.fiscal || {};
                            currentFiscal.skipAutoLoginBeforeReceipt = skipAutoLoginToggle.checked;
                            
                            const allowedFiscalFields = [
                                'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
                                'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
                                'connectionStatus', 'skipAutoLoginBeforeReceipt'
                            ];
                            const fiscalDataToSave = Object.keys(currentFiscal).reduce((acc, key) => {
                                if (allowedFiscalFields.includes(key) || typeof currentFiscal[key] === 'object') {
                                    acc[key] = currentFiscal[key];
                                }
                                return acc;
                            }, {});
                            
                            await window.electronAPI.syncToFirebase(firestorePath, fiscalDataToSave);
                            console.log('[FiscalSettings] ✅ Zapisano skipAutoLoginBeforeReceipt do Firestore:', skipAutoLoginToggle.checked);
                        } catch (error) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu skipAutoLoginBeforeReceipt:', error);
                        }
                    }
                    
                    // Zapisz również lokalnie
                    await window.electronAPI.saveSettings(window.AppState.settings);
                });
            }
        }

        // 5. Wybór sterownika drukarki fiskalnej
        const driverSelect = modal.querySelector('#fiscal-driver-select');
        if (driverSelect) {
            driverSelect.value = fiscalSettings.driver || 'NOVITUS';
            
            // Automatyczne zapisywanie przy zmianie
            if (!driverSelect._autoSaveAttached) {
                driverSelect._autoSaveAttached = true;
                driverSelect.addEventListener('change', async () => {
                    if (!window.AppState.settings.fiscal) {
                        window.AppState.settings.fiscal = {};
                    }
                    window.AppState.settings.fiscal.driver = driverSelect.value;
                    
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const currentFiscal = window.AppState.settings.fiscal || {};
                            currentFiscal.driver = driverSelect.value;
                            
                        const allowedFiscalFields = [
                            'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
                            'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
                            'connectionStatus', 'skipAutoLoginBeforeReceipt'
                        ];
                            const fiscalDataToSave = Object.keys(currentFiscal).reduce((acc, key) => {
                                if (allowedFiscalFields.includes(key) || typeof currentFiscal[key] === 'object') {
                                    acc[key] = currentFiscal[key];
                                }
                                return acc;
                            }, {});
                            
                            await window.electronAPI.syncToFirebase(firestorePath, fiscalDataToSave);
                            console.log('[FiscalSettings] ✅ Zapisano sterownik do Firestore:', driverSelect.value);
                        } catch (error) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu sterownika:', error);
                        }
                    }
                });
            }
        }

        // 6. Wybór portu COM i przyciski
        await populatePrinterList(modal);
        attachConnectionButtons(modal);
        await updateConnectionStatus(modal);
        } finally {
            isInitializing = false;
        }
    }

    /**
     * Aktualizacja tekstu statusu trybu fiskalnego
     */
    function updateStatusText(enabled, statusEl) {
        if (!statusEl) return;
        
        if (enabled) {
            statusEl.textContent = 'Tryb fiskalny jest włączony';
            statusEl.classList.add('active');
        } else {
            statusEl.textContent = 'Tryb fiskalny jest wyłączony';
            statusEl.classList.remove('active');
        }
    }

    /**
     * Wypełnienie listy portów COM
     */
    async function populatePrinterList(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[FiscalSettings] Nie można znaleźć modala');
                return;
            }
        }
        
        const fiscalPrinterSelect = modal.querySelector('#fiscal-printer-select');
        if (!fiscalPrinterSelect) {
            console.error('[FiscalSettings] Nie znaleziono selecta #fiscal-printer-select');
            return;
        }

        fiscalPrinterSelect.innerHTML = '<option value="">-- Skanowanie portów COM... --</option>';
        fiscalPrinterSelect.disabled = true;

        try {
            // Użyj scanSerialPorts z preload.js
            const ports = await (window.electronAPI.scanSerialPorts?.() || []);
            
            // ZAWSZE zapisz porty do Firestore, aby portal chmurowy mógł je pobrać
            // (nawet jeśli lista jest pusta, aby portal wiedział, że skanowanie się odbyło)
            if (window.electronAPI.syncToFirebase) {
                try {
                    const config = await window.electronAPI.getPosConfig();
                    if (config.clientId && config.storeId && config.terminalId) {
                        // Używamy 'info/data' zamiast 'info' aby mieć parzystą liczbę segmentów (8 zamiast 7)
                        const terminalInfoPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/info/data`;
                        // Zapisz porty w formacie zgodnym z tym, co portal oczekuje
                        const portsForFirestore = ports.map(port => ({
                            path: port.path || port.comName || port.Path || '',
                            comName: port.path || port.comName || port.Path || '',
                            manufacturer: port.manufacturer || port.Manufacturer || 'Nieznany producent',
                            pnpId: port.pnpId || port.InstanceId || '',
                            status: port.status || port.Status || 'Unknown'
                        })).filter(port => port.path); // Usuń porty bez nazwy
                        
                        await window.electronAPI.syncToFirebase(terminalInfoPath, {
                            availablePorts: portsForFirestore,
                            lastUpdated: new Date().toISOString()
                        });
                        console.log('[FiscalSettings] ✅ Zapisano pełną listę portów COM do Firestore:', portsForFirestore.length, 'portów');
                    }
                } catch (syncError) {
                    console.warn('[FiscalSettings] ⚠️ Nie udało się zapisać portów do Firestore:', syncError);
                    // Nie przerywamy - kontynuujemy z lokalną listą portów
                }
            }
            
            // Sprawdź które porty są zajęte
            const scaleStatus = await (window.electronAPI.isScaleConnected?.() || { status: false, portName: null });
            const fiscalStatus = await (window.electronAPI.isFiscalPrinterConnected?.() || { status: false, portName: null });
            
            const occupiedPorts = new Set();
            if (scaleStatus.status && scaleStatus.portName) {
                occupiedPorts.add(scaleStatus.portName);
            }
            if (fiscalStatus.status && fiscalStatus.portName) {
                occupiedPorts.add(fiscalStatus.portName);
            }
            
            fiscalPrinterSelect.innerHTML = '<option value="">-- Wybierz port COM --</option>';
            fiscalPrinterSelect.disabled = false;
            
            if (ports && ports.length > 0) {
                ports.forEach(port => {
                    // scan-serial-ports zwraca {path, manufacturer, pnpId, status}
                    // Obsługujemy różne formaty dla kompatybilności
                    const portName = port.path || port.comName || port.Path || '';
                    const manufacturer = port.manufacturer || port.Manufacturer || 'Nieznany producent';
                    const status = port.status || port.Status || '';
                    
                    if (!portName) return; // Pomiń porty bez nazwy
                    
                    const option = document.createElement('option');
                    option.value = portName;
                    
                    // Oznacz port jako zajęty jeśli jest używany przez wagę lub drukarkę
                    let portLabel = `${portName} - ${manufacturer}${status ? ` (${status})` : ''}`;
                    if (occupiedPorts.has(portName)) {
                        if (scaleStatus.portName === portName) {
                            portLabel += ' [WAGA - ZAJĘTY]';
                            option.disabled = true;
                            option.style.color = '#ff6b6b';
                        } else if (fiscalStatus.portName === portName) {
                            portLabel += ' [DRUKARKA FISKALNA - ZAJĘTY]';
                            option.disabled = true;
                            option.style.color = '#ff6b6b';
                        }
                    }
                    
                    option.textContent = portLabel;
                    if (port.pnpId) {
                        option.dataset.pnpId = port.pnpId;
                    }
                    fiscalPrinterSelect.appendChild(option);
                });

                // Ustaw wybrany port jeśli jest w ustawieniach
                const fiscalSettings = window.AppState.settings.fiscal || {};
                if (fiscalSettings.fiscalPrinter) {
                    // Spróbuj znaleźć dokładne dopasowanie
                    const savedPort = Array.from(fiscalPrinterSelect.options).find(
                        opt => opt.value === fiscalSettings.fiscalPrinter
                    );
                    if (savedPort) {
                        fiscalPrinterSelect.value = fiscalSettings.fiscalPrinter;
                    }
                }
            } else {
                fiscalPrinterSelect.innerHTML = '<option value="">-- Brak dostępnych portów COM --</option>';
            }
        } catch (error) {
            console.error('[FiscalSettings] Błąd pobierania portów:', error);
            fiscalPrinterSelect.innerHTML = '<option value="">-- Błąd skanowania portów --</option>';
            fiscalPrinterSelect.disabled = false;
        }
    }

    /**
     * Przypisanie event listenerów do przycisków połączenia
     * Używa event delegation dla niezawodności
     */
    function attachConnectionButtons(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) return;
        }

        // Usuń stare listenery jeśli istnieją
        if (modal._fiscalClickHandler) {
            modal.removeEventListener('click', modal._fiscalClickHandler);
        }

        // Event delegation - jeden listener na całym modalu
        modal._fiscalClickHandler = async (e) => {
            const target = e.target.closest('button');
            if (!target) return;

            const refreshBtn = modal.querySelector('#refresh-com-ports-btn');
            const disconnectBtn = modal.querySelector('#disconnect-fiscal-btn');
            const resetAndConnectBtn = modal.querySelector('#reset-and-connect-btn');
            const checkConnectionBtn = modal.querySelector('#check-fiscal-connection-btn');
            const autoScanBtn = modal.querySelector('#auto-scan-fiscal-btn');
            const fiscalPrinterSelect = modal.querySelector('#fiscal-printer-select');

            // Odśwież listę portów
            if (target === refreshBtn || refreshBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                console.log('[FiscalSettings] Odświeżanie listy portów...');
                await populatePrinterList(modal);
                return;
            }

            // Rozłącz
            if (target === disconnectBtn || disconnectBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                console.log('[FiscalSettings] Rozłączanie...');
                try {
                    const result = await window.electronAPI.fiscalDisconnect();
                    
                    // Zapisz status rozłączenia do Firestore, aby portal mógł wyświetlić powiadomienie
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            // Pobierz aktualny status przed rozłączeniem
                            const fiscalStatus = await window.electronAPI.getFiscalPrinterStatus();
                            const previousPort = fiscalStatus?.portName || window.AppState.settings?.fiscal?.fiscalPrinter || '';
                            
                            const connectionStatus = {
                                isConnected: false,
                                portName: null,
                                error: null,
                                lastConnectionAttempt: new Date().toISOString(),
                                message: 'Rozłączono z drukarką fiskalną' + (previousPort ? ` na porcie ${previousPort}` : '')
                            };
                            
                            await window.electronAPI.syncToFirebase(firestorePath, {
                                connectionStatus: connectionStatus
                            });
                            
                            console.log('[FiscalSettings] ✅ Zapisano status rozłączenia do Firestore (bezpośrednie rozłączenie):', connectionStatus);
                        } catch (statusError) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu statusu rozłączenia do Firestore:', statusError);
                        }
                    }
                    
                    await updateConnectionStatus(modal);
                    if (window.NotificationModule) {
                        NotificationModule.success('Rozłączono z drukarką fiskalną');
                    }
                } catch (error) {
                    console.error('[FiscalSettings] Błąd rozłączania:', error);
                    
                    // Zapisz błąd do Firestore
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const connectionStatus = {
                                isConnected: false,
                                portName: null,
                                error: error.message || 'Nieznany błąd',
                                lastConnectionAttempt: new Date().toISOString(),
                                message: `Błąd rozłączania: ${error.message || 'Nieznany błąd'}`
                            };
                            
                            await window.electronAPI.syncToFirebase(firestorePath, {
                                connectionStatus: connectionStatus
                            });
                            
                            console.log('[FiscalSettings] ✅ Zapisano błąd rozłączenia do Firestore:', connectionStatus);
                        } catch (statusError) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu błędu rozłączenia do Firestore:', statusError);
                        }
                    }
                    
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd rozłączania: ' + error.message);
                    }
                }
                return;
            }

            // Resetuj i połącz
            if (target === resetAndConnectBtn || resetAndConnectBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                
                if (!fiscalPrinterSelect || !fiscalPrinterSelect.value) {
                    if (window.NotificationModule) {
                        NotificationModule.warning('Wybierz port COM z listy');
                    }
                    return;
                }

                const selectedOption = fiscalPrinterSelect.options[fiscalPrinterSelect.selectedIndex];
                const portName = selectedOption.value;
                const pnpId = selectedOption.dataset.pnpId || '';

                if (!portName) {
                    if (window.NotificationModule) {
                        NotificationModule.warning('Wybierz prawidłowy port COM z listy');
                    }
                    return;
                }

                if (window.NotificationModule) {
                    NotificationModule.info(`Łączenie z ${portName}...`, 'Drukarka Fiskalna');
                }

                try {
                    const result = await window.electronAPI.fiscalResetAndConnect({ portName, pnpId });

                    // Zapisz status połączenia do Firestore, aby portal mógł wyświetlić powiadomienie
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const connectionStatus = {
                                isConnected: result.success || false,
                                portName: result.success ? portName : null,
                                error: result.error || null,
                                lastConnectionAttempt: new Date().toISOString(),
                                message: result.success ? (result.message || `Połączono z drukarką fiskalną na porcie ${portName}`) : (result.error || 'Błąd połączenia')
                            };
                            
                            await window.electronAPI.syncToFirebase(firestorePath, {
                                connectionStatus: connectionStatus
                            });
                            
                            console.log('[FiscalSettings] ✅ Zapisano status połączenia do Firestore (bezpośrednie połączenie):', connectionStatus);
                        } catch (statusError) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu statusu połączenia do Firestore:', statusError);
                        }
                    }

                    setTimeout(async () => {
                        if (result.success) {
                            if (!window.AppState.settings.fiscal) window.AppState.settings.fiscal = {};
                            window.AppState.settings.fiscal.fiscalPrinter = portName;
                            if (pnpId) {
                                window.AppState.settings.fiscal.deviceInstanceId = pnpId;
                            }
                            await window.electronAPI.saveSettings(window.AppState.settings);
                            
                            if (window.NotificationModule) {
                                NotificationModule.success(result.message || 'Połączono pomyślnie', 'Połączenie Udane');
                            }
                        } else {
                            if (window.NotificationModule) {
                                NotificationModule.error(result.error || 'Błąd połączenia', 'Błąd Połączenia');
                            }
                        }
                        await updateConnectionStatus(modal);
                    }, 200);
                } catch (error) {
                    console.error('[FiscalSettings] Błąd połączenia:', error);
                    
                    // Zapisz błąd do Firestore
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const connectionStatus = {
                                isConnected: false,
                                portName: null,
                                error: error.message || 'Nieznany błąd',
                                lastConnectionAttempt: new Date().toISOString(),
                                message: `Błąd połączenia: ${error.message || 'Nieznany błąd'}`
                            };
                            
                            await window.electronAPI.syncToFirebase(firestorePath, {
                                connectionStatus: connectionStatus
                            });
                            
                            console.log('[FiscalSettings] ✅ Zapisano błąd połączenia do Firestore:', connectionStatus);
                        } catch (statusError) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu błędu do Firestore:', statusError);
                        }
                    }
                    
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd połączenia: ' + error.message);
                    }
                }
                return;
            }

            // Sprawdź status
            if (target === checkConnectionBtn || checkConnectionBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                
                if (window.NotificationModule) {
                    NotificationModule.info('Sprawdzanie połączenia...', 'Drukarka Fiskalna');
                }

                try {
                    const result = await window.electronAPI.checkFiscalConnection();

                    if (result.success) {
                        if (window.NotificationModule) {
                            NotificationModule.success(result.message || 'Połączenie aktywne', 'Drukarka Fiskalna');
                        }
                    } else {
                        if (window.NotificationModule) {
                            NotificationModule.error(result.error || 'Błąd połączenia', 'Drukarka Fiskalna');
                        }
                    }
                    updateConnectionStatus(modal);
                } catch (error) {
                    console.error('[FiscalSettings] Błąd sprawdzania statusu:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd sprawdzania statusu: ' + error.message, 'Drukarka Fiskalna');
                    }
                }
                return;
            }

            // === AUTO WYSZUKAJ - skanowanie wszystkich portów COM ===
            if (target === autoScanBtn || autoScanBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                
                console.log('[FiscalSettings] Rozpoczynam auto-wyszukiwanie drukarki fiskalnej...');
                
                // Zmień wygląd przycisku na "skanowanie w toku"
                const originalBtnContent = autoScanBtn.innerHTML;
                autoScanBtn.disabled = true;
                autoScanBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Skanowanie...';
                
                if (window.NotificationModule) {
                    NotificationModule.info('Skanowanie wszystkich portów COM...', 'Auto Wyszukiwanie');
                }

                try {
                    const result = await window.electronAPI.fiscalAutoScan();
                    
                    console.log('[FiscalSettings] Wynik auto-scan:', result);

                    if (result.success && result.foundPort) {
                        // Sukces - znaleziono drukarkę
                        if (window.NotificationModule) {
                            NotificationModule.success(
                                `Znaleziono drukarkę fiskalną na porcie ${result.foundPort}!`,
                                'Auto Wyszukiwanie'
                            );
                        }
                        
                        // Zaktualizuj select z portami
                        await populatePrinterList(modal);
                        
                        // Ustaw znaleziony port jako wybrany
                        if (fiscalPrinterSelect) {
                            fiscalPrinterSelect.value = result.foundPort;
                        }
                        
                        // Zapisz do window.AppState
                        if (!window.AppState.settings.fiscal) window.AppState.settings.fiscal = {};
                        window.AppState.settings.fiscal.fiscalPrinter = result.foundPort;
                        window.AppState.settings.fiscal.comPort = result.foundPort;
                        if (result.foundPnpId) {
                            window.AppState.settings.fiscal.deviceInstanceId = result.foundPnpId;
                            window.AppState.settings.fiscal.instanceId = result.foundPnpId;
                        }
                        await window.electronAPI.saveSettings(window.AppState.settings);
                        
                        // Zapisz status do Firestore
                        const firestorePath = await getFiscalSettingsFirestorePath();
                        if (firestorePath && window.electronAPI.syncToFirebase) {
                            try {
                                const connectionStatus = {
                                    isConnected: true,
                                    portName: result.foundPort,
                                    error: null,
                                    lastConnectionAttempt: new Date().toISOString(),
                                    message: `Auto-wyszukiwanie: znaleziono drukarkę na ${result.foundPort}`
                                };
                                
                                await window.electronAPI.syncToFirebase(firestorePath, {
                                    connectionStatus: connectionStatus
                                });
                            } catch (statusError) {
                                console.error('[FiscalSettings] Błąd zapisu statusu do Firestore:', statusError);
                            }
                        }
                        
                    } else {
                        // Nie znaleziono drukarki
                        let errorMsg = result.error || 'Nie znaleziono drukarki fiskalnej na żadnym porcie COM';
                        
                        // Pokaż szczegóły skanowania
                        if (result.scannedPorts && result.scannedPorts.length > 0) {
                            const portsSummary = result.scannedPorts.map(p => 
                                `${p.path}: ${p.status === 'busy' ? 'zajęty' : p.status === 'no_response' ? 'brak odpowiedzi' : p.status === 'disabled' ? 'wyłączony' : p.error || p.status}`
                            ).join('\n');
                            console.log('[FiscalSettings] Szczegóły skanowania:\n' + portsSummary);
                        }
                        
                        if (window.NotificationModule) {
                            NotificationModule.warning(errorMsg, 'Auto Wyszukiwanie');
                        }
                    }
                    
                    // Zaktualizuj status połączenia
                    await updateConnectionStatus(modal);
                    
                } catch (error) {
                    console.error('[FiscalSettings] Błąd auto-wyszukiwania:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd skanowania: ' + error.message, 'Auto Wyszukiwanie');
                    }
                } finally {
                    // Przywróć przycisk
                    autoScanBtn.disabled = false;
                    autoScanBtn.innerHTML = originalBtnContent;
                }
                return;
            }
            // === KONIEC AUTO WYSZUKAJ ===

        };

        modal.addEventListener('click', modal._fiscalClickHandler);
    }

    /**
     * Aktualizacja statusu połączenia
     */
    async function updateConnectionStatus(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) return;
        }
        
        const statusEl = modal.querySelector('#fiscal-connection-status');
        if (!statusEl) return;

        try {
            const status = await (window.electronAPI.getFiscalPrinterStatus?.() || 
                                  window.electronAPI.fiscalGetStatus?.() ||
                                  Promise.resolve({ isConnected: false }));
            
            const fiscalSettings = window.AppState.settings.fiscal || {};
            const portName = status.portName || fiscalSettings.fiscalPrinter || '';
            
            if (status.isConnected) {
                statusEl.textContent = portName ? `✓ Połączono z ${portName}` : '✓ Połączono';
                statusEl.className = 'fiscal-status-compact connected';
            } else {
                statusEl.textContent = '✗ Rozłączono';
                statusEl.className = 'fiscal-status-compact disconnected';
            }
            
            // WAŻNE: Zawsze zapisuj aktualny status do Firestore, aby portal mógł go odczytać
            const firestorePath = await getFiscalSettingsFirestorePath();
            if (firestorePath && window.electronAPI.syncToFirebase) {
                try {
                    const connectionStatus = {
                        isConnected: status.isConnected || false,
                        portName: status.portName || portName || null,
                        error: status.error || null,
                        lastConnectionAttempt: new Date().toISOString(),
                        message: status.isConnected ? 
                            (status.message || `Połączono z drukarką fiskalną na porcie ${portName}`) : 
                            (status.message || 'Rozłączono')
                    };
                    
                    await window.electronAPI.syncToFirebase(firestorePath, {
                        connectionStatus: connectionStatus
                    });
                    
                    console.log('[FiscalSettings] ✅ Zaktualizowano status połączenia w Firestore:', connectionStatus);
                } catch (statusError) {
                    console.error('[FiscalSettings] ❌ Błąd zapisu statusu do Firestore:', statusError);
                }
            }
        } catch (error) {
            console.error('[FiscalSettings] Błąd pobierania statusu:', error);
            statusEl.textContent = '✗ Błąd sprawdzania statusu';
            statusEl.className = 'fiscal-status-compact disconnected';
            
            // Zapisz błąd do Firestore
            const firestorePath = await getFiscalSettingsFirestorePath();
            if (firestorePath && window.electronAPI.syncToFirebase) {
                try {
                    const connectionStatus = {
                        isConnected: false,
                        portName: null,
                        error: error.message || 'Błąd sprawdzania statusu',
                        lastConnectionAttempt: new Date().toISOString(),
                        message: `Błąd sprawdzania statusu: ${error.message || 'Nieznany błąd'}`
                    };
                    
                    await window.electronAPI.syncToFirebase(firestorePath, {
                        connectionStatus: connectionStatus
                    });
                } catch (statusError) {
                    console.error('[FiscalSettings] ❌ Błąd zapisu błędu statusu do Firestore:', statusError);
                }
            }
        }
    }

    /**
     * Zapis ustawień fiskalnych
     */
    async function save(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[FiscalSettings] Nie można znaleźć modala do zapisu');
                return;
            }
        }

        if (!window.AppState.settings.fiscal) {
            window.AppState.settings.fiscal = {};
        }

        const fiscalSettings = window.AppState.settings.fiscal;

        // 1. Tryb fiskalny
        const enabledToggle = modal.querySelector('#fiscal-mode-enabled-toggle');
        if (enabledToggle) {
            fiscalSettings.enabled = enabledToggle.checked;
        }

        // 2. Automatyczne łączenie
        const autoConnectToggle = modal.querySelector('#fiscal-autoconnect-enabled-toggle');
        if (autoConnectToggle) {
            fiscalSettings.autoConnectEnabled = autoConnectToggle.checked;
        }

        // 3. Metody płatności
        if (!fiscalSettings.fiscalMethods) {
            fiscalSettings.fiscalMethods = {};
        }
        
        modal.querySelectorAll('[data-method]').forEach(cb => {
            fiscalSettings.fiscalMethods[cb.dataset.method] = cb.checked;
        });

        // 4. Paragon z NIP
        const nipToggle = modal.querySelector('#nip-forces-fiscal-toggle');
        if (nipToggle) {
            fiscalSettings.nipForcesFiscal = nipToggle.checked;
        }

        // 5. Wydruki potwierdzeń
        if (!fiscalSettings.printConfirmations) {
            fiscalSettings.printConfirmations = {};
        }
        
        const printOnLoginToggle = modal.querySelector('#print-on-login-toggle');
        const printOnOpenShiftToggle = modal.querySelector('#print-on-open-shift-toggle');
        
        if (printOnLoginToggle) {
            fiscalSettings.printConfirmations.onLogin = printOnLoginToggle.checked;
        }
        
        if (printOnOpenShiftToggle) {
            fiscalSettings.printConfirmations.onOpenShift = printOnOpenShiftToggle.checked;
        }

        // Raport dobowy przez drukarkę fiskalną
        const fiscalDailyReportToggle = modal.querySelector('#fiscal-daily-report-toggle');
        if (fiscalDailyReportToggle) {
            if (!fiscalSettings.fiscalActions) {
                fiscalSettings.fiscalActions = {};
            }
            fiscalSettings.fiscalActions.dailyReport = fiscalDailyReportToggle.checked;
        }

        // 5b. Pomiń auto-logowanie kasjera przed paragonem
        const skipAutoLoginToggle = modal.querySelector('#skip-auto-login-before-receipt-toggle');
        if (skipAutoLoginToggle) {
            fiscalSettings.skipAutoLoginBeforeReceipt = skipAutoLoginToggle.checked;
        }

        // 6. Sterownik drukarki fiskalnej
        const driverSelect = modal.querySelector('#fiscal-driver-select');
        if (driverSelect) {
            fiscalSettings.driver = driverSelect.value || 'NOVITUS';
        }

        // 7. Port COM (jeśli został wybrany)
        const fiscalPrinterSelect = modal.querySelector('#fiscal-printer-select');
        if (fiscalPrinterSelect && fiscalPrinterSelect.value) {
            fiscalSettings.fiscalPrinter = fiscalPrinterSelect.value;
            const selectedOption = fiscalPrinterSelect.options[fiscalPrinterSelect.selectedIndex];
            if (selectedOption && selectedOption.dataset.pnpId) {
                fiscalSettings.deviceInstanceId = selectedOption.dataset.pnpId;
            }
        }

        // Zapisz do backendu (to automatycznie zsynchronizuje z Firestore przez cloudSync.syncFiscalSettings)
        try {
            await window.electronAPI.saveSettings(window.AppState.settings);
            
            // Dodatkowo zsynchronizuj bezpośrednio do Firestore (dla pewności)
            const firestorePath = await getFiscalSettingsFirestorePath();
            if (firestorePath && window.electronAPI.syncToFirebase) {
                try {
                    // WAŻNE: Upewnij się, że zapisujemy tylko ustawienia fiskalne, nie cały obiekt settings/all
                    // Jeśli fiscalSettings zawiera zagnieżdżone obiekty z settings/all, wyciągnij tylko ustawienia fiskalne
                    let fiscalDataToSave = { ...fiscalSettings };
                    
                    // Usuń pole 'fiscal' jeśli przypadkiem jest zagnieżdżone (to byłoby duplikacją)
                    if (fiscalDataToSave.fiscal) {
                        console.warn('[FiscalSettings] ⚠️ Wykryto zagnieżdżone pole "fiscal" - usuwam duplikację');
                        delete fiscalDataToSave.fiscal;
                    }
                    
                    // Usuń wszystkie pola, które nie są ustawieniami fiskalnymi
                    // Lista dozwolonych pól ustawień fiskalnych:
                        const allowedFiscalFields = [
                            'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
                            'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
                            'connectionStatus', 'skipAutoLoginBeforeReceipt'
                        ];
                    
                    // Filtruj tylko dozwolone pola
                    fiscalDataToSave = Object.keys(fiscalDataToSave).reduce((acc, key) => {
                        // Jeśli pole jest dozwolone lub jest zagnieżdżonym obiektem (np. fiscalMethods, printConfirmations)
                        if (allowedFiscalFields.includes(key) || typeof fiscalDataToSave[key] === 'object') {
                            acc[key] = fiscalDataToSave[key];
                        }
                        return acc;
                    }, {});
                    
                    console.log('[FiscalSettings] Zapisuję ustawienia fiskalne do Firestore (przefiltrowane):', fiscalDataToSave);
                    await window.electronAPI.syncToFirebase(firestorePath, fiscalDataToSave);
                    console.log('[FiscalSettings] ✅ Zsynchronizowano ustawienia fiskalne do Firestore (bez duplikacji)');
                } catch (syncError) {
                    console.warn('[FiscalSettings] Ostrzeżenie: Nie udało się zsynchronizować do Firestore:', syncError);
                    // Nie przerywamy - zapis lokalny się powiódł
                }
            }
            
            if (window.NotificationModule) {
                NotificationModule.success('Ustawienia fiskalne zostały zapisane');
            }
            
            // Odśwież wskaźniki statusu (jeśli istnieją)
            if (typeof updateFiscalStatusIndicator === 'function') {
                updateFiscalStatusIndicator();
            }
            
            if (window.ModalModule) ModalModule.hide();
        } catch (error) {
            console.error('[FiscalSettings] Błąd zapisu:', error);
            if (window.NotificationModule) {
                NotificationModule.error('Błąd zapisu ustawień: ' + error.message);
            }
        }
    }

    // Inicjalizuj nasłuchiwanie Firestore przy załadowaniu modułu
    function initializeModule() {
        console.log('[FiscalSettings] 🔄 Próba inicjalizacji nasłuchiwania Firestore...');
        
        // Nasłuchuj na żądania skanowania portów z portalu chmurowego
        if (typeof window !== 'undefined' && window.electronAPI && window.electronAPI.onScanPortsRequested) {
            window.electronAPI.onScanPortsRequested(async () => {
                console.log('[FiscalSettings] 🔄 Otrzymano żądanie skanowania portów COM z portalu chmurowego');
                try {
                    // Wykonaj skanowanie portów
                    const ports = await window.electronAPI.scanSerialPorts?.() || [];
                    
                    // Zapisz porty do Firestore
                    if (window.electronAPI.syncToFirebase) {
                        const config = await window.electronAPI.getPosConfig();
                        if (config.clientId && config.storeId && config.terminalId) {
                            // Używamy 'info/data' zamiast 'info' aby mieć parzystą liczbę segmentów (8 zamiast 7)
                            const terminalInfoPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/info/data`;
                            const portsForFirestore = ports.map(port => ({
                                path: port.path || port.comName || port.Path || '',
                                comName: port.path || port.comName || port.Path || '',
                                manufacturer: port.manufacturer || port.Manufacturer || 'Nieznany producent',
                                pnpId: port.pnpId || port.InstanceId || '',
                                status: port.status || port.Status || 'Unknown'
                            })).filter(port => port.path);
                            
                            await window.electronAPI.syncToFirebase(terminalInfoPath, {
                                availablePorts: portsForFirestore,
                                lastUpdated: new Date().toISOString()
                            });
                            console.log('[FiscalSettings] ✅ Zapisano pełną listę portów COM do Firestore po żądaniu z portalu:', portsForFirestore.length, 'portów');
                        }
                    }
                } catch (error) {
                    console.error('[FiscalSettings] ❌ Błąd skanowania portów po żądaniu z portalu:', error);
                }
            });
        }
        
        // Nasłuchuj na żądania sprawdzenia statusu z portalu chmurowego
        if (typeof window !== 'undefined' && window.electronAPI && window.electronAPI.onCheckFiscalStatusRequested) {
            window.electronAPI.onCheckFiscalStatusRequested(async () => {
                console.log('[FiscalSettings] 🔄 Otrzymano żądanie sprawdzenia statusu połączenia z portalu chmurowego');
                try {
                    // Sprawdź status połączenia
                    const result = await window.electronAPI.checkFiscalConnection();
                    
                    // Pobierz status portu (zawiera portName)
                    const fiscalStatus = await window.electronAPI.getFiscalPrinterStatus();
                    
                    // Zapisz status do Firestore
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const connectionStatus = {
                                isConnected: result.success || false,
                                portName: result.success ? (fiscalStatus?.portName || null) : null,
                                error: result.error || null,
                                lastConnectionAttempt: new Date().toISOString(),
                                message: result.success ? (result.message || 'Połączenie aktywne') : (result.error || 'Błąd połączenia')
                            };
                            
                            await window.electronAPI.syncToFirebase(firestorePath, {
                                connectionStatus: connectionStatus
                            });
                            
                            console.log('[FiscalSettings] ✅ Sprawdzono status i zapisano do Firestore:', connectionStatus);
                        } catch (statusError) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu statusu do Firestore:', statusError);
                        }
                    }
                } catch (error) {
                    console.error('[FiscalSettings] ❌ Błąd sprawdzania statusu na żądanie portalu:', error);
                    
                    // Zapisz błąd do Firestore
                    const firestorePath = await getFiscalSettingsFirestorePath();
                    if (firestorePath && window.electronAPI.syncToFirebase) {
                        try {
                            const connectionStatus = {
                                isConnected: false,
                                portName: null,
                                error: error.message || 'Nieznany błąd',
                                lastConnectionAttempt: new Date().toISOString(),
                                message: `Błąd sprawdzania statusu: ${error.message || 'Nieznany błąd'}`
                            };
                            
                            await window.electronAPI.syncToFirebase(firestorePath, {
                                connectionStatus: connectionStatus
                            });
                        } catch (statusError) {
                            console.error('[FiscalSettings] ❌ Błąd zapisu błędu statusu do Firestore:', statusError);
                        }
                    }
                }
            });
        }
        
        if (typeof window !== 'undefined' && window.electronAPI && window.electronAPI.firestoreListenDoc) {
            console.log('[FiscalSettings] ✅ electronAPI dostępne, uruchamiam listener...');
            // Uruchom natychmiast, ale z małym opóźnieniem aby upewnić się że wszystko jest gotowe
            setTimeout(() => {
                initFirestoreListener();
            }, 500);
        } else {
            console.log('[FiscalSettings] ⏳ electronAPI nie jest jeszcze dostępne, czekam...');
            // Jeśli electronAPI nie jest jeszcze dostępne, poczekaj
            if (typeof window !== 'undefined') {
                let attempts = 0;
                const maxAttempts = 20; // 20 * 500ms = 10 sekund
                
                const checkInterval = setInterval(() => {
                    attempts++;
                    if (window.electronAPI && window.electronAPI.firestoreListenDoc) {
                        console.log('[FiscalSettings] ✅ electronAPI dostępne po', attempts, 'próbach');
                        clearInterval(checkInterval);
                        setTimeout(() => {
                            initFirestoreListener();
                        }, 500);
                    } else if (attempts >= maxAttempts) {
                        console.warn('[FiscalSettings] ⚠️ Przekroczono limit prób inicjalizacji listenera');
                        clearInterval(checkInterval);
                    }
                }, 500);
            }
        }
    }

    // Okresowe odświeżanie statusu połączenia (co 10 sekund)
    let statusRefreshInterval = null;
    
    function startStatusRefresh() {
        // Zatrzymaj poprzedni interval jeśli istnieje
        if (statusRefreshInterval) {
            clearInterval(statusRefreshInterval);
        }
        
        // Odświeżaj status co 10 sekund
        statusRefreshInterval = setInterval(async () => {
            try {
                const modal = window.DOMElements?.mainModal || document.getElementById('main-modal');
                if (modal) {
                    await updateConnectionStatus(modal);
                }
            } catch (error) {
                console.error('[FiscalSettings] Błąd okresowego odświeżania statusu:', error);
            }
        }, 10000); // 10 sekund
        
        console.log('[FiscalSettings] ✅ Uruchomiono okresowe odświeżanie statusu połączenia (co 10 sekund)');
    }
    
    function stopStatusRefresh() {
        if (statusRefreshInterval) {
            clearInterval(statusRefreshInterval);
            statusRefreshInterval = null;
            console.log('[FiscalSettings] Zatrzymano okresowe odświeżanie statusu');
        }
    }
    
    // Uruchom inicjalizację
    if (typeof window !== 'undefined') {
        if (document.readyState === 'loading') {
            window.addEventListener('DOMContentLoaded', () => {
                initializeModule();
                startStatusRefresh();
            });
        } else {
            initializeModule();
            startStatusRefresh();
        }
    }
    
    // Dodatkowo, uruchom listener gdy modal ustawień fiskalnych jest otwierany
    // (na wypadek gdyby inicjalizacja przy starcie nie zadziałała)
    if (typeof window !== 'undefined') {
        // Nasłuchuj na otwarcie modala ustawień fiskalnych
        const originalInit = window.FiscalSettingsModule?.init;
        if (originalInit) {
            window.FiscalSettingsModule.init = async function(modal) {
                // Upewnij się, że listener jest aktywny
                if (!firestoreListenerActive) {
                    console.log('[FiscalSettings] 🔄 Listener nieaktywny, próbuję uruchomić przy otwarciu modala...');
                    await initFirestoreListener();
                }
                // Wywołaj oryginalną funkcję init
                return originalInit.call(this, modal);
            };
        }
    }

    return {
        init,
        save,
        populatePrinterList,
        updateConnectionStatus,
        initFirestoreListener,
        stopFirestoreListener,
        startStatusRefresh,
        stopStatusRefresh
    };
})();

window.FiscalSettingsModule = FiscalSettingsModule;
