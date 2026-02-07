/**
 * ================================================
 * MODUŁ: Protokół komunikacji PC POS z RadServ
 * ================================================
 * 
 * Implementacja protokołu komunikacji zgodnego z PC POS (Insoft)
 * dla integracji Nexus POS z EuroPlatform przez RadServ.
 * 
 * Bazuje na analizie sesji testowej z 2026-01-22
 * 
 * Kluczowe elementy:
 * - Szyfrowanie AES/CBC/PKCS5Padding
 * - Content-Type: application/text
 * - Struktura JSON zgodna z PC POS
 */

const PcPosProtocol = (() => {
    'use strict';

    // =====================================================
    // KONFIGURACJA
    // =====================================================
    
    const RADSRV_URL = 'https://127.0.0.1:10443';
    
    // Token i klucz z PC POS (do nadpisania przez loadCredentials)
    let currentToken = null;
    let currentCryptoKey = null;
    let currentMpuid = null;

    // =====================================================
    // SZYFROWANIE AES/CBC
    // =====================================================

    /**
     * Parsuje klucz z formatu 3-cyfrowych liczb (rad3_cryptokey.dat)
     * @param {string} rawKey - Klucz jako ciąg 3-cyfrowych liczb
     * @returns {Uint8Array} - 32 bajty klucza AES-256
     */
    function parseKey3Digit(rawKey) {
        const result = [];
        for (let i = 0; i < rawKey.length && result.length < 32; i += 3) {
            const chunk = rawKey.substring(i, i + 3);
            if (chunk.length === 3) {
                result.push(parseInt(chunk, 10) % 256);
            }
        }
        return new Uint8Array(result);
    }

    /**
     * Szyfruje dane AES/CBC/PKCS7 z IV = 16 zer
     * @param {string} plaintext - Tekst do zaszyfrowania (JSON)
     * @param {Uint8Array} key - Klucz 32 bajty
     * @returns {Promise<string>} - Zaszyfrowany tekst w Base64
     */
    async function encrypt(plaintext, key) {
        // IV = 16 bajtów zer
        const iv = new Uint8Array(16);
        
        // Konwertuj plaintext do ArrayBuffer
        const encoder = new TextEncoder();
        const data = encoder.encode(plaintext);
        
        // PKCS7 padding
        const blockSize = 16;
        const paddingLength = blockSize - (data.length % blockSize);
        const paddedData = new Uint8Array(data.length + paddingLength);
        paddedData.set(data);
        paddedData.fill(paddingLength, data.length);
        
        // Import klucza
        const cryptoKey = await crypto.subtle.importKey(
            'raw',
            key,
            { name: 'AES-CBC' },
            false,
            ['encrypt']
        );
        
        // Szyfruj
        const encrypted = await crypto.subtle.encrypt(
            { name: 'AES-CBC', iv: iv },
            cryptoKey,
            paddedData
        );
        
        // Konwertuj do Base64
        const bytes = new Uint8Array(encrypted);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        return btoa(binary);
    }

    /**
     * Odszyfrowuje dane AES/CBC/PKCS7
     * @param {string} ciphertext - Zaszyfrowany tekst w Base64
     * @param {Uint8Array} key - Klucz 32 bajty
     * @returns {Promise<string>} - Odszyfrowany tekst
     */
    async function decrypt(ciphertext, key) {
        // IV = 16 bajtów zer
        const iv = new Uint8Array(16);
        
        // Dekoduj Base64
        const binary = atob(ciphertext);
        const encrypted = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            encrypted[i] = binary.charCodeAt(i);
        }
        
        // Import klucza
        const cryptoKey = await crypto.subtle.importKey(
            'raw',
            key,
            { name: 'AES-CBC' },
            false,
            ['decrypt']
        );
        
        // Odszyfruj
        const decrypted = await crypto.subtle.decrypt(
            { name: 'AES-CBC', iv: iv },
            cryptoKey,
            encrypted
        );
        
        // Usuń padding PKCS7
        const decryptedArray = new Uint8Array(decrypted);
        const paddingLength = decryptedArray[decryptedArray.length - 1];
        const unpaddedArray = decryptedArray.slice(0, decryptedArray.length - paddingLength);
        
        // Konwertuj do stringa
        const decoder = new TextDecoder();
        return decoder.decode(unpaddedArray);
    }

    // =====================================================
    // ŁADOWANIE CREDENTIALS
    // =====================================================

    /**
     * Ładuje token i klucz z plików (przez Electron IPC)
     * @param {number} posNum - Numer stanowiska
     */
    async function loadCredentials(posNum = 1) {
        try {
            // Spróbuj załadować z Electron
            if (window.electronAPI) {
                const tokenPath = `${posNum}/rad3_token.dat`;
                const keyPath = `${posNum}/rad3_cryptokey.dat`;
                
                currentToken = await window.electronAPI.readFile(tokenPath);
                const rawKey = await window.electronAPI.readFile(keyPath);
                
                if (rawKey) {
                    currentCryptoKey = parseKey3Digit(rawKey.trim());
                }
                
                // Wyciągnij MPUID z tokena
                if (currentToken) {
                    const payload = JSON.parse(atob(currentToken.split('.')[1]));
                    currentMpuid = payload.mpuid;
                }
                
                console.log('[PcPosProtocol] Załadowano credentials:', {
                    hasToken: !!currentToken,
                    hasKey: !!currentCryptoKey,
                    mpuid: currentMpuid
                });
            }
        } catch (error) {
            console.error('[PcPosProtocol] Błąd ładowania credentials:', error);
        }
    }

    /**
     * Ustawia credentials ręcznie
     */
    function setCredentials(token, cryptoKeyRaw, mpuid) {
        currentToken = token;
        if (typeof cryptoKeyRaw === 'string') {
            currentCryptoKey = parseKey3Digit(cryptoKeyRaw);
        } else {
            currentCryptoKey = cryptoKeyRaw;
        }
        currentMpuid = mpuid;
    }

    // =====================================================
    // KOMUNIKACJA Z RADSRV
    // =====================================================

    /**
     * Wysyła zaszyfrowane żądanie do RadServ (protokół PC POS)
     * @param {string} endpoint - Endpoint API
     * @param {Object} data - Dane do wysłania
     * @returns {Promise<Object>} - Odpowiedź (odszyfrowana)
     */
    async function sendEncrypted(endpoint, data) {
        if (!currentToken || !currentCryptoKey) {
            throw new Error('Brak credentials - wywołaj loadCredentials() lub setCredentials()');
        }
        
        // Serializuj JSON
        const plaintext = JSON.stringify(data);
        console.log('[PcPosProtocol] Plaintext:', plaintext.substring(0, 200) + '...');
        
        // Szyfruj
        const encrypted = await encrypt(plaintext, currentCryptoKey);
        console.log('[PcPosProtocol] Encrypted:', encrypted.substring(0, 50) + '...');
        
        // Wyślij żądanie (Content-Type: application/text!)
        const response = await fetch(`${RADSRV_URL}${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/text',
                'Authorization': `Bearer ${currentToken}`,
                'Cache-Control': 'no-cache',
                'Pragma': 'no-cache',
                'User-Agent': 'NexusPOS'
            },
            body: encrypted
        });
        
        if (!response.ok) {
            throw new Error(`RadServ error: ${response.status} ${response.statusText}`);
        }
        
        // Odpowiedź może być zaszyfrowana lub JSON
        const responseText = await response.text();
        
        // Spróbuj najpierw jako JSON (niektóre endpointy zwracają niezaszyfrowane)
        try {
            return JSON.parse(responseText);
        } catch {
            // Odszyfruj odpowiedź
            const decrypted = await decrypt(responseText, currentCryptoKey);
            return JSON.parse(decrypted);
        }
    }

    /**
     * Wysyła niezaszyfrowane żądanie (dla endpointów bez szyfrowania)
     */
    async function sendPlain(endpoint, data) {
        const response = await fetch(`${RADSRV_URL}${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': currentToken ? `Bearer ${currentToken}` : undefined
            },
            body: JSON.stringify(data)
        });
        
        return await response.json();
    }

    // =====================================================
    // FORMATOWANIE DANYCH (ZGODNE Z PC POS)
    // =====================================================

    /**
     * Formatuje datę w formacie PC POS: "RRRR.MM.DD"
     */
    function formatDate(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}.${month}.${day}`;
    }

    /**
     * Formatuje czas w formacie PC POS: "GG:MM:SS"
     */
    function formatTime(date = new Date()) {
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        return `${hours}:${minutes}:${seconds}`;
    }

    /**
     * Mapuje stawkę VAT na kod literowy
     */
    function mapVatRate(rate) {
        const vatMap = {
            23: 'A', '23': 'A', '23.00': 'A',
            8: 'B', '8': 'B', '8.00': 'B',
            5: 'C', '5': 'C', '5.00': 'C',
            0: 'D', '0': 'D', '0.00': 'D'
        };
        return vatMap[rate] || 'A';
    }

    /**
     * Formatuje nazwę produktu w formacie PC POS
     * Format: "NAZWA{=}JEDNOSTKA{=}0{=}STAWKA_VAT"
     */
    function formatProdName(name, unit = 'szt', vatRate = 23) {
        const vatStr = typeof vatRate === 'number' ? vatRate.toFixed(2) : vatRate;
        return `${name}{=}${unit}{=}0{=}${vatStr}`;
    }

    /**
     * Formatuje pozycję paragonu (receiptDetails)
     */
    function formatReceiptDetail(item, position, totalPositions, receiptNumber, timestamp) {
        return {
            isReturn: item.isReturn || false,
            totalPositions: String(totalPositions),
            isCancelled: item.isCancelled || false,
            quantity: (item.quantity || 1).toFixed(3),
            timestampDate: formatDate(timestamp),
            vat: mapVatRate(item.vatRate || item.vat || 23),
            timestampTime: formatTime(timestamp),
            discount: (item.discount || 0).toFixed(2),
            isPackage: item.isPackage || false,
            prodCode: String(item.code || item.prodCode || item.ean || ''),
            prodBarcode: String(item.barcode || item.ean || item.code || ''),
            price: (item.price || 0).toFixed(2),
            prodName: item.prodName || formatProdName(item.name || 'PRODUKT', item.unit || 'szt', item.vatRate || 23),
            currency: 'PLN',
            position: String(position),
            value: ((item.price || 0) * (item.quantity || 1)).toFixed(2),
            receiptNumber: String(receiptNumber),
            group: String(item.group || '1')
        };
    }

    /**
     * Formatuje nagłówek paragonu (receipt) - PRZED fiskalizacją
     */
    function formatReceiptHeaderPreFiscal(totalPositions, totalValue, receiptNumber, timestamp, cashierName = 'kasjer') {
        return {
            totalPositions: String(totalPositions),
            dailyReportNumber: '0',
            timestampDate: formatDate(timestamp),
            timestampTime: formatTime(timestamp),
            printerId: '',
            printoutNumber: '0',
            currency: `PLN\\t\\t2\\t${cashierName}\\t\\t`,
            value: totalValue.toFixed(2),
            cash: '0.00',
            receiptNumber: String(receiptNumber),
            cardNumber: ''
        };
    }

    /**
     * Formatuje nagłówek paragonu (receipt) - PO fiskalizacji
     */
    function formatReceiptHeaderPostFiscal(totalPositions, totalValue, receiptNumber, timestamp, fiscalData, cashierName = 'kasjer') {
        return {
            totalPositions: String(totalPositions),
            dailyReportNumber: String(fiscalData.dailyReportNumber || '0'),
            timestampDate: formatDate(timestamp),
            timestampTime: formatTime(timestamp),
            printerId: fiscalData.printerId || '',
            printoutNumber: String(fiscalData.printoutNumber || '0'),
            currency: `PLN\\t2\\t${cashierName}\\tPLN 0 ${totalValue.toFixed(2)}\\t`,
            fiscalization: 'true',
            value: totalValue.toFixed(2),
            cash: totalValue.toFixed(2),
            receiptNumber: String(receiptNumber),
            cardNumber: ''
        };
    }

    // =====================================================
    // API ENDPOINTS
    // =====================================================

    /**
     * Pobiera eventy z serwera (get_events)
     */
    async function getEvents() {
        if (!currentMpuid) {
            throw new Error('Brak MPUID - załaduj credentials');
        }
        
        return await sendEncrypted('/v2/devices/get_events', {
            radId: currentMpuid
        });
    }

    /**
     * Wysyła diagnostykę (diagnostics)
     */
    async function sendDiagnostics(posVersion = '1.0.0', lastReceiptNo = '0', locationId = '0') {
        if (!currentMpuid) {
            throw new Error('Brak MPUID - załaduj credentials');
        }
        
        return await sendEncrypted('/v2/mp/diagnostics', {
            mp_ver: posVersion,
            companies: [{
                nip: '',
                locations: [{
                    devices: [{
                        mcuid: currentMpuid,
                        pos_ver: posVersion,
                        last_receipt_no: String(lastReceiptNo)
                    }],
                    id: locationId
                }]
            }],
            mp_firmware_ver: posVersion.split('.').slice(0, 2).join('.'),
            mpuid: currentMpuid,
            mp_firmware_sub_ver: posVersion.split('.')[2] || '0',
            time: String(Math.floor(Date.now() / 1000)),
            mp_vendor_code: 'NEXUS'
        });
    }

    /**
     * Kalkulacja promocji PRZED fiskalizacją (calculate2)
     * @param {Array} items - Pozycje paragonu
     * @param {number} receiptNumber - Numer paragonu
     * @returns {Promise<Object>} - Odpowiedź z onlineRequestId
     */
    async function calculate2(items, receiptNumber) {
        if (!currentMpuid) {
            throw new Error('Brak MPUID - załaduj credentials');
        }
        
        const timestamp = new Date();
        const totalPositions = items.length;
        const totalValue = items.reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0);
        
        // Formatuj pozycje
        const receiptDetails = items.map((item, index) => 
            formatReceiptDetail(item, index + 1, totalPositions, receiptNumber, timestamp)
        );
        
        // Formatuj nagłówek (przed fiskalizacją)
        const receipt = [formatReceiptHeaderPreFiscal(totalPositions, totalValue, receiptNumber, timestamp)];
        
        const data = {
            terminalUniqueNumber: currentMpuid,
            radId: currentMpuid,
            receiptDetails,
            receipt
        };
        
        console.log('[PcPosProtocol] calculate2:', { receiptNumber, items: items.length, total: totalValue });
        
        return await sendEncrypted('/v2/pos/online/promo/calculate2', data);
    }

    /**
     * Wysyłanie paragonu PO fiskalizacji (send_receipt)
     * @param {Array} items - Pozycje paragonu
     * @param {number} receiptNumber - Numer paragonu
     * @param {Object} fiscalData - Dane z drukarki fiskalnej
     * @returns {Promise<Object>} - {isAccepted: true}
     */
    async function sendReceipt(items, receiptNumber, fiscalData) {
        if (!currentMpuid) {
            throw new Error('Brak MPUID - załaduj credentials');
        }
        
        const timestamp = new Date();
        const totalPositions = items.length;
        const totalValue = items.reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0);
        
        // Formatuj pozycje (quantity z 4 miejscami po fiskalizacji)
        const receiptDetails = items.map((item, index) => {
            const detail = formatReceiptDetail(item, index + 1, totalPositions, receiptNumber, timestamp);
            detail.quantity = (item.quantity || 1).toFixed(4); // 4 miejsca po fiskalizacji
            return detail;
        });
        
        // Formatuj nagłówek (po fiskalizacji)
        const receipt = [formatReceiptHeaderPostFiscal(totalPositions, totalValue, receiptNumber, timestamp, fiscalData)];
        
        const data = {
            terminalUniqueNumber: currentMpuid,
            radId: currentMpuid,
            receiptDetails,
            receipt
        };
        
        console.log('[PcPosProtocol] send_receipt:', { 
            receiptNumber, 
            items: items.length, 
            total: totalValue,
            printerId: fiscalData.printerId,
            printoutNumber: fiscalData.printoutNumber
        });
        
        return await sendEncrypted('/v2/pos/online/receipts/send_receipt', data);
    }

    /**
     * Pobiera status RadServ (bez szyfrowania)
     */
    async function getStatus() {
        return await sendPlain('/v2/mp/status', {});
    }

    // =====================================================
    // PEŁNA SEKWENCJA WYSYŁANIA PARAGONU
    // =====================================================

    /**
     * Wykonuje pełną sekwencję wysyłania paragonu do EuroPlatform:
     * 1. calculate2 (przed fiskalizacją)
     * 2. [Fiskalizacja na drukarce - zewnętrzna]
     * 3. send_receipt (po fiskalizacji)
     * 
     * @param {Array} items - Pozycje paragonu
     * @param {number} receiptNumber - Numer paragonu
     * @param {Object} fiscalData - Dane z drukarki (printerId, printoutNumber, dailyReportNumber)
     * @returns {Promise<Object>} - Wynik z onlineRequestId i isAccepted
     */
    async function processReceipt(items, receiptNumber, fiscalData) {
        const result = {
            success: false,
            calculate2Response: null,
            sendReceiptResponse: null,
            onlineRequestId: null,
            isAccepted: false,
            errors: []
        };
        
        try {
            // 1. Kalkulacja promocji (przed fiskalizacją)
            console.log('[PcPosProtocol] Krok 1: calculate2...');
            result.calculate2Response = await calculate2(items, receiptNumber);
            result.onlineRequestId = result.calculate2Response?.onlineRequestId;
            console.log('[PcPosProtocol] calculate2 OK, onlineRequestId:', result.onlineRequestId);
            
        } catch (error) {
            console.error('[PcPosProtocol] Błąd calculate2:', error);
            result.errors.push(`calculate2: ${error.message}`);
            // Kontynuuj mimo błędu calculate2
        }
        
        try {
            // 2. Wysłanie paragonu (po fiskalizacji)
            console.log('[PcPosProtocol] Krok 2: send_receipt...');
            result.sendReceiptResponse = await sendReceipt(items, receiptNumber, fiscalData);
            result.isAccepted = result.sendReceiptResponse?.isAccepted === true;
            console.log('[PcPosProtocol] send_receipt OK, isAccepted:', result.isAccepted);
            
            result.success = result.isAccepted;
            
        } catch (error) {
            console.error('[PcPosProtocol] Błąd send_receipt:', error);
            result.errors.push(`send_receipt: ${error.message}`);
        }
        
        return result;
    }

    // =====================================================
    // TEST POŁĄCZENIA
    // =====================================================

    /**
     * Testuje połączenie z RadServ i szyfrowanie
     */
    async function testConnection() {
        const results = {
            radServStatus: null,
            encryptionTest: null,
            getEventsTest: null,
            success: false
        };
        
        try {
            // 1. Status RadServ (bez szyfrowania)
            console.log('[PcPosProtocol] Test: pobieranie statusu RadServ...');
            results.radServStatus = await getStatus();
            console.log('[PcPosProtocol] Status OK:', results.radServStatus?.version);
            
        } catch (error) {
            results.radServStatus = { error: error.message };
        }
        
        try {
            // 2. Test szyfrowania
            if (currentCryptoKey) {
                console.log('[PcPosProtocol] Test: szyfrowanie/odszyfrowanie...');
                const testData = '{"test": "hello"}';
                const encrypted = await encrypt(testData, currentCryptoKey);
                const decrypted = await decrypt(encrypted, currentCryptoKey);
                results.encryptionTest = {
                    original: testData,
                    encrypted: encrypted.substring(0, 30) + '...',
                    decrypted: decrypted,
                    match: testData === decrypted
                };
                console.log('[PcPosProtocol] Szyfrowanie OK:', results.encryptionTest.match);
            } else {
                results.encryptionTest = { error: 'Brak klucza' };
            }
            
        } catch (error) {
            results.encryptionTest = { error: error.message };
        }
        
        try {
            // 3. get_events (z szyfrowaniem)
            if (currentToken && currentCryptoKey && currentMpuid) {
                console.log('[PcPosProtocol] Test: get_events (zaszyfrowane)...');
                results.getEventsTest = await getEvents();
                console.log('[PcPosProtocol] get_events OK');
            } else {
                results.getEventsTest = { error: 'Brak credentials' };
            }
            
        } catch (error) {
            results.getEventsTest = { error: error.message };
        }
        
        results.success = !!(
            results.radServStatus?.version &&
            results.encryptionTest?.match &&
            !results.getEventsTest?.error
        );
        
        return results;
    }

    // =====================================================
    // PUBLICZNE API
    // =====================================================

    return {
        // Konfiguracja
        loadCredentials,
        setCredentials,
        
        // Szyfrowanie
        encrypt,
        decrypt,
        parseKey3Digit,
        
        // Formatowanie
        formatDate,
        formatTime,
        formatProdName,
        formatReceiptDetail,
        formatReceiptHeaderPreFiscal,
        formatReceiptHeaderPostFiscal,
        mapVatRate,
        
        // API endpoints
        getEvents,
        sendDiagnostics,
        calculate2,
        sendReceipt,
        getStatus,
        
        // Pełna sekwencja
        processReceipt,
        
        // Test
        testConnection,
        
        // Gettery
        get token() { return currentToken; },
        get cryptoKey() { return currentCryptoKey; },
        get mpuid() { return currentMpuid; }
    };
})();

// Eksportuj globalnie (przeglądarka)
if (typeof window !== 'undefined') {
    window.PcPosProtocol = PcPosProtocol;
}

// Eksport dla Node.js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PcPosProtocol;
}
