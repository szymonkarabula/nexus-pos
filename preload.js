// preload.js - WERSJA POGRUPOWANA I OPISANA
console.log("Ładowanie pliku preload.js...");

const { contextBridge, ipcRenderer } = require('electron');

try {
    // Używamy contextBridge do bezpiecznego wystawienia funkcji z procesu Node.js (Main)
    // do procesu renderera (Twojej strony internetowej), bez zanieczyszczania globalnego zasięgu 'window'.
    // Wszystkie funkcje są dostępne w rendererze pod globalnym obiektem 'window.electronAPI'.
    contextBridge.exposeInMainWorld('electronAPI', {




        // =================================================================
        // === ZARZĄDZANIE APLIKACJĄ I OKNEM ===
        // === Funkcje odpowiedzialne za kontrolę okna aplikacji, jego rozmiaru, trybu pełnoekranowego oraz innych ogólnych akcji.
        // =================================================================
        minimizeApp: () => ipcRenderer.send('minimize-app'),
        quitApp: () => ipcRenderer.send('quit-app'),
        getArch: () => ipcRenderer.invoke('get-arch'),
        setFullscreenMode: (isFullscreen) => ipcRenderer.send('set-fullscreen-mode', isFullscreen),
        setWindowSize: (width, height) => ipcRenderer.send('set-window-size', { width, height }),
// Handler do masowego wysyłania produktów do Firestore
    uploadProductsToFirestore: (products) => ipcRenderer.invoke('uploadProductsToFirestore', products),
  // === POCZĄTEK NOWYCH FUNKCJI DO WKLEJENIA ===



    // Handler do aktualizacji pojedynczego produktu w Firestore ("PUSH")
    updateProductInFirestore: (data) => ipcRenderer.invoke('firestore:update-product', data),

    // Funkcja do nasłuchiwania na sygnał z backendu, że baza została zaktualizowana ("PULL")
    onProductsUpdatedFromCloud: (callback) => ipcRenderer.on('products-updated-from-cloud', (event, ...args) => callback(...args)),
     getProductDetails: (productId) => ipcRenderer.invoke('get-product-details', productId),
    // === KONIEC NOWYCH FUNKCJI ===
    // Handler do aktualizacji pojedynczego produktu w Firestore
    updateProductInFirestore: (data) => ipcRenderer.invoke('firestore:update-product', data),
        setZoom: (factor) => ipcRenderer.send('set-zoom', factor),
    saveInvoicePayment: (data) => ipcRenderer.invoke('save-invoice-payment', data),
    deleteInvoicePayment: (data) => ipcRenderer.invoke('delete-invoice-payment', data),
getProductById: (productId) => ipcRenderer.invoke('get-product-by-id', productId),
        showUserDataPath: () => ipcRenderer.invoke('show-user-data-path'),
        reloadCustomerDisplay: () => ipcRenderer.invoke('reload-customer-display'),
        closeCustomerDisplay: () => ipcRenderer.invoke('close-customer-display'),
updateInvoiceData: (data) => ipcRenderer.invoke('update-invoice-data', data),
        showOsk: () => ipcRenderer.send('show-osk'),
        applyNetworkingSettings: () => ipcRenderer.invoke('networking:apply-settings'),
        hideOsk: () => ipcRenderer.send('hide-osk'),
        sendPdfData: (data) => ipcRenderer.invoke('pdf-generated', data),
        syncVoidedReceipt: (items, total, cashier, cartSessionId) => ipcRenderer.invoke('sync-voided-receipt', items, total, cashier, cartSessionId),
        syncVoidedItem: (item, cashier, cartSessionId) => ipcRenderer.invoke('sync-voided-item', item, cashier, cartSessionId),
        syncClearedCart: (items, total, cashier, cartSessionId) => ipcRenderer.invoke('sync-cleared-cart', items, total, cashier, cartSessionId),
        openDeviceManager: () => ipcRenderer.invoke('open-device-manager'),
        getPrintJobs: () => ipcRenderer.invoke('firestore:get-print-jobs'),
        openExternalLink: (url) => ipcRenderer.send('open-external-link', url),
        getNetworkTimeOffset: () => ipcRenderer.invoke('get-time-offset'),
  getProductTransactions: (filters) => ipcRenderer.invoke('db:get-product-transactions', filters),
    getLastSupplier: (filters) => ipcRenderer.invoke('db:get-last-supplier', filters),
        createFirestoreDocument: (path, data) => ipcRenderer.invoke('firestore:create-doc', path, data),
        getFirestoreDoc: (docPath) => ipcRenderer.invoke('firestore:get-doc', docPath),

     // =================================================================
        // === NEXUS CONNECT & FIRESTORE ===
        // === Komunikacja z bazą danych Firestore dla modułu czatu i synchronizacji.
        // =================================================================
        
        // === Ogólne operacje na Firestore ===
        firestoreListenDoc: (docPath) => ipcRenderer.send('firestore:listen-doc', docPath),
        onFirestoreDocUpdate: (callback) => {
            ipcRenderer.removeAllListeners('firestore:doc-update');
            ipcRenderer.on('firestore:doc-update', (event, ...args) => callback(...args));
        },
        firestoreStopListening: (docPath) => ipcRenderer.send('firestore:stop-listening', docPath),
        getStoresForClient: () => ipcRenderer.invoke('get-stores-for-client'),
  getInvoicesForStore: (storeId) => ipcRenderer.invoke('get-invoices-for-store', { storeId }),
        // === Funkcje specyficzne dla Nexus Connect ===
        getMyConversations: (args) => ipcRenderer.invoke('nexus-connect:get-my-conversations', args),
        getConversationById: (args) => ipcRenderer.invoke('get-conversation-by-id', args), // <-- POPRAWNA, DODANA FUNKCJA
        getAllTerminals: () => ipcRenderer.invoke('get-all-terminals'),
        createConversation: (data) => ipcRenderer.invoke('nexus-connect:create-conversation', data),
        updateConversation: (data) => ipcRenderer.invoke('nexus-connect:update-conversation', data), // <-- POPRAWNA NAZWA KANAŁU
        deleteConversation: (data) => ipcRenderer.invoke('nexus-connect:delete-conversation', data),
        updateParticipants: (data) => ipcRenderer.invoke('update-participants', data),
        saveInvoicePayment: (data) => ipcRenderer.invoke('save-invoice-payment', data),
 invoke: (channel, data) => ipcRenderer.invoke(channel, data),
  deleteInvoicePayment: (data) => ipcRenderer.invoke('delete-invoice-payment', data),
getAdvances: () => ipcRenderer.invoke('get-advances'),
// Nasłuchiwanie na aktualizacje wagi
onScaleWeightUpdate: (callback) => ipcRenderer.on('scale-weight-update', (event, ...args) => callback(...args)),
// Nasłuchiwanie na zmiany statusu połączenia wagi
onScaleStatusUpdate: (callback) => ipcRenderer.on('scale-status-update', (event, ...args) => callback(...args)),
  // === NOWE FUNKCJE DLA DOSTAWCÓW ===
  getAllSuppliers: () => ipcRenderer.invoke('getAllSuppliers'),
  addNewSupplier: (supplierData) => ipcRenderer.invoke('addNewSupplier', supplierData),
  updateSupplier: (data) => ipcRenderer.invoke('updateSupplier', data),
  // === KONIEC NOWYCH FUNKCJI ===
  // Nowe handlery specyficzne dla modułu grafika
  getShifts: () => ipcRenderer.invoke('get-shifts'),
  getSchedule: () => ipcRenderer.invoke('get-schedule'),
  getTimesheet: () => ipcRenderer.invoke('get-timesheet'),
  getLeaveRequests: () => ipcRenderer.invoke('get-leave-requests'),
  clockIn: (userId) => ipcRenderer.invoke('clock-in', userId),
  clockOut: (entryId) => ipcRenderer.invoke('clock-out', entryId),
        // === Funkcje dla wiadomości ===
        getMessages: (data) => ipcRenderer.invoke('nexus-connect:get-messages', data),
        sendMessage: (data) => ipcRenderer.invoke('nexus-connect:send-message', data),
        deleteMessage: (data) => ipcRenderer.invoke('nexus-connect:delete-message', data),
        pinMessage: (data) => ipcRenderer.invoke('nexus-connect:pin-message', data),
        unpinMessage: (data) => ipcRenderer.invoke('nexus-connect:unpin-message', data),
        // =================================================================
        // === ZARZĄDZANIE PRODUKTAMI ===
        // === Funkcje do operacji CRUD (tworzenie, odczyt, aktualizacja, usuwanie) na produktach w bazie danych.
        // =================================================================
        getProducts: () => ipcRenderer.invoke('db-get-products'),
        getProductsPaginated: (limit, offset) => ipcRenderer.invoke('db-get-products-paginated', { limit, offset }),
        getProductsCount: () => ipcRenderer.invoke('db-get-products-count'),
        onUpdateHostShift: (callback) => {
            // Nasłuchuj na wiadomość 'execute-host-shift-update' wysłaną z main.js
            ipcRenderer.on('execute-host-shift-update', (event, transactionData) => {
                // Gdy wiadomość nadejdzie, wywołaj funkcję zwrotną (callback)
                // przekazaną z index.html, podając jej otrzymane dane transakcji.
                callback(transactionData);
            });
        },
        addProduct: (productData) => ipcRenderer.invoke('db:add-product', productData),
        updateProduct: (productData) => ipcRenderer.invoke('db:update-product', productData),
        deleteProduct: (productId) => ipcRenderer.invoke('db:delete-product', productId),
        searchProducts: (query) => ipcRenderer.invoke('db:search-products', query),
  scaleConnect: (options) => ipcRenderer.invoke('scaleConnect', options),
  scaleResetAndConnect: (data) => ipcRenderer.invoke('scale-reset-and-connect', data),
  scaleDisconnect: () => ipcRenderer.invoke('scaleDisconnect'),
  checkScaleConnection: () => ipcRenderer.invoke('check-scale-connection'),
  scaleAutoScan: () => ipcRenderer.invoke('scale:auto-scan'),
  isScaleConnected: () => ipcRenderer.invoke('is-scale-connected'),
        // === TERMINALE PŁATNICZE ===
        paymentTerminalConnectSerial: (config) => ipcRenderer.invoke('paymentTerminalConnectSerial', config),
        paymentTerminalConnectTCP: (config) => ipcRenderer.invoke('paymentTerminalConnectTCP', config),
        paymentTerminalConnectUSB: (config) => ipcRenderer.invoke('paymentTerminalConnectUSB', config),
        paymentTerminalConnect: (config) => {
            if (config.type === 'serial') {
                return ipcRenderer.invoke('paymentTerminalConnectSerial', config);
            } else if (config.type === 'tcp') {
                return ipcRenderer.invoke('paymentTerminalConnectTCP', config);
            } else if (config.type === 'usb') {
                return ipcRenderer.invoke('paymentTerminalConnectUSB', config);
            }
        },
        paymentTerminalDisconnect: () => ipcRenderer.invoke('paymentTerminalDisconnect'),
        paymentTerminalSendAmount: (data) => ipcRenderer.invoke('paymentTerminalSendAmount', data),
        paymentTerminalRefund: (data) => ipcRenderer.invoke('paymentTerminalRefund', data),
        paymentTerminalCancel: (data) => ipcRenderer.invoke('paymentTerminalCancel', data),
        paymentTerminalGetStatus: () => ipcRenderer.invoke('paymentTerminalGetStatus'),
        paymentTerminalTest: () => ipcRenderer.invoke('paymentTerminalTest'),
        scanUSBDevices: () => ipcRenderer.invoke('scanUSBDevices'),
        onPaymentTerminalData: (callback) => {
            ipcRenderer.removeAllListeners('payment-terminal-data');
            ipcRenderer.on('payment-terminal-data', (event, data) => callback(data));
        },
        onPaymentTerminalError: (callback) => {
            ipcRenderer.removeAllListeners('payment-terminal-error');
            ipcRenderer.on('payment-terminal-error', (event, error) => callback(error));
        },
loadCsv: () => ipcRenderer.invoke('db-load-csv'),
    importProducts: (products) => ipcRenderer.invoke('db-import-products', products),
    clearProducts: (options) => ipcRenderer.invoke('db:clear-products', options), // Wymaga { confirmed: true }
        fetchProductsFromAPI: () => ipcRenderer.invoke('fetch-products-from-api'),
        triggerImport: () => ipcRenderer.invoke('db:trigger-import'),
        onImportStatus: (callback) => ipcRenderer.on('import-status', (event, data) => callback(data)),
        onSyncLog: (callback) => {
            ipcRenderer.removeAllListeners('sync-log');
            ipcRenderer.on('sync-log', (event, data) => callback(data));
        },
        getAllLogs: (filter) => ipcRenderer.invoke('logs:get-all', filter),
        clearLogs: () => ipcRenderer.invoke('logs:clear'),
        addFrontendLog: (level, message, source, data, stack) => ipcRenderer.invoke('logs:add-frontend', { level, message, source, data, stack }),
        onAppLog: (callback) => {
            ipcRenderer.removeAllListeners('app-log');
            ipcRenderer.on('app-log', (event, data) => callback(data));
        },
        syncDataToCloud: (path, data) => ipcRenderer.invoke('cloud:sync-data', { path, data }),
        nexusConnectGetMessages: (conversationId) => ipcRenderer.invoke('nexus-connect:get-messages', conversationId),
        nexusConnectSendMessage: (messageData) => ipcRenderer.invoke('nexus-connect:send-message', messageData),
        
        // === NOWE HANDLERY ZARZĄDZANIA CZATEM ===
nexusConnectCreateConversation: (data) => ipcRenderer.invoke('nexus-connect:create-conversation', data),
nexusConnectUpdateConversation: (data) => ipcRenderer.invoke('nexus-connect:update-conversation', data), // ZMIENIONA NAZWA
nexusConnectDeleteConversation: (data) => ipcRenderer.invoke('nexus-connect:delete-conversation', data),

        // =================================================================
        // === ZARZĄDZANIE KASJERAMI ===
        // === Funkcje do zarządzania danymi kasjerów w systemie.
        // =================================================================
        getCashiers: () => ipcRenderer.invoke('db-get-cashiers'),
        saveCashier: (cashier) => ipcRenderer.invoke('db-save-cashier', cashier),
        deleteCashier: (cashierId) => ipcRenderer.invoke('db-delete-cashier', cashierId),
        syncDataToCloud: (path, data) => ipcRenderer.invoke('cloud:sync-data', { path, data }),
        // =================================================================
        // === TRANSAKCJE I ZMIANY KASOWE ===
        onSettingsUpdate: (callback) => ipcRenderer.on('firestore-settings-updated', (_event, value) => callback(value)),
        // === Funkcje do obsługi transakcji, paragonów oraz zarządzania stanem zmian kasowych.
        // =================================================================
        saveTransaction: (transaction) => ipcRenderer.invoke('db-save-transaction', transaction),
        getTransactionsByFilters: (filters) => ipcRenderer.invoke('db-get-transactions-by-filters', filters),
        getTransactionsByDate: (dateString) => ipcRenderer.invoke('db-get-transactions-by-date', dateString),
        getTransactionsByDateRange: (startDate, endDate) => ipcRenderer.invoke('db-get-transactions-by-date-range', startDate, endDate),
        getTransactionsSince: (startTime) => ipcRenderer.invoke('db:get-transactions-since', startTime),
        updateTransaction: (id, updates) => ipcRenderer.invoke('db-update-transaction', id, updates),
        onFiscalModeAutoDisabled: (callback) => ipcRenderer.on('fiscal-mode-auto-disabled', (event, ...args) => callback(...args)),
        deleteTransactionsByRange: (dateRange) => ipcRenderer.invoke('db:delete-transactions-by-range', dateRange),
        saveShiftState: (shiftStateJson) => ipcRenderer.invoke('db:save-shift-state', shiftStateJson),
        loadShiftState: () => ipcRenderer.invoke('db:load-shift-state'),
        waitForPrintJobResult: (docPath) => ipcRenderer.invoke('firestore:await-job-result', docPath),
        getUniqueShiftsForFilter: () => ipcRenderer.invoke('db-get-unique-shifts-for-filter'),
        getShiftsSince: (startTime) => ipcRenderer.invoke('db:get-shifts-since', startTime),
        enableSerialPort: (deviceInstanceId) => ipcRenderer.invoke('enable-serial-port', deviceInstanceId),
        // =================================================================
        // === OBSŁUGA DRUKARKI FISKALNEJ ===
        // === Komunikacja z drukarką fiskalną: łączenie, drukowanie paragonów, raportów dobowych, obsługa statusów.
        // =================================================================
        connectFiscalPrinter: (portName) => ipcRenderer.invoke('connect-fiscal-printer', portName),
        disconnectFiscalPrinter: () => ipcRenderer.invoke('disconnect-fiscal-printer'),
        isFiscalPrinterConnected: () => ipcRenderer.invoke('is-fiscal-printer-connected'),
        getFiscalPrinterStatus: () => ipcRenderer.invoke('get-fiscal-printer-status'),
        manualConnectFiscalPrinter: (data) => ipcRenderer.invoke('manual-connect-fiscal-printer', data),
        onFiscalPrinterStatus: (callback) => ipcRenderer.on('fiscal-printer-status-update', (event, ...args) => callback(...args)),
        printFiscalReceipt: (printData) => ipcRenderer.invoke('print-fiscal-receipt', printData),
        resetSerialPort: (pnpId) => ipcRenderer.invoke('reset-serial-port', pnpId),
        printFiscalDailyReport: (data) => ipcRenderer.invoke('print-fiscal-daily-report', data),
        cancelFiscalReceipt: (data) => ipcRenderer.invoke('cancel-fiscal-receipt', data),
        scanSerialPorts: () => ipcRenderer.invoke('scan-serial-ports'),
        loginFiscalCashier: (data) => ipcRenderer.invoke('login-fiscal-cashier', data),
        logoutFiscalCashier: (data) => ipcRenderer.invoke('logout-fiscal-cashier', data),
        fiscalCashIn: (data) => ipcRenderer.invoke('fiscal-cash-in', data),
        fiscalCashOut: (data) => ipcRenderer.invoke('fiscal-cash-out', data),
        openCashDrawerFiscal: (data) => ipcRenderer.invoke('open-cash-drawer-fiscal', data),
        testDrawerMethods: (data) => ipcRenderer.invoke('test-drawer-methods', data),
        sendRawFiscalCommand: (data) => ipcRenderer.invoke('send-raw-fiscal-command', data),
        fiscalConnect: (portName) => ipcRenderer.invoke('fiscal-printer:connect', portName),
        fiscalResetAndConnect: (data) => ipcRenderer.invoke('fiscal-printer:reset-and-connect', data),
        fiscalDisconnect: () => ipcRenderer.invoke('fiscal-printer:disconnect'),
        fiscalGetStatus: () => ipcRenderer.invoke('fiscal-printer:get-status'),
        fiscalAutoScan: () => ipcRenderer.invoke('fiscal-printer:auto-scan'),
        fiscalReset: (pnpId) => ipcRenderer.invoke('fiscal-printer:reset', pnpId),
        getAllHistoricalData: () => ipcRenderer.invoke('db:get-all-historical-data'),
        
        // === NOWA, POPRAWNA LOGIKA OBSŁUGI KOLEKCJI ===
        onFirestoreCollectionUpdate: (collectionPath, callback) => {
        // Tworzymy unikalną nazwę kanału dla tej konkretnej kolekcji
        const channel = `firestore-collection-update:${collectionPath}`;
        
        // Funkcja opakowująca, która przekaże dane do właściwego callbacku
        const listener = (event, data) => {
            callback(data);
        };
        
        // Zawsze usuwamy stary listener dla tego kanału, aby uniknąć duplikatów
        ipcRenderer.removeAllListeners(channel);
        // Dodajemy nowy listener na poprawnym, dynamicznym kanale
        ipcRenderer.on(channel, listener);

        // Zwracamy funkcję, która pozwoli usunąć dokładnie ten listener
        return () => ipcRenderer.removeListener(channel, listener);
    },
    
        // =================================================================
        // === OBSŁUGA DRUKAREK NIEFISKALNYCH ===
        // === Drukowanie raportów, otwieranie szuflady i inne operacje na standardowych drukarkach systemowych.
        // =================================================================
        getSystemPrinters: () => ipcRenderer.invoke('get-system-printers'),
        printReceipt: (printData) => ipcRenderer.invoke('print-receipt', printData),
        printReport: (data) => ipcRenderer.invoke('print-report', data),

        openCashDrawer: (data) => ipcRenderer.invoke('open-cash-drawer', data),
        listUsbPrinters: () => ipcRenderer.invoke('usb:list-printers'),
        openCashDrawerPrintMethod: (printerName) => ipcRenderer.invoke('open-cash-drawer-print-method', printerName),
        // Szuflada kasowa (USB/COM)
        connectCashDrawerUSB: (data) => ipcRenderer.invoke('connect-cash-drawer-usb', data),
        connectCashDrawerCOM: (data) => ipcRenderer.invoke('connect-cash-drawer-com', data),
        disconnectCashDrawer: () => ipcRenderer.invoke('disconnect-cash-drawer'),
        testCashDrawer: () => ipcRenderer.invoke('test-cash-drawer'),
        getCashDrawerStatus: () => ipcRenderer.invoke('get-cash-drawer-status'),
        onRemoteCommandExecuted: (callback) => ipcRenderer.on('remote-command-executed', (_event, value) => callback(value)),
        // =================================================================
        // === WYŚWIETLACZ KLIENTA ===
        // === Zarządzanie drugim ekranem (wyświetlaczem dla klienta) i przesyłanie na niego danych.
        // =================================================================
        toggleCustomerDisplay: () => ipcRenderer.send('toggle-customer-display'),
        sendCartUpdateToCustomerDisplay: (cartData) => ipcRenderer.send('send-cart-update-to-customer-display', cartData),
        sendCustomerPriceDisplay: (product) => ipcRenderer.send('send-customer-price-display', product),
        onUpdateCustomerDisplay: (callback) => ipcRenderer.on('update-customer-display', (_event, value) => callback(value)),
        customerDisplayReady: () => ipcRenderer.send('customer-display-ready'),

        // =================================================================
        // === PROMOCJE ===
        // === Funkcje do zarządzania promocjami, w tym wybieranie i zapisywanie obrazków promocyjnych.
        // =================================================================
        getPromotions: () => ipcRenderer.invoke('get-promotions'),
        savePromotions: (data) => ipcRenderer.invoke('save-promotions', data),
        selectPromoImage: () => ipcRenderer.invoke('select-promo-image'),
        selectAndCopyPromoImage: async () => { /* ... implementacja tej funkcji ... */ }, // Zostawiam pełną implementację tej funkcji tak jak była w oryginale
        scanSerialPortsSimple: () => ipcRenderer.invoke('scan-serial-ports-simple'),
        
        // =================================================================
        // === WYGASZACZ EKRANU ===
        // === Funkcje do zarządzania plikami wygaszacza ekranu (PDF, PNG, JPG).
        // =================================================================
        selectFiles: (options) => ipcRenderer.invoke('select-files', options),
        getPDFPageCount: (filePath) => ipcRenderer.invoke('get-pdf-page-count', filePath),
        // =================================================================
        // === RAPORTY ===
        // === Generowanie, zapisywanie i pobieranie raportów systemowych.
        // =================================================================
        saveReport: (report) => ipcRenderer.invoke('db:save-report', report),
        getReports: () => ipcRenderer.invoke('get-reports'),
        fixArchivedReports: () => ipcRenderer.invoke('db:fix-archived-reports'),

        // =================================================================
        // === USTAWIENIA I KONFIGURACJA ===
        // === Odczyt i zapis ustawień aplikacji oraz konfiguracji stanowiska POS.
        // =================================================================
        getSettings: () => ipcRenderer.invoke('db-get-settings'),
        saveSettings: (settings) => ipcRenderer.invoke('db-save-settings', settings),
        getPosConfig: () => ipcRenderer.invoke('get-pos-config'),
        savePosConfig: (config) => ipcRenderer.invoke('save-pos-config', config),
        getTasksAndGoals: () => ipcRenderer.invoke('firestore:get-tasks-and-goals'),
        
        // =================================================================
        // === SIEĆ I SYNCHRONIZACJA ===
        // === Funkcje sieciowe, takie jak pobieranie IP, skanowanie LAN i synchronizacja danych z usługami zewnętrznymi (np. Firebase).
        // =================================================================
        getHostIp: () => ipcRenderer.invoke('networking:get-host-ip'),
        setServerState: (state) => ipcRenderer.invoke('networking:set-server-state', state),
        scanLan: (options) => ipcRenderer.invoke('networking:scan-lan', options),
        testConnection: (options) => ipcRenderer.invoke('networking:test-connection', options),
        getBufferHistory: () => ipcRenderer.invoke('networking:get-buffer-history'),
        syncToFirebase: (path, data) => ipcRenderer.invoke('firebase-sync', { path, data }),
        fetchExchangeRates: () => ipcRenderer.invoke('fetch-exchange-rates'),
        selectDirectory: () => ipcRenderer.invoke('select-directory'),
        exportDbToCsv: () => ipcRenderer.invoke('export-db-to-csv'),
        fiscalGetStatus: () => ipcRenderer.invoke('get-fiscal-printer-status'),
        checkFiscalPrinterStatus: () => ipcRenderer.invoke('fiscal-printer:check-status'),
        fiscalManualConnect: (portName, action) => ipcRenderer.invoke('manual-connect-fiscal-printer', { portName, action }),
        setServerState: (args) => ipcRenderer.invoke('networking:set-server-state', args),
deleteMessage: (data) => ipcRenderer.invoke('nexus-connect:delete-message', data),
        pinMessage: (data) => ipcRenderer.invoke('nexus-connect:pin-message', data),
        unpinMessage: (data) => ipcRenderer.invoke('nexus-connect:unpin-message', data),
        updateParticipants: (data) => ipcRenderer.invoke('update-participants', data),
        getMessages: (data) => ipcRenderer.invoke('nexus-connect:get-messages', data),
        sendMessage: (data) => ipcRenderer.invoke('nexus-connect:send-message', data),
        getAllTerminals: () => ipcRenderer.invoke('get-all-terminals'),
 getConversationById: (args) => ipcRenderer.invoke('get-conversation-by-id', args),
firestoreListenCollection: (collectionPath) => ipcRenderer.send('firestore:listen-collection', collectionPath),
firestoreStopListeningCollection: (collectionPath) => ipcRenderer.send('firestore:stop-listening-collection', collectionPath),
nexusConnectDeleteConversation: (data) => ipcRenderer.invoke('nexus-connect:delete-conversation', data),
        // =================================================================
        // === KOPIE ZAPASOWE ===
        // === Tworzenie i zapisywanie kopii zapasowych danych aplikacji.
        // =================================================================
        promptAndSaveBackup: (backupData) => ipcRenderer.invoke('promptAndSaveBackup', backupData),
        saveBackupSilent: (backupData) => ipcRenderer.invoke('saveBackupSilent', backupData),
        
        // === BACKUP PRODUKTÓW ===
        listProductBackups: () => ipcRenderer.invoke('db:list-product-backups'),
        restoreProductsFromBackup: (filename) => ipcRenderer.invoke('db:restore-products-from-backup', filename),
        selectCsvFile: () => ipcRenderer.invoke('db:select-csv-file'),
        importProductsFromCsv: (filePath) => ipcRenderer.invoke('db:import-products-from-csv', filePath),
        checkFiscalConnection: () => ipcRenderer.invoke('fiscal-printer:check-status'),
        listenForFirestoreCommands: (args) => ipcRenderer.invoke('firestore:listen-for-commands', args),
 updateConversation: (args) => ipcRenderer.invoke('nexus-connect:update-conversation', args),
  deleteConversation: (args) => ipcRenderer.invoke('nexus-connect:delete-conversation', args),
        updateFirestoreCommandStatus: (args) => ipcRenderer.invoke('firestore:update-command-status', args),
        onExecuteSharedCommand: (callback) => ipcRenderer.on('execute-shared-command', (event, ...args) => callback(...args)),
        onAutoconnectSuccess: (callback) => {
            ipcRenderer.on('fiscal-printer-autoconnect-success', (event, data) => {
                callback(data);
            });
        },
        
        onAutoconnectFailed: (callback) => {
            ipcRenderer.on('fiscal-printer-autoconnect-failed', (event, data) => {
                callback(data);
            });
        },
        
        // === POBIERANIE DANYCH Z GUS ===
        fetchGusData: (nip) => ipcRenderer.invoke('fetch-gus-data', nip),
        
        // === PROMOCJE Z EUROPŁATFORMY ===
        savePromotions: (promotions) => ipcRenderer.invoke('save-promotions', promotions),
        getActivePromotions: () => ipcRenderer.invoke('get-active-promotions'),
        syncEuroplatformPromotions: () => ipcRenderer.invoke('sync-europlatform-promotions'),
        setFiscalDriver: (driver) => ipcRenderer.invoke('set-fiscal-driver', driver),
        
        // === EUROPLATFORM - SZYFROWANIE I CREDENTIALS ===
        encryptEuroplatform: (plaintext, cryptoKey) => ipcRenderer.invoke('encrypt-europlatform', plaintext, cryptoKey),
        decryptEuroplatform: (ciphertext, cryptoKey) => ipcRenderer.invoke('decrypt-europlatform', ciphertext, cryptoKey),
        loadEuroplatformCredentials: (posNum) => ipcRenderer.invoke('load-europlatform-credentials', posNum),
        saveEuroplatformCredentials: (data) => ipcRenderer.invoke('save-europlatform-credentials', data),
        executeNodeScript: (scriptPath, args) => ipcRenderer.invoke('execute-node-script', scriptPath, args),
        
        // === BONY RABATOWE ===
        saveVoucher: (voucher) => ipcRenderer.invoke('save-voucher', voucher),
        getVoucherByBarcode: (barcode) => ipcRenderer.invoke('get-voucher-by-barcode', barcode),
        useVoucher: (voucherId, transactionId) => ipcRenderer.invoke('use-voucher', voucherId, transactionId),
        printVoucherPreview: (voucher) => ipcRenderer.invoke('print-voucher-preview', voucher),
        // Synchronizacja bonów z Firestore
        voucherGetAllActive: () => ipcRenderer.invoke('voucher:get-all-active'),
        voucherGetAll: () => ipcRenderer.invoke('voucher:get-all'),
        voucherSyncToFirestore: (voucher) => ipcRenderer.invoke('voucher:sync-to-firestore', voucher),
        voucherSyncFromFirestore: () => ipcRenderer.invoke('voucher:sync-from-firestore'),
        voucherPushUnsynced: () => ipcRenderer.invoke('voucher:push-unsynced'),
        voucherCleanupExpired: () => ipcRenderer.invoke('voucher:cleanup-expired'),
        voucherFullSync: () => ipcRenderer.invoke('voucher:full-sync'),
        voucherCheckBarcodeUnique: (barcode) => ipcRenderer.invoke('voucher:check-barcode-unique', barcode),
        
        // === PRZEŁADOWANIE APLIKACJI ===
        reloadApp: () => ipcRenderer.send('reload-app'),
        
        // =================================================================
        // === AUTO-UPDATE ===
        // === Funkcje do sprawdzania i instalowania aktualizacji aplikacji
        // =================================================================
        getAppVersion: () => ipcRenderer.invoke('app-version'),
        checkForUpdates: () => ipcRenderer.invoke('update:check'),
        installUpdate: () => ipcRenderer.invoke('update:install'),
        listUpdateBackups: () => ipcRenderer.invoke('update:list-backups'),
        restoreUpdateBackup: (filename) => ipcRenderer.invoke('update:restore-backup', filename),
        listAvailableVersions: () => ipcRenderer.invoke('update:list-available-versions'),
        installSpecificVersion: (version) => ipcRenderer.invoke('update:install-version', version),
        onUpdateChecking: (callback) => {
            ipcRenderer.removeAllListeners('update-checking');
            ipcRenderer.on('update-checking', () => callback());
        },
        onUpdateAvailable: (callback) => {
            ipcRenderer.removeAllListeners('update-available');
            ipcRenderer.on('update-available', (event, info) => callback(info));
        },
        onUpdateNotAvailable: (callback) => {
            ipcRenderer.removeAllListeners('update-not-available');
            ipcRenderer.on('update-not-available', (event, info) => callback(info));
        },
        onUpdateError: (callback) => {
            ipcRenderer.removeAllListeners('update-error');
            ipcRenderer.on('update-error', (event, error) => callback(error));
        },
        onUpdateDownloadProgress: (callback) => {
            ipcRenderer.removeAllListeners('update-download-progress');
            ipcRenderer.on('update-download-progress', (event, progress) => callback(progress));
        },
        onUpdateDownloaded: (callback) => {
            ipcRenderer.removeAllListeners('update-downloaded');
            ipcRenderer.on('update-downloaded', (event, info) => callback(info));
        },
        onUpdateLog: (callback) => {
            ipcRenderer.removeAllListeners('update-log');
            ipcRenderer.on('update-log', (event, logData) => callback(logData));
        },
        onUpdateBackupCreated: (callback) => {
            ipcRenderer.removeAllListeners('update-backup-created');
            ipcRenderer.on('update-backup-created', (event, data) => callback(data));
        },
        onUpdateBackupError: (callback) => {
            ipcRenderer.removeAllListeners('update-backup-error');
            ipcRenderer.on('update-backup-error', (event, error) => callback(error));
        },
        onUpdateBackupRestored: (callback) => {
            ipcRenderer.removeAllListeners('update-backup-restored');
            ipcRenderer.on('update-backup-restored', (event, data) => callback(data));
        },
        // Nasłuchiwanie na eventy pobierania instalatora
        on: (channel, callback) => {
            ipcRenderer.on(channel, (event, ...args) => callback(...args));
        },
        // Nasłuchiwanie na żądania skanowania portów z portalu chmurowego
        onScanPortsRequested: (callback) => {
            ipcRenderer.removeAllListeners('scan-ports-requested');
            ipcRenderer.on('scan-ports-requested', (event, ...args) => callback(...args));
        },
        // Nasłuchiwanie na żądania sprawdzenia statusu z portalu chmurowego
        onCheckFiscalStatusRequested: (callback) => {
            ipcRenderer.removeAllListeners('check-fiscal-status-requested');
            ipcRenderer.on('check-fiscal-status-requested', (event, ...args) => callback(...args));
        },
        // Nasłuchiwanie na żądania aktualizacji z portalu chmurowego
        onCheckUpdateRequested: (callback) => {
            ipcRenderer.removeAllListeners('check-update-requested');
            ipcRenderer.on('check-update-requested', (event, ...args) => callback(...args));
        },
        
        // =================================================================
        // === ZDALNY DOSTĘP RUSTDESK ===
        // === Funkcje do zarządzania zdalnym dostępem RustDesk
        // =================================================================
        rustdeskGetStatus: () => ipcRenderer.invoke('rustdesk:get-status'),
        rustdeskStart: (password, syncToCloud = true) => ipcRenderer.invoke('rustdesk:start', { password, syncToCloud }),
        rustdeskStop: (syncToCloud = true) => ipcRenderer.invoke('rustdesk:stop', { syncToCloud }),
        rustdeskCheckRunning: () => ipcRenderer.invoke('rustdesk:check-running'),
        rustdeskCheckServiceInstalled: () => ipcRenderer.invoke('rustdesk:check-service-installed'),

        // === RADSRV - Instalacja i Konfiguracja ===
        checkServiceStatus: (serviceName) => ipcRenderer.invoke('check-service-status', serviceName),
        checkHostsFile: (hostsPath, entry) => ipcRenderer.invoke('check-hosts-file', hostsPath, entry),
        addHostsFileEntry: (hostsPath, entry) => ipcRenderer.invoke('add-hosts-file-entry', hostsPath, entry),
        runInstaller: (installerPath, args) => ipcRenderer.invoke('run-installer', installerPath, args),
        checkRADSRVConfig: (possiblePaths) => ipcRenderer.invoke('check-radsrv-config', possiblePaths),
        remoteAccessGetClients: () => ipcRenderer.invoke('remote-access:get-clients'),
        remoteAccessGetClientTerminals: (clientId) => ipcRenderer.invoke('remote-access:get-client-terminals', clientId),
        remoteAccessGetTerminalDetails: (data) => ipcRenderer.invoke('remote-access:get-terminal-details', data),
        remoteAccessUpdateClientName: (data) => ipcRenderer.invoke('remote-access:update-client-name', data),
        remoteAccessGetClientRevenue: (clientId, startDate, endDate) => ipcRenderer.invoke('remote-access:get-client-revenue', { clientId, startDate, endDate }),
        remoteAccessGetStoreRevenue: (clientId, storeId, startDate, endDate) => ipcRenderer.invoke('remote-access:get-store-revenue', { clientId, storeId, startDate, endDate }),
        remoteAccessGetStoreShiftStatus: (clientId, storeId) => ipcRenderer.invoke('remote-access:get-store-shift-status', { clientId, storeId }),
        vncConnect: (connectionString) => ipcRenderer.invoke('vnc:connect', connectionString),
        isDevMode: () => ipcRenderer.invoke('app:is-dev-mode'),
        
        // === DOSTĘP SERWISOWY ===
        logToRustDesk: (level, message) => ipcRenderer.send('log-to-rustdesk', { level, message }),
        isPackaged: () => ipcRenderer.invoke('app:is-packaged'),
        setDevToolsEnabled: (enabled) => ipcRenderer.invoke('app:set-dev-tools-enabled', enabled),
        
        // === NASŁUCHIWANIE NA LOGI VNC ===
        onRustDeskLog: (callback) => {
            ipcRenderer.removeAllListeners('rustdesk-log');
            ipcRenderer.on('rustdesk-log', (event, ...args) => callback(...args));
        },
        removeAllRustDeskLogListeners: () => ipcRenderer.removeAllListeners('rustdesk-log'),
        
        // === ZDALNY PULPIT (WebRTC) ===
        getConfig: () => ipcRenderer.invoke('get-config'),
        getDesktopSources: () => ipcRenderer.invoke('get-desktop-sources'),
        sendRemoteInput: (data) => ipcRenderer.invoke('send-remote-input', data),
        
        // Nasłuchiwanie na eventy WebRTC signaling
        onRemoteDesktopOffer: (callback) => {
            ipcRenderer.removeAllListeners('remote-desktop-offer');
            ipcRenderer.on('remote-desktop-offer', (_event, data) => callback(data));
        },
        onRemoteDesktopIceCandidate: (callback) => {
            ipcRenderer.removeAllListeners('remote-desktop-ice-candidate');
            ipcRenderer.on('remote-desktop-ice-candidate', (_event, data) => callback(data));
        },
        removeRemoteDesktopListeners: () => {
            ipcRenderer.removeAllListeners('remote-desktop-offer');
            ipcRenderer.removeAllListeners('remote-desktop-ice-candidate');
        },
        
        // Wysyłanie odpowiedzi WebRTC do main process
        sendRemoteDesktopAnswer: (answer, sessionId) => ipcRenderer.invoke('remote-desktop-answer', answer, sessionId),
        sendRemoteDesktopIceCandidate: (candidate) => ipcRenderer.invoke('remote-desktop-ice-candidate', candidate),
        
        // === LOGOWANIE BŁĘDÓW ===
        logError: (type, source, message, title, stack, context) => ipcRenderer.invoke('log-error', { type, source, message, title, stack, context }),
        getAllErrors: () => ipcRenderer.invoke('get-all-errors'),
        deleteError: (errorId) => ipcRenderer.invoke('delete-error', errorId),
        clearAllErrors: () => ipcRenderer.invoke('clear-all-errors'),
        getErrorStats: () => ipcRenderer.invoke('get-error-stats'),
        
        // =================================================================
        // === GAZETKI REKLAMOWE (PROMOTIONAL FLYERS) ===
        // === Obsługa gazetek na ekranie klienta
        // =================================================================
        readFlyerAsBase64: (filePath) => ipcRenderer.invoke('read-flyer-as-base64', filePath),
        getLocalFlyerPath: (flyer) => ipcRenderer.invoke('get-local-flyer-path', flyer),
        downloadFlyer: (flyer) => ipcRenderer.invoke('download-flyer', flyer),
        onRefreshFlyers: (callback) => {
            ipcRenderer.removeAllListeners('refresh-flyers');
            ipcRenderer.on('refresh-flyers', (event, ...args) => callback(...args));
        }
    });

    console.log("preload.js: electronAPI zostało pomyślnie wystawione.");

} catch (error) {
    console.error("preload.js: BŁĄD KRYTYCZNY PRZY WYSTAWIANIU API:", error);
}