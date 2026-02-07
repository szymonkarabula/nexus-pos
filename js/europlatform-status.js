/**
 * ===================================
 * MODUŁ: EuroPlatform Status & Control
 * ===================================
 * Prosty widok statusu połączenia z EuroPlatform/RadServ
 * z możliwością rejestracji, logowania i wylogowania
 */

const EuroplatformStatus = (() => {
    'use strict';

    let statusInterval = null;
    let clockInterval = null;
    let isInitialized = false;
    let currentContainer = null;
    let savedFormValues = null; // Zapamiętane wartości formularzy przed zamknięciem modala
    let connectionData = {
        mcuid: null,
        mpuid: null,
        printerId: null,
        printerIdFromFiscal: false,  // Flaga: czy EAH pochodzi z danych firmy
        locationId: null,
        posNum: null,  // WAŻNE: null zamiast '1' - pozwala na poprawną logikę uzupełniania
        pin: null,
        vendorCode: 'INSFT',
        environment: 'EP/PROD',
        isConnected: false,
        isRegistered: false,
        lastSyncTime: null,
        radsrvVersion: null,
        token: null,
        cryptoKey: null,
        retailerName: null,
        retailerAddress: null,
        retailerCity: null
    };

    /**
     * Inicjalizacja modułu
     */
    async function init(container) {
        console.log('[EuroplatformStatus] 🚀 Inicjalizacja modułu EuroPlatform');
        
        // Zapamiętaj kontener
        currentContainer = container;
        
        // Sprawdź czy kontener już ma zawartość (nie został wyczyszczony przez ModalModule)
        const hasExistingContent = container.querySelector('.ep-header');
        
        if (hasExistingContent) {
            console.log('[EuroplatformStatus] Kontener już ma zawartość - tylko odświeżam ustawienia bez renderowania');
            // Tylko odśwież AppState, nie renderuj od nowa
            try {
                if (window.electronAPI && window.electronAPI.getSettings) {
                    const latestSettingsWrapper = await window.electronAPI.getSettings();
                    if (latestSettingsWrapper && latestSettingsWrapper.settings) {
                        if (!window.AppState) window.AppState = {};
                        window.AppState.settings = latestSettingsWrapper.settings;
                        console.log('[EuroplatformStatus] ✓ AppState zaktualizowany z najnowszymi ustawieniami z bazy');
                    }
                }
            } catch (e) {
                console.warn('[EuroplatformStatus] ⚠ Nie udało się odświeżyć AppState z bazy:', e);
            }
            // Zaktualizuj tylko wartości w formularzach bez pełnego renderowania
            updateSettingsFormValues();
            return;
        }
        
        console.log('[EuroplatformStatus] Kontener pusty - pełna inicjalizacja');
        
        // Załaduj zapisane dane (w tym numer EAH z danych firmy)
        await loadConnectionData();
        
        // WAŻNE: Odśwież AppState z najnowszymi ustawieniami z bazy przed renderowaniem
        // To zapobiega nadpisywaniu zapisanych ustawień przy każdym otwarciu modala
        try {
            if (window.electronAPI && window.electronAPI.getSettings) {
                const latestSettingsWrapper = await window.electronAPI.getSettings();
                if (latestSettingsWrapper && latestSettingsWrapper.settings) {
                    if (!window.AppState) window.AppState = {};
                    window.AppState.settings = latestSettingsWrapper.settings;
                    console.log('[EuroplatformStatus] ✓ AppState zaktualizowany z najnowszymi ustawieniami z bazy');
                }
            }
        } catch (e) {
            console.warn('[EuroplatformStatus] ⚠ Nie udało się odświeżyć AppState z bazy:', e);
        }
        
        // Renderuj UI
        renderUI(container);
        
        // Oznacz jako zainicjalizowany
        isInitialized = true;
        
        // Sprawdź status usługi RadServ
        console.log('[EuroplatformStatus] 🔍 Sprawdzam status RadServ...');
        await checkRadServService();
        
        // Automatycznie sprawdź połączenie z EuroPlatform
        console.log('[EuroplatformStatus] 🔍 Sprawdzam połączenie z EuroPlatform...');
        await checkConnectionStatus();
        
        // === Uzupełnij brakujące dane z diagnostyki RadServ (NIE nadpisuj istniejących!) ===
        if (typeof RadSrvClient !== 'undefined') {
            const needsMpuid = !connectionData.mpuid;
            const needsMcuid = !connectionData.mcuid;
            
            if (needsMpuid || needsMcuid) {
                console.log('[EuroplatformStatus] 🔍 Uzupełniam brakujące dane z diagnostyki...');
                try {
                    const diag = await RadSrvClient.getFullDiagnostics();
                    if (diag && !diag.error) {
                        // Uzupełnij TYLKO brakujące dane
                        if (needsMpuid && diag.mpuid && diag.mpuid !== '000000000000000000000000') {
                            connectionData.mpuid = diag.mpuid;
                            console.log('[EuroplatformStatus] ✓ MPUID uzupełniony:', diag.mpuid);
                        }
                        if (needsMcuid && diag.mcuid && diag.mcuid !== '000000000000000000000000') {
                            connectionData.mcuid = diag.mcuid;
                            console.log('[EuroplatformStatus] ✓ MCUID uzupełniony:', diag.mcuid);
                        }
                        
                        // Status połączenia
                        connectionData.isConnected = true;
                        if (diag.isRegistered) {
                            connectionData.isRegistered = true;
                        }
                        
                        updateStatusDetails();
                    }
                } catch (e) {
                    console.warn('[EuroplatformStatus] Nie udało się pobrać diagnostyki:', e.message);
                }
            } else {
                console.log('[EuroplatformStatus] ℹ MCUID i MPUID już załadowane z pliku - nie potrzeba diagnostyki');
            }
        }
        
        // Uruchom auto-sprawdzanie statusu co minutę
        startStatusMonitoring();
        
        // === NOWE: Uruchom nasłuchiwanie na zmiany z Firestore ===
        console.log('[EuroplatformStatus] 🎧 Uruchamiam listener Firestore...');
        await initFirestoreListener();
        
        // === NOWE: Uruchom nasłuchiwanie na komendy z Portalu ===
        console.log('[EuroplatformStatus] 📡 Uruchamiam listener komend z Portalu...');
        await initPortalCommandsListener();
        
        // === NOWE: Synchronizuj dane do Portalu przy starcie ===
        console.log('[EuroplatformStatus] 🔄 Synchronizuję dane do Portalu...');
        await syncDataToPortal();
        
        console.log('[EuroplatformStatus] ✓ Moduł załadowany pomyślnie');
    }

    /**
     * Załaduj dane połączenia z pliku konfiguracyjnego EuroPlatform
     * 
     * PRIORYTET DANYCH:
     * 1. Plik europlatform-config.json (główne źródło)
     * 2. Fallback do starych ustawień (tylko gdy plik nie istnieje)
     * 
     * Dane z pliku konfiguracyjnego NIE SĄ nadpisywane - używamy ich bezpośrednio.
     */
    async function loadConnectionData() {
        try {
            console.log('╔══════════════════════════════════════════════════════════════════════════════╗');
            console.log('║  EUROPLATFORM - ŁADOWANIE KONFIGURACJI Z PLIKU                               ║');
            console.log('╚══════════════════════════════════════════════════════════════════════════════╝');
            
            let config = null;
            let configSource = 'unknown';
            
            // ═══════════════════════════════════════════════════════════════════════════
            // KROK 1: Odśwież i pobierz konfigurację z pliku europlatform-config.json
            // ═══════════════════════════════════════════════════════════════════════════
            // Odczyt konfiguracji - bezpośrednio z pliku (refreshEuroplatformConfig usunięty)
            try {
                console.log('[EuroplatformStatus] 📂 Ładuję plik konfiguracyjny...');
                if (window.electronAPI && window.electronAPI.getEuroplatformConfig) {
                    const configResult = await window.electronAPI.getEuroplatformConfig();
                    if (configResult && configResult.success && configResult.config) {
                        config = configResult.config;
                        configSource = 'europlatform-config.json';
                        console.log('[EuroplatformStatus] ✓ Konfiguracja załadowana z pliku');
                    }
                }
            } catch (e) {
                console.warn('[EuroplatformStatus] ⚠ Nie udało się załadować konfiguracji:', e.message);
            }
            
            // ═══════════════════════════════════════════════════════════════════════════
            // KROK 2: Jeśli refresh się nie udał, odczytaj istniejący plik
            // ═══════════════════════════════════════════════════════════════════════════
            if (!config) {
                try {
                    console.log('[EuroplatformStatus] 📂 Próba odczytu istniejącego pliku: europlatform-config.json');
                    const configResult = await window.electronAPI.getEuroplatformConfig();
                    
                    if (configResult.success && configResult.config) {
                        config = configResult.config;
                        configSource = 'europlatform-config.json (istniejący)';
                        console.log('[EuroplatformStatus] ✓ Dane załadowane z istniejącego pliku');
                    } else {
                        console.warn('[EuroplatformStatus] ⚠️ Plik konfiguracji nie istnieje lub jest niepoprawny');
                    }
                } catch (e) {
                    console.warn('[EuroplatformStatus] ⚠️ Błąd odczytu pliku konfiguracji:', e.message);
                }
            }
            
            // ═══════════════════════════════════════════════════════════════════════════
            // KROK 3: Fallback do starych ustawień (tylko gdy brak pliku)
            // ═══════════════════════════════════════════════════════════════════════════
            if (!config) {
                console.log('[EuroplatformStatus] ⚠ FALLBACK: Brak pliku - używam starych ustawień');
                configSource = 'settings (fallback)';
                
                const settingsWrapper = await window.electronAPI.getSettings();
                const settings = settingsWrapper?.settings || {};
                const euroSettings = settings.europlatform || {};
                
                config = {
                    connection: {
                        radservAvailable: false,
                        isRegistered: !!(euroSettings.mcuid && euroSettings.mcuid.length > 0)
                    },
                    station: {
                        mcuid: euroSettings.mcuid,
                        mpuid: euroSettings.mpuid,
                        locationId: euroSettings.locationId,
                        posNum: euroSettings.posNum || null,  // null zamiast '1'
                        vendorCode: euroSettings.vendorCode || 'INSFT'
                    },
                    company: {
                        eahNumber: euroSettings.printerId
                    },
                    retailer: {
                        name: euroSettings.retailerName,
                        address: euroSettings.retailerAddress,
                        city: euroSettings.retailerCity
                    },
                    credentials: {
                        hasToken: !!euroSettings.token,
                        token: euroSettings.token,
                        hasCryptoKey: !!euroSettings.cryptoKey,
                        cryptoKey: euroSettings.cryptoKey
                    },
                    pin: euroSettings.pin
                };
            }

            // ═══════════════════════════════════════════════════════════════════════════
            // WYŚWIETL PEŁNĄ KONFIGURACJĘ Z PLIKU
            // ═══════════════════════════════════════════════════════════════════════════
            console.log('');
            console.log('╔══════════════════════════════════════════════════════════════════════════════╗');
            console.log('║  💎 KONFIGURACJA EUROPLATFORM - DANE Z PLIKU                                 ║');
            console.log('╚══════════════════════════════════════════════════════════════════════════════╝');
            console.log(`📁 Źródło danych: ${configSource}`);
            console.log(`🕐 Czas generowania: ${config.generatedAt || 'N/A'}`);
            console.log(`🔄 Ostatnie odświeżenie: ${config.lastRefresh || 'N/A'}`);
            console.log('');
            
            // Sekcja STACJA
            const station = config.station || {};
            console.log('┌─────────────────────────────────────────────────────────────┐');
            console.log('│  📟 STACJA (z pliku)                                        │');
            console.log('├─────────────────────────────────────────────────────────────┤');
            console.log(`│  MCUID:          ${station.mcuid || '❌ BRAK'}`);
            console.log(`│  MPUID:          ${station.mpuid || '❌ BRAK'}`);
            console.log(`│  ID Lokacji:     ${station.locationId || '❌ BRAK'}`);
            console.log(`│  Nr Stanowiska:  ${station.posNum || '❌ BRAK'}`);
            console.log(`│  Vendor Code:    ${station.vendorCode || 'INSFT'}`);
            console.log('└─────────────────────────────────────────────────────────────┘');
            
            // Sekcja FIRMA
            const company = config.company || {};
            console.log('┌─────────────────────────────────────────────────────────────┐');
            console.log('│  🏢 FIRMA (z pliku)                                         │');
            console.log('├─────────────────────────────────────────────────────────────┤');
            console.log(`│  EAH:            ${company.eahNumber || '❌ BRAK'}`);
            console.log(`│  BGO Number:     ${company.bgoNumber || '❌ BRAK'}`);
            console.log(`│  Źródło EAH:     ${company.eahSource || 'N/A'}`);
            console.log('└─────────────────────────────────────────────────────────────┘');
            
            // Sekcja DETALISTA
            const retailer = config.retailer || {};
            console.log('┌─────────────────────────────────────────────────────────────┐');
            console.log('│  🏪 DETALISTA (z RadServ)                                   │');
            console.log('├─────────────────────────────────────────────────────────────┤');
            console.log(`│  Nazwa firmy:    ${retailer.name || '❌ BRAK'}`);
            console.log(`│  Adres:          ${retailer.address || '❌ BRAK'}`);
            console.log(`│  Miasto:         ${retailer.city || '❌ BRAK'}`);
            console.log('└─────────────────────────────────────────────────────────────┘');
            
            // Sekcja POŚWIADCZENIA
            const credentials = config.credentials || {};
            console.log('┌─────────────────────────────────────────────────────────────┐');
            console.log('│  🔐 POŚWIADCZENIA (z pliku)                                 │');
            console.log('├─────────────────────────────────────────────────────────────┤');
            console.log(`│  Token JWT:      ${credentials.token ? `✅ TAK (${credentials.token.length} znaków)` : '❌ BRAK'}`);
            console.log(`│  CryptoKey:      ${credentials.cryptoKey ? `✅ TAK (${credentials.cryptoKey.length} znaków)` : '❌ BRAK'}`);
            console.log(`│  Nr stanowiska:  ${credentials.stationNumber || 'N/A'}`);
            console.log('└─────────────────────────────────────────────────────────────┘');
            
            // Sekcja POŁĄCZENIE
            const conn = config.connection || {};
            console.log('┌─────────────────────────────────────────────────────────────┐');
            console.log('│  🔌 POŁĄCZENIE (z pliku)                                    │');
            console.log('├─────────────────────────────────────────────────────────────┤');
            console.log(`│  RadServ:        ${conn.radservAvailable ? '✅ Dostępny' : '❌ Niedostępny'}`);
            console.log(`│  Wersja RadServ: ${conn.radservVersion || 'N/A'}`);
            console.log(`│  Środowisko:     ${conn.environment || 'EP/PROD'}`);
            console.log(`│  Zarejestrowany: ${conn.isRegistered ? '✅ TAK' : '❌ NIE'}`);
            console.log('└─────────────────────────────────────────────────────────────┘');
            
            // PIN
            console.log('┌─────────────────────────────────────────────────────────────┐');
            console.log('│  🔑 PIN (z pliku)                                           │');
            console.log('├─────────────────────────────────────────────────────────────┤');
            console.log(`│  PIN Dealera:    ${config.pin ? '✅ Zapisany (••••••)' : '❌ BRAK'}`);
            console.log('└─────────────────────────────────────────────────────────────┘');
            console.log('');

            // ═══════════════════════════════════════════════════════════════════════════
            // MAPOWANIE DANYCH Z PLIKU NA connectionData
            // Używamy BEZPOŚREDNIO danych z pliku - bez nadpisywania!
            // ═══════════════════════════════════════════════════════════════════════════
            connectionData = {
                // Dane stanowiska (z pliku)
                mcuid: station.mcuid || null,
                mpuid: (station.mpuid && station.mpuid !== false && station.mpuid !== 'false') ? station.mpuid : null,
                locationId: station.locationId || null,
                posNum: station.posNum || null,  // null zamiast '1' - pozwala na wyświetlenie pustego pola lub uzupełnienie z diagnostyki
                vendorCode: station.vendorCode || 'INSFT',
                environment: conn.environment || 'EP/PROD',
                
                // Dane firmy (z pliku)
                printerId: company.eahNumber || null,
                printerIdFromFiscal: company.eahSource === 'fiscal-database' || company.eahSource === 'fiscal-settings',
                
                // Dane detalisty (z pliku - pochodzą z RadServ)
                retailerName: retailer.name || null,
                retailerAddress: retailer.address || null,
                retailerCity: retailer.city || null,
                
                // Credentials (z pliku)
                token: credentials.token || null,
                cryptoKey: credentials.cryptoKey || null,
                
                // PIN (z pliku)
                pin: config.pin || null,
                
                // Status (z pliku)
                isConnected: conn.radservAvailable || false,
                isRegistered: conn.isRegistered || false,
                radsrvVersion: conn.radservVersion || null,
                lastSyncTime: config.generatedAt || null
            };
            
            // DEBUG: Pokaż co zostało załadowane z pliku
            console.log('%c╔═══════════════════════════════════════════════════════════════════════════════╗', 'background: #004400; color: #00ff00;');
            console.log('%c║  CONNECTIONDATA PO ZAŁADOWANIU Z PLIKU:                                       ║', 'background: #004400; color: #00ff00;');
            console.log('%c╚═══════════════════════════════════════════════════════════════════════════════╝', 'background: #004400; color: #00ff00;');
            console.log('MCUID:', connectionData.mcuid);
            console.log('MPUID:', connectionData.mpuid);
            console.log('locationId:', connectionData.locationId);
            console.log('posNum:', connectionData.posNum);
            console.log('retailerName:', connectionData.retailerName);
            console.log('printerId:', connectionData.printerId);
            
            console.log('[EuroplatformStatus] ✓ connectionData ustawiony z pliku konfiguracyjnego');
            
            // ═══════════════════════════════════════════════════════════════════════════
            // SYNCHRONIZACJA PRINTERID Z APPSTATE (żeby Nexus-Pos.html miał dostęp)
            // ═══════════════════════════════════════════════════════════════════════════
            if (connectionData.printerId && window.AppState && window.AppState.settings) {
                if (!window.AppState.settings.europlatform) {
                    window.AppState.settings.europlatform = {};
                }
                if (!window.AppState.settings.europlatform.printerId) {
                    window.AppState.settings.europlatform.printerId = connectionData.printerId;
                    console.log('[EuroplatformStatus] ✅ PrinterID zsynchronizowany z AppState:', connectionData.printerId);
                }
            }
            
            // ═══════════════════════════════════════════════════════════════════════════
            // ZAWSZE ładuj credentials z AppData/rad3 (PRIORYTET NAD plikiem konfiguracyjnym!)
            // Zarówno wersja DEV jak i PRODUKCYJNA korzystają z AppData FIRST
            // ═══════════════════════════════════════════════════════════════════════════
            if (window.electronAPI && window.electronAPI.loadEuroplatformCredentials) {
                console.log('[EuroplatformStatus] 🔐 Ładuję credentials z AppData/rad3 (zawsze priorytet)...');
                try {
                    const credentialsResult = await window.electronAPI.loadEuroplatformCredentials();
                    if (credentialsResult.success) {
                        const ZERO_MPUID = '000000000000000000000000';
                        // ZAWSZE nadpisuj credentials z AppData (są najświeższe!)
                        if (credentialsResult.token) {
                            connectionData.token = credentialsResult.token;
                            console.log('[EuroplatformStatus] ✅ Token załadowany z AppData/rad3');
                        }
                        if (credentialsResult.cryptoKey) {
                            connectionData.cryptoKey = credentialsResult.cryptoKey;
                            console.log('[EuroplatformStatus] ✅ CryptoKey załadowany z AppData/rad3');
                        }
                        if (credentialsResult.mpuid && credentialsResult.mpuid !== ZERO_MPUID) {
                            connectionData.mpuid = credentialsResult.mpuid;
                            connectionData.mcuid = credentialsResult.mpuid; // MCUID = MPUID
                            console.log('[EuroplatformStatus] ✅ MPUID załadowany z AppData/rad3:', credentialsResult.mpuid);
                        }
                        if (credentialsResult.stationNumber) {
                            connectionData.posNum = String(parseInt(credentialsResult.stationNumber, 10));
                            console.log('[EuroplatformStatus] ✅ Nr stanowiska z AppData/rad3:', connectionData.posNum);
                        }
                        if (credentialsResult.locationId) {
                            connectionData.locationId = credentialsResult.locationId;
                        }
                        if (credentialsResult.retailerName) {
                            connectionData.retailerName = credentialsResult.retailerName;
                        }
                        // Jeśli mamy pełne credentials, oznacz jako connected
                        if (connectionData.token && connectionData.cryptoKey && connectionData.mpuid && connectionData.mpuid !== ZERO_MPUID) {
                            connectionData.isConnected = true;
                            connectionData.isRegistered = true;
                        }
                    }
                } catch (credError) {
                    console.warn('[EuroplatformStatus] ⚠ Błąd ładowania credentials z AppData:', credError.message);
                }
            }
            
            // ═══════════════════════════════════════════════════════════════════════════
            // UZUPEŁNIENIE Z FIRESTORE (jeśli nadal brak danych)
            // ═══════════════════════════════════════════════════════════════════════════
            if (!connectionData.mpuid || !connectionData.cryptoKey) {
                console.log('[EuroplatformStatus] 🔄 Próbuję uzupełnić brakujące dane z Firestore...');
                try {
                    const firestoreData = await loadFromFirestore();
                    if (firestoreData) {
                        if (firestoreData.mpuid && !connectionData.mpuid) {
                            connectionData.mpuid = firestoreData.mpuid;
                            console.log('[EuroplatformStatus] ✓ MPUID z Firestore:', firestoreData.mpuid);
                        }
                        if (firestoreData.mcuid && !connectionData.mcuid) {
                            connectionData.mcuid = firestoreData.mcuid;
                            console.log('[EuroplatformStatus] ✓ MCUID z Firestore:', firestoreData.mcuid);
                        }
                        if (firestoreData.token && !connectionData.token) {
                            connectionData.token = firestoreData.token;
                            console.log('[EuroplatformStatus] ✓ Token z Firestore');
                        }
                        if (firestoreData.cryptoKey && !connectionData.cryptoKey) {
                            connectionData.cryptoKey = firestoreData.cryptoKey;
                            console.log('[EuroplatformStatus] ✓ CryptoKey z Firestore');
                        }
                        if (firestoreData.isRegistered) {
                            connectionData.isRegistered = true;
                            connectionData.isConnected = true;
                        }
                    }
                } catch (firestoreError) {
                    console.warn('[EuroplatformStatus] ⚠ Błąd pobierania z Firestore:', firestoreError.message);
                }
            }
            
            // ═══════════════════════════════════════════════════════════════════════════
            // PODSUMOWANIE
            // ═══════════════════════════════════════════════════════════════════════════
            console.log('');
            console.log('╔══════════════════════════════════════════════════════════════════════════════╗');
            console.log('║  ✅ KONFIGURACJA ZAŁADOWANA POMYŚLNIE                                        ║');
            console.log('╚══════════════════════════════════════════════════════════════════════════════╝');
            console.log('Aktywne dane w connectionData:');
            console.table({
                'MCUID': connectionData.mcuid || 'BRAK',
                'ID Lokacji': connectionData.locationId || 'BRAK',
                'Nr Stanowiska': connectionData.posNum || 'BRAK',
                'EAH': connectionData.printerId || 'BRAK',
                'Detalista': connectionData.retailerName || 'BRAK',
                'Token': connectionData.token ? 'TAK' : 'BRAK',
                'CryptoKey': connectionData.cryptoKey ? 'TAK' : 'BRAK',
                'PIN': connectionData.pin ? 'TAK' : 'BRAK',
                'Zarejestrowany': connectionData.isRegistered ? 'TAK' : 'NIE',
                'RadServ': connectionData.isConnected ? 'Połączony' : 'Rozłączony'
            });
            console.log('');
            
        } catch (error) {
            console.error('[EuroplatformStatus] ❌ Błąd ładowania danych:', error);
        }
    }

    /**
     * Zapisz dane połączenia
     */
    async function saveConnectionData() {
        try {
            const settingsWrapper = await window.electronAPI.getSettings();
            const settings = settingsWrapper?.settings || {};
            const existing = settings.europlatform || {};
            
            // WALIDACJA: Nie pozwól nadpisać dobrych credentials pustymi!
            const ZERO_MPUID = '000000000000000000000000';
            const hasValidNewCreds = connectionData.token && connectionData.cryptoKey && 
                connectionData.mpuid && connectionData.mpuid !== ZERO_MPUID;
            const hasValidExistingCreds = existing.token && existing.cryptoKey && 
                existing.mpuid && existing.mpuid !== ZERO_MPUID;
            
            if (hasValidExistingCreds && !hasValidNewCreds) {
                console.warn('[EuroplatformStatus] ⚠️ Blokuję zapis - nowe dane są puste, a istniejące są prawidłowe!');
                return;
            }
            
            settings.europlatform = {
                ...existing,
                mcuid: connectionData.mcuid || existing.mcuid,
                mpuid: (connectionData.mpuid && connectionData.mpuid !== ZERO_MPUID) ? connectionData.mpuid : existing.mpuid,
                printerId: connectionData.printerId || existing.printerId,
                locationId: connectionData.locationId || existing.locationId,
                posNum: connectionData.posNum || existing.posNum,
                pin: connectionData.pin || existing.pin,
                vendorCode: connectionData.vendorCode || existing.vendorCode,
                environment: connectionData.environment || existing.environment,
                lastSyncTime: connectionData.lastSyncTime,
                token: connectionData.token || existing.token,
                cryptoKey: connectionData.cryptoKey || existing.cryptoKey,
                isConnected: connectionData.isConnected,
                isRegistered: connectionData.isRegistered,
                radsrvVersion: connectionData.radsrvVersion || existing.radsrvVersion,
                retailerName: connectionData.retailerName || existing.retailerName,
                retailerAddress: connectionData.retailerAddress || existing.retailerAddress,
                retailerCity: connectionData.retailerCity || existing.retailerCity
            };
            
            await window.electronAPI.saveSettings(settings);
            console.log('[EuroplatformStatus] Zapisano dane lokalnie');
            
            // Synchronizuj do Portalu (Firestore) - używamy nowej funkcji
            await syncDataToPortal();
        } catch (error) {
            console.error('[EuroplatformStatus] Błąd zapisu danych:', error);
        }
    }
    
    /**
     * Pobierz ścieżkę Firestore dla ustawień Europlatformy
     */
    async function getEuroplatformFirestorePath() {
        try {
            if (window.electronAPI.getFirestorePath) {
                return await window.electronAPI.getFirestorePath('settings/europlatform');
            }
            return null;
        } catch (error) {
            console.error('[EuroplatformStatus] Błąd pobierania ścieżki Firestore:', error);
            return null;
        }
    }
    
    /**
     * Pobierz dane z Firestore jednorazowo (przy starcie)
     */
    /**
     * Pobierz dane z Firestore (tylko do UZUPEŁNIENIA brakujących danych)
     * 
     * UWAGA: Ta funkcja NIE nadpisuje connectionData!
     * Zwraca tylko dane do uzupełnienia przez wywołującą funkcję.
     */
    async function loadFromFirestore() {
        try {
            const firestorePath = await getEuroplatformFirestorePath();
            console.log('[EuroplatformStatus] 🔥 Firestore: próba pobrania danych...');
            
            if (!firestorePath) {
                console.log('[EuroplatformStatus] ⚠️ Brak ścieżki Firestore');
                return null;
            }
            
            if (window.electronAPI.getFirestoreDoc) {
                const result = await window.electronAPI.getFirestoreDoc(firestorePath);
                const data = (result && result.data) ? result.data : result;
                
                if (data) {
                    console.log('[EuroplatformStatus] ✓ Firestore zwrócił dane (do uzupełnienia brakujących)');
                    
                    // NIE nadpisuj connectionData tutaj!
                    // Wywołująca funkcja (loadConnectionData) zdecyduje co zrobić z danymi
                    
                    return data;
                } else {
                    console.log('[EuroplatformStatus] ℹ️ Firestore: dokument pusty lub nie istnieje');
                    return null;
                }
            }
        } catch (error) {
            console.error('[EuroplatformStatus] ❌ Firestore błąd:', error);
            return null;
        }
    }

    /**
     * Renderuje zakładkę STATUS
     */
    function renderStatusTab() {
        // Status połączenia - jeśli RadServ jest dostępny LUB mamy MCUID = połączono
        const isConnected = connectionData.isConnected || connectionData.isRegistered;
        
        return `
            <div class="ep-status-container">
                <!-- Główna tabelka statusu -->
                <div class="ep-status-table-card">
                    <div class="ep-status-table-header">
                        <div class="ep-status-indicator ${isConnected ? 'connected' : 'disconnected'}">
                            <i class="fas ${isConnected ? 'fa-check-circle' : 'fa-times-circle'}"></i>
                            <span>${isConnected ? 'Połączono z EuroPlatform' : 'Brak połączenia'}</span>
                        </div>
                    </div>
                    
                    <table class="ep-data-table">
                        <tbody>
                            <!-- SEKCJA: Dane Detalisty -->
                            <tr class="ep-table-section-header">
                                <td colspan="2"><i class="fas fa-store"></i> Dane Detalisty</td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Nazwa firmy</td>
                                <td class="ep-table-value" id="ep-retailer-name">${connectionData.retailerName || '<span class="text-muted">Brak danych</span>'}</td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Adres</td>
                                <td class="ep-table-value" id="ep-retailer-address">${connectionData.retailerAddress || '<span class="text-muted">Brak danych</span>'}</td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Miasto</td>
                                <td class="ep-table-value" id="ep-retailer-city">${connectionData.retailerCity || '<span class="text-muted">Brak danych</span>'}</td>
                            </tr>
                            
                            <!-- SEKCJA: Status Stanowiska -->
                            <tr class="ep-table-section-header">
                                <td colspan="2"><i class="fas fa-desktop"></i> Status Stanowiska</td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Stan rejestracji</td>
                                <td class="ep-table-value">
                                    <span class="ep-badge ${connectionData.isRegistered ? 'ep-badge-success' : 'ep-badge-danger'}" id="ep-registration-status">
                                        ${connectionData.isRegistered ? '✓ Zarejestrowane' : '✗ Niezarejestrowane'}
                                    </span>
                                </td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">MCUID</td>
                                <td class="ep-table-value mono" id="ep-mcuid" style="font-size: 0.85em;">${connectionData.mcuid || '<span class="text-muted">Brak</span>'}</td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">ID Lokacji</td>
                                <td class="ep-table-value mono" id="ep-location-id">${connectionData.locationId || '<span class="text-muted">—</span>'}</td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Numer stanowiska (POS Number)</td>
                                <td class="ep-table-value" id="ep-pos-num">${connectionData.posNum || '<span class="text-muted">—</span>'}</td>
                            </tr>
                            
                            <!-- SEKCJA: Konfiguracja -->
                            <tr class="ep-table-section-header">
                                <td colspan="2"><i class="fas fa-cog"></i> Konfiguracja</td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Numer EAH (Drukarka)</td>
                                <td class="ep-table-value">
                                    <div style="display: flex; gap: 8px; align-items: center;">
                                        <input 
                                            type="text" 
                                            id="ep-eah-input" 
                                            class="ep-input mono" 
                                            placeholder="Wpisz numer EAH"
                                            value="${connectionData.printerId || ''}"
                                            style="flex: 1; max-width: 200px; padding: 4px 8px; font-size: 0.9em;"
                                        />
                                        <button 
                                            class="ep-btn ep-btn-small ep-btn-primary" 
                                            id="ep-save-eah-btn"
                                            style="padding: 4px 12px; font-size: 0.85em;"
                                        >
                                            <i class="fas fa-save"></i> Zapisz
                                        </button>
                                    </div>
                                </td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">PIN Dealera</td>
                                <td class="ep-table-value">
                                    <div style="display: flex; gap: 8px; align-items: center;">
                                        <input 
                                            type="text" 
                                            id="ep-pin-input" 
                                            class="ep-input mono" 
                                            placeholder="Wpisz 6-cyfrowy PIN"
                                            value="${connectionData.pin || ''}"
                                            maxlength="6"
                                            style="flex: 1; max-width: 200px; padding: 4px 8px; font-size: 0.9em;"
                                        />
                                        <button 
                                            class="ep-btn ep-btn-small ep-btn-primary" 
                                            id="ep-save-pin-btn"
                                            style="padding: 4px 12px; font-size: 0.85em;"
                                        >
                                            <i class="fas fa-save"></i> Zapisz
                                        </button>
                                    </div>
                                </td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Token</td>
                                <td class="ep-table-value">
                                    <span class="ep-badge ${connectionData.token ? 'ep-badge-success' : 'ep-badge-danger'}" id="ep-token-status">
                                        ${connectionData.token ? '✓ Zapisany' : '✗ Brak'}
                                    </span>
                                </td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Vendor Code</td>
                                <td class="ep-table-value mono">${connectionData.vendorCode || 'INSFT'}</td>
                            </tr>
                            
                            <!-- SEKCJA: Połączenie -->
                            <tr class="ep-table-section-header">
                                <td colspan="2"><i class="fas fa-plug"></i> Połączenie</td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">RadServ</td>
                                <td class="ep-table-value">
                                    <span class="ep-badge ${isConnected ? 'ep-badge-success' : 'ep-badge-danger'}" id="ep-connection-status">
                                        ${isConnected ? '✓ Połączono' : '✗ Rozłączono'}
                                    </span>
                                </td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Wersja RadServ</td>
                                <td class="ep-table-value" id="ep-radsrv-version">${connectionData.radsrvVersion || '<span class="text-muted">N/A</span>'}</td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Środowisko</td>
                                <td class="ep-table-value">${connectionData.environment || 'EP/PROD'}</td>
                            </tr>
                            <tr>
                                <td class="ep-table-label">Ostatnia aktualizacja</td>
                                <td class="ep-table-value" id="ep-last-sync">${formatLastSync()}</td>
                            </tr>
                        </tbody>
                    </table>
                    
                    <div class="ep-status-table-footer">
                        <button class="ep-btn ep-btn-secondary" onclick="EuroplatformStatus.refreshStatus()">
                            <i class="fas fa-sync-alt"></i> Odśwież dane
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Renderuje zakładkę REJESTRACJA
     */
    function renderRegistrationTab() {
        const isRegistered = connectionData.isRegistered;
        
        return `
            <div class="ep-registration-container">
                <div class="ep-card">
                    <div class="ep-card-header">
                        <i class="fas ${isRegistered ? 'fa-check-circle' : 'fa-user-plus'}"></i>
                        <h3>${isRegistered ? 'Edycja Rejestracji' : 'Rejestracja Stanowiska'}</h3>
                        ${isRegistered ? '<span class="ep-badge ep-badge-success" style="margin-left: auto;">Zarejestrowano</span>' : ''}
                    </div>
                    <div class="ep-card-body">
                        <!-- Formularz rejestracji - ZAWSZE EDYTOWALNY -->
                        <div class="ep-registration-form">
                            <!-- Numer EAH -->
                            <div class="ep-form-group">
                                <label for="ep-eah-number">
                                    <i class="fas fa-print"></i> Numer EAH
                                </label>
                                <div class="ep-input-wrapper">
                                    <input 
                                        type="text" 
                                        id="ep-eah-number" 
                                        class="ep-input" 
                                        value="${connectionData.printerId || ''}" 
                                        placeholder="12 cyfr"
                                        maxlength="12"
                                    />
                                </div>
                            </div>

                            <!-- ID Lokacji -->
                            <div class="ep-form-group">
                                <label for="ep-location-id">
                                    <i class="fas fa-store"></i> ID Lokacji
                                </label>
                                <div class="ep-input-wrapper">
                                    <input 
                                        type="text" 
                                        id="ep-location-id" 
                                        class="ep-input" 
                                        value="${connectionData.locationId || ''}" 
                                        placeholder="np. 36499"
                                        maxlength="10"
                                    />
                                </div>
                            </div>

                            <!-- Numer Stanowiska -->
                            <div class="ep-form-group">
                                <label for="ep-pos-num">
                                    <i class="fas fa-cash-register"></i> Numer Stanowiska
                                </label>
                                <div class="ep-input-wrapper">
                                    <input 
                                        type="text" 
                                        id="ep-pos-num" 
                                        class="ep-input" 
                                        value="${connectionData.posNum || ''}" 
                                        placeholder="np. 1"
                                        maxlength="4"
                                    />
                                </div>
                            </div>

                            <!-- PIN Dealera -->
                            <div class="ep-form-group">
                                <label for="ep-pin">
                                    <i class="fas fa-key"></i> PIN Dealera
                                </label>
                                <div class="ep-input-wrapper">
                                    <input 
                                        type="text" 
                                        id="ep-pin" 
                                        class="ep-input" 
                                        value="${connectionData.pin || ''}" 
                                        placeholder="6 cyfr"
                                        maxlength="6"
                                    />
                                </div>
                            </div>

                            <!-- Podgląd MPUID -->
                            <div class="ep-form-group" style="margin-top: 1rem; padding-top: 1rem; border-top: 1px solid rgba(255,255,255,0.1);">
                                <label>
                                    <i class="fas fa-fingerprint"></i> Podgląd MPUID
                                </label>
                                <div class="ep-input-wrapper">
                                    <input 
                                        type="text" 
                                        id="ep-mpuid-full-preview" 
                                        class="ep-input ep-input-readonly mono" 
                                        value="Uzupełnij dane" 
                                        readonly
                                        style="background: rgba(0,0,0,0.2); font-size: 0.85rem;"
                                    />
                                </div>
                            </div>

                            <!-- Przycisk rejestracji -->
                            <div class="ep-registration-actions">
                                <button class="ep-btn ep-btn-success ep-btn-large ep-btn-register" id="ep-register-station-btn" disabled>
                                    <i class="fas ${isRegistered ? 'fa-sync' : 'fa-user-plus'}"></i> ${isRegistered ? 'Zarejestruj Ponownie' : 'Zarejestruj Stanowisko'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Renderuje zakładkę RADSRV
     */
    function renderServiceTab() {
        return `
            <div class="ep-service-container">
                <div class="ep-card">
                    <div class="ep-card-header">
                        <i class="fas fa-server"></i>
                        <h3>Zarządzanie Usługą RadServ</h3>
                    </div>
                    <div class="ep-card-body">
                        <div class="ep-service-status">
                            <div class="ep-status-item">
                                <span class="ep-label"><i class="fas fa-cog"></i> Status usługi:</span>
                                <span class="ep-value" id="ep-radsrv-service-status">Sprawdzanie...</span>
                            </div>
                            <div class="ep-status-item">
                                <span class="ep-label"><i class="fas fa-network-wired"></i> Połączenie HTTP:</span>
                                <span class="ep-value" id="ep-radsrv-http-status">Nie sprawdzano</span>
                            </div>
                            <div class="ep-status-item">
                                <span class="ep-label"><i class="fas fa-file-alt"></i> Plik hosts:</span>
                                <span class="ep-value" id="ep-radsrv-hosts-status">Nie sprawdzano</span>
                            </div>
                        </div>

                        <div class="ep-service-actions">
                            <button class="ep-btn ep-btn-success" id="ep-start-radsrv-btn">
                                <i class="fas fa-play"></i> Uruchom RadServ
                            </button>
                            <button class="ep-btn ep-btn-warning" id="ep-restart-radsrv-btn">
                                <i class="fas fa-redo"></i> Restart RadServ
                            </button>
                            <button class="ep-btn ep-btn-danger" id="ep-stop-radsrv-btn">
                                <i class="fas fa-stop"></i> Zatrzymaj RadServ
                            </button>
                            <button class="ep-btn ep-btn-info" id="ep-fix-hosts-btn">
                                <i class="fas fa-wrench"></i> Napraw Plik hosts
                            </button>
                        </div>

                        <div class="ep-info-box info">
                            <i class="fas fa-info-circle"></i>
                            <div>
                                <strong>Informacja:</strong>
                                <p>RadServ to lokalna usługa Windows pośrednicząca w komunikacji z EuroPlatform. Musi być uruchomiona aby system mógł działać.</p>
                                <p><strong>Po rejestracji stanowiska:</strong> RadServ automatycznie się zrestartuje (około 20 sekund).</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Renderuje zakładkę LOGI
     */
    function renderLogsTab() {
        return `
            <div class="ep-logs-container">
                <div class="ep-card">
                    <div class="ep-card-header">
                        <i class="fas fa-list"></i>
                        <h3>Dziennik Zdarzeń</h3>
                        <button class="ep-btn ep-btn-sm ep-btn-secondary" id="ep-clear-logs">
                            <i class="fas fa-trash"></i> Wyczyść
                        </button>
                    </div>
                    <div class="ep-card-body">
                        <div class="ep-log-output" id="ep-log-output">
                            <div class="ep-log-entry info">
                                <span class="ep-log-time">${new Date().toLocaleTimeString('pl-PL')}</span>
                                <span class="ep-log-message">System gotowy do pracy</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Aktualizuje tylko wartości w formularzach ustawień (bez pełnego renderowania)
     */
    function updateSettingsFormValues() {
        // Funkcja nieużywana - ustawienia przeniesione do osobnego kafelka
    }

    /**
     * Renderuje zakładkę USTAWIENIA
     */
    function renderSettingsTab() {
        return `
            <div class="ep-settings-container">
                <div class="ep-card">
                    <div class="ep-card-header">
                        <i class="fas fa-cogs"></i>
                        <h3>Ustawienia Funkcjonalne</h3>
                    </div>
                    <div class="ep-card-body">
                        <div class="ep-info-box info">
                            <i class="fas fa-info-circle"></i>
                            <div>
                                <strong>Informacja:</strong>
                                <p>Ustawienia kart lojalnościowych zostały przeniesione do osobnego kafelka "Karty Lojalnościowe".</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Zapamiętuje aktualne wartości z formularzy przed renderowaniem
     */
    function saveCurrentFormValues() {
        return {};
    }
    
    /**
     * Pobiera zapamiętane wartości z localStorage
     */
    function getSavedFormValues() {
        return null;
    }

    /**
     * Renderuje główny UI (przeprojektowany)
     */
    function renderUI(container) {
        // WAŻNE: Zawsze zapamiętaj wartości przed renderowaniem (jeśli formularze istnieją)
        // Użyj zapamiętanych wartości z poprzedniego otwarcia lub zapisz aktualne
        const currentValues = saveCurrentFormValues();
        const localStorageValues = getSavedFormValues();
        const savedValues = (currentValues.loyaltyEnabled !== null || currentValues.loyaltyPrefix !== null || currentValues.loyaltyLength !== null) 
            ? currentValues 
            : (savedFormValues || localStorageValues || null);
        
        container.innerHTML = `
            <!-- Header z status -->
            <div class="ep-header">
                <div class="ep-header-left">
                    <div class="ep-logo">
                        <i class="fas fa-store"></i>
                    </div>
                    <div class="ep-header-info">
                        <h2>EuroPlatform</h2>
                        <p class="ep-subtitle">System Promocji i Rabatów</p>
                    </div>
                </div>
                <div class="ep-header-right">
                    <div class="ep-connection-badge ${connectionData.isConnected ? 'connected' : 'disconnected'}" id="ep-connection-indicator">
                        <i class="fas fa-circle"></i>
                        <span>${connectionData.isConnected ? 'Połączony' : 'Rozłączony'}</span>
                    </div>
                    <button class="ep-btn ep-btn-icon" id="ep-refresh-all" title="Odśwież status">
                        <i class="fas fa-sync-alt"></i>
                    </button>
                </div>
            </div>

            <!-- Nawigacja zakładek -->
            <div class="ep-tabs">
                <button class="ep-tab active" data-tab="status">
                    <i class="fas fa-tachometer-alt"></i>
                    Status
                </button>
                <button class="ep-tab" data-tab="registration">
                    <i class="fas fa-user-plus"></i>
                    Rejestracja
                </button>
                <button class="ep-tab" data-tab="service">
                    <i class="fas fa-server"></i>
                    RadServ
                </button>
                <button class="ep-tab" data-tab="logs">
                    <i class="fas fa-list"></i>
                    Logi
                </button>
            </div>

            <!-- Zawartość zakładek -->
            <div class="ep-tab-content">
                <!-- Zakładka STATUS -->
                <div class="ep-tab-pane active" data-pane="status">
                    ${renderStatusTab()}
                </div>

                <!-- Zakładka REJESTRACJA -->
                <div class="ep-tab-pane" data-pane="registration">
                    ${renderRegistrationTab()}
                </div>

                <!-- Zakładka RADSRV -->
                <div class="ep-tab-pane" data-pane="service">
                    ${renderServiceTab()}
                </div>

                <!-- Zakładka LOGI -->
                <div class="ep-tab-pane" data-pane="logs">
                    ${renderLogsTab()}
                </div>
            </div>
        `;

        attachEventListeners();
        
        // WAŻNE: Przywróć zapamiętane wartości jeśli były
        // (Funkcjonalność usunięta - ustawienia przeniesione do osobnego kafelka)
        
        // Wyczyść zapamiętane wartości po przywróceniu
        savedFormValues = null;
    }
    
    /**
     * Przywraca zapamiętane wartości do formularzy
     */
    function restoreFormValues(savedValues) {
        // Funkcja nieużywana - ustawienia przeniesione do osobnego kafelka
    }

    /**
     * Podłącz event listenery
     */
    function attachEventListeners() {
        // === ZAKŁADKI ===
        document.querySelectorAll('.ep-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                const targetTab = tab.dataset.tab;
                
                // Usuń aktywne klasy
                document.querySelectorAll('.ep-tab').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.ep-tab-pane').forEach(p => p.classList.remove('active'));
                
                // Dodaj aktywne klasy
                tab.classList.add('active');
                const pane = document.querySelector(`[data-pane="${targetTab}"]`);
                if (pane) pane.classList.add('active');
            });
        });

        // === ODŚWIEŻANIE ===
        const refreshAll = document.getElementById('ep-refresh-all');
        if (refreshAll) {
            refreshAll.addEventListener('click', () => {
                checkConnectionStatus();
                checkRadSrvStatus();
            });
        }

        // === ZAPISYWANIE EAH ===
        const saveEahBtn = document.getElementById('ep-save-eah-btn');
        if (saveEahBtn) {
            saveEahBtn.addEventListener('click', async () => {
                const eahInputEl = document.getElementById('ep-eah-input');
                if (!eahInputEl) return;
                
                const eahValue = eahInputEl.value.trim();
                if (!eahValue || eahValue.length === 0) {
                    addLog('⚠ Numer EAH nie może być pusty', 'warning');
                    return;
                }
                
                try {
                    saveEahBtn.disabled = true;
                    saveEahBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Zapisywanie...';
                    
                    // Zapisz do company data
                    const settingsWrapper = await window.electronAPI.getSettings();
                    const settings = settingsWrapper?.settings || {};
                    if (!settings.fiscal) settings.fiscal = {};
                    if (!settings.fiscal.companyData) settings.fiscal.companyData = {};
                    
                    settings.fiscal.companyData.bgoNumber = `EAH ${eahValue}`;
                    
                    await window.electronAPI.saveSettings(settings);
                    await window.electronAPI.saveCompanyData({
                        bgoNumber: `EAH ${eahValue}`,
                        eahNumber: eahValue
                    });
                    
                    // Odśwież dane
                    connectionData.printerId = eahValue;
                    
                    // WAŻNE: Synchronizuj z AppState.settings.europlatform.printerId
                    if (window.AppState && window.AppState.settings) {
                        if (!window.AppState.settings.europlatform) {
                            window.AppState.settings.europlatform = {};
                        }
                        window.AppState.settings.europlatform.printerId = eahValue;
                        console.log('[EuroplatformStatus] ✅ PrinterID zsynchronizowany z AppState:', eahValue);
                    }
                    
                    addLog(`✓ Numer EAH zapisany: ${eahValue}`, 'success');
                    
                    // Odśwież UI
                    await refreshStatus();
                } catch (error) {
                    console.error('[EuroplatformStatus] Błąd zapisywania EAH:', error);
                    addLog('✗ Błąd zapisywania numeru EAH', 'error');
                } finally {
                    saveEahBtn.disabled = false;
                    saveEahBtn.innerHTML = '<i class="fas fa-save"></i> Zapisz';
                }
            });
        }

        // === ZAPISYWANIE PIN ===
        const savePinBtn = document.getElementById('ep-save-pin-btn');
        if (savePinBtn) {
            savePinBtn.addEventListener('click', async () => {
                const pinInputEl = document.getElementById('ep-pin-input');
                if (!pinInputEl) return;
                
                const pinValue = pinInputEl.value.trim();
                if (!pinValue || pinValue.length === 0) {
                    addLog('⚠ PIN nie może być pusty', 'warning');
                    return;
                }
                
                if (pinValue.length !== 6 || !/^\d{6}$/.test(pinValue)) {
                    addLog('⚠ PIN musi składać się z dokładnie 6 cyfr', 'warning');
                    return;
                }
                
                try {
                    savePinBtn.disabled = true;
                    savePinBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Zapisywanie...';
                    
                    // Zapisz do settings
                    const settingsWrapper = await window.electronAPI.getSettings();
                    const settings = settingsWrapper?.settings || {};
                    if (!settings.europlatform) settings.europlatform = {};
                    
                    settings.europlatform.pin = pinValue;
                    
                    await window.electronAPI.saveSettings(settings);
                    
                    // Odśwież dane
                    connectionData.pin = pinValue;
                    
                    addLog(`✓ PIN Dealera zapisany: ${pinValue}`, 'success');
                    
                    // Odśwież UI
                    await refreshStatus();
                } catch (error) {
                    console.error('[EuroplatformStatus] Błąd zapisywania PIN:', error);
                    addLog('✗ Błąd zapisywania PIN', 'error');
                } finally {
                    savePinBtn.disabled = false;
                    savePinBtn.innerHTML = '<i class="fas fa-save"></i> Zapisz';
                }
            });
        }

        // === REJESTRACJA - SKRÓCONY FORMULARZ ===
        // (tylko dla niezarejestrowanych stanowisk)
        
        const registerStationBtn = document.getElementById('ep-register-station-btn');
        if (registerStationBtn) {
            registerStationBtn.addEventListener('click', () => registerStation());
        }

        // === INPUTY - LIVE UPDATE + WALIDACJA ===
        const eahInput = document.getElementById('ep-eah-number');
        const locationInput = document.getElementById('ep-location-id');
        const posNumInput = document.getElementById('ep-pos-num');
        const pinInput = document.getElementById('ep-pin');
        
        function validateAndEnableButton() {
            if (!registerStationBtn) return;
            
            const eah = eahInput && eahInput.value ? eahInput.value.trim() : '';
            const location = locationInput && locationInput.value ? locationInput.value.trim() : '';
            const posNum = posNumInput && posNumInput.value ? posNumInput.value.trim() : '';
            const pin = pinInput && pinInput.value ? pinInput.value.trim() : '';
            
            // Włącz przycisk tylko gdy wszystkie wymagane pola są wypełnione
            // EAH musi mieć 12 cyfr, Lokacja min 1, POS min 1, PIN musi mieć 6 cyfr
            const isValid = eah.length === 12 && 
                            location.length > 0 && 
                            posNum.length > 0 && 
                            pin.length === 6;
            
            registerStationBtn.disabled = !isValid;
            
            // Aktualizuj podgląd MPUID
            if (typeof updateFullMpuidPreview === 'function') {
                updateFullMpuidPreview();
            }
        }
        
        if (eahInput) {
            eahInput.addEventListener('input', () => {
                // Tylko cyfry
                eahInput.value = eahInput.value.replace(/\D/g, '');
                connectionData.printerId = eahInput.value.trim();
                validateAndEnableButton();
            });
        }

        if (locationInput) {
            locationInput.addEventListener('input', () => {
                connectionData.locationId = locationInput.value.trim();
                validateAndEnableButton();
            });
        }

        if (posNumInput) {
            posNumInput.addEventListener('input', () => {
                // Tylko cyfry
                posNumInput.value = posNumInput.value.replace(/\D/g, '');
                connectionData.posNum = posNumInput.value.trim();
                validateAndEnableButton();
            });
        }

        if (pinInput) {
            pinInput.addEventListener('input', () => {
                // Tylko cyfry
                pinInput.value = pinInput.value.replace(/\D/g, '');
                connectionData.pin = pinInput.value.trim();
                validateAndEnableButton();
            });
        }

        // Pierwsze sprawdzenie przy załadowaniu (tylko jeśli elementy istnieją)
        if (eahInput || locationInput || posNumInput || pinInput) {
            validateAndEnableButton();
        }

        // === RADSRV ===
        const startRadsrvBtn = document.getElementById('ep-start-radsrv-btn');
        if (startRadsrvBtn) {
            startRadsrvBtn.addEventListener('click', () => startRadServ());
        }

        const restartRadsrvBtn = document.getElementById('ep-restart-radsrv-btn');
        if (restartRadsrvBtn) {
            restartRadsrvBtn.addEventListener('click', () => restartRadServ());
        }

        const stopRadsrvBtn = document.getElementById('ep-stop-radsrv-btn');
        if (stopRadsrvBtn) {
            stopRadsrvBtn.addEventListener('click', () => stopRadServ());
        }

        const fixHostsBtn = document.getElementById('ep-fix-hosts-btn');
        if (fixHostsBtn) {
            fixHostsBtn.addEventListener('click', () => fixHostsFile());
        }

        // === LOGI ===
        const clearLogsBtn = document.getElementById('ep-clear-logs');
        if (clearLogsBtn) {
            clearLogsBtn.addEventListener('click', () => clearLogs());
        }

        // === USTAWIENIA - KARTY LOJALNOŚCIOWE ===
        // Usunięto - przeniesiono do osobnego kafelka
    }

    /**
     * Funkcja pomocnicza do zapisu ustawień lojalnościowych
     * (Usunięta - przeniesiona do LoyaltyCardsSettingsModule)
     */
    async function saveLoyaltySettings(isGlobalSave = false) {
        // Funkcja nieużywana
    }

    /**
     * Sprawdź status połączenia z RadServ
     * 
     * UWAGA: Ta funkcja NIE nadpisuje danych z pliku konfiguracyjnego!
     * Dane z pliku europlatform-config.json mają PRIORYTET.
     * Diagnostyka tylko uzupełnia brakujące dane i aktualizuje status połączenia.
     */
    async function checkConnectionStatus() {
        addLog('Sprawdzanie połączenia z RadServ...', 'info');
        
        try {
            if (typeof RadSrvClient === 'undefined') {
                throw new Error('RadSrvClient nie jest załadowany');
            }

            addLog('Wywołuję RadSrvClient.checkConnection()...', 'info');
            const status = await RadSrvClient.checkConnection();
            
            console.log('[EuroplatformStatus] Status z checkConnection:', status);
            addLog(`Status available: ${status.available}`, 'info');
            
            if (status.available) {
                // RadServ odpowiada - STATUS POŁĄCZONO
                // Aktualizuj TYLKO status połączenia, NIE dane konfiguracyjne
                connectionData.isConnected = true;
                connectionData.lastSyncTime = Date.now();
                
                // Wersja RadServ - aktualizuj jeśli brak
                if (!connectionData.radsrvVersion || connectionData.radsrvVersion === 'N/A') {
                    connectionData.radsrvVersion = status.version || 'N/A';
                }
                
                // Status rejestracji - aktualizuj jeśli RadServ potwierdza
                if (status.isRegistered) {
                    connectionData.isRegistered = true;
                }
                
                addLog(`✓ RadServ v${connectionData.radsrvVersion}`, 'success');
                addLog(`✓ Stan rejestracji: ${connectionData.isRegistered ? 'Zarejestrowane' : 'Niezarejestrowane'}`, connectionData.isRegistered ? 'success' : 'warning');
                
                updateStatusIndicator(true);
                updateStatusDetails();
                
                // NIE zapisuj automatycznie - dane z pliku są priorytetem
                // await saveConnectionData();
                
                // Pobierz diagnostykę tylko dla UZUPEŁNIENIA brakujących danych
                addLog('Pobieranie diagnostyki (tylko uzupełnienie brakujących)...', 'info');
                const diag = await RadSrvClient.getFullDiagnostics();
                
                console.log('[EuroplatformStatus] Diagnostyka:', diag);
                console.log('[EuroplatformStatus] Aktualne connectionData:', connectionData);
                
                if (diag && !diag.error) {
                    let dataUpdated = false;
                    
                    // UZUPEŁNIJ tylko BRAKUJĄCE dane - NIE nadpisuj istniejących!
                    
                    // MCUID - uzupełnij tylko jeśli brak (NIE nadpisuj zerami!)
                    if (!connectionData.mcuid && diag.mcuid && diag.mcuid !== '000000000000000000000000') {
                        connectionData.mcuid = diag.mcuid;
                        addLog(`✓ MCUID uzupełniony z diagnostyki: ${diag.mcuid}`, 'success');
                        dataUpdated = true;
                    } else if (connectionData.mcuid) {
                        addLog(`ℹ MCUID z pliku: ${connectionData.mcuid}`, 'info');
                    }
                    
                    // MPUID - uzupełnij tylko jeśli brak (NIE nadpisuj zerami!)
                    if (!connectionData.mpuid && diag.mpuid && diag.mpuid !== '000000000000000000000000') {
                        connectionData.mpuid = diag.mpuid;
                        addLog(`✓ MPUID uzupełniony z diagnostyki: ${diag.mpuid}`, 'success');
                        dataUpdated = true;
                    } else if (!connectionData.mpuid && diag.mcuid && diag.mcuid !== '000000000000000000000000') {
                        connectionData.mpuid = diag.mcuid;
                        addLog(`✓ MPUID (z MCUID): ${diag.mcuid}`, 'info');
                        dataUpdated = true;
                    } else if (connectionData.mpuid) {
                        addLog(`ℹ MPUID z pliku: ${connectionData.mpuid}`, 'info');
                    }
                    
                    // locationId - uzupełnij tylko jeśli brak
                    if (!connectionData.locationId && diag.locationId) {
                        connectionData.locationId = diag.locationId;
                        addLog(`✓ ID Lokacji uzupełniony z diagnostyki: ${diag.locationId}`, 'success');
                        dataUpdated = true;
                    } else if (connectionData.locationId) {
                        addLog(`ℹ ID Lokacji z pliku: ${connectionData.locationId}`, 'info');
                    }
                    
                    // posNum - uzupełnij tylko jeśli brak
                    if (!connectionData.posNum && diag.posNum) {
                        connectionData.posNum = diag.posNum;
                        addLog(`✓ Nr stanowiska uzupełniony z diagnostyki: ${diag.posNum}`, 'success');
                        dataUpdated = true;
                    } else if (connectionData.posNum) {
                        addLog(`ℹ Nr stanowiska z pliku: ${connectionData.posNum}`, 'info');
                    }
                    
                    // environment - uzupełnij tylko jeśli brak
                    if (!connectionData.environment && diag.environment) {
                        connectionData.environment = diag.environment;
                        dataUpdated = true;
                    }
                    
                    // radsrvVersion - uzupełnij tylko jeśli brak
                    if ((!connectionData.radsrvVersion || connectionData.radsrvVersion === 'N/A') && diag.radsrvVersion) {
                        connectionData.radsrvVersion = diag.radsrvVersion;
                        dataUpdated = true;
                    }
                    
                    // Dane detalisty - uzupełnij tylko jeśli brak
                    if (!connectionData.retailerName && diag.retailerName) {
                        connectionData.retailerName = diag.retailerName;
                        addLog(`✓ Nazwa firmy uzupełniona: ${diag.retailerName}`, 'success');
                        dataUpdated = true;
                    }
                    if (!connectionData.retailerAddress && diag.retailerAddress) {
                        connectionData.retailerAddress = diag.retailerAddress;
                        dataUpdated = true;
                    }
                    if (!connectionData.retailerCity && diag.retailerCity) {
                        connectionData.retailerCity = diag.retailerCity;
                        dataUpdated = true;
                    }
                    
                    if (dataUpdated) {
                        addLog('ℹ Uzupełniono brakujące dane z diagnostyki', 'info');
                        await saveConnectionData();
                    }
                    
                    updateStatusDetails();
                } else {
                    addLog(`ℹ Diagnostyka nie zwróciła danych - używam danych z pliku`, 'info');
                }
            } else {
                throw new Error(status.error || 'Brak odpowiedzi z RadServ');
            }
        } catch (error) {
            connectionData.isConnected = false;
            updateStatusIndicator(false);
            addLog(`✗ Błąd połączenia: ${error.message}`, 'error');
            console.error('[EuroplatformStatus] Błąd:', error);
        }
    }

    /**
     * Aktualizuj wskaźnik statusu
     */
    function updateStatusIndicator(isConnected) {
        const indicator = document.getElementById('ep-connection-indicator');
        const statusText = document.getElementById('ep-connection-status');
        
        if (indicator) {
            indicator.className = `ep-status-indicator ${isConnected ? 'connected' : 'disconnected'}`;
        }
        
        if (statusText) {
            statusText.textContent = isConnected ? 'Połączony z RadServ' : 'Brak połączenia';
        }
    }

    /**
     * Aktualizuj szczegóły statusu
     */
    function updateStatusDetails() {
        // Wersja RadServ (zakładka Status - display)
        const versionDisplayEl = document.getElementById('ep-radsrv-version-display');
        if (versionDisplayEl) {
            versionDisplayEl.textContent = connectionData.radsrvVersion || 'N/A';
        }

        // Ostatnia synchronizacja (zakładka Status - display)
        const lastSyncDisplayEl = document.getElementById('ep-last-sync-display');
        if (lastSyncDisplayEl) {
            lastSyncDisplayEl.textContent = formatLastSync();
        }

        // MCUID (zakładka Status - display)
        const mcuidDisplayEl = document.getElementById('ep-mcuid-display');
        if (mcuidDisplayEl) {
            mcuidDisplayEl.textContent = connectionData.mcuid || 'Brak';
        }

        // MPUID (zakładka Status - display)
        const mpuidDisplayEl = document.getElementById('ep-mpuid-display');
        if (mpuidDisplayEl) {
            mpuidDisplayEl.textContent = connectionData.mpuid || 'Nie wygenerowano';
        }

        // Numer stanowiska (zakładka Status - display)
        const posNumDisplayEl = document.getElementById('ep-pos-num-display');
        if (posNumDisplayEl) {
            posNumDisplayEl.textContent = connectionData.posNum || '-';
        }

        // Status połączenia (zakładka Status - display)
        const connectionDisplayEl = document.getElementById('ep-connection-status-display');
        if (connectionDisplayEl) {
            connectionDisplayEl.textContent = connectionData.isConnected ? 'Aktywne' : 'Brak połączenia';
            connectionDisplayEl.className = `ep-value ${connectionData.isConnected ? 'success' : 'danger'}`;
        }

        // Stan rejestracji (zakładka Status - display)
        const registrationDisplayEl = document.getElementById('ep-registration-status');
        if (registrationDisplayEl) {
            registrationDisplayEl.textContent = connectionData.isRegistered ? '✓ Zarejestrowane' : '✗ Niezarejestrowane';
            registrationDisplayEl.className = `ep-value ${connectionData.isRegistered ? 'success' : 'danger'}`;
        }

        // MCUID (zakładka Rejestracja - input)
        const mcuidEl = document.getElementById('ep-mcuid');
        if (mcuidEl) {
            mcuidEl.value = connectionData.mcuid || '';
        }

        // MPUID (zakładka Rejestracja - input)
        const mpuidEl = document.getElementById('ep-mpuid');
        if (mpuidEl) {
            mpuidEl.value = connectionData.mpuid || '';
        }

        // Location ID (zakładka Rejestracja - input)
        const locationEl = document.getElementById('ep-location-id');
        if (locationEl) {
            locationEl.value = connectionData.locationId || '';
        }

        // POS Number
        const posNumEl = document.getElementById('ep-pos-num');
        if (posNumEl) {
            posNumEl.value = connectionData.posNum || '';
        }

        // Vendor Code - zawsze INSFT
        const vendorCodeEl = document.getElementById('ep-vendor-code');
        if (vendorCodeEl) {
            vendorCodeEl.value = 'INSFT';
            connectionData.vendorCode = 'INSFT';
        }

        // Environment - zawsze EP/PROD
        connectionData.environment = 'EP/PROD';

        // Status rejestracji
        const statusBadges = document.querySelectorAll('.ep-status-badge');
        statusBadges.forEach(badge => {
            badge.className = `ep-status-badge ${connectionData.isRegistered ? 'registered' : 'not-registered'}`;
            badge.textContent = connectionData.isRegistered ? '✓ Zarejestrowany' : '✗ Niezarejestrowany';
        });

        // Przyciski
        const loginBtn = document.getElementById('ep-login-btn');
        const logoutBtn = document.getElementById('ep-logout-btn');
        
        if (loginBtn) {
            loginBtn.disabled = !connectionData.isRegistered;
        }
        
        if (logoutBtn) {
            logoutBtn.disabled = !connectionData.isConnected;
        }
        
        // === DANE KONFIGURACYJNE (zakładka Status) ===
        const configEahEl = document.getElementById('ep-config-eah');
        if (configEahEl) {
            configEahEl.textContent = connectionData.printerId || 'Nie ustawiono';
        }
        
        const configLocationEl = document.getElementById('ep-config-location');
        if (configLocationEl) {
            configLocationEl.textContent = connectionData.locationId || 'Nie ustawiono';
        }
        
        const configPinEl = document.getElementById('ep-config-pin');
        if (configPinEl) {
            configPinEl.textContent = connectionData.pin ? '•'.repeat(connectionData.pin.length) : 'Nie ustawiono';
        }
        
        const configTokenEl = document.getElementById('ep-config-token');
        if (configTokenEl) {
            configTokenEl.textContent = connectionData.token ? '✓ Zapisany' : '✗ Brak';
            configTokenEl.className = `ep-value ${connectionData.token ? 'success' : 'danger'}`;
        }
    }

    /**
     * Formatuj czas ostatniej synchronizacji
     */
    function formatLastSync() {
        if (!connectionData.lastSyncTime) {
            return 'Nigdy';
        }
        
        const date = new Date(connectionData.lastSyncTime);
        return date.toLocaleString('pl-PL');
    }

    /**
     * Aktualizuj dane z inputów
     */
    function updateConnectionDataFromInputs() {
        const printerIdEl = document.getElementById('ep-printer-id');
        const locationEl = document.getElementById('ep-location-id');
        const posNumEl = document.getElementById('ep-pos-num');
        const pinEl = document.getElementById('ep-pin');

        if (printerIdEl) connectionData.printerId = printerIdEl.value.trim();
        if (locationEl) connectionData.locationId = locationEl.value.trim();
        if (posNumEl) connectionData.posNum = posNumEl.value.trim() || '1';
        if (pinEl) connectionData.pin = pinEl.value.trim();
        
        // Vendor Code zawsze INSFT
        connectionData.vendorCode = 'INSFT';
        
        // Środowisko zawsze EP/PROD
        connectionData.environment = 'EP/PROD';
        
        // Synchronizuj PrinterID z AppState
        if (connectionData.printerId && window.AppState && window.AppState.settings) {
            if (!window.AppState.settings.europlatform) {
                window.AppState.settings.europlatform = {};
            }
            window.AppState.settings.europlatform.printerId = connectionData.printerId;
        }

        // Aktualizuj podgląd MPUID
        updateMpuidPreview();

        // Aktualizuj przyciski
        const registerBtn = document.getElementById('ep-register-btn');
        if (registerBtn) {
            registerBtn.disabled = !connectionData.printerId || !connectionData.locationId || !connectionData.posNum;
        }
    }

    /**
     * Zapisz konfigurację
     */
    async function saveConfiguration() {
        addLog('Zapisywanie konfiguracji...', 'info');
        
        updateConnectionDataFromInputs();
        await saveConnectionData();
        
        addLog('✓ Konfiguracja zapisana', 'success');
    }

    /**
     * Aktualizacja pełnego podglądu MPUID
     */
    function updateFullMpuidPreview() {
        const mpuidFullPreview = document.getElementById('ep-mpuid-full-preview');
        
        if (!mpuidFullPreview) return;
        
        const printerId = connectionData.printerId || '';
        const locationId = connectionData.locationId || '';
        const posNum = connectionData.posNum || '';
        
        if (printerId && locationId && posNum && printerId.length === 12) {
            // Format: {EAH:12}{Lokacja:6}{Stanowisko:4} = 22 cyfry
            const printerIdPadded = printerId.padStart(12, '0');
            const locationPadded = locationId.padStart(6, '0');
            const posPadded = posNum.padStart(4, '0');
            const fullMpuid = `${printerIdPadded}${locationPadded}${posPadded}`;
            mpuidFullPreview.value = fullMpuid;
            mpuidFullPreview.classList.remove('error');
        } else {
            let missing = [];
            if (!printerId || printerId.length !== 12) missing.push('EAH (12 cyfr)');
            if (!locationId) missing.push('ID Lokacji');
            if (!posNum) missing.push('Numer Stanowiska');
            
            mpuidFullPreview.value = missing.length > 0 ? `Oczekiwanie na: ${missing.join(', ')}` : 'Uzupełnij dane';
            mpuidFullPreview.classList.add('error');
        }
    }

    /**
     * Przejście do określonego kroku wizarda
     */
    function goToWizardStep(step) {
        // Ukryj wszystkie kroki
        document.querySelectorAll('.ep-wizard-content').forEach(content => {
            content.classList.add('hidden');
        });
        
        // Pokaż wybrany krok
        const targetContent = document.querySelector(`[data-step-content="${step}"]`);
        if (targetContent) {
            targetContent.classList.remove('hidden');
        }
        
        // Aktualizuj nawigację
        document.querySelectorAll('.ep-wizard-step').forEach(stepEl => {
            const stepNum = parseInt(stepEl.dataset.step);
            stepEl.classList.remove('active', 'completed');
            
            if (stepNum === step) {
                stepEl.classList.add('active');
            } else if (stepNum < step) {
                stepEl.classList.add('completed');
            }
        });
    }

    /**
     * Aktualizacja podsumowania w kroku 3
     */
    function updateSummary() {
        const summaryEah = document.getElementById('ep-summary-eah');
        const summaryLocation = document.getElementById('ep-summary-location');
        const summaryPos = document.getElementById('ep-summary-pos');
        const summaryPin = document.getElementById('ep-summary-pin');
        const summaryMpuid = document.getElementById('ep-summary-mpuid');
        
        if (summaryEah) summaryEah.textContent = connectionData.printerId || '-';
        if (summaryLocation) summaryLocation.textContent = connectionData.locationId || '-';
        if (summaryPos) summaryPos.textContent = connectionData.posNum || '-';
        if (summaryPin) summaryPin.textContent = connectionData.pin ? '******' : 'Nie ustawiono';
        
        if (summaryMpuid) {
            const printerIdPadded = (connectionData.printerId || '').padStart(12, '0');
            const locationPadded = (connectionData.locationId || '').padStart(6, '0');
            const posPadded = (connectionData.posNum || '').padStart(4, '0');
            summaryMpuid.textContent = `${printerIdPadded}${locationPadded}${posPadded}`;
        }
    }
    
    /**
     * Zarejestruj stanowisko (zgodnie z dokumentacją EUROPLATFORMA)
     */
    async function registerStation() {
        // Przełącz na zakładkę z logami
        document.querySelector('[data-tab="logs"]').click();
        
        addLog('🚀 Rozpoczynam rejestrację stanowiska...', 'info');
        
        // Walidacja danych wejściowych
        if (!connectionData.printerId) {
            addLog('✗ Brak numeru EAH', 'error');
            NotificationModule.error('Uzupełnij numer EAH (12 cyfr)');
            return;
        }
        
        if (connectionData.printerId.length !== 12 || !/^\d{12}$/.test(connectionData.printerId)) {
            addLog('✗ Nieprawidłowy format numeru EAH (wymagane 12 cyfr)', 'error');
            NotificationModule.error('Numer EAH musi składać się z dokładnie 12 cyfr');
            return;
        }
        
        if (!connectionData.locationId) {
            addLog('✗ Brak ID lokacji', 'error');
            NotificationModule.error('Uzupełnij ID lokacji');
            return;
        }
        
        if (!connectionData.posNum) {
            addLog('✗ Brak numeru stanowiska', 'error');
            NotificationModule.error('Uzupełnij numer stanowiska');
            return;
        }

        try {
            if (typeof RadSrvClient === 'undefined') {
                throw new Error('RadSrvClient nie jest załadowany');
            }

            addLog('📋 Dane rejestracji:', 'info');
            addLog(`  - Drukarka: ${connectionData.printerId}`, 'info');
            addLog(`  - Lokacja: ${connectionData.locationId}`, 'info');
            addLog(`  - Stanowisko: ${connectionData.posNum}`, 'info');
            addLog(`  - Vendor: ${connectionData.vendorCode}`, 'info');
            addLog(`  - PIN: ${connectionData.pin ? '****' : 'brak'}`, 'info');

            // Wywołaj rejestrację (zgodnie z dokumentacją - przez RadServ)
            const result = await RadSrvClient.registerStoreV2({
                printerId: connectionData.printerId,
                locationId: connectionData.locationId,
                posNum: connectionData.posNum,
                pin: connectionData.pin || null,
                vendorCode: 'INSFT' // Zawsze INSFT zgodnie z dokumentacją
            });

            if (result.success) {
                addLog('✅ Rejestracja zakończona sukcesem!', 'success');
                addLog(`  ✓ MPUID: ${result.mpuid}`, 'success');
                
                if (result.mcuid) {
                    addLog(`  ✓ MCUID: ${result.mcuid}`, 'success');
                }
                
                if (result.token) {
                    addLog(`  ✓ Token JWT otrzymany`, 'success');
                }
                
                if (result.cryptoKey) {
                    addLog(`  ✓ Klucz kryptograficzny otrzymany`, 'success');
                }
                
                // Zapisz wszystkie dane
                connectionData.mpuid = result.mpuid;
                connectionData.mcuid = result.mcuid || connectionData.mcuid;
                connectionData.token = result.token || connectionData.token;
                connectionData.cryptoKey = result.cryptoKey || connectionData.cryptoKey;
                connectionData.isRegistered = !!result.mcuid;
                
                await saveConnectionData();
                updateStatusDetails();
                
                // Odśwież UI aby pokazać nowy stan (zarejestrowany)
                const container = document.getElementById('europlatform-settings-content');
                if (container) {
                    renderUI(container);
                    addLog('✓ Interfejs zaktualizowany', 'success');
                }
                
                // Zapisz token i klucz do plików per stanowisko (przez backend)
                if (result.token && result.cryptoKey) {
                    addLog('💾 Zapisuję token i klucz do plików stanowiska...', 'info');
                    
                    try {
                        await window.electronAPI.saveEuroplatformCredentials({
                            stationNumber: connectionData.posNum,
                            token: result.token,
                            cryptoKey: result.cryptoKey,
                            mpuid: result.mpuid
                        });
                        
                        addLog('  ✓ Token i klucz zapisane', 'success');
                    } catch (saveError) {
                        addLog(`  ⚠ Błąd zapisu plików: ${saveError.message}`, 'warning');
                    }
                }
                
                // Restart RadServ aby załadować nową konfigurację
                addLog('🔄 Restartuję RadServ (ok. 20 sekund)...', 'info');
                await restartRadServ();
                
                // Poczekaj na restart i sprawdź połączenie
                addLog('⏳ Czekam na restart RadServ...', 'info');
                setTimeout(async () => {
                    addLog('🔍 Sprawdzam status po restarcie...', 'info');
                    await checkConnectionStatus();
                    
                    if (connectionData.isRegistered) {
                        NotificationModule.success('Stanowisko zarejestrowane pomyślnie!', 'Sukces');
                    }
                }, 20000); // 20 sekund zgodnie z dokumentacją
                
            } else {
                throw new Error(result.error || 'Nieznany błąd rejestracji');
            }
        } catch (error) {
            addLog(`❌ Błąd rejestracji: ${error.message}`, 'error');
            console.error('[EuroplatformStatus] Błąd rejestracji:', error);
            NotificationModule.error(`Błąd rejestracji: ${error.message}`);
        }
    }

    /**
     * Zaloguj do RadServ
     */
    async function loginToRadServ() {
        addLog('Logowanie do RadServ...', 'info');
        
        try {
            await checkConnectionStatus();
            
            if (connectionData.isConnected) {
                addLog('✓ Zalogowano pomyślnie', 'success');
            }
        } catch (error) {
            addLog(`✗ Błąd logowania: ${error.message}`, 'error');
        }
    }

    /**
     * Wyloguj z RadServ
     */
    async function logoutFromRadServ() {
        addLog('Wylogowywanie z RadServ...', 'info');
        
        connectionData.isConnected = false;
        updateStatusIndicator(false);
        stopStatusMonitoring();
        
        addLog('✓ Wylogowano', 'success');
    }

    /**
     * Uruchom diagnostykę
     */
    async function runDiagnostics() {
        addLog('=== DIAGNOSTYKA ROZPOCZĘTA ===', 'info');
        
        try {
            // Sprawdź usługę RadServ
            addLog('Sprawdzanie usługi RadServ...', 'info');
            await checkRadServService();
            
            if (typeof RadSrvClient === 'undefined') {
                throw new Error('RadSrvClient nie jest załadowany');
            }

            // Sprawdź połączenie
            addLog('Sprawdzanie połączenia...', 'info');
            const connection = await RadSrvClient.checkConnection();
            
            if (connection.available) {
                addLog(`✓ RadServ dostępny (v${connection.version})`, 'success');
                addLog(`  - Liczba promocji: ${connection.promotionsCount || 0}`, 'info');
                addLog(`  - Uptime: ${connection.uptime || 'N/A'}`, 'info');
            } else {
                addLog(`✗ RadServ niedostępny: ${connection.error}`, 'error');
            }

            // Pobierz pełną diagnostykę
            addLog('Pobieranie pełnej diagnostyki...', 'info');
            const diagnostics = await RadSrvClient.getFullDiagnostics();
            
            if (diagnostics.mcuid) {
                addLog(`MCUID: ${diagnostics.mcuid}`, 'info');
                addLog(`Środowisko: ${diagnostics.environment}`, 'info');
                addLog(`Status: ${diagnostics.isRegistered ? 'Zarejestrowany' : 'Niezarejestrowany'}`, 'info');
                
                // Aktualizuj dane
                connectionData.mcuid = diagnostics.mcuid;
                connectionData.mpuid = diagnostics.mpuid || diagnostics.mcuid; // Użyj MCUID jako MPUID jeśli nie znaleziono
                connectionData.isRegistered = diagnostics.isRegistered;
                connectionData.environment = diagnostics.environment;
                
                if (diagnostics.radsrvVersion) {
                    connectionData.radsrvVersion = diagnostics.radsrvVersion;
                    addLog(`✓ Wersja RadServ: ${diagnostics.radsrvVersion}`, 'info');
                }
                
                // Automatycznie wypełnij numer stanowiska z ostatnich 2 cyfr MCUID
                if (diagnostics.mcuid && diagnostics.mcuid.length >= 2) {
                    const posNumFromMcuid = diagnostics.mcuid.slice(-2);
                    connectionData.posNum = parseInt(posNumFromMcuid, 10).toString();
                    addLog(`✓ Numer stanowiska z MCUID: ${connectionData.posNum}`, 'info');
                }
                
                await saveConnectionData();
                updateStatusDetails();
            } else {
                addLog('⚠ Brak danych MCUID w diagnostyce', 'warning');
            }
            
        } catch (error) {
            addLog(`✗ Błąd diagnostyki: ${error.message}`, 'error');
        }
        
        addLog('=== DIAGNOSTYKA ZAKOŃCZONA ===', 'info');
    }

    /**
     * Sprawdź status usługi RadServ
     */
    async function checkRadServService() {
        try {
            if (typeof RADSRVInstallerModule === 'undefined') {
                addLog('⚠ Moduł RADSRVInstallerModule nie jest dostępny', 'warning');
                return;
            }

            const status = await RADSRVInstallerModule.checkRADSRVService();
            
            const statusEl = document.getElementById('ep-radsrv-service-status');
            if (statusEl) {
                if (status.running) {
                    statusEl.innerHTML = '<span style="color: #38a169;">✓ Uruchomiony</span>';
                } else if (status.installed) {
                    statusEl.innerHTML = '<span style="color: #ed8936;">⚠ Zatrzymany</span>';
                } else {
                    statusEl.innerHTML = '<span style="color: #e53e3e;">✗ Nie zainstalowany</span>';
                }
            }

            if (status.running) {
                addLog('✓ Usługa RadServ jest uruchomiona', 'success');
                
                // Jeśli usługa działa, sprawdź połączenie HTTP i plik hosts
                await checkHostsFile();
                await checkHttpConnection();
            } else if (status.installed) {
                addLog('⚠ Usługa RadServ jest zatrzymana', 'warning');
            } else {
                addLog('✗ Usługa RadServ nie jest zainstalowana', 'error');
            }
            
            return status;
        } catch (error) {
            addLog(`✗ Błąd sprawdzania usługi: ${error.message}`, 'error');
            return { installed: false, running: false };
        }
    }

    /**
     * Sprawdź plik hosts
     */
    async function checkHostsFile() {
        try {
            if (typeof RADSRVInstallerModule === 'undefined') {
                return;
            }

            const hostsStatus = await RADSRVInstallerModule.checkHostsFile();
            const hostsEl = document.getElementById('ep-radsrv-hosts-status');
            
            if (hostsEl) {
                if (hostsStatus.exists) {
                    hostsEl.innerHTML = '<span style="color: #38a169;">✓ Skonfigurowany</span>';
                    addLog('✓ Plik hosts zawiera wpis rad.mparagon.pl', 'success');
                } else {
                    hostsEl.innerHTML = '<span style="color: #e53e3e;">✗ Brak wpisu</span>';
                    addLog('✗ Plik hosts nie zawiera wpisu: 127.0.0.1 rad.mparagon.pl', 'error');
                    addLog('Uruchom Nexus jako Administrator i kliknij "Napraw plik hosts"', 'info');
                }
            }
            
            return hostsStatus;
        } catch (error) {
            addLog(`⚠ Nie można sprawdzić pliku hosts: ${error.message}`, 'warning');
            return { exists: false };
        }
    }

    /**
     * Sprawdź połączenie HTTP z RadServ
     */
    async function checkHttpConnection() {
        try {
            const httpEl = document.getElementById('ep-radsrv-http-status');
            
            if (typeof RadSrvClient === 'undefined') {
                if (httpEl) httpEl.innerHTML = '<span style="color: #ed8936;">⚠ Brak klienta</span>';
                return;
            }

            const connection = await RadSrvClient.checkConnection();
            
            if (httpEl) {
                if (connection.available) {
                    httpEl.innerHTML = '<span style="color: #38a169;">✓ Działa (v' + connection.version + ')</span>';
                    addLog(`✓ Połączenie HTTP z RadServ OK (v${connection.version})`, 'success');
                } else {
                    httpEl.innerHTML = '<span style="color: #e53e3e;">✗ Brak odpowiedzi</span>';
                    addLog('✗ RadServ nie odpowiada na https://rad.mparagon.pl:10443', 'error');
                }
            }
            
            return connection;
        } catch (error) {
            const httpEl = document.getElementById('ep-radsrv-http-status');
            if (httpEl) httpEl.innerHTML = '<span style="color: #e53e3e;">✗ Błąd</span>';
            addLog(`✗ Błąd połączenia HTTP: ${error.message}`, 'error');
            return { available: false };
        }
    }

    /**
     * Sprawdź status usługi RadServ
     */
    async function checkRadSrvStatus() {
        addLog('Sprawdzanie statusu usługi RadServ...', 'info');
        
        const serviceStatusEl = document.getElementById('ep-radsrv-service-status');
        const httpStatusEl = document.getElementById('ep-radsrv-http-status');
        const hostsStatusEl = document.getElementById('ep-radsrv-hosts-status');
        
        try {
            // Sprawdź usługę Windows
            const serviceStatus = await window.electronAPI.checkRadSrvService();
            if (serviceStatusEl) {
                serviceStatusEl.textContent = serviceStatus.isRunning ? '✓ Uruchomiona' : '✗ Zatrzymana';
                serviceStatusEl.className = `ep-value ${serviceStatus.isRunning ? 'success' : 'danger'}`;
            }
            
            // Sprawdź połączenie HTTP
            if (typeof RadSrvClient !== 'undefined') {
                const connectionStatus = await RadSrvClient.checkConnection();
                if (httpStatusEl) {
                    httpStatusEl.textContent = connectionStatus.available ? '✓ Aktywne' : '✗ Brak połączenia';
                    httpStatusEl.className = `ep-value ${connectionStatus.available ? 'success' : 'danger'}`;
                }
            }
            
            // Sprawdź plik hosts
            const hostsStatus = await window.electronAPI.checkHostsFile();
            if (hostsStatusEl) {
                hostsStatusEl.textContent = hostsStatus.isCorrect ? '✓ Poprawny' : '✗ Wymaga naprawy';
                hostsStatusEl.className = `ep-value ${hostsStatus.isCorrect ? 'success' : 'danger'}`;
            }
            
            addLog('✓ Status sprawdzony', 'success');
        } catch (error) {
            addLog(`✗ Błąd sprawdzania statusu: ${error.message}`, 'error');
        }
    }

    /**
     * Uruchom RadServ
     */
    async function startRadServ() {
        addLog('Uruchamianie RadServ...', 'info');
        
        try {
            if (typeof RADSRVInstallerModule === 'undefined') {
                throw new Error('Moduł RADSRVInstallerModule nie jest dostępny');
            }

            const result = await RADSRVInstallerModule.startRADSRVService();
            
            if (result.success) {
                addLog('✓ Usługa RadServ uruchomiona', 'success');
                addLog('⏳ Czekam 5 sekund na pełne uruchomienie...', 'info');
                
                // Poczekaj 5 sekund na pełne uruchomienie RadServ
                setTimeout(async () => {
                    addLog('Sprawdzam status usługi...', 'info');
                    await checkRadServService();
                    
                    addLog('Sprawdzam połączenie z RadServ...', 'info');
                    await checkConnectionStatus();
                    
                    if (connectionData.isConnected) {
                        addLog('✓ RadServ gotowy do pracy!', 'success');
                    } else {
                        addLog('⚠ RadServ uruchomiony, ale nie odpowiada na porcie 10443', 'warning');
                        addLog('Sprawdź czy plik hosts zawiera: 127.0.0.1 rad.mparagon.pl', 'info');
                    }
                }, 5000);
                
            } else {
                // Sprawdź czy usługa już działa
                if (result.error && result.error.includes('already running')) {
                    addLog('ℹ Usługa RadServ już działa', 'info');
                    await checkRadServService();
                    await checkConnectionStatus();
                } else {
                    throw new Error(result.error || 'Nie udało się uruchomić RadServ');
                }
            }
        } catch (error) {
            addLog(`✗ Błąd uruchamiania: ${error.message}`, 'error');
        }
    }

    /**
     * Zrestartuj RadServ
     */
    async function restartRadServ() {
        addLog('Restartowanie RadServ...', 'info');
        
        try {
            if (typeof RadSrvClient === 'undefined') {
                throw new Error('RadSrvClient nie jest załadowany');
            }

            const result = await RadSrvClient.restartService();
            
            if (result.success) {
                addLog('✓ RadServ zrestartowany pomyślnie', 'success');
                
                // Poczekaj chwilę i sprawdź połączenie
                setTimeout(async () => {
                    await checkRadServService();
                    await checkConnectionStatus();
                }, 3000);
            } else {
                throw new Error(result.error || 'Nie udało się zrestartować RadServ');
            }
        } catch (error) {
            addLog(`✗ Błąd restartu: ${error.message}`, 'error');
        }
    }

    /**
     * Zatrzymaj RadServ
     */
    async function stopRadServ() {
        addLog('Zatrzymywanie RadServ...', 'info');
        
        try {
            if (typeof RADSRVInstallerModule === 'undefined') {
                throw new Error('Moduł RADSRVInstallerModule nie jest dostępny');
            }

            const result = await RADSRVInstallerModule.stopRADSRVService();
            
            if (result.success) {
                addLog('✓ RadServ zatrzymany', 'success');
                
                await checkRadServService();
                connectionData.isConnected = false;
                updateStatusIndicator(false);
            } else {
                throw new Error(result.error || 'Nie udało się zatrzymać RadServ');
            }
        } catch (error) {
            addLog(`✗ Błąd zatrzymywania: ${error.message}`, 'error');
        }
    }

    /**
     * Napraw plik hosts
     */
    async function fixHostsFile() {
        addLog('Naprawa pliku hosts...', 'info');
        
        try {
            if (typeof RADSRVInstallerModule === 'undefined') {
                throw new Error('Moduł RADSRVInstallerModule nie jest dostępny');
            }

            const result = await RADSRVInstallerModule.addHostsEntry();
            
            if (result.success) {
                addLog('✓ Plik hosts naprawiony pomyślnie', 'success');
                addLog('Dodano wpis: 127.0.0.1 rad.mparagon.pl', 'info');
                
                // Sprawdź ponownie
                await checkHostsFile();
            } else {
                throw new Error(result.error || 'Nie udało się naprawić pliku hosts');
            }
        } catch (error) {
            addLog(`✗ Błąd naprawy hosts: ${error.message}`, 'error');
            
            if (error.message.includes('EACCES') || error.message.includes('permission')) {
                addLog('⚠ Uruchom Nexus jako Administrator!', 'warning');
            }
        }
    }

    /**
     * Auto-logowanie przy starcie
     */
    async function autoLogin() {
        addLog('Auto-logowanie...', 'info');
        
        try {
            await checkConnectionStatus();
            
            if (connectionData.isConnected) {
                addLog('✓ Auto-logowanie zakończone pomyślnie', 'success');
            }
        } catch (error) {
            addLog(`⚠ Auto-logowanie nie powiodło się: ${error.message}`, 'warning');
        }
    }

    /**
     * Rozpocznij monitorowanie statusu
     */
    function startStatusMonitoring() {
        if (statusInterval) {
            clearInterval(statusInterval);
        }
        
        // Sprawdzaj status co 30 sekund
        statusInterval = setInterval(async () => {
            // Sprawdź usługę RadServ
            await checkRadServService();
            
            // Jeśli zarejestrowany, sprawdź połączenie
            if (connectionData.isRegistered && connectionData.mcuid) {
                await checkConnectionStatus();
            }
        }, 30000);
        
        // Aktualizuj zegar co sekundę
        if (clockInterval) {
            clearInterval(clockInterval);
        }
        
        clockInterval = setInterval(() => {
            const timeEl = document.getElementById('ep-current-time');
            if (timeEl) {
                timeEl.textContent = new Date().toLocaleTimeString('pl-PL');
            }
        }, 1000);
    }

    /**
     * Zatrzymaj monitorowanie statusu
     */
    function stopStatusMonitoring() {
        if (statusInterval) {
            clearInterval(statusInterval);
            statusInterval = null;
        }
        
        if (clockInterval) {
            clearInterval(clockInterval);
            clockInterval = null;
        }
    }

    /**
     * Dodaj wpis do logów
     */
    function addLog(message, type = 'info') {
        const logsContainer = document.getElementById('ep-log-output');
        if (!logsContainer) return;

        const logEntry = document.createElement('div');
        logEntry.className = `ep-log-entry ${type}`;
        
        const time = new Date().toLocaleTimeString('pl-PL');
        logEntry.innerHTML = `
            <span class="ep-log-time">${time}</span>
            <span class="ep-log-message">${message}</span>
        `;

        logsContainer.appendChild(logEntry);
        logsContainer.scrollTop = logsContainer.scrollHeight;

        console.log(`[EuroplatformStatus] ${message}`);
    }

    /**
     * Wyczyść logi
     */
    function clearLogs() {
        const logsContainer = document.getElementById('ep-log-output');
        if (logsContainer) {
            logsContainer.innerHTML = '';
            addLog('Logi wyczyszczone', 'info');
        }
    }

    /**
     * Cleanup przy zamykaniu
     */
    function cleanup() {
        // WAŻNE: Zapamiętaj wartości formularzy przed zamknięciem modala
        savedFormValues = saveCurrentFormValues();
        console.log('[EuroplatformStatus] Zapisano wartości formularzy przed zamknięciem:', savedFormValues);
        
        stopStatusMonitoring();
        isInitialized = false;
        currentContainer = null;
    }

    /**
     * Odśwież status - przeładuj dane i zaktualizuj UI
     */
    async function refreshStatus() {
        console.log('[EuroplatformStatus] Odświeżanie statusu...');
        
        // Pokaż wskaźnik ładowania
        const btn = document.querySelector('.ep-status-table-footer .ep-btn');
        if (btn) {
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Odświeżanie...';
            btn.disabled = true;
        }
        
        try {
            // Przeładuj dane
            await loadConnectionData();
            
            // Odśwież UI
            const container = document.querySelector('.ep-tab-content[data-tab="status"]');
            if (container) {
                container.innerHTML = renderStatusTab();
            }
            
            console.log('[EuroplatformStatus] ✓ Status odświeżony');
        } catch (error) {
            console.error('[EuroplatformStatus] Błąd odświeżania:', error);
        } finally {
            // Przywróć przycisk
            if (btn) {
                btn.innerHTML = '<i class="fas fa-sync-alt"></i> Odśwież dane';
                btn.disabled = false;
            }
        }
    }

    /**
     * Inicjalizuj nasłuchiwanie na zmiany w Firestore
     */
    let firestoreListenerUnsubscribe = null;
    
    async function initFirestoreListener() {
        try {
            if (!window.electronAPI || !window.electronAPI.firestoreListenDoc) {
                console.warn('[EuroplatformStatus] Firestore listener API niedostępne');
                return;
            }
            
            const firestorePath = await getEuroplatformFirestorePath();
            if (!firestorePath) {
                console.warn('[EuroplatformStatus] Brak ścieżki Firestore - pomijam nasłuchiwanie');
                return;
            }
            
            console.log('[EuroplatformStatus] 🎧 Uruchamiam nasłuchiwanie na zmiany w Firestore:', firestorePath);
            
            firestoreListenerUnsubscribe = await window.electronAPI.firestoreListenDoc(
                firestorePath,
                (europlatformData) => {
                    console.log('[EuroplatformStatus] 🔄 Otrzymano aktualizację z Firestore');
                    handleFirestoreUpdate(europlatformData);
                }
            );
        } catch (error) {
            console.error('[EuroplatformStatus] Błąd inicjalizacji listenera Firestore:', error);
        }
    }
    
    /**
     * Obsłuż aktualizację z Firestore
     * 
     * UWAGA: Firestore NIE nadpisuje głównych danych konfiguracyjnych!
     * Dane z pliku europlatform-config.json mają PRIORYTET.
     * Firestore może tylko UZUPEŁNIĆ brakujące dane lub zaktualizować credentials.
     */
    function handleFirestoreUpdate(europlatformData) {
        if (!europlatformData) {
            console.log('[EuroplatformStatus] 📥 Firestore: brak danych (null/undefined)');
            return;
        }
        
        console.log('[EuroplatformStatus] 🔥 Firestore update otrzymany');
        
        // KLUCZOWE POLA które NIE powinny być nadpisywane z Firestore
        // (mają priorytet z pliku konfiguracyjnego)
        const protectedFields = [
            'mcuid', 'mpuid', 'locationId', 'posNum', 'printerId',
            'retailerName', 'retailerAddress', 'retailerCity', 'environment', 'vendorCode'
        ];
        
        // Pola które MOGĄ być aktualizowane z Firestore (credentials, status)
        const updatableFields = ['token', 'cryptoKey', 'pin', 'isConnected', 'isRegistered', 'radsrvVersion'];
        
        let updatedKeys = [];
        
        Object.keys(europlatformData).forEach(key => {
            if (!connectionData.hasOwnProperty(key)) return;
            
            const oldValue = connectionData[key];
            const newValue = europlatformData[key];
            
            // Pomiń jeśli wartości są takie same
            if (oldValue === newValue) return;
            
            // Dla chronionych pól - tylko UZUPEŁNIJ jeśli brak wartości
            if (protectedFields.includes(key)) {
                if (!oldValue && newValue) {
                    connectionData[key] = newValue;
                    updatedKeys.push(`${key} (uzupełniony)`);
                    console.log(`[EuroplatformStatus] ✓ Uzupełniono ${key} z Firestore: ${newValue}`);
                } else if (oldValue) {
                    console.log(`[EuroplatformStatus] ℹ ${key} chroniony (z pliku: ${oldValue})`);
                }
            } 
            // Dla aktualizowalnych pól - zawsze aktualizuj
            else if (updatableFields.includes(key)) {
                connectionData[key] = newValue;
                updatedKeys.push(key);
            }
        });
        
        if (updatedKeys.length > 0) {
            console.log('[EuroplatformStatus] ✅ Firestore zaktualizował:', updatedKeys);
        } else {
            console.log('[EuroplatformStatus] ℹ Firestore - brak zmian (dane z pliku mają priorytet)');
        }
    }
    
    /**
     * Zatrzymaj nasłuchiwanie na zmiany w Firestore
     */
    function stopFirestoreListener() {
        if (firestoreListenerUnsubscribe) {
            firestoreListenerUnsubscribe();
            firestoreListenerUnsubscribe = null;
            console.log('[EuroplatformStatus] Zatrzymano nasłuchiwanie na zmiany w Firestore');
        }
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // NOWE: Dwukierunkowa synchronizacja z Nexus Portal
    // ═══════════════════════════════════════════════════════════════════════════
    
    let portalCommandsListenerUnsubscribe = null;
    
    /**
     * Inicjalizuj nasłuchiwanie na komendy z Nexus Portal
     * Portal wysyła komendy do ścieżki: europlatform_commands
     */
    async function initPortalCommandsListener() {
        try {
            if (!window.electronAPI || !window.electronAPI.firestoreListenDoc) {
                console.warn('[EuroplatformStatus] Portal commands listener API niedostępne');
                return;
            }
            
            const basePath = await getEuroplatformFirestorePath();
            if (!basePath) {
                console.warn('[EuroplatformStatus] Brak ścieżki Firestore - pomijam nasłuchiwanie komend');
                return;
            }
            
            // Ścieżka do komend: zamień settings/europlatform na europlatform_commands
            const commandsPath = basePath.replace('/settings/europlatform', '/europlatform_commands');
            
            console.log('[EuroplatformStatus] 📡 Uruchamiam nasłuchiwanie na komendy z Portalu:', commandsPath);
            
            portalCommandsListenerUnsubscribe = await window.electronAPI.firestoreListenDoc(
                commandsPath,
                async (commandData) => {
                    if (!commandData || commandData.processed === true) {
                        return; // Ignoruj przetworzone komendy
                    }
                    
                    console.log('[EuroplatformStatus] 📩 Otrzymano komendę z Portalu:', commandData.command);
                    await handlePortalCommand(commandData, commandsPath);
                }
            );
            
            console.log('[EuroplatformStatus] ✅ Nasłuchiwanie na komendy z Portalu uruchomione');
        } catch (error) {
            console.error('[EuroplatformStatus] Błąd inicjalizacji listenera komend:', error);
        }
    }
    
    /**
     * Obsłuż komendę z Nexus Portal
     */
    async function handlePortalCommand(commandData, commandsPath) {
        const { command, timestamp, source } = commandData;
        
        console.log(`[EuroplatformStatus] 🎯 Wykonuję komendę: ${command} (źródło: ${source}, czas: ${timestamp})`);
        
        try {
            switch (command) {
                case 'refreshData':
                    // Odśwież dane EuroPlatform i wyślij do Firestore
                    console.log('[EuroplatformStatus] 🔄 Odświeżanie danych na żądanie Portalu...');
                    await loadConnectionData();
                    await syncDataToPortal();
                    
                    if (window.NotificationModule) {
                        window.NotificationModule.success('Dane odświeżone z Portalu', 'EuroPlatform');
                    }
                    break;
                    
                case 'openBuffer':
                    // Otwórz modal bufora paragonów
                    console.log('[EuroplatformStatus] 📋 Otwieranie bufora paragonów na żądanie Portalu...');
                    
                    if (window.EuroplatformSettings && window.EuroplatformSettings.openBufferModal) {
                        window.EuroplatformSettings.openBufferModal();
                    } else if (typeof openReceiptBufferModal === 'function') {
                        openReceiptBufferModal();
                    } else {
                        // Fallback - otwórz modal europlatform i przełącz na zakładkę buffer
                        console.log('[EuroplatformStatus] Otwieranie modalu EuroPlatform z zakładką buffer...');
                        if (window.openModal) {
                            window.openModal('europlatform-settings-modal');
                        }
                    }
                    
                    if (window.NotificationModule) {
                        window.NotificationModule.info('Bufor paragonów otwarty z Portalu', 'EuroPlatform');
                    }
                    break;
                    
                default:
                    console.warn('[EuroplatformStatus] Nieznana komenda:', command);
            }
            
            // Oznacz komendę jako przetworzoną
            await markCommandAsProcessed(commandsPath);
            
        } catch (error) {
            console.error('[EuroplatformStatus] Błąd wykonywania komendy:', error);
        }
    }
    
    /**
     * Oznacz komendę jako przetworzoną w Firestore
     */
    async function markCommandAsProcessed(commandsPath) {
        try {
            if (window.electronAPI && window.electronAPI.syncToFirebase) {
                await window.electronAPI.syncToFirebase(commandsPath, {
                    processed: true,
                    processedAt: new Date().toISOString(),
                    processedBy: 'nexus_pos'
                });
                console.log('[EuroplatformStatus] ✅ Komenda oznaczona jako przetworzona');
            }
        } catch (error) {
            console.error('[EuroplatformStatus] Błąd oznaczania komendy:', error);
        }
    }
    
    /**
     * Synchronizuj aktualne dane do Portalu (Firestore)
     * Wywoływana po zmianie danych lub na żądanie
     */
    async function syncDataToPortal() {
        try {
            const firestorePath = await getEuroplatformFirestorePath();
            if (!firestorePath) {
                console.warn('[EuroplatformStatus] Brak ścieżki Firestore - nie można zsynchronizować do Portalu');
                return;
            }
            
            if (!window.electronAPI || !window.electronAPI.syncToFirebase) {
                console.warn('[EuroplatformStatus] API syncToFirebase niedostępne');
                return;
            }
            
            // WALIDACJA: Nie wysyłaj pustych credentials do Firestore!
            const ZERO_MPUID_SYNC = '000000000000000000000000';
            if (!connectionData.token || !connectionData.cryptoKey || 
                !connectionData.mpuid || connectionData.mpuid === ZERO_MPUID_SYNC) {
                console.warn('[EuroplatformStatus] ⚠️ Blokuję sync do Firestore - brak pełnych credentials');
                return;
            }
            
            // Przygotuj dane do wysłania
            const dataForPortal = {
                // Status połączenia
                isConnected: connectionData.isConnected || false,
                isRegistered: connectionData.isRegistered || false,
                
                // Dane identyfikacyjne
                mcuid: connectionData.mcuid || '',
                mpuid: connectionData.mpuid || '',
                locationId: connectionData.locationId || '',
                posNum: connectionData.posNum || '1',
                printerId: connectionData.printerId || '',
                vendorCode: connectionData.vendorCode || 'INSFT',
                
                // Środowisko
                environment: connectionData.environment || 'EP/PROD',
                radsrvVersion: connectionData.radsrvVersion || '3.5.2',
                
                // Token (tylko flaga, nie wartość)
                token: connectionData.token ? '[ZAPISANY]' : null,
                hasToken: !!connectionData.token,
                
                // Numerowanie
                dailyReportNumber: connectionData.dailyReportNumber || 552,
                printoutNumber: connectionData.printoutNumber || 1,
                receiptNumber: connectionData.receiptNumber || 1,
                
                // Timestamp ostatniej aktualizacji
                lastUpdate: new Date().toLocaleString('pl-PL', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit'
                }),
                lastUpdateTimestamp: new Date().toISOString()
            };
            
            console.log('[EuroplatformStatus] 📤 Synchronizuję dane do Portalu:', {
                path: firestorePath,
                isConnected: dataForPortal.isConnected,
                mcuid: dataForPortal.mcuid,
                locationId: dataForPortal.locationId,
                lastUpdate: dataForPortal.lastUpdate
            });
            
            await window.electronAPI.syncToFirebase(firestorePath, dataForPortal);
            console.log('[EuroplatformStatus] ✅ Dane zsynchronizowane do Portalu');
            
        } catch (error) {
            console.error('[EuroplatformStatus] ❌ Błąd synchronizacji do Portalu:', error);
        }
    }
    
    /**
     * Zatrzymaj nasłuchiwanie na komendy z Portalu
     */
    function stopPortalCommandsListener() {
        if (portalCommandsListenerUnsubscribe) {
            portalCommandsListenerUnsubscribe();
            portalCommandsListenerUnsubscribe = null;
            console.log('[EuroplatformStatus] Zatrzymano nasłuchiwanie na komendy z Portalu');
        }
    }

    /**
     * Oblicz promocje dla koszyka (Wrapper dla RadSrvClient)
     */
    let lastCalculationResult = null;

    /**
     * Oblicz koszyk (Wrapper dla RadSrvClient)
     */
    async function calculateBasket(cartItems, cardNumber = null) {
        // === SPRAWDZENIE CZY EUROPLATFORMA JEST WŁĄCZONA ===
        const europlatformSettings = window.AppState?.settings?.europlatform || {};
        if (europlatformSettings.operationEnabled === false) {
            console.log('[EuroplatformStatus] ⏸️ calculateBasket pominięty - działanie EuroPlatformy jest wyłączone');
            return { 
                success: false, 
                skipped: true, 
                reason: 'EuroPlatforma jest wyłączona',
                message: 'Działanie EuroPlatformy zostało wstrzymane w ustawieniach'
            };
        }
        
        console.log('[EuroplatformStatus] calculateBasket wywołany:', {
            isConnected: connectionData.isConnected,
            mpuid: connectionData.mpuid,
            mcuid: connectionData.mcuid,
            hasCryptoKey: !!connectionData.cryptoKey
        });
        
        // Reset poprzedniego wyniku
        lastCalculationResult = null;
        
        // Jeśli brak MPUID, spróbuj pobrać z diagnostyki RadServ
        if (!connectionData.mpuid && typeof RadSrvClient !== 'undefined') {
            console.log('[EuroplatformStatus] Brak MPUID, próbuję pobrać z diagnostyki...');
            try {
                const diag = await RadSrvClient.getFullDiagnostics();
                const diagMpuid = diag?.mpuid || diag?.mcuid;
                if (diag && diagMpuid && diagMpuid !== '000000000000000000000000') {
                    connectionData.mpuid = diagMpuid;
                    if (diag.mcuid && diag.mcuid !== '000000000000000000000000') {
                        connectionData.mcuid = diag.mcuid;
                    }
                    connectionData.isConnected = true;
                    connectionData.isRegistered = diag.isRegistered;
                    console.log('[EuroplatformStatus] ✓ Pobrano MPUID z diagnostyki:', connectionData.mpuid);
                    await saveConnectionData();
                }
            } catch (e) {
                console.warn('[EuroplatformStatus] Nie udało się pobrać diagnostyki:', e.message);
            }
        }
        
        // Fallback: Jeśli nadal brak MPUID, ale mamy MCUID, użyj MCUID jako MPUID
        if (!connectionData.mpuid && connectionData.mcuid) {
            connectionData.mpuid = connectionData.mcuid;
            console.log('[EuroplatformStatus] ⚠️ Używam MCUID jako MPUID (fallback):', connectionData.mpuid);
        }
        
        // === NOWE: Jeśli brak cryptoKey, załaduj z plików rad3 ===
        if (!connectionData.cryptoKey && window.electronAPI && window.electronAPI.loadEuroplatformCredentials) {
            console.log('[EuroplatformStatus] 🔐 Brak cryptoKey, próbuję załadować z plików rad3 dla POS:', connectionData.posNum);
            try {
                const credentialsResult = await window.electronAPI.loadEuroplatformCredentials(connectionData.posNum);
                if (credentialsResult.success && credentialsResult.cryptoKey) {
                    connectionData.cryptoKey = credentialsResult.cryptoKey;
                    if (credentialsResult.token) {
                        connectionData.token = credentialsResult.token;
                    }
                    console.log('[EuroplatformStatus] ✓ CryptoKey załadowany z plików rad3');
                } else {
                    console.warn('[EuroplatformStatus] ⚠ Brak plików credentials rad3 - szyfrowanie niedostępne');
                }
            } catch (credError) {
                console.warn('[EuroplatformStatus] ⚠ Błąd ładowania credentials:', credError.message);
            }
        }
        
        if (!connectionData.mpuid) {
            console.warn('[EuroplatformStatus] Brak MPUID - stanowisko nie jest zarejestrowane w EuroPlatform');
            return null;
        }

        console.log('[EuroplatformStatus] Obliczam koszyk dla', cartItems.length, 'pozycji. Karta:', cardNumber);

        // Mapowanie koszyka Nexusa na format EuroPlatform
        const items = cartItems.map(item => {
            // Obsługa struktury Nexus POS (item.product) oraz fallback
            const product = item.product || {};
            
            // Pobierz dane z product lub bezpośrednio z item (zależnie od struktury)
            const name = product.Nazwa || item.name || 'Towar';
            const price = product.Cena_Brutto_Calculated !== undefined ? product.Cena_Brutto_Calculated : (item.priceGross || 0);
            const quantity = item.quantity || 1;
            const ean = product.Kod_EAN || product.Kod_PLU || item.barcode || item.ean || '';
            const vat = product.Stawka_VAT || item.vatRate || "A";

            return {
                name: name,
                price: price,
                quantity: quantity,
                ean: ean,
                vat: vat,
                group: "1" 
            };
        });

        console.log('[EuroplatformStatus] Zmapowane pozycje:', items);

        try {
            if (typeof RadSrvClient === 'undefined') {
                throw new Error('RadSrvClient nie jest dostępny');
            }

            const result = await RadSrvClient.calculatePromotions(items, cardNumber, {
                mpuid: connectionData.mpuid,
                token: connectionData.token,
                cryptoKey: connectionData.cryptoKey
            });
            
            console.log('[EuroplatformStatus] Wynik calculatePromotions:', result);
            
            // Zapisz wynik do późniejszego potwierdzenia (Double Tab Fix)
            if (result && result.onlineRequestId) {
                lastCalculationResult = result;
                console.log('[EuroplatformStatus] Zapisano wynik kalkulacji (onlineRequestId):', result.onlineRequestId);
            }
            
            return result;
        } catch (error) {
            // === SELF-HEALING: Obsługa błędu 498 (Invalid Token) ===
            if (error.message && error.message.includes('498')) {
                console.warn('[EuroplatformStatus] ⚠️ Wykryto błąd 498 (Invalid Token). Próbuję odświeżyć credentials...');
                
                if (window.electronAPI && window.electronAPI.loadEuroplatformCredentials) {
                    try {
                        // Próba ekstrakcji numeru POS z MPUID
                        let targetPos = connectionData.posNum;
                        if (connectionData.mpuid && connectionData.mpuid.length >= 4) {
                            const extractedPos = parseInt(connectionData.mpuid.slice(-4), 10);
                            if (!isNaN(extractedPos)) {
                                targetPos = extractedPos.toString();
                                console.log('[EuroplatformStatus] Wyekstrahowany numer POS z MPUID:', targetPos);
                            }
                        }

                        const credentialsResult = await window.electronAPI.loadEuroplatformCredentials(targetPos);
                        
                        if (credentialsResult.success && credentialsResult.token) {
                            console.log('[EuroplatformStatus] ✓ Pomyślnie odświeżono token.');
                            connectionData.token = credentialsResult.token;
                            connectionData.cryptoKey = credentialsResult.cryptoKey || connectionData.cryptoKey;
                            
                            // Retry request
                            console.log('[EuroplatformStatus] 🔄 Ponawiam calculatePromotions z nowym tokenem...');
                            const retryResult = await RadSrvClient.calculatePromotions(items, cardNumber, {
                                mpuid: connectionData.mpuid,
                                token: connectionData.token,
                                cryptoKey: connectionData.cryptoKey
                            });
                            
                            if (retryResult && retryResult.onlineRequestId) {
                                lastCalculationResult = retryResult;
                            }
                            return retryResult;
                        } else {
                             console.error('[EuroplatformStatus] ❌ Nie udało się odświeżyć tokenu.');
                        }
                    } catch (refreshError) {
                        console.error('[EuroplatformStatus] ❌ Błąd podczas odświeżania tokenu:', refreshError);
                    }
                }
            }

            console.error('[EuroplatformStatus] Błąd obliczania promocji:', error);
            return null;
        }
    }

    /**
     * Wyślij transakcję (Wrapper dla RadSrvClient)
     */
    async function sendTransaction(receiptData) {
        // === SPRAWDZENIE CZY EUROPLATFORMA JEST WŁĄCZONA ===
        const europlatformSettings = window.AppState?.settings?.europlatform || {};
        if (europlatformSettings.operationEnabled === false) {
            console.log('[EuroplatformStatus] ⏸️ sendTransaction pominięty - działanie EuroPlatformy jest wyłączone');
            return { 
                success: false, 
                skipped: true, 
                reason: 'EuroPlatforma jest wyłączona',
                message: 'Paragon nie został wysłany do EuroPlatformy - działanie jest wstrzymane'
            };
        }
        
         if (!connectionData.isConnected || !connectionData.mpuid) {
            return null;
        }
        
        try {
             if (typeof RadSrvClient === 'undefined') {
                throw new Error('RadSrvClient nie jest dostępny');
            }
            
            // Upewnij się, że radId jest ustawione
            if (!receiptData.radId) {
                receiptData.radId = connectionData.mpuid;
            }
            if (!receiptData.terminalUniqueNumber) {
                receiptData.terminalUniqueNumber = connectionData.mpuid;
            }

            // Sprawdź czy mamy zapisaną kalkulację do potwierdzenia (Double Tab Fix)
            if (lastCalculationResult && lastCalculationResult.onlineRequestId) {
                console.log('[EuroplatformStatus] Wykryto poprzednią kalkulację. Używam confirmPromotions zamiast sendReceipt.');
                console.log('[EuroplatformStatus] onlineRequestId:', lastCalculationResult.onlineRequestId);
                
                const result = await RadSrvClient.confirmPromotions(lastCalculationResult, receiptData, {
                    mpuid: connectionData.mpuid,
                    token: connectionData.token,
                    cryptoKey: connectionData.cryptoKey
                });
                
                // Wyczyść po użyciu
                lastCalculationResult = null;
                return result;
            }

            return await RadSrvClient.sendReceipt(receiptData, {
                mpuid: connectionData.mpuid,
                token: connectionData.token,
                cryptoKey: connectionData.cryptoKey
            });
        } catch (error) {
            console.error('[EuroplatformStatus] Błąd wysyłania transakcji:', error);
            return null;
        }
    }

    /**
     * Preload danych EuroPlatform przy starcie aplikacji (bez otwierania modalu)
     * To zapewnia że connectionData jest dostępne gdy użytkownik kliknie "Zapłata"
     */
    async function preloadData() {
        console.log('[EuroplatformStatus] 🔄 Preloading danych EuroPlatform...');
        
        try {
            // Załaduj dane z pliku konfiguracyjnego
            await loadConnectionData();
            
            // Sprawdź połączenie z RadServ (bez logowania do konsoli UI)
            if (typeof RadSrvClient !== 'undefined') {
                try {
                    console.log('[EuroplatformStatus] 🔍 Sprawdzam połączenie z RadServ...');
                    const status = await RadSrvClient.checkConnection();
                    
                    if (status && status.available) {
                        connectionData.isConnected = true;
                        connectionData.radsrvVersion = status.version || connectionData.radsrvVersion;
                        console.log('[EuroplatformStatus] ✓ RadServ połączony, wersja:', connectionData.radsrvVersion);
                        
                        // Pobierz dodatkowe dane z diagnostyki jeśli brakuje
                        if (!connectionData.mpuid || !connectionData.mcuid) {
                            const diag = await RadSrvClient.getFullDiagnostics();
                            if (diag && !diag.error) {
                                if (!connectionData.mpuid && diag.mpuid && diag.mpuid !== '000000000000000000000000') {
                                    connectionData.mpuid = diag.mpuid;
                                    console.log('[EuroplatformStatus] ✓ MPUID z diagnostyki:', connectionData.mpuid);
                                }
                                if (!connectionData.mcuid && diag.mcuid && diag.mcuid !== '000000000000000000000000') {
                                    connectionData.mcuid = diag.mcuid;
                                    console.log('[EuroplatformStatus] ✓ MCUID z diagnostyki:', connectionData.mcuid);
                                }
                                if (diag.isRegistered) {
                                    connectionData.isRegistered = true;
                                }
                            }
                        }
                    } else {
                        console.log('[EuroplatformStatus] ⚠ RadServ niedostępny');
                        connectionData.isConnected = false;
                    }
                } catch (e) {
                    console.warn('[EuroplatformStatus] ⚠ Błąd sprawdzania RadServ:', e.message);
                    connectionData.isConnected = false;
                }
            }
            
            console.log('[EuroplatformStatus] ✓ Preload zakończony:', {
                isConnected: connectionData.isConnected,
                isRegistered: connectionData.isRegistered,
                mpuid: connectionData.mpuid ? '***' + connectionData.mpuid.slice(-6) : 'BRAK',
                mcuid: connectionData.mcuid ? '***' + connectionData.mcuid.slice(-6) : 'BRAK',
                hasToken: !!connectionData.token,
                hasCryptoKey: !!connectionData.cryptoKey
            });
            
            return { success: true };
        } catch (error) {
            console.error('[EuroplatformStatus] ❌ Błąd preload:', error);
            return { success: false, error: error.message };
        }
    }

    // Public API
    return {
        init,
        cleanup,
        checkStatus: checkConnectionStatus,
        refreshStatus,
        getConnectionData: () => ({ ...connectionData }),
        stopFirestoreListener,
        stopPortalCommandsListener,  // NOWE: Zatrzymanie listenera komend z Portalu
        syncDataToPortal,            // NOWE: Ręczna synchronizacja do Portalu
        calculateBasket,
        sendTransaction,
        preloadData  // NOWE: Preload danych przy starcie
    };
})();

// Eksport do globalnego scope
window.EuroplatformStatus = EuroplatformStatus;

// Inicjalizuj listener Firestore po załadowaniu modułu i automatyczny preload danych
if (typeof window !== 'undefined') {
    // Poczekaj na pełne załadowanie API
    let attempts = 0;
    const maxAttempts = 20;
    const checkInterval = setInterval(() => {
        attempts++;
        if (window.electronAPI && window.electronAPI.firestoreListenDoc) {
            console.log('[EuroplatformStatus] ✅ electronAPI dostępne po', attempts, 'próbach');
            clearInterval(checkInterval);
            
            // === AUTOMATYCZNY PRELOAD DANYCH EUROPLATFORM ===
            // To zapewnia że connectionData jest dostępne gdy użytkownik kliknie "Zapłata"
            setTimeout(async () => {
                if (window.EuroplatformStatus && window.EuroplatformStatus.preloadData) {
                    console.log('[EuroplatformStatus] 🚀 Automatyczny preload danych...');
                    await window.EuroplatformStatus.preloadData();
                }
            }, 1000); // Poczekaj 1s żeby aplikacja się w pełni załadowała
            
        } else if (attempts >= maxAttempts) {
            console.warn('[EuroplatformStatus] ⚠️ Przekroczono limit prób inicjalizacji listenera');
            clearInterval(checkInterval);
        }
    }, 500);
}

// ═══════════════════════════════════════════════════════════════════════════════════════
// WERSJA: 2026-02-01 v3.0 - Automatyczny preload danych przy starcie
// Timestamp wymuszający przeładowanie: 2026-02-01T19:35:00Z
// ═══════════════════════════════════════════════════════════════════════════════════════
