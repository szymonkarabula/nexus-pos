/**
 * ================================================
 * MODUŁ: Klient RadServ API v2 (REFACTORED)
 * ================================================
 * Moduł do komunikacji z lokalnym serwerem RadServ (EuroPlatform)
 * Zaktualizowany o odkrycia z "Testu C" (Prawidłowa obsługa promocji)
 */

const RadSrvClient = (() => {
    'use strict';

    // Domyślny URL RadServ
    const DEFAULT_RADSRV_URL = 'https://rad.mparagon.pl:10443';
    
    // URL Proxy (opcjonalne, jeśli RadServ wymaga)
    const PROXY_URL = 'http://localhost:10444';
    let useProxy = false; // Zmień na true jeśli RadServ wymaga szyfrowania 

    // Prefiksy kart lojalnościowych EuroPlatform
    const LOYALTY_CARD_PREFIXES = ['9989', '2040', '2048', '2041'];

    // Środowiska
    const ENVIRONMENTS = {
        'EP/PROD': { name: 'Produkcja', description: 'Środowisko produkcyjne EuroPlatform' },
        'EP/TEST': { name: 'Test', description: 'Środowisko testowe EuroPlatform' }
    };

    // Testowe lokalizacje
    const TEST_LOCATIONS = {
        10000: { pin: '654321', name: 'Lokalizacja testowa 1' },
        10002: { pin: null, name: 'Firam 28, Białystok' }
    };

    // === REACHABILITY CACHE ===
    let _radSrvReachable = null; // null = nie sprawdzono, true/false
    let _radSrvLastCheck = 0;
    const REACHABILITY_CACHE_MS = 30000; // Cache na 30 sekund
    const REACHABILITY_TIMEOUT_MS = 2000; // Ping timeout 2s

    /**
     * Szybki ping do RadServ — wynik cache'owany na 30s.
     * Jeśli brak internetu (navigator.onLine === false) → od razu false.
     * @returns {Promise<boolean>}
     */
    async function isReachable() {
        // 1. Sprawdź czy jest internet w ogóle
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            _radSrvReachable = false;
            return false;
        }

        // 2. Cache — jeśli sprawdzaliśmy niedawno, użyj wyniku
        if (_radSrvReachable !== null && (Date.now() - _radSrvLastCheck < REACHABILITY_CACHE_MS)) {
            return _radSrvReachable;
        }

        // 3. Szybki ping do /menu (zawsze dostępne)
        try {
            const controller = new AbortController();
            const tid = setTimeout(() => controller.abort(), REACHABILITY_TIMEOUT_MS);
            await fetch(`${DEFAULT_RADSRV_URL}/menu`, {
                method: 'GET',
                headers: { 'User-Agent': 'PcmPlatform' },
                signal: controller.signal
            });
            clearTimeout(tid);
            _radSrvReachable = true;
            _radSrvLastCheck = Date.now();
            console.log('[RadSrvClient] ✅ RadServ reachable (ping OK)');
            return true;
        } catch (e) {
            _radSrvReachable = false;
            _radSrvLastCheck = Date.now();
            console.log('[RadSrvClient] ❌ RadServ nieosiągalny:', e.message);
            return false;
        }
    }

    /**
     * Resetuje cache reachability (np. po zmianie sieci)
     */
    function resetReachability() {
        _radSrvReachable = null;
        _radSrvLastCheck = 0;
    }

    /**
     * Podstawowa funkcja żądania HTTP z obsługą szyfrowania
     */
    async function request(endpoint, data = {}, options = {}) {
        let baseUrl = options.baseUrl || (useProxy ? PROXY_URL : DEFAULT_RADSRV_URL);
        const url = `${baseUrl}${endpoint}`;
        
        const headers = {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'User-Agent': 'PcmPlatform', // Ważne dla RadServ
            ...options.headers
        };

        if (options.token) {
            headers['Authorization'] = `Bearer ${options.token}`;
        }

        // Sprawdź, czy endpoint wymaga szyfrowania
        const requiresEncryption = endpoint.includes('/promo/') || endpoint.includes('/receipts/') || endpoint.includes('/diagnostics');
        let bodyToSend = JSON.stringify(data);
        
        // DEBUG: Loguj wszystkie parametry
        console.log('[RadSrvClient] 🔧 Request params:', {
            endpoint,
            requiresEncryption,
            hasToken: !!options.token,
            hasCryptoKey: !!options.cryptoKey,
            mpuid: options.mpuid ? '***' + options.mpuid.slice(-6) : 'BRAK'
        });

        let isEncrypted = false;
        try {
            // === SZYFROWANIE (jeśli wymagane) ===
            if (requiresEncryption && options.cryptoKey && window.electronAPI && window.electronAPI.encryptEuroplatform) {
                console.log('[RadSrvClient] 🔐 Szyfruję dane do', endpoint);
                const encryptResult = await window.electronAPI.encryptEuroplatform(bodyToSend, options.cryptoKey);
                
                if (!encryptResult.success) {
                    throw new Error(`Błąd szyfrowania: ${encryptResult.error}`);
                }
                
                bodyToSend = encryptResult.encrypted;
                isEncrypted = true;
                // WAŻNE: Dla szyfrowanych danych Content-Type musi być application/text!
                headers['Content-Type'] = 'application/text';
                console.log('[RadSrvClient] ✅ Dane zaszyfrowane (Content-Type: application/text)');
            } else if (requiresEncryption && !options.cryptoKey) {
                console.warn('[RadSrvClient] ⚠️ Endpoint wymaga szyfrowania, ale brak crypto_key! Wysyłam niezaszyfrowane...');
                console.log('[RadSrvClient] 💡 Spróbuj: Ustawienia → EuroPlatform → Rejestracja → Zarejestruj ponownie stanowisko');
            }

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), options.timeout || 10000); // 10s domyślny timeout

            const response = await fetch(url, {
                method: options.method || 'POST',
                headers: headers,
                body: bodyToSend,
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`HTTP ${response.status}: ${errorText}`);
            }

            // Obsługa odpowiedzi pustych lub JSON
            const text = await response.text();
            
            // === DESZYFROWANIE (jeśli wymagane) ===
            let finalText = text;
            if (requiresEncryption && options.cryptoKey && text && window.electronAPI && window.electronAPI.decryptEuroplatform) {
                console.log('[RadSrvClient] 🔓 Deszyfruję odpowiedź z', endpoint);
                const decryptResult = await window.electronAPI.decryptEuroplatform(text, options.cryptoKey);
                
                if (!decryptResult.success) {
                    console.warn('[RadSrvClient] ⚠️ Błąd deszyfrowania:', decryptResult.error, '. Próbuję parsować jako JSON...');
                    finalText = text;
                } else {
                    finalText = decryptResult.decrypted;
                    console.log('[RadSrvClient] ✅ Dane odeszyfrowane');
                }
            }
            
            try {
                return finalText ? JSON.parse(finalText) : {};
            } catch (e) {
                return { raw: finalText };
            }

        } catch (error) {
            console.error(`[RadSrvClient] ❌ Błąd żądania do ${endpoint}:`, error);
            throw error;
        }
    }

    // =============================================
    // API PROMOCJI (CORE LOGIC)
    // =============================================

    /**
     * Konwertuje wartość VAT na literę zgodną ze standardem fiskalnym (jak PCPOS)
     * @param {string|number} vat - Wartość VAT (np. "23", 23, "5.0", "A", "C")
     * @returns {string} - Litera VAT (A, B, C, D, E, F, G)
     */
    function vatToLetter(vat) {
        // Jeśli już jest literą - zwróć ją
        if (typeof vat === 'string' && /^[A-G]$/i.test(vat)) {
            return vat.toUpperCase();
        }
        
        // Konwertuj na liczbę i mapuj na literę
        const vatNum = parseFloat(vat);
        
        // Mapowanie zgodne ze standardem fiskalnym w Polsce
        if (vatNum === 23 || vatNum === 22) return 'A';  // Podstawowa 23% (historycznie 22%)
        if (vatNum === 8 || vatNum === 7) return 'B';    // Obniżona 8% (historycznie 7%)
        if (vatNum === 5) return 'C';                     // Super obniżona 5%
        if (vatNum === 0) return 'D';                     // Zwolniona 0%
        if (isNaN(vatNum)) return 'A';                    // Domyślnie A dla nieprawidłowych wartości
        
        // Dla innych wartości - domyślnie A (23%)
        console.warn(`[RadSrvClient] ⚠️ Nieznana stawka VAT: ${vat}, używam domyślnej 'A'`);
        return 'A';
    }

    /**
     * KROK 1: Oblicza promocje dla koszyka (Calculate2)
     */
    async function calculatePromotions(items, loyaltyCard = null, options = {}) {
        const now = new Date();
        const timestampDate = now.toISOString().slice(0,10).replace(/-/g, '.');
        const timestampTime = now.toTimeString().slice(0,8);
        const receiptNo = "CALC_" + Math.floor(Math.random() * 1000);

        // Mapowanie pozycji koszyka na format RadServ
        const receiptDetails = items.map((item, index) => {
            const price = (item.price || 0).toFixed(2);
            const unit = item.unit || "szt"; // Jednostka (szt, kg, l, itp.)
            
            // ✅ KLUCZOWY FORMAT: {=}jednostka{=}0{=}cena_jednostkowa
            // Format wymagany przez RadServ dla prawidłowego działania promocji
            // Przykład: "MILKA BUBBLY CARAMEL 250G{=}szt{=}0{=}21.99"
            const prodName = `${item.name || "Towar"}{=}${unit}{=}0{=}${price}`;
            
            return {
                currency: "PLN",
                discount: "0.00",
                group: item.group || "1",
                isCancelled: false,
                isPackage: false,
                isReturn: false,
                position: String(index + 1),
                price: price,
                prodBarcode: item.ean || "",
                prodCode: item.ean || "",
                prodName: prodName,
                quantity: (item.quantity || 1).toFixed(3),
                receiptNumber: receiptNo,
                timestampDate: timestampDate,
                timestampTime: timestampTime,
                totalPositions: String(items.length),
                value: ((item.price || 0) * (item.quantity || 1)).toFixed(2),
                vat: vatToLetter(item.vat || "A")
            };
        });

        const totalValue = receiptDetails.reduce((sum, item) => sum + parseFloat(item.value), 0).toFixed(2);

        const requestData = {
            radId: options.mpuid, // MPUID jest wymagane
            receipt: [{
                cardNumber: loyaltyCard || "",
                cash: "0.00",
                currency: "PLN\t\t2\tkasjer\t\t", // Specyficzny format dla calculate
                dailyReportNumber: "0",
                fiscalization: "false",
                printerId: "",
                printoutNumber: "0",
                receiptNumber: receiptNo,
                timestampDate: timestampDate,
                timestampTime: timestampTime,
                totalPositions: String(items.length),
                value: totalValue
            }],
            receiptDetails: receiptDetails,
            terminalUniqueNumber: options.mpuid
        };

        // Logowanie
        console.log('[RadSrvClient] 📤 Calculate2 Request:', requestData);
        console.log('[RadSrvClient] 🔧 Options:', options);

        // Timeout dla calculate2 — domyślnie 15s, ale można nadpisać z options
        const requestOptions = {
            ...options,
            timeout: options.timeout || 15000 // 15s domyślny, nadpisywalny
        };
        
        console.log('[RadSrvClient] 🔧 Final request options:', requestOptions);
        
        const result = await request('/v2/pos/online/promo/calculate2', requestData, requestOptions);
        
        console.log('[RadSrvClient] 📥 Calculate2 Response:', result);
        return result;
    }

    /**
     * KROK 2: Potwierdza promocję i wysyła paragon (Confirm)
     * To jest "Hakerska Metoda" z Testu C.
     */
    async function confirmPromotions(calculatedResponse, receiptMetadata, options = {}) {
        const { onlineRequestId, receiptDetails } = calculatedResponse;
        
        if (!onlineRequestId) {
            throw new Error("Brak onlineRequestId w odpowiedzi calculate2!");
        }

        const now = new Date();
        const timestampDate = now.toISOString().slice(0,10).replace(/-/g, '.');
        const timestampTime = now.toTimeString().slice(0,8);
        
        // Suma po rabatach
        const totalValueAfterDiscount = receiptDetails.reduce((sum, item) => sum + parseFloat(item.value), 0).toFixed(2);

        // Konstrukcja payloadu CONFIRM (Test C - Double Tab Fix)
        const requestData = {
            onlineRequestId: onlineRequestId,
            radId: options.mpuid,
            receipt: [{
                cardNumber: receiptMetadata.cardNumber || "",
                cash: totalValueAfterDiscount,
                // KLUCZOWY FORMAT Z TESTU C:
                currency: `PLN\t\t2\tkasjer\tPLN 0 ${totalValueAfterDiscount}\t`,
                dailyReportNumber: receiptMetadata.dailyReportNumber || "552",
                fiscalization: "true",
                printerId: receiptMetadata.printerId || "",  // EAH pobierany z ustawień firmy w Nexus-Pos.html
                printoutNumber: receiptMetadata.printoutNumber || String(Math.floor(Math.random() * 100000)),
                receiptNumber: receiptMetadata.receiptNumber || "123",
                timestampDate: timestampDate,
                timestampTime: timestampTime,
                totalPositions: String(receiptDetails.length),
                value: totalValueAfterDiscount
            }],
            receiptDetails: receiptDetails, // Dokładnie to co wróciło z calculate2
            terminalUniqueNumber: options.mpuid
        };

        console.log('[RadSrvClient] 📤 Confirm Request (Promo):', requestData);
        console.log('[RadSrvClient] 🔍 KLUCZOWE DANE CONFIRM:');
        console.log('  - onlineRequestId:', onlineRequestId);
        console.log('  - printerId:', receiptMetadata.printerId || '❌ BRAK!');
        console.log('  - receiptNumber:', receiptMetadata.receiptNumber);
        console.log('  - dailyReportNumber:', receiptMetadata.dailyReportNumber);
        console.log('  - printoutNumber:', receiptMetadata.printoutNumber);
        console.log('  - cardNumber:', receiptMetadata.cardNumber);
        console.log('[RadSrvClient] 📤 PEŁNY PAYLOAD JSON:');
        console.log(JSON.stringify(requestData, null, 2));

        const result = await request('/v2/pos/online/promo/confirm', requestData, options);
        
        console.log('[RadSrvClient] 📥 Confirm Response:', result);
        console.log('[RadSrvClient] 📥 PEŁNA ODPOWIEDŹ JSON:');
        console.log(JSON.stringify(result, null, 2));
        return result;
    }

    /**
     * Standardowa wysyłka paragonu (bez promocji)
     */
    async function sendReceipt(receiptData, options = {}) {
        return await request('/v2/pos/online/receipts/send_receipt', receiptData, options);
    }

    /**
     * Wysyła diagnostykę POS do EuroPlatform
     * WAŻNE: Należy wysyłać po każdym paragonie!
     */
    async function sendDiagnostics(lastReceiptNo, options = {}) {
        const mpuid = options.mpuid;
        const locationId = options.locationId || '36499';
        const nip = options.nip || '';
        const posVersion = options.posVersion || '3.5.2';
        const posSubVersion = options.posSubVersion || 'NEXUS-POS-2026';
        
        if (!mpuid) {
            console.warn('[RadSrvClient] ⚠️ Brak MPUID - pomijam diagnostykę');
            return { success: false, error: 'Brak MPUID' };
        }
        
        const diagData = {
            mp_ver: "7.9.66.158",  // Wersja protokołu mParagon
            companies: [{
                nip: nip,
                locations: [{
                    devices: [{
                        mcuid: mpuid,
                        pos_ver: posVersion,
                        pos_sub_ver: posSubVersion,
                        last_receipt_no: String(lastReceiptNo || 1)
                    }],
                    id: locationId
                }]
            }],
            mpuid: mpuid,
            mp_vendor_code: "INSFT"
        };
        
        console.log('[RadSrvClient] 📡 Wysyłam diagnostykę POS...');
        console.log('[RadSrvClient] 📋 Dane diagnostyki:', JSON.stringify(diagData, null, 2));
        
        try {
            const result = await request('/v2/mp/diagnostics', diagData, options);
            console.log('[RadSrvClient] ✅ Diagnostyka wysłana pomyślnie');
            return { success: true, result };
        } catch (error) {
            console.error('[RadSrvClient] ❌ Błąd wysyłania diagnostyki:', error.message);
            return { success: false, error: error.message };
        }
    }

    // =============================================
    // STATUS I DIAGNOSTYKA
    // =============================================

    async function checkConnection() {
        try {
            console.log('[RadSrvClient] Sprawdzam połączenie z', DEFAULT_RADSRV_URL);
            
            // Najpierw sprawdź czy RadServ w ogóle odpowiada (testuj /menu bo zawsze działa)
            const menuResponse = await fetch(`${DEFAULT_RADSRV_URL}/menu`, {
                method: 'GET',
                headers: { 'User-Agent': 'PcmPlatform' }
            });
            
            console.log('[RadSrvClient] Menu response status:', menuResponse.status);
            
            if (!menuResponse.ok) {
                throw new Error(`RadServ nie odpowiada: ${menuResponse.status}`);
            }
            
            // Jeśli menu działa, spróbuj pobrać wersję i status
            let version = null;
            let promotionsCount = 0;
            let mcuid = null;
            let uptime = null;
            
            try {
                console.log('[RadSrvClient] Pobieram wersję z /v2/mp/version');
                const versionData = await request('/v2/mp/version', {}, { method: 'POST' });
                console.log('[RadSrvClient] Wersja:', versionData);
                version = versionData?.version || null;
            } catch (e) {
                console.warn('[RadSrvClient] Nie udało się pobrać wersji:', e.message);
            }
            
            try {
                console.log('[RadSrvClient] Pobieram status z /v2/mp/status');
                const statusData = await request('/v2/mp/status', {}, { method: 'POST' });
                console.log('[RadSrvClient] Status:', statusData);
                promotionsCount = statusData?.number_of_promotions || 0;
                mcuid = statusData?.mcuid;
                uptime = statusData?.uptime;
            } catch (e) {
                console.warn('[RadSrvClient] Nie udało się pobrać statusu:', e.message);
            }
            
            // Jeśli nie mamy MCUID z API, pobierz z diagnostyki HTML
            if (!mcuid) {
                console.log('[RadSrvClient] MCUID nie znaleziony w API, pobieram z diagnostyki...');
                try {
                    const diagnostics = await getFullDiagnostics();
                    if (diagnostics && !diagnostics.error) {
                        mcuid = diagnostics.mcuid;
                        console.log('[RadSrvClient] MCUID z diagnostyki:', mcuid);
                    }
                } catch (e) {
                    console.warn('[RadSrvClient] Nie udało się pobrać diagnostyki:', e.message);
                }
            }
            
            const result = {
                available: true,
                version: version,
                promotionsCount: promotionsCount,
                mcuid: mcuid,
                uptime: uptime,
                isRegistered: mcuid && mcuid !== '000000000000000000000000' && mcuid.length > 0
            };
            
            console.log('[RadSrvClient] checkConnection result:', result);
            return result;
        } catch (e) {
            console.error('[RadSrvClient] Błąd checkConnection:', e);
            return { available: false, error: e.message };
        }
    }

    async function getFullDiagnostics() {
        try {
            console.log('[RadSrvClient] Pobieram diagnostykę z', `${DEFAULT_RADSRV_URL}/menu/diagnostics`);
            
            // Pobieramy HTML z menu diagnostycznego (najbardziej wiarygodne źródło)
            const response = await fetch(`${DEFAULT_RADSRV_URL}/menu/diagnostics`);
            const html = await response.text();
            
            console.log('[RadSrvClient] HTML diagnostyki (pierwsze 500 znaków):', html.substring(0, 500));
            
            // Parser HTML do wyciągnięcia wszystkich danych
            // UWAGA: RadServ ma błędny HTML - używa <p> zamiast </p> w niektórych miejscach
            // Dlatego używamy [^<]+ aby złapać wszystko do następnego tagu
            const mcuidMatch = html.match(/<h2>MCUID<\/h2>\s*<p>([^<]+)/);
            const mpuidMatch = html.match(/<h2>MPUID<\/h2>\s*<p>([^<]+)/);
            const locationMatch = html.match(/ID\s*lokacji:\s*(\d+)/i) || html.match(/Lokalizacja:\s*(\d+)/i);
            const envMatch = html.match(/Środowisko:\s*([^<\n]+)/);
            const versionMatch = html.match(/Wersja RAD:\s*([\d\.]+)/);
            
            console.log('[RadSrvClient] HTML zawiera "MCUID":', html.includes('<h2>MCUID</h2>'));
            console.log('[RadSrvClient] HTML zawiera "MPUID":', html.includes('<h2>MPUID</h2>'));
            console.log('[RadSrvClient] HTML zawiera "Wersja RAD":', html.includes('Wersja RAD'));
            console.log('[RadSrvClient] Matches:', {
                mcuidMatch: mcuidMatch ? mcuidMatch[1] : null,
                mpuidMatch: mpuidMatch ? mpuidMatch[1] : null,
                locationMatch: locationMatch ? locationMatch[1] : null,
                envMatch: envMatch ? envMatch[1] : null,
                versionMatch: versionMatch ? versionMatch[1] : null
            });
            
            const mcuid = mcuidMatch ? mcuidMatch[1].trim() : null;
            
            // Parsowanie MCUID: 737883797084 00036499 0010
            // 12 cyfr: numer seryjny drukarki (używany w MCUID, NIE jest to EAH z danych firmy!)
            // 8 cyfr: locationId (padded)
            // 4 cyfry: posNum (padded)
            let parsedLocationId = null;
            let posNum = null;
            
            if (mcuid && mcuid.length === 24) {
                // UWAGA: Pierwsze 12 cyfr to numer seryjny drukarki z rejestracji
                // To NIE jest EAH z danych firmy! EAH pochodzi z fiscal.companyData.bgoNumber
                const locationPart1 = mcuid.substring(12, 18);                // 000364
                const locationPart2 = mcuid.substring(18, 20);                // 99
                const posNumPadded = mcuid.substring(20, 24);                 // 0010
                
                parsedLocationId = parseInt(locationPart1 + locationPart2, 10).toString();  // "36499"
                posNum = parseInt(posNumPadded, 10).toString();                             // "10"
                
                console.log('[RadSrvClient] Parsowanie MCUID:', {
                    locationId: parsedLocationId,
                    posNum
                });
            }
            let mpuid = mpuidMatch ? mpuidMatch[1].trim() : null;
            const locationId = locationMatch ? locationMatch[1].trim() : null;
            const environment = envMatch ? envMatch[1].trim() : 'Nieznane';
            const radsrvVersion = versionMatch ? versionMatch[1].trim() : null;
            
            // WAŻNE: Jeśli MPUID nie jest w HTML, użyj MCUID (zgodnie z dokumentacją QUICK_START)
            if (!mpuid && mcuid) {
                mpuid = mcuid;
                console.log('[RadSrvClient] MPUID nie znaleziony, używam MCUID jako MPUID:', mpuid);
            }
            const isRegistered = mcuid && mcuid !== '000000000000000000000000';
            
            // === PARSOWANIE DANYCH DETALISTY ===
            // Format: <h2>Dane detalisty</h2>
            //         <p><b>NAZWA FIRMY</b></p>
            //         <p>ul. Adres<br>Miasto Kod</p>
            let companyName = '';
            let companyAddress = '';
            let companyCity = '';
            
            const detailsMatch = html.match(/<h2>Dane detalisty<\/h2>\s*<p><b>([^<]+)<\/b><\/p>\s*<p>([^<]+)<br>([^<]+)<\/p>/i);
            if (detailsMatch) {
                companyName = detailsMatch[1].trim();
                companyAddress = detailsMatch[2].trim();
                companyCity = detailsMatch[3].trim();
                console.log('[RadSrvClient] Dane detalisty:', { companyName, companyAddress, companyCity });
            }

            console.log('[RadSrvClient] Diagnostyka wyniki:', { mcuid, mpuid, locationId, environment, radsrvVersion, isRegistered, companyName, companyAddress, companyCity });

            return {
                mcuid: mcuid,
                mpuid: mpuid,
                locationId: parsedLocationId || locationId,  // Najpierw parsed, potem HTML
                posNum: posNum,         // Parsed z MCUID
                environment: environment,
                radsrvVersion: radsrvVersion,
                isRegistered: isRegistered,
                // === NOWE: Dane detalisty ===
                companyName: companyName,
                companyAddress: companyAddress,
                companyCity: companyCity,
                rawHtml: html
            };
        } catch (e) {
            console.error('[RadSrvClient] Błąd pobierania diagnostyki HTML:', e);
            return { error: e.message };
        }
    }

    // =============================================
    // ZARZĄDZANIE
    // =============================================

    /**
     * Rejestracja stanowiska przez API v2/auth/registration
     * @param {Object} config - Konfiguracja rejestracji
     * @param {string} config.locationId - ID lokalizacji
     * @param {string} config.posNum - Numer stanowiska
     * @param {string} config.pin - PIN (opcjonalny)
     * @param {string} config.vendorCode - Kod vendor'a (INSFT, CCI)
     * @returns {Promise<Object>} - Wynik rejestracji z MCUID i MPUID
     */
    /**
     * Rejestracja stanowiska V2 (zgodnie z dokumentacją EUROPLATFORMA)
     * 
     * Proces zgodnie z ROZWIAZANIE_PROBLEMU_REJESTRACJI.md:
     * 1. POST /v2/auth/registration - inicjacja rejestracji
     * 2. PATCH /v2/auth/confirm - potwierdzenie z tokenem
     * 3. Restart RadServ (przez calling code)
     * 
     * @param {Object} config - Konfiguracja rejestracji
     * @param {string} config.printerId - Numer drukarki fiskalnej (12 cyfr)
     * @param {string} config.locationId - ID lokacji (max 6 cyfr)
     * @param {string} config.posNum - Numer stanowiska (max 4 cyfry)
     * @param {string} config.pin - PIN dealera (opcjonalnie)
     * @param {string} config.vendorCode - Kod vendora (domyślnie 'INSFT')
     * @returns {Promise<Object>} Wynik rejestracji z tokenem i kluczem
     */
    async function registerStoreV2(config) {
        const { printerId, locationId, posNum, pin, vendorCode = 'INSFT' } = config;
        
        try {
            console.log('[RadSrvClient] 🚀 Rozpoczynam rejestrację stanowiska:', { printerId, locationId, posNum, vendorCode });
            
            // Walidacja danych wejściowych
            if (!printerId || printerId.length !== 12) {
                throw new Error('Numer drukarki fiskalnej musi mieć dokładnie 12 cyfr');
            }
            
            if (!locationId) {
                throw new Error('Brak ID lokacji');
            }
            
            if (!posNum) {
                throw new Error('Brak numeru stanowiska');
            }
            
            // Generuj MPUID zgodnie z dokumentacją
            // Format: {printerId:12}{locationId:6}{posNum:4} = 22 cyfry
            const printerIdPadded = printerId.padStart(12, '0');
            const locationPadded = locationId.padStart(6, '0');
            const posPadded = posNum.padStart(4, '0');
            const mpuid = `${printerIdPadded}${locationPadded}${posPadded}`;
            
            console.log('[RadSrvClient] ✓ Wygenerowany MPUID:', mpuid);
            console.log('[RadSrvClient]   - printerId:', printerIdPadded);
            console.log('[RadSrvClient]   - locationId:', locationPadded);
            console.log('[RadSrvClient]   - posNum:', posPadded);
            
            // KROK 1: Inicjacja rejestracji (POST /v2/auth/registration)
            const registrationData = {
                mp_vendor_code: vendorCode,
                mpuid: mpuid,
                location_id: locationId,
                source: 'rad3',
                pin: pin || null
            };
            
            console.log('[RadSrvClient] 📤 Wysyłam POST /v2/auth/registration:', registrationData);
            
            const registrationResult = await request('/v2/auth/registration', registrationData, { 
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': 'PcmPlatform'
                }
            });
            
            console.log('[RadSrvClient] 📥 Odpowiedź z rejestracji:', registrationResult);
            
            // Sprawdź czy otrzymaliśmy token i klucz
            if (!registrationResult.token) {
                throw new Error('Nie otrzymano tokena JWT z rejestracji');
            }
            
            if (!registrationResult.crypto_key) {
                throw new Error('Nie otrzymano klucza kryptograficznego z rejestracji');
            }
            
            console.log('[RadSrvClient] ✓ Token JWT otrzymany');
            console.log('[RadSrvClient] ✓ Klucz kryptograficzny otrzymany');
            
            // KROK 2: Potwierdzenie rejestracji (PATCH /v2/auth/confirm)
            const confirmData = {
                mp_vendor_code: vendorCode,
                mpuid: mpuid,
                location_id: locationId,
                source: 'rad3'
            };
            
            console.log('[RadSrvClient] 📤 Wysyłam PATCH /v2/auth/confirm:', confirmData);
            
            const confirmResult = await request('/v2/auth/confirm', confirmData, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${registrationResult.token}`,
                    'User-Agent': 'PcmPlatform'
                }
            });
            
            console.log('[RadSrvClient] 📥 Odpowiedź z potwierdzenia:', confirmResult);
            console.log('[RadSrvClient] ✅ Rejestracja zakończona sukcesem!');
            
            // Zwróć wszystkie dane
            return {
                success: true,
                mpuid: mpuid,
                mcuid: confirmResult.mcuid || registrationResult.mcuid || mpuid,
                token: registrationResult.token,
                cryptoKey: registrationResult.crypto_key,
                locationData: confirmResult.location_data || registrationResult.location_data || null,
                rawResponse: {
                    registration: registrationResult,
                    confirm: confirmResult
                }
            };
            
        } catch (error) {
            console.error('[RadSrvClient] ❌ Błąd rejestracji:', error);
            return {
                success: false,
                error: error.message,
                details: error.toString()
            };
        }
    }

    /**
     * Stara funkcja rejestracji przez menu (backup)
     */
    async function registerStore(locationId, posNum, pin) {
        // Używamy endpointu menu, bo jest najprostszy i działa
        const url = `${DEFAULT_RADSRV_URL}/menu/register?location_id=${locationId}&pos_num=${posNum}`;
        
        // Jeśli jest PIN, najpierw go zapiszmy
        if (pin) {
            await fetch(`${DEFAULT_RADSRV_URL}/menu/save_pin?pin=${pin}`);
        }

        const response = await fetch(url);
        const text = await response.text();
        
        return {
            success: text.includes('prawidłowo') || text.includes('Rejestracja przeprowadzona'),
            rawResponse: text
        };
    }

    async function restartService() {
        try {
            await fetch(`${DEFAULT_RADSRV_URL}/menu/service/restart`);
            return { success: true };
        } catch (e) {
            return { success: false, error: e.message };
        }
    }

    // Nasłuchuj zmiany stanu sieci → resetuj cache reachability
    if (typeof window !== 'undefined') {
        window.addEventListener('online', resetReachability);
        window.addEventListener('offline', resetReachability);
    }

    return {
        calculatePromotions,
        confirmPromotions,
        sendReceipt,
        sendDiagnostics,  // NOWE: Wysyłanie diagnostyki POS po paragonie
        checkConnection,
        getFullDiagnostics,
        registerStore,
        registerStoreV2,
        restartService,
        isReachable,       // Szybki ping z cache (2s timeout, 30s cache)
        resetReachability, // Reset cache po zmianie sieci
        DEFAULT_RADSRV_URL
    };

})();

// Eksport
if (typeof window !== 'undefined') window.RadSrvClient = RadSrvClient;
if (typeof module !== 'undefined') module.exports = RadSrvClient;
