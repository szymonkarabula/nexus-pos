/**
 * ================================================
 * MODUŁ: Urządzenia Dodatkowe
 * ================================================
 * Zarządzanie wagami, terminalami płatniczymi i innymi urządzeniami dodatkowymi
 */

const DevicesSettingsModule = (() => {
    'use strict';

    let devicesSaveTimeout = null;

    // Funkcja debounce do zapisywania ustawień urządzeń w czasie rzeczywistym
    function debounceDevicesSave() {
        if (devicesSaveTimeout) clearTimeout(devicesSaveTimeout);
        devicesSaveTimeout = setTimeout(async () => {
            const modal = window.DOMElements?.mainModal || document.getElementById('main-modal');
            if (!modal) return;
            
            try {
                await silentSave(modal); // Użyj cichego zapisu bez zamykania modala
                console.log('[DevicesSettings] ✅ Zapisano zmiany w czasie rzeczywistym');
            } catch (error) {
                console.error('[DevicesSettings] Błąd zapisu w czasie rzeczywistym:', error);
            }
        }, 500); // Debounce 500ms
    }

    /**
     * Inicjalizacja modału ustawień urządzeń dodatkowych
     */
    async function init(modal) {
        console.log('[DevicesSettings] Inicjalizacja modułu...');
        
        // Jeśli modal nie został przekazany, pobierz go z DOM
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[DevicesSettings] Nie można znaleźć modala');
                return;
            }
        }

        // Czekaj na renderowanie DOM
        await new Promise(resolve => setTimeout(resolve, 50));

        // Kompatybilność wsteczna: sprawdź starą strukturę (AppState.settings.scale)
        const oldScaleSettings = AppState.settings.scale;
        if (oldScaleSettings && !AppState.settings.devices) {
            // Migruj stare ustawienia do nowej struktury
            AppState.settings.devices = {
                scale: {
                    enabled: oldScaleSettings.enabled || false,
                    port: oldScaleSettings.portName || oldScaleSettings.port,
                    portName: oldScaleSettings.portName || oldScaleSettings.port
                }
            };
            // Zapisz zmigrowane ustawienia
            await window.electronAPI.saveSettings(AppState.settings);
        }

        const devicesSettings = AppState.settings.devices || {};

        // 1. Waga - Włączanie/wyłączanie
        const scaleEnabledToggle = modal.querySelector('#scale-enabled-toggle');
        if (scaleEnabledToggle) {
            scaleEnabledToggle.checked = devicesSettings.scale?.enabled || oldScaleSettings?.enabled || false;
            scaleEnabledToggle.onchange = () => debounceDevicesSave();
        }

        // 1b. Waga - Automatyczne łączenie
        const scaleAutoConnectToggle = modal.querySelector('#scale-autoconnect-enabled-toggle');
        if (scaleAutoConnectToggle) {
            scaleAutoConnectToggle.checked = devicesSettings.scale?.autoConnectEnabled !== false; // Domyślnie true
            scaleAutoConnectToggle.onchange = () => debounceDevicesSave();
        }

        // 2. Waga - Wybór portu COM
        await populateScalePorts(modal);
        
        // 3. Ustaw wybrany port wagi jeśli jest w ustawieniach
        const scalePortSelect = modal.querySelector('#scale-port-select');
        if (scalePortSelect) {
            const port = devicesSettings.scale?.port || devicesSettings.scale?.portName || oldScaleSettings?.portName || oldScaleSettings?.port;
            if (port) {
                scalePortSelect.value = port;
            }
            scalePortSelect.onchange = () => debounceDevicesSave();
        }

        // 4. Sprawdź status połączenia z wagą
        await updateScaleConnectionStatus(modal);

        // 5. Przypisz event listenery
        attachScaleButtons(modal);

        // 6. Inicjalizacja szuflady kasowej
        await initCashDrawer(modal);

        // 7. Inicjalizacja terminali płatniczych
        await initPaymentTerminal(modal);
    }

    /**
     * Wypełnienie listy portów COM dla wagi
     */
    async function populateScalePorts(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[DevicesSettings] Nie można znaleźć modala');
                return;
            }
        }
        
        const scalePortSelect = modal.querySelector('#scale-port-select');
        if (!scalePortSelect) {
            console.error('[DevicesSettings] Nie znaleziono selecta #scale-port-select');
            return;
        }

        scalePortSelect.innerHTML = '<option value="">-- Skanowanie portów COM... --</option>';
        scalePortSelect.disabled = true;

        try {
            const ports = await (window.electronAPI.scanSerialPorts?.() || []);
            
            // Zapisz listę portów COM do Firestore (aby portal mógł je odczytać)
            try {
                const config = await window.electronAPI.getPosConfig();
                if (config.clientId && config.storeId && config.terminalId && window.electronAPI.syncToFirebase) {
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
                        portsLastUpdated: new Date().toISOString()
                    });
                    console.log('[DevicesSettings] ✅ Zapisano listę portów COM do Firestore:', portsForFirestore.length, 'portów');
                }
            } catch (syncError) {
                console.warn('[DevicesSettings] ⚠️ Nie udało się zapisać portów do Firestore:', syncError);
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
            
            scalePortSelect.innerHTML = '<option value="">-- Wybierz port COM --</option>';
            scalePortSelect.disabled = false;
            
            if (ports && ports.length > 0) {
                ports.forEach(port => {
                    const portName = port.comName || port.path;
                    const manufacturer = port.manufacturer || 'Nieznany producent';
                    const status = port.status || '';
                    
                    if (!portName) return;
                    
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
                    scalePortSelect.appendChild(option);
                });

                // Ustaw wybrany port jeśli jest w ustawieniach
                const devicesSettings = AppState.settings.devices || {};
                if (devicesSettings.scale?.port) {
                    const savedPort = Array.from(scalePortSelect.options).find(
                        opt => opt.value === devicesSettings.scale.port
                    );
                    if (savedPort) {
                        scalePortSelect.value = devicesSettings.scale.port;
                    }
                }
            } else {
                scalePortSelect.innerHTML = '<option value="">-- Brak dostępnych portów COM --</option>';
            }
        } catch (error) {
            console.error('[DevicesSettings] Błąd pobierania portów:', error);
            scalePortSelect.innerHTML = '<option value="">-- Błąd skanowania portów --</option>';
            scalePortSelect.disabled = false;
        }
    }

    /**
     * Przypisanie event listenerów do przycisków wagi
     */
    function attachScaleButtons(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) return;
        }

        // Usuń stare listenery jeśli istnieją
        if (modal._devicesClickHandler) {
            modal.removeEventListener('click', modal._devicesClickHandler);
        }

        // Event delegation dla przycisków wagi
        modal._devicesClickHandler = async (e) => {
            const target = e.target.closest('button');
            if (!target) return;

            const refreshScaleBtn = modal.querySelector('#refresh-scale-ports-btn');
            const connectScaleBtn = modal.querySelector('#connect-scale-btn');
            const disconnectScaleBtn = modal.querySelector('#disconnect-scale-btn');
            const checkScaleStatusBtn = modal.querySelector('#check-scale-status-btn');
            const scalePortSelect = modal.querySelector('#scale-port-select');

            // Odśwież listę portów
            if (target === refreshScaleBtn || refreshScaleBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                console.log('[DevicesSettings] Odświeżanie listy portów wagi...');
                await populateScalePorts(modal);
                return;
            }

            // Połącz z wagą (z resetem portu, tak jak drukarka fiskalna)
            if (target === connectScaleBtn || connectScaleBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                
                if (!scalePortSelect || !scalePortSelect.value) {
                    if (window.NotificationModule) {
                        NotificationModule.warning('Wybierz port COM z listy');
                    }
                    return;
                }

                const selectedOption = scalePortSelect.options[scalePortSelect.selectedIndex];
                const portName = selectedOption.value;
                const pnpId = selectedOption.dataset.pnpId || '';

                if (!portName) {
                    if (window.NotificationModule) {
                        NotificationModule.warning('Wybierz prawidłowy port COM z listy');
                    }
                    return;
                }

                if (window.NotificationModule) {
                    NotificationModule.showLoading(`Resetowanie i łączenie z wagą na porcie ${portName}...`);
                }

                try {
                    // Zapisujemy ustawienia
                    if (!AppState.settings.devices) AppState.settings.devices = {};
                    if (!AppState.settings.devices.scale) AppState.settings.devices.scale = {};
                    AppState.settings.devices.scale.port = portName;
                    AppState.settings.devices.scale.portName = portName; // Zachowaj kompatybilność
                    if (pnpId) {
                        AppState.settings.devices.scale.pnpId = pnpId;
                    }
                    await window.electronAPI.saveSettings(AppState.settings);
                    
                    // Reset i połącz z wagą (tak jak drukarka fiskalna)
                    if (window.electronAPI.scaleResetAndConnect) {
                        const result = await window.electronAPI.scaleResetAndConnect({ portName, pnpId });

                        if (window.ModalModule) ModalModule.hide();

                        setTimeout(async () => {
                            if (result && result.success) {
                                if (window.NotificationModule) {
                                    NotificationModule.success(result.message || `Połączono z wagą na porcie ${portName}`, 'Połączenie Udane');
                                }
                            } else {
                                const errorMsg = result?.error || 'Nieznany błąd połączenia z wagą';
                                console.error('[DevicesSettings] Błąd połączenia z wagą:', errorMsg);
                                
                                if (window.NotificationModule) {
                                    NotificationModule.error(errorMsg || 'Błąd połączenia', 'Błąd Połączenia');
                                }
                            }
                            await updateScaleConnectionStatus(modal);
                        }, 200);
                    } else {
                        // Fallback do starej metody jeśli nowa nie jest dostępna
                        console.warn('[DevicesSettings] scaleResetAndConnect nie jest dostępne, używam scaleConnect');
                        if (window.electronAPI.scaleConnect) {
                            const result = await window.electronAPI.scaleConnect({ portName: portName });
                            
                            if (window.ModalModule) ModalModule.hide();
                            
                            setTimeout(async () => {
                                if (result && result.success) {
                                    if (window.NotificationModule) {
                                        NotificationModule.success(`Połączono z wagą na porcie ${portName}`);
                                    }
                                } else {
                                    const errorMsg = result?.error || 'Nieznany błąd połączenia z wagą';
                                    if (window.NotificationModule) {
                                        NotificationModule.error('Błąd połączenia: ' + errorMsg);
                                    }
                                }
                                await updateScaleConnectionStatus(modal);
                            }, 200);
                        } else {
                            throw new Error('Funkcja scaleConnect nie jest dostępna');
                        }
                    }
                } catch (error) {
                    if (window.ModalModule) ModalModule.hide();
                    console.error('[DevicesSettings] Błąd połączenia z wagą:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd połączenia: ' + (error.message || error));
                    }
                    await updateScaleConnectionStatus(modal);
                }
                return;
            }

            // Rozłącz wagę
            if (target === disconnectScaleBtn || disconnectScaleBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                console.log('[DevicesSettings] Rozłączanie wagi...');
                try {
                    // Rozłącz wagę
                    if (window.electronAPI.scaleDisconnect) {
                        await window.electronAPI.scaleDisconnect();
                    }
                    await updateScaleConnectionStatus(modal);
                    if (window.NotificationModule) {
                        NotificationModule.success('Rozłączono wagę');
                    }
                } catch (error) {
                    console.error('[DevicesSettings] Błąd rozłączania:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd rozłączania: ' + error.message);
                    }
                }
                return;
            }

            // Auto-wyszukiwanie wagi
            const autoScanScaleBtn = modal.querySelector('#auto-scan-scale-btn');
            if (target === autoScanScaleBtn || autoScanScaleBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                
                if (window.NotificationModule) {
                    NotificationModule.showLoading('🔍 Auto-wyszukiwanie wagi na portach COM...\nTo może potrwać kilkanaście sekund.\nUpewnij się, że na wadze leży przedmiot!');
                }
                
                try {
                    if (!window.electronAPI.scaleAutoScan) {
                        throw new Error('Funkcja scaleAutoScan nie jest dostępna. Zaktualizuj aplikację.');
                    }
                    
                    const result = await window.electronAPI.scaleAutoScan();
                    
                    if (window.ModalModule) ModalModule.hide();
                    
                    setTimeout(async () => {
                        if (result && result.success) {
                            // Aktualizuj UI
                            if (!AppState.settings.devices) AppState.settings.devices = {};
                            if (!AppState.settings.devices.scale) AppState.settings.devices.scale = {};
                            AppState.settings.devices.scale.enabled = true;
                            AppState.settings.devices.scale.port = result.foundPort;
                            AppState.settings.devices.scale.portName = result.foundPort;
                            if (result.foundPnpId) {
                                AppState.settings.devices.scale.pnpId = result.foundPnpId;
                            }
                            
                            // Ustaw toggle i port w UI
                            const scaleEnabledToggle = modal.querySelector('#scale-enabled-toggle');
                            if (scaleEnabledToggle) scaleEnabledToggle.checked = true;
                            
                            // Odśwież listę portów i wybierz znaleziony
                            await populateScalePorts(modal);
                            const portSelect = modal.querySelector('#scale-port-select');
                            if (portSelect) portSelect.value = result.foundPort;
                            
                            // Zapisz ustawienia
                            await window.electronAPI.saveSettings(AppState.settings);
                            
                            // Toast z informacją o znalezionej wadze
                            const foundInfo = result.scannedPorts?.find(p => p.status === 'ok');
                            const weightStr = foundInfo?.weight !== undefined ? `${foundInfo.weight} kg` : '—';
                            
                            if (window.NotificationModule) {
                                NotificationModule.success(
                                    `Znaleziono i połączono z wagą na porcie: ${result.foundPort}\nOdczytano wagę: ${weightStr}`,
                                    'Waga Połączona!'
                                );
                            }
                            
                            await updateScaleConnectionStatus(modal);
                        } else {
                            let errorReport = result?.error || 'Nie znaleziono wagi';
                            if (result?.scannedPorts && result.scannedPorts.length > 0) {
                                errorReport += '\n\nPrzeskanowane porty:\n';
                                result.scannedPorts.forEach(p => {
                                    errorReport += `❌ ${p.path} (${p.manufacturer}) — ${p.error || p.status}\n`;
                                });
                            }
                            if (window.NotificationModule) {
                                NotificationModule.error(errorReport, 'Nie Znaleziono Wagi');
                            }
                        }
                    }, 200);
                } catch (error) {
                    if (window.ModalModule) ModalModule.hide();
                    console.error('[DevicesSettings] Błąd auto-wyszukiwania wagi:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd auto-wyszukiwania: ' + (error.message || error), 'Błąd');
                    }
                }
                return;
            }

            // Sprawdź status wagi (przez odczyt wagi)
            if (target === checkScaleStatusBtn || checkScaleStatusBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                
                if (window.NotificationModule) {
                    NotificationModule.showLoading('Sprawdzanie statusu wagi...');
                }

                try {
                    if (window.electronAPI.checkScaleConnection) {
                        const result = await window.electronAPI.checkScaleConnection();
                        
                        if (window.ModalModule) ModalModule.hide();
                        
                        setTimeout(() => {
                            if (result && result.success) {
                                if (window.NotificationModule) {
                                    NotificationModule.success(result.message || 'Waga jest połączona i odpowiada', 'Status Połączenia');
                                }
                            } else {
                                if (window.NotificationModule) {
                                    NotificationModule.error(result?.error || 'Błąd sprawdzania statusu', 'Błąd Połączenia');
                                }
                            }
                            updateScaleConnectionStatus(modal);
                        }, 200);
                    } else {
                        // Fallback do starej metody
                        await updateScaleConnectionStatus(modal);
                        if (window.ModalModule) ModalModule.hide();
                        setTimeout(() => {
                            if (window.NotificationModule) {
                                NotificationModule.success('Status wagi sprawdzony');
                            }
                        }, 200);
                    }
                } catch (error) {
                    if (window.ModalModule) ModalModule.hide();
                    console.error('[DevicesSettings] Błąd sprawdzania statusu:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd sprawdzania statusu: ' + error.message);
                    }
                }
                return;
            }
        };

        modal.addEventListener('click', modal._devicesClickHandler);
    }

    /**
     * Aktualizacja statusu połączenia z wagą
     */
    async function updateScaleConnectionStatus(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) return;
        }
        
        let statusEl = modal.querySelector('#scale-connection-status');
        if (!statusEl) {
            // Sprawdź też globalny element statusu (jeśli istnieje)
            const globalStatusEl = document.getElementById('scale-connection-status');
            if (globalStatusEl) {
                statusEl = globalStatusEl;
            } else {
                return;
            }
        }

        const devicesSettings = AppState.settings.devices || {};
        const scaleEnabled = devicesSettings.scale?.enabled || false;
        const scalePort = devicesSettings.scale?.port;

        if (!scaleEnabled) {
            statusEl.textContent = 'Waga jest wyłączona';
            statusEl.className = 'devices-status disabled';
            statusEl.style.color = '';
            statusEl.title = '';
            return;
        }

        if (!scalePort) {
            statusEl.textContent = 'Nie wybrano portu COM';
            statusEl.className = 'devices-status disconnected';
            statusEl.style.color = 'var(--nexus-red-darker)';
            statusEl.title = '';
            return;
        }

        // Status będzie aktualizowany przez eventy IPC (scale-status-update)
        // Tutaj tylko ustawiamy domyślny tekst jeśli nie ma jeszcze aktualizacji
        if (!statusEl.textContent || statusEl.textContent === 'Port: ' + scalePort) {
            statusEl.textContent = `Port: ${scalePort} (sprawdzanie...)`;
            statusEl.className = 'devices-status';
            statusEl.style.color = '';
            statusEl.title = '';
        }
    }

    /**
     * Cichy zapis ustawień urządzeń dodatkowych (bez zamykania modala i bez notyfikacji)
     * Używane przez debounceDevicesSave() do zapisu w czasie rzeczywistym
     */
    async function silentSave(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[DevicesSettings] Nie można znaleźć modala do zapisu');
                return;
            }
        }

        if (!AppState.settings.devices) {
            AppState.settings.devices = {};
        }

        const devicesSettings = AppState.settings.devices;

        // 1. Waga - Włączanie/wyłączanie
        const scaleEnabledToggle = modal.querySelector('#scale-enabled-toggle');
        if (scaleEnabledToggle) {
            if (!devicesSettings.scale) devicesSettings.scale = {};
            devicesSettings.scale.enabled = scaleEnabledToggle.checked;
        }

        // 1b. Waga - Automatyczne łączenie
        const scaleAutoConnectToggle = modal.querySelector('#scale-autoconnect-enabled-toggle');
        if (scaleAutoConnectToggle) {
            if (!devicesSettings.scale) devicesSettings.scale = {};
            devicesSettings.scale.autoConnectEnabled = scaleAutoConnectToggle.checked;
        }

        // 2. Waga - Port COM
        const scalePortSelect = modal.querySelector('#scale-port-select');
        if (scalePortSelect && scalePortSelect.value) {
            if (!devicesSettings.scale) devicesSettings.scale = {};
            devicesSettings.scale.port = scalePortSelect.value;
            devicesSettings.scale.portName = scalePortSelect.value; // Zachowaj kompatybilność
            
            // Zapisz PnP ID jeśli dostępne
            const selectedOption = scalePortSelect.options[scalePortSelect.selectedIndex];
            if (selectedOption && selectedOption.dataset.pnpId) {
                devicesSettings.scale.pnpId = selectedOption.dataset.pnpId;
            }
        }

        // 3. Terminal płatniczy - Włączanie/wyłączanie
        const paymentTerminalEnabledToggle = modal.querySelector('#payment-terminal-enabled-toggle');
        if (paymentTerminalEnabledToggle) {
            if (!devicesSettings.paymentTerminal) devicesSettings.paymentTerminal = {};
            devicesSettings.paymentTerminal.enabled = paymentTerminalEnabledToggle.checked;
        }

        // 4. Terminal płatniczy - Konfiguracja
        if (!devicesSettings.paymentTerminal) devicesSettings.paymentTerminal = {};
        
        if (devicesSettings.paymentTerminal.enabled) {
            const paymentTerminalType = modal.querySelector('#payment-terminal-type');
            if (paymentTerminalType) {
                devicesSettings.paymentTerminal.type = paymentTerminalType.value;
            }

            // Konfiguracja portu szeregowego
            if (devicesSettings.paymentTerminal.type === 'serial') {
                const port = modal.querySelector('#payment-terminal-port');
                const baudrate = modal.querySelector('#payment-terminal-baudrate');
                if (port) devicesSettings.paymentTerminal.port = port.value;
                if (baudrate) devicesSettings.paymentTerminal.baudrate = parseInt(baudrate.value) || 9600;
            }

            // Konfiguracja TCP/IP
            if (devicesSettings.paymentTerminal.type === 'tcp') {
                const host = modal.querySelector('#payment-terminal-host');
                const port = modal.querySelector('#payment-terminal-port-tcp');
                if (host) devicesSettings.paymentTerminal.host = host.value;
                if (port) devicesSettings.paymentTerminal.port = parseInt(port.value) || 8080;
            }

            // Konfiguracja USB
            if (devicesSettings.paymentTerminal.type === 'usb') {
                const usbDevice = modal.querySelector('#payment-terminal-usb-device');
                if (usbDevice) devicesSettings.paymentTerminal.usbDevice = usbDevice.value;
            }

            // Dostawca terminala
            const provider = modal.querySelector('#payment-terminal-provider');
            if (provider) devicesSettings.paymentTerminal.provider = provider.value;
        }

        // Funkcje dodatkowe - BLIK i Cashback (zawsze zapisuj, niezależnie od włączenia terminala)
        const blikEnabledToggle = modal.querySelector('#payment-terminal-blik-enabled-toggle');
        if (blikEnabledToggle) {
            if (!devicesSettings.paymentTerminal) devicesSettings.paymentTerminal = {};
            devicesSettings.paymentTerminal.blikEnabled = blikEnabledToggle.checked;
        }

        // Funkcje dodatkowe - Cashback
        const cashbackEnabledToggle = modal.querySelector('#payment-terminal-cashback-enabled-toggle');
        if (cashbackEnabledToggle) {
            if (!devicesSettings.paymentTerminal) devicesSettings.paymentTerminal = {};
            devicesSettings.paymentTerminal.cashbackEnabled = cashbackEnabledToggle.checked;
        }

        // 5. Szuflada kasowa - Metoda otwierania
        const cashDrawerMethodPrinter = modal.querySelector('#cash-drawer-method-printer');
        const cashDrawerMethodFiscal = modal.querySelector('#cash-drawer-method-fiscal');
        const cashDrawerMethodUsbTrigger = modal.querySelector('#cash-drawer-method-usb-trigger');
        if (cashDrawerMethodPrinter && cashDrawerMethodFiscal && cashDrawerMethodUsbTrigger) {
            if (!devicesSettings.cashDrawer) devicesSettings.cashDrawer = {};
            if (cashDrawerMethodPrinter.checked) {
                devicesSettings.cashDrawer.method = 'printer';
            } else if (cashDrawerMethodFiscal.checked) {
                devicesSettings.cashDrawer.method = 'fiscal';
            } else if (cashDrawerMethodUsbTrigger.checked) {
                devicesSettings.cashDrawer.method = 'usb-trigger';
            } else {
                devicesSettings.cashDrawer.method = 'printer'; // Domyślnie
            }
        }

        // 6. Szuflada kasowa - Port COM (jeśli wybrano USB trigger)
        const cashDrawerPortSelect = modal.querySelector('#cash-drawer-port-select');
        if (cashDrawerPortSelect && cashDrawerPortSelect.value && devicesSettings.cashDrawer?.method === 'usb-trigger') {
            if (!devicesSettings.cashDrawer) devicesSettings.cashDrawer = {};
            devicesSettings.cashDrawer.port = cashDrawerPortSelect.value;
            
            // Zapisz PnP ID jeśli dostępne
            const selectedOption = cashDrawerPortSelect.options[cashDrawerPortSelect.selectedIndex];
            if (selectedOption && selectedOption.dataset.pnpId) {
                devicesSettings.cashDrawer.pnpId = selectedOption.dataset.pnpId;
            }
        }

        // 7. Szuflada kasowa - Automatyczne łączenie
        const cashDrawerAutoConnectToggle = modal.querySelector('#cash-drawer-autoconnect-enabled-toggle');
        if (cashDrawerAutoConnectToggle) {
            if (!devicesSettings.cashDrawer) devicesSettings.cashDrawer = {};
            devicesSettings.cashDrawer.autoConnectEnabled = cashDrawerAutoConnectToggle.checked;
        }

        // Zapisz do backendu (bez notyfikacji i bez zamykania modala)
        try {
            await window.electronAPI.saveSettings(AppState.settings);
        } catch (error) {
            console.error('[DevicesSettings] Błąd cichego zapisu:', error);
        }
    }

    /**
     * Zapis ustawień urządzeń dodatkowych
     */
    async function save(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[DevicesSettings] Nie można znaleźć modala do zapisu');
                return;
            }
        }

        if (!AppState.settings.devices) {
            AppState.settings.devices = {};
        }

        const devicesSettings = AppState.settings.devices;

        // 1. Waga - Włączanie/wyłączanie
        const scaleEnabledToggle = modal.querySelector('#scale-enabled-toggle');
        if (scaleEnabledToggle) {
            if (!devicesSettings.scale) devicesSettings.scale = {};
            devicesSettings.scale.enabled = scaleEnabledToggle.checked;
        }

        // 1b. Waga - Automatyczne łączenie
        const scaleAutoConnectToggle = modal.querySelector('#scale-autoconnect-enabled-toggle');
        if (scaleAutoConnectToggle) {
            if (!devicesSettings.scale) devicesSettings.scale = {};
            devicesSettings.scale.autoConnectEnabled = scaleAutoConnectToggle.checked;
        }

        // 2. Waga - Port COM
        const scalePortSelect = modal.querySelector('#scale-port-select');
        if (scalePortSelect && scalePortSelect.value) {
            if (!devicesSettings.scale) devicesSettings.scale = {};
            devicesSettings.scale.port = scalePortSelect.value;
            devicesSettings.scale.portName = scalePortSelect.value; // Zachowaj kompatybilność
            
            // Zapisz PnP ID jeśli dostępne
            const selectedOption = scalePortSelect.options[scalePortSelect.selectedIndex];
            if (selectedOption && selectedOption.dataset.pnpId) {
                devicesSettings.scale.pnpId = selectedOption.dataset.pnpId;
            }
        }

        // 3. Terminal płatniczy - Włączanie/wyłączanie
        const paymentTerminalEnabledToggle = modal.querySelector('#payment-terminal-enabled-toggle');
        if (paymentTerminalEnabledToggle) {
            if (!devicesSettings.paymentTerminal) devicesSettings.paymentTerminal = {};
            devicesSettings.paymentTerminal.enabled = paymentTerminalEnabledToggle.checked;
        }

        // 4. Terminal płatniczy - Konfiguracja
        if (!devicesSettings.paymentTerminal) devicesSettings.paymentTerminal = {};
        
        if (devicesSettings.paymentTerminal.enabled) {
            const paymentTerminalType = modal.querySelector('#payment-terminal-type');
            if (paymentTerminalType) {
                devicesSettings.paymentTerminal.type = paymentTerminalType.value;
            }

            // Konfiguracja portu szeregowego
            if (devicesSettings.paymentTerminal.type === 'serial') {
                const port = modal.querySelector('#payment-terminal-port');
                const baudrate = modal.querySelector('#payment-terminal-baudrate');
                if (port) devicesSettings.paymentTerminal.port = port.value;
                if (baudrate) devicesSettings.paymentTerminal.baudrate = parseInt(baudrate.value) || 9600;
            }

            // Konfiguracja TCP/IP
            if (devicesSettings.paymentTerminal.type === 'tcp') {
                const host = modal.querySelector('#payment-terminal-host');
                const port = modal.querySelector('#payment-terminal-port-tcp');
                if (host) devicesSettings.paymentTerminal.host = host.value;
                if (port) devicesSettings.paymentTerminal.port = parseInt(port.value) || 8080;
            }

            // Konfiguracja USB
            if (devicesSettings.paymentTerminal.type === 'usb') {
                const usbDevice = modal.querySelector('#payment-terminal-usb-device');
                if (usbDevice) devicesSettings.paymentTerminal.usbDevice = usbDevice.value;
            }

            // Dostawca terminala
            const provider = modal.querySelector('#payment-terminal-provider');
            if (provider) devicesSettings.paymentTerminal.provider = provider.value;
        }

        // Funkcje dodatkowe - BLIK i Cashback (zawsze zapisuj, niezależnie od włączenia terminala)
        const blikEnabledToggle = modal.querySelector('#payment-terminal-blik-enabled-toggle');
        if (blikEnabledToggle) {
            if (!devicesSettings.paymentTerminal) devicesSettings.paymentTerminal = {};
            devicesSettings.paymentTerminal.blikEnabled = blikEnabledToggle.checked;
        }

        // Funkcje dodatkowe - Cashback
        const cashbackEnabledToggle = modal.querySelector('#payment-terminal-cashback-enabled-toggle');
        if (cashbackEnabledToggle) {
            if (!devicesSettings.paymentTerminal) devicesSettings.paymentTerminal = {};
            devicesSettings.paymentTerminal.cashbackEnabled = cashbackEnabledToggle.checked;
        }


        // 5. Szuflada kasowa - Metoda otwierania
        const cashDrawerMethodPrinter = modal.querySelector('#cash-drawer-method-printer');
        const cashDrawerMethodFiscal = modal.querySelector('#cash-drawer-method-fiscal');
        const cashDrawerMethodUsbTrigger = modal.querySelector('#cash-drawer-method-usb-trigger');
        if (cashDrawerMethodPrinter && cashDrawerMethodFiscal && cashDrawerMethodUsbTrigger) {
            if (!devicesSettings.cashDrawer) devicesSettings.cashDrawer = {};
            if (cashDrawerMethodPrinter.checked) {
                devicesSettings.cashDrawer.method = 'printer';
            } else if (cashDrawerMethodFiscal.checked) {
                devicesSettings.cashDrawer.method = 'fiscal';
            } else if (cashDrawerMethodUsbTrigger.checked) {
                devicesSettings.cashDrawer.method = 'usb-trigger';
            } else {
                devicesSettings.cashDrawer.method = 'printer'; // Domyślnie
            }
        }

        // 6. Szuflada kasowa - Port COM (jeśli wybrano USB trigger)
        const cashDrawerPortSelect = modal.querySelector('#cash-drawer-port-select');
        if (cashDrawerPortSelect && cashDrawerPortSelect.value && devicesSettings.cashDrawer?.method === 'usb-trigger') {
            if (!devicesSettings.cashDrawer) devicesSettings.cashDrawer = {};
            devicesSettings.cashDrawer.port = cashDrawerPortSelect.value;
            
            // Zapisz PnP ID jeśli dostępne
            const selectedOption = cashDrawerPortSelect.options[cashDrawerPortSelect.selectedIndex];
            if (selectedOption && selectedOption.dataset.pnpId) {
                devicesSettings.cashDrawer.pnpId = selectedOption.dataset.pnpId;
            }
        }

        // 7. Szuflada kasowa - Automatyczne łączenie
        const cashDrawerAutoConnectToggle = modal.querySelector('#cash-drawer-autoconnect-enabled-toggle');
        if (cashDrawerAutoConnectToggle) {
            if (!devicesSettings.cashDrawer) devicesSettings.cashDrawer = {};
            devicesSettings.cashDrawer.autoConnectEnabled = cashDrawerAutoConnectToggle.checked;
        }

        // Zapisz do backendu
        try {
            await window.electronAPI.saveSettings(AppState.settings);
            
            if (window.NotificationModule) {
                NotificationModule.success('Ustawienia urządzeń dodatkowych zostały zapisane');
            }
            
            // Odśwież status
            await updateScaleConnectionStatus(modal);
            await updateCashDrawerConnectionStatus(modal);
            await updatePaymentTerminalConnectionStatus(modal);
            
            if (window.ModalModule) ModalModule.hide();
        } catch (error) {
            console.error('[DevicesSettings] Błąd zapisu:', error);
            if (window.NotificationModule) {
                NotificationModule.error('Błąd zapisu ustawień: ' + error.message);
            }
        }
    }

    /**
     * Inicjalizacja szuflady kasowej
     */
    async function initCashDrawer(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) return;
        }

        const devicesSettings = AppState.settings.devices || {};
        const cashDrawerSettings = devicesSettings.cashDrawer || {};

        // 1. Wybór metody otwierania
        const methodPrinter = modal.querySelector('#cash-drawer-method-printer');
        const methodFiscal = modal.querySelector('#cash-drawer-method-fiscal');
        const methodUsbTrigger = modal.querySelector('#cash-drawer-method-usb-trigger');
        const triggerConfig = modal.querySelector('#cash-drawer-usb-trigger-config');
        
        if (methodPrinter && methodFiscal && methodUsbTrigger && triggerConfig) {
            const method = cashDrawerSettings.method || 'printer';
            
            if (method === 'fiscal') {
                methodFiscal.checked = true;
                triggerConfig.style.display = 'none';
            } else if (method === 'usb-trigger') {
                methodUsbTrigger.checked = true;
                triggerConfig.style.display = 'block';
            } else {
                methodPrinter.checked = true;
                triggerConfig.style.display = 'none';
            }

            // Funkcja do aktualizacji wyglądu radio buttonów
            const updateRadioLabels = () => {
                const allLabels = modal.querySelectorAll('.devices-radio-label');
                allLabels.forEach(label => {
                    const radio = label.querySelector('input[type="radio"]');
                    if (radio && radio.checked) {
                        label.classList.add('checked');
                    } else {
                        label.classList.remove('checked');
                    }
                });
            };

            // Listenery dla zmiany metody
            methodPrinter.addEventListener('change', () => {
                if (methodPrinter.checked) {
                    triggerConfig.style.display = 'none';
                    updateRadioLabels();
                    debounceDevicesSave();
                }
            });

            methodFiscal.addEventListener('change', () => {
                if (methodFiscal.checked) {
                    triggerConfig.style.display = 'none';
                    updateRadioLabels();
                    debounceDevicesSave();
                }
            });

            methodUsbTrigger.addEventListener('change', () => {
                if (methodUsbTrigger.checked) {
                    triggerConfig.style.display = 'block';
                    populateCashDrawerPorts(modal);
                    updateRadioLabels();
                    debounceDevicesSave();
                }
            });

            // Ustaw początkowy stan wyglądu
            updateRadioLabels();
        }

        // 2. Automatyczne łączenie
        const autoConnectToggle = modal.querySelector('#cash-drawer-autoconnect-enabled-toggle');
        if (autoConnectToggle) {
            autoConnectToggle.checked = cashDrawerSettings.autoConnectEnabled !== false; // Domyślnie true
            autoConnectToggle.onchange = () => debounceDevicesSave();
        }

        // 3. Wypełnienie listy portów COM
        if (cashDrawerSettings.method === 'usb-trigger') {
            await populateCashDrawerPorts(modal);
            
            // Ustaw wybrany port jeśli jest w ustawieniach
            const portSelect = modal.querySelector('#cash-drawer-port-select');
            if (portSelect && cashDrawerSettings.port) {
                portSelect.value = cashDrawerSettings.port;
            }
            if (portSelect) {
                portSelect.onchange = () => debounceDevicesSave();
            }
        }

        // 4. Sprawdź status połączenia
        await updateCashDrawerConnectionStatus(modal);

        // 5. Przypisz event listenery
        attachCashDrawerButtons(modal);
    }

    /**
     * Wypełnienie listy portów COM dla szuflady kasowej
     */
    async function populateCashDrawerPorts(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[DevicesSettings] Nie można znaleźć modala');
                return;
            }
        }
        
        const portSelect = modal.querySelector('#cash-drawer-port-select');
        if (!portSelect) {
            console.error('[DevicesSettings] Nie znaleziono selecta #cash-drawer-port-select');
            return;
        }

        portSelect.innerHTML = '<option value="">-- Skanowanie portów COM... --</option>';
        portSelect.disabled = true;

        try {
            const ports = await (window.electronAPI.scanSerialPorts?.() || []);
            
            // Sprawdź które porty są zajęte
            const scaleStatus = await (window.electronAPI.isScaleConnected?.() || { status: false, portName: null });
            const fiscalStatus = await (window.electronAPI.isFiscalPrinterConnected?.() || { status: false, portName: null });
            const cashDrawerStatus = await (window.electronAPI.getCashDrawerTriggerStatus?.() || { isConnected: false, portName: null });
            
            const occupiedPorts = new Set();
            if (scaleStatus.status && scaleStatus.portName) {
                occupiedPorts.add(scaleStatus.portName);
            }
            if (fiscalStatus.status && fiscalStatus.portName) {
                occupiedPorts.add(fiscalStatus.portName);
            }
            if (cashDrawerStatus.isConnected && cashDrawerStatus.portName) {
                occupiedPorts.add(cashDrawerStatus.portName);
            }
            
            portSelect.innerHTML = '<option value="">-- Wybierz port COM --</option>';
            portSelect.disabled = false;
            
            if (ports && ports.length > 0) {
                ports.forEach(port => {
                    const portName = port.comName || port.path;
                    const manufacturer = port.manufacturer || 'Nieznany producent';
                    const status = port.status || '';
                    
                    if (!portName) return;
                    
                    const option = document.createElement('option');
                    option.value = portName;
                    
                    // Oznacz port jako zajęty jeśli jest używany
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
                        } else if (cashDrawerStatus.portName === portName) {
                            portLabel += ' [SZUFLADA KASOWA - ZAJĘTY]';
                            option.disabled = true;
                            option.style.color = '#ff6b6b';
                        }
                    }
                    
                    option.textContent = portLabel;
                    if (port.pnpId) {
                        option.dataset.pnpId = port.pnpId;
                    }
                    portSelect.appendChild(option);
                });

                // Ustaw wybrany port jeśli jest w ustawieniach
                const devicesSettings = AppState.settings.devices || {};
                if (devicesSettings.cashDrawer?.port) {
                    const savedPort = Array.from(portSelect.options).find(
                        opt => opt.value === devicesSettings.cashDrawer.port
                    );
                    if (savedPort) {
                        portSelect.value = devicesSettings.cashDrawer.port;
                    }
                }
            } else {
                portSelect.innerHTML = '<option value="">-- Brak dostępnych portów COM --</option>';
            }
        } catch (error) {
            console.error('[DevicesSettings] Błąd pobierania portów szuflady:', error);
            portSelect.innerHTML = '<option value="">-- Błąd skanowania portów --</option>';
            portSelect.disabled = false;
        }
    }

    /**
     * Przypisanie event listenerów do przycisków szuflady kasowej
     */
    function attachCashDrawerButtons(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) return;
        }

        // Usuń stare listenery jeśli istnieją
        if (modal._cashDrawerClickHandler) {
            modal.removeEventListener('click', modal._cashDrawerClickHandler);
        }

        // Event delegation dla przycisków szuflady
        modal._cashDrawerClickHandler = async (e) => {
            const target = e.target.closest('button');
            if (!target) return;

            const refreshBtn = modal.querySelector('#refresh-cash-drawer-ports-btn');
            const connectBtn = modal.querySelector('#connect-cash-drawer-btn');
            const disconnectBtn = modal.querySelector('#disconnect-cash-drawer-btn');
            const checkBtn = modal.querySelector('#check-cash-drawer-btn');
            const portSelect = modal.querySelector('#cash-drawer-port-select');

            // Odśwież listę portów
            if (target === refreshBtn || refreshBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                console.log('[DevicesSettings] Odświeżanie listy portów szuflady...');
                await populateCashDrawerPorts(modal);
                return;
            }

            // Połącz z USB trigger (z resetem portu, tak jak drukarka fiskalna)
            if (target === connectBtn || connectBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                
                if (!portSelect || !portSelect.value) {
                    if (window.NotificationModule) {
                        NotificationModule.warning('Wybierz port COM z listy');
                    }
                    return;
                }

                const selectedOption = portSelect.options[portSelect.selectedIndex];
                const portName = selectedOption.value;
                const pnpId = selectedOption.dataset.pnpId || '';

                if (!portName) {
                    if (window.NotificationModule) {
                        NotificationModule.warning('Wybierz prawidłowy port COM z listy');
                    }
                    return;
                }

                if (window.NotificationModule) {
                    NotificationModule.showLoading(`Resetowanie i łączenie z USB trigger na porcie ${portName}...`);
                }

                try {
                    // Zapisujemy ustawienia
                    if (!AppState.settings.devices) AppState.settings.devices = {};
                    if (!AppState.settings.devices.cashDrawer) AppState.settings.devices.cashDrawer = {};
                    AppState.settings.devices.cashDrawer.port = portName;
                    if (pnpId) {
                        AppState.settings.devices.cashDrawer.pnpId = pnpId;
                    }
                    await window.electronAPI.saveSettings(AppState.settings);
                    
                    // Reset i połącz z USB trigger
                    if (window.electronAPI.cashDrawerTriggerResetAndConnect) {
                        const result = await window.electronAPI.cashDrawerTriggerResetAndConnect({ portName, pnpId });

                        if (window.ModalModule) ModalModule.hide();

                        setTimeout(async () => {
                            if (result && result.success) {
                                if (window.NotificationModule) {
                                    NotificationModule.success(result.message || `Połączono z USB trigger na porcie ${portName}`, 'Połączenie Udane');
                                }
                            } else {
                                const errorMsg = result?.error || 'Nieznany błąd połączenia z USB trigger';
                                console.error('[DevicesSettings] Błąd połączenia z USB trigger:', errorMsg);
                                
                                if (window.NotificationModule) {
                                    NotificationModule.error(errorMsg || 'Błąd połączenia', 'Błąd Połączenia');
                                }
                            }
                            await updateCashDrawerConnectionStatus(modal);
                        }, 200);
                    } else {
                        throw new Error('Funkcja cashDrawerTriggerResetAndConnect nie jest dostępna');
                    }
                } catch (error) {
                    if (window.ModalModule) ModalModule.hide();
                    console.error('[DevicesSettings] Błąd połączenia z USB trigger:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd połączenia: ' + (error.message || error));
                    }
                    await updateCashDrawerConnectionStatus(modal);
                }
                return;
            }

            // Rozłącz USB trigger
            if (target === disconnectBtn || disconnectBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                console.log('[DevicesSettings] Rozłączanie USB trigger...');
                try {
                    if (window.electronAPI.cashDrawerTriggerDisconnect) {
                        await window.electronAPI.cashDrawerTriggerDisconnect();
                    }
                    await updateCashDrawerConnectionStatus(modal);
                    if (window.NotificationModule) {
                        NotificationModule.success('Rozłączono USB trigger');
                    }
                } catch (error) {
                    console.error('[DevicesSettings] Błąd rozłączania:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd rozłączania: ' + error.message);
                    }
                }
                return;
            }

            // Sprawdź status USB trigger (wymuś otwarcie szuflady)
            if (target === checkBtn || checkBtn?.contains(target)) {
                e.preventDefault();
                e.stopPropagation();
                
                if (window.NotificationModule) {
                    NotificationModule.showLoading('Sprawdzanie statusu USB trigger (wymuszanie otwarcia szuflady)...');
                }

                try {
                    if (window.electronAPI.cashDrawerTriggerCheck) {
                        const result = await window.electronAPI.cashDrawerTriggerCheck();
                        
                        if (window.ModalModule) ModalModule.hide();
                        
                        setTimeout(() => {
                            if (result && result.success) {
                                if (window.NotificationModule) {
                                    NotificationModule.success(result.message || 'Komenda otwarcia szuflady wysłana', 'Status Połączenia');
                                }
                            } else {
                                if (window.NotificationModule) {
                                    NotificationModule.error(result?.error || 'Błąd sprawdzania statusu', 'Błąd Połączenia');
                                }
                            }
                            updateCashDrawerConnectionStatus(modal);
                        }, 200);
                    } else {
                        // Fallback do starej metody
                        await updateCashDrawerConnectionStatus(modal);
                        if (window.ModalModule) ModalModule.hide();
                        setTimeout(() => {
                            if (window.NotificationModule) {
                                NotificationModule.success('Status USB trigger sprawdzony');
                            }
                        }, 200);
                    }
                } catch (error) {
                    if (window.ModalModule) ModalModule.hide();
                    console.error('[DevicesSettings] Błąd sprawdzania statusu:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd sprawdzania statusu: ' + error.message);
                    }
                }
                return;
            }
        };

        modal.addEventListener('click', modal._cashDrawerClickHandler);
    }

    /**
     * Aktualizacja statusu połączenia z USB trigger
     */
    async function updateCashDrawerConnectionStatus(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) return;
        }
        
        const statusEl = modal.querySelector('#cash-drawer-connection-status');
        if (!statusEl) return;

        const devicesSettings = AppState.settings.devices || {};
        const cashDrawerSettings = devicesSettings.cashDrawer || {};
        const method = cashDrawerSettings.method || 'printer';

        // Jeśli metoda to drukarka termiczna lub fiskalna, pokaż odpowiedni status
        if (method === 'printer') {
            statusEl.textContent = 'Używana drukarka termiczna';
            statusEl.className = 'devices-status disabled';
            return;
        } else if (method === 'fiscal') {
            // Sprawdź status połączenia z drukarką fiskalną
            try {
                if (window.electronAPI.isFiscalPrinterConnected) {
                    const fiscalStatus = await window.electronAPI.isFiscalPrinterConnected();
                    if (fiscalStatus && fiscalStatus.status) {
                        statusEl.textContent = `✓ Używana drukarka fiskalna NOVITUS (${fiscalStatus.portName || 'połączona'})`;
                        statusEl.className = 'devices-status connected';
                        statusEl.style.color = 'var(--nexus-green)';
                    } else {
                        statusEl.textContent = '✗ Drukarka fiskalna NOVITUS nie jest połączona';
                        statusEl.className = 'devices-status disconnected';
                        statusEl.style.color = 'var(--nexus-red-darker)';
                    }
                } else {
                    statusEl.textContent = 'Używana drukarka fiskalna NOVITUS';
                    statusEl.className = 'devices-status disabled';
                }
            } catch (error) {
                statusEl.textContent = 'Używana drukarka fiskalna NOVITUS';
                statusEl.className = 'devices-status disabled';
            }
            return;
        }

        const port = cashDrawerSettings.port;

        if (!port) {
            statusEl.textContent = 'Nie wybrano portu COM';
            statusEl.className = 'devices-status disconnected';
            return;
        }

        try {
            if (window.electronAPI.getCashDrawerTriggerStatus) {
                const status = await window.electronAPI.getCashDrawerTriggerStatus();
                if (status && status.isConnected) {
                    statusEl.textContent = port ? `✓ Połączono z ${port}` : '✓ Połączono';
                    statusEl.className = 'devices-status connected';
                } else {
                    statusEl.textContent = '✗ Rozłączono';
                    statusEl.className = 'devices-status disconnected';
                }
            } else {
                statusEl.textContent = `Port: ${port} (sprawdzanie...)`;
                statusEl.className = 'devices-status';
            }
        } catch (error) {
            console.error('[DevicesSettings] Błąd pobierania statusu USB trigger:', error);
            statusEl.textContent = '✗ Błąd sprawdzania statusu';
            statusEl.className = 'devices-status disconnected';
        }
    }

    /**
     * Inicjalizacja terminala płatniczego
     */
    async function initPaymentTerminal(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) return;
        }

        const devicesSettings = AppState.settings.devices || {};
        const terminalSettings = devicesSettings.paymentTerminal || {};

        // Włączanie/wyłączanie
        const enabledToggle = modal.querySelector('#payment-terminal-enabled-toggle');
        if (enabledToggle) {
            enabledToggle.checked = terminalSettings.enabled || false;
            enabledToggle.addEventListener('change', () => {
                const configDiv = modal.querySelector('#payment-terminal-config');
                if (configDiv) {
                    configDiv.style.display = enabledToggle.checked ? 'block' : 'none';
                }
                debounceDevicesSave();
            });
            // Ustaw początkową widoczność
            const configDiv = modal.querySelector('#payment-terminal-config');
            if (configDiv) {
                configDiv.style.display = enabledToggle.checked ? 'block' : 'none';
            }
        }

        // Typ połączenia
        const typeSelect = modal.querySelector('#payment-terminal-type');
        if (typeSelect) {
            typeSelect.value = terminalSettings.type || 'serial';
            typeSelect.addEventListener('change', () => {
                updatePaymentTerminalConfigVisibility(modal, typeSelect.value);
                debounceDevicesSave();
            });
            updatePaymentTerminalConfigVisibility(modal, typeSelect.value);
        }

        // Wypełnij wartości z ustawień
        if (terminalSettings.type === 'serial') {
            await populatePaymentTerminalPorts(modal);
            const portSelect = modal.querySelector('#payment-terminal-port');
            const baudrateSelect = modal.querySelector('#payment-terminal-baudrate');
            if (portSelect && terminalSettings.port) portSelect.value = terminalSettings.port;
            if (baudrateSelect && terminalSettings.baudrate) baudrateSelect.value = terminalSettings.baudrate;
            
            if (portSelect) portSelect.onchange = () => debounceDevicesSave();
            if (baudrateSelect) baudrateSelect.onchange = () => debounceDevicesSave();
        } else if (terminalSettings.type === 'tcp') {
            const hostInput = modal.querySelector('#payment-terminal-host');
            const portInput = modal.querySelector('#payment-terminal-port-tcp');
            if (hostInput && terminalSettings.host) hostInput.value = terminalSettings.host;
            if (portInput && terminalSettings.port) portInput.value = terminalSettings.port;
            
            if (hostInput) hostInput.onchange = () => debounceDevicesSave();
            if (portInput) portInput.onchange = () => debounceDevicesSave();
        } else if (terminalSettings.type === 'usb') {
            await populatePaymentTerminalUSB(modal);
            const usbSelect = modal.querySelector('#payment-terminal-usb-device');
            if (usbSelect && terminalSettings.usbDevice) usbSelect.value = terminalSettings.usbDevice;
            
            if (usbSelect) usbSelect.onchange = () => debounceDevicesSave();
        }

        // Dostawca terminala
        const providerSelect = modal.querySelector('#payment-terminal-provider');
        if (providerSelect) {
            providerSelect.value = terminalSettings.provider || 'generic';
            providerSelect.onchange = () => debounceDevicesSave();
        }

        // Funkcje dodatkowe - BLIK
        const blikEnabledToggle = modal.querySelector('#payment-terminal-blik-enabled-toggle');
        if (blikEnabledToggle) {
            blikEnabledToggle.checked = terminalSettings.blikEnabled === true; // Domyślnie wyłączone (false)
            blikEnabledToggle.onchange = () => debounceDevicesSave();
        }

        // Funkcje dodatkowe - Cashback
        const cashbackEnabledToggle = modal.querySelector('#payment-terminal-cashback-enabled-toggle');
        if (cashbackEnabledToggle) {
            cashbackEnabledToggle.checked = terminalSettings.cashbackEnabled === true; // Domyślnie wyłączone (false)
            cashbackEnabledToggle.onchange = () => debounceDevicesSave();
        }

        // Event listenery dla przycisków
        attachPaymentTerminalButtons(modal);

        // Status połączenia
        await updatePaymentTerminalConnectionStatus(modal);
    }

    /**
     * Aktualizacja widoczności konfiguracji terminala
     */
    function updatePaymentTerminalConfigVisibility(modal, type) {
        const serialConfig = modal.querySelector('#payment-terminal-serial-config');
        const tcpConfig = modal.querySelector('#payment-terminal-tcp-config');
        const usbConfig = modal.querySelector('#payment-terminal-usb-config');

        if (serialConfig) serialConfig.style.display = type === 'serial' ? 'block' : 'none';
        if (tcpConfig) tcpConfig.style.display = type === 'tcp' ? 'block' : 'none';
        if (usbConfig) usbConfig.style.display = type === 'usb' ? 'block' : 'none';
    }

    /**
     * Wypełnienie listy portów COM dla terminala
     */
    async function populatePaymentTerminalPorts(modal) {
        if (!modal) return;

        const portSelect = modal.querySelector('#payment-terminal-port');
        if (!portSelect) return;

        portSelect.innerHTML = '<option value="">-- Skanowanie portów COM... --</option>';
        portSelect.disabled = true;

        try {
            const ports = await (window.electronAPI.scanSerialPorts?.() || []);
            
            portSelect.innerHTML = '<option value="">-- Wybierz port COM --</option>';
            portSelect.disabled = false;
            
            if (ports && ports.length > 0) {
                ports.forEach(port => {
                    const portName = port.comName || port.path;
                    const manufacturer = port.manufacturer || 'Nieznany producent';
                    
                    if (!portName) return;
                    
                    const option = document.createElement('option');
                    option.value = portName;
                    option.textContent = `${portName} - ${manufacturer}`;
                    portSelect.appendChild(option);
                });

                // Ustaw wybrany port jeśli jest w ustawieniach
                const devicesSettings = AppState.settings.devices || {};
                if (devicesSettings.paymentTerminal?.port) {
                    portSelect.value = devicesSettings.paymentTerminal.port;
                }
            } else {
                portSelect.innerHTML = '<option value="">-- Brak dostępnych portów COM --</option>';
            }
        } catch (error) {
            console.error('[DevicesSettings] Błąd pobierania portów terminala:', error);
            portSelect.innerHTML = '<option value="">-- Błąd skanowania portów --</option>';
            portSelect.disabled = false;
        }
    }

    /**
     * Wypełnienie listy urządzeń USB dla terminala
     */
    async function populatePaymentTerminalUSB(modal) {
        if (!modal) return;

        const usbSelect = modal.querySelector('#payment-terminal-usb-device');
        if (!usbSelect) return;

        usbSelect.innerHTML = '<option value="">-- Skanowanie urządzeń USB... --</option>';
        usbSelect.disabled = true;

        try {
            const devices = await (window.electronAPI.scanUSBDevices?.() || []);
            
            usbSelect.innerHTML = '<option value="">-- Wybierz urządzenie USB --</option>';
            usbSelect.disabled = false;
            
            if (devices && devices.length > 0) {
                devices.forEach(device => {
                    const option = document.createElement('option');
                    option.value = device.id || device.path;
                    option.textContent = `${device.manufacturer || 'Nieznany'} - ${device.product || device.id}`;
                    usbSelect.appendChild(option);
                });
            } else {
                usbSelect.innerHTML = '<option value="">-- Brak dostępnych urządzeń USB --</option>';
            }
        } catch (error) {
            console.error('[DevicesSettings] Błąd pobierania urządzeń USB:', error);
            usbSelect.innerHTML = '<option value="">-- Błąd skanowania USB --</option>';
            usbSelect.disabled = false;
        }
    }

    /**
     * Przypisanie event listenerów do przycisków terminala
     */
    function attachPaymentTerminalButtons(modal) {
        if (!modal) return;

        // Usuń stare listenery jeśli istnieją
        if (modal._paymentTerminalClickHandler) {
            modal.removeEventListener('click', modal._paymentTerminalClickHandler);
        }

        modal._paymentTerminalClickHandler = async (e) => {
            const target = e.target.closest('button');
            if (!target) return;

            // Odśwież porty COM
            if (target.id === 'refresh-payment-terminal-ports-btn') {
                e.preventDefault();
                e.stopPropagation();
                await populatePaymentTerminalPorts(modal);
                return;
            }

            // Odśwież USB
            if (target.id === 'refresh-payment-terminal-usb-btn') {
                e.preventDefault();
                e.stopPropagation();
                await populatePaymentTerminalUSB(modal);
                return;
            }

            // Połącz z terminalem
            if (target.id === 'connect-payment-terminal-btn') {
                e.preventDefault();
                e.stopPropagation();
                
                const devicesSettings = AppState.settings.devices || {};
                const terminalSettings = devicesSettings.paymentTerminal || {};

                if (!terminalSettings.enabled) {
                    if (window.NotificationModule) {
                        NotificationModule.warning('Najpierw włącz obsługę terminala');
                    }
                    return;
                }

                if (window.NotificationModule) {
                    NotificationModule.showLoading('Łączenie z terminalem płatniczym...');
                }

                try {
                    const config = {
                        type: terminalSettings.type,
                        provider: terminalSettings.provider || 'generic'
                    };

                    if (terminalSettings.type === 'serial') {
                        if (!terminalSettings.port) {
                            if (window.NotificationModule) {
                                NotificationModule.warning('Wybierz port COM z listy');
                            }
                            return;
                        }
                        config.port = terminalSettings.port;
                        config.baudRate = terminalSettings.baudrate || 9600;
                    } else if (terminalSettings.type === 'tcp') {
                        if (!terminalSettings.host || !terminalSettings.port) {
                            if (window.NotificationModule) {
                                NotificationModule.warning('Wprowadź adres IP i port');
                            }
                            return;
                        }
                        config.host = terminalSettings.host;
                        config.port = terminalSettings.port;
                    } else if (terminalSettings.type === 'usb') {
                        if (!terminalSettings.usbDevice) {
                            if (window.NotificationModule) {
                                NotificationModule.warning('Wybierz urządzenie USB z listy');
                            }
                            return;
                        }
                        config.usbDevice = terminalSettings.usbDevice;
                    }

                    let result;
                    if (window.electronAPI.paymentTerminalConnect) {
                        result = await window.electronAPI.paymentTerminalConnect(config);
                    } else {
                        throw new Error('Funkcja połączenia z terminalem nie jest dostępna');
                    }
                    
                    // Sprawdź rzeczywisty status połączenia
                    await new Promise(resolve => setTimeout(resolve, 500)); // Daj czas na połączenie
                    const status = await window.electronAPI.paymentTerminalGetStatus();
                    
                    await updatePaymentTerminalConnectionStatus(modal);
                    
                    if (result && result.success && status && status.connected) {
                        if (window.NotificationModule) {
                            NotificationModule.success('Połączono z terminalem płatniczym');
                        }
                    } else {
                        const errorMsg = result?.error || 'Połączenie nie zostało nawiązane';
                        if (window.NotificationModule) {
                            NotificationModule.error('Błąd połączenia: ' + errorMsg);
                        }
                    }
                } catch (error) {
                    console.error('[DevicesSettings] Błąd połączenia z terminalem:', error);
                    await updatePaymentTerminalConnectionStatus(modal);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd połączenia: ' + error.message);
                    }
                }
                return;
            }

            // Rozłącz terminal
            if (target.id === 'disconnect-payment-terminal-btn') {
                e.preventDefault();
                e.stopPropagation();
                
                try {
                    if (window.electronAPI.paymentTerminalDisconnect) {
                        await window.electronAPI.paymentTerminalDisconnect();
                    }
                    await updatePaymentTerminalConnectionStatus(modal);
                    if (window.NotificationModule) {
                        NotificationModule.success('Rozłączono terminal płatniczy');
                    }
                } catch (error) {
                    console.error('[DevicesSettings] Błąd rozłączania:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd rozłączania: ' + error.message);
                    }
                }
                return;
            }

            // Test terminala
            if (target.id === 'test-payment-terminal-btn') {
                e.preventDefault();
                e.stopPropagation();
                
                if (window.NotificationModule) {
                    NotificationModule.showLoading('Testowanie terminala...');
                }

                try {
                    if (window.electronAPI.paymentTerminalTest) {
                        const result = await window.electronAPI.paymentTerminalTest();
                        if (window.NotificationModule) {
                            NotificationModule.success('Test terminala zakończony pomyślnie');
                        }
                    }
                } catch (error) {
                    console.error('[DevicesSettings] Błąd testu terminala:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd testu: ' + error.message);
                    }
                }
                return;
            }
        };

        modal.addEventListener('click', modal._paymentTerminalClickHandler);
    }

    /**
     * Aktualizacja statusu połączenia z terminalem
     */
    async function updatePaymentTerminalConnectionStatus(modal) {
        if (!modal) return;
        
        const statusEl = modal.querySelector('#payment-terminal-connection-status');
        if (!statusEl) return;

        const devicesSettings = AppState.settings.devices || {};
        const terminalSettings = devicesSettings.paymentTerminal || {};

        if (!terminalSettings.enabled) {
            statusEl.textContent = 'Terminal jest wyłączony';
            statusEl.className = 'devices-status disabled';
            return;
        }

        try {
            if (window.electronAPI.paymentTerminalGetStatus) {
                const status = await window.electronAPI.paymentTerminalGetStatus();
                if (status && status.connected) {
                    statusEl.textContent = `Połączono - ${status.type || 'Nieznany typ'}`;
                    statusEl.className = 'devices-status connected';
                } else {
                    statusEl.textContent = 'Nie połączono';
                    statusEl.className = 'devices-status disconnected';
                }
            } else {
                statusEl.textContent = 'Status niedostępny';
                statusEl.className = 'devices-status disconnected';
            }
        } catch (error) {
            statusEl.textContent = 'Błąd sprawdzania statusu';
            statusEl.className = 'devices-status disconnected';
        }
    }

    return {
        init,
        save,
        populateScalePorts,
        updateScaleConnectionStatus,
        initCashDrawer,
        populateCashDrawerPorts,
        updateCashDrawerConnectionStatus,
        initPaymentTerminal,
        populatePaymentTerminalPorts,
        updatePaymentTerminalConnectionStatus
    };
})();

window.DevicesSettingsModule = DevicesSettingsModule;

