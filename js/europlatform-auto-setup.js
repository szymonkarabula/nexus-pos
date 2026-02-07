/**
 * ================================================
 * MODUŁ: EuroPlatform Auto Setup
 * ================================================
 * Automatyczna konfiguracja i rejestracja stanowiska EuroPlatform
 * 
 * UŻYCIE:
 * const result = await EuroPlatformAutoSetup.autoRegisterAndTest(locationId, pin);
 * 
 * FUNKCJONALNOŚĆ:
 * 1. Automatycznie znajduje wolne stanowisko (0020-0099)
 * 2. Pobiera EAH z company-data.json
 * 3. Rejestruje stanowisko przez RadServ
 * 4. Restartuje RadServ
 * 5. Wysyła diagnostykę POS
 * 6. Testuje promocję (opcjonalnie)
 * 7. Zwraca gotową konfigurację (token, mpuid, cryptoKey)
 */

const EuroPlatformAutoSetup = (() => {
    'use strict';

    const RADSRV_URL = 'https://127.0.0.1:10443';
    const SERVICE_PASSWORD = '202020'; // Hasło do RadServ
    const VENDOR_CODE = 'INSFT';

    /**
     * Pobiera EAH (numer drukarki fiskalnej) z różnych źródeł
     */
    async function getEAH() {
        try {
            console.log('[AutoSetup] 📋 Pobieram EAH...');
            
            // PRIORYTET 1: Ustawienia EuroPlatform (printerId)
            const epSettings = JSON.parse(localStorage.getItem('europlatform_settings') || '{}');
            if (epSettings.printerId) {
                // PrinterID może być w formacie "ENA397846968" (prefix + 9 cyfr)
                // Wyciągnij tylko cyfry i dopełnij do 12
                const digits = epSettings.printerId.replace(/[^0-9]/g, '');
                if (digits.length >= 9) {
                    const eah = digits.padStart(12, '0');
                    console.log('[AutoSetup] ✅ EAH z europlatform_settings:', epSettings.printerId, '→', eah);
                    return eah;
                }
            }
            
            // PRIORYTET 2: Bezpośrednio z localStorage
            const storedEAH = localStorage.getItem('europlatform_eah');
            if (storedEAH && storedEAH.length === 12) {
                console.log('[AutoSetup] ✅ EAH z localStorage:', storedEAH);
                return storedEAH;
            }
            
            // PRIORYTET 3: Ustawienia fiskalne (fiscal)
            const fiscalSettings = JSON.parse(localStorage.getItem('fiscal') || '{}');
            if (fiscalSettings.companyData && fiscalSettings.companyData.bgoNumber) {
                // bgoNumber może być w formacie "EAH 123456789012" lub samo "123456789012"
                const eahMatch = fiscalSettings.companyData.bgoNumber.match(/\d{12}/);
                if (eahMatch) {
                    console.log('[AutoSetup] ✅ EAH z fiscal settings:', eahMatch[0]);
                    return eahMatch[0];
                }
            }
            
            // PRIORYTET 4: company-data.json (jeśli jest dostępny)
            if (window.electronAPI && window.electronAPI.readFile) {
                const companyDataPath = 'company-data.json';
                const content = await window.electronAPI.readFile(companyDataPath);
                
                if (content) {
                    const companyData = JSON.parse(content);
                    const eah = companyData.fiscal_printer?.number || 
                                companyData.eah || 
                                companyData.eahNumber;
                    
                    if (eah) {
                        // Wyciągnij 12 cyfr jeśli są w jakimś formacie
                        const eahDigits = String(eah).match(/\d{12}/);
                        if (eahDigits) {
                            console.log('[AutoSetup] ✅ EAH z company-data.json:', eahDigits[0]);
                            return eahDigits[0];
                        }
                    }
                }
            }
            
            // PRIORYTET 5: Pobierz z ustawień Nexusa (settings)
            const allSettings = JSON.parse(localStorage.getItem('settings') || '{}');
            if (allSettings.fiscal && allSettings.fiscal.companyData && allSettings.fiscal.companyData.bgoNumber) {
                const eahMatch = allSettings.fiscal.companyData.bgoNumber.match(/\d{12}/);
                if (eahMatch) {
                    console.log('[AutoSetup] ✅ EAH z settings.fiscal:', eahMatch[0]);
                    return eahMatch[0];
                }
            }
            
            // Nie znaleziono EAH
            console.error('[AutoSetup] ❌ Nie znaleziono EAH w żadnym źródle');
            console.log('[AutoSetup] 💡 Sprawdzono:');
            console.log('   - europlatform_settings.printerId');
            console.log('   - localStorage.europlatform_eah');
            console.log('   - fiscal.companyData.bgoNumber');
            console.log('   - company-data.json');
            console.log('   - settings.fiscal');
            
            throw new Error(
                'Nie znaleziono EAH (numer drukarki fiskalnej).\n\n' +
                'Ustaw w konsoli:\n' +
                'localStorage.setItem("europlatform_eah", "123456789012");'
            );
        } catch (e) {
            console.error('[AutoSetup] ❌ Błąd pobierania EAH:', e);
            throw e;
        }
    }

    /**
     * Znajduje wolne stanowisko (automatyczne skanowanie 0020-0099)
     */
    async function findFreeStation(eah, locationId, pin) {
        console.log('[AutoSetup] 🔍 Szukam wolnego stanowiska...');
        
        for (let posNum = 20; posNum <= 99; posNum++) {
            const posNumStr = String(posNum).padStart(4, '0');
            // ✅ POPRAWKA: Location ID musi być 8 cyfr (nie 6!) dla prawidłowego MPUID 24-cyfrowego
            const mpuid = `${eah}${locationId.padStart(8, '0')}${posNumStr}`;
            
            console.log(`[AutoSetup]    Testuję stanowisko ${posNumStr} (MPUID: ${mpuid})...`);
            
            try {
                const payload = {
                    mp_vendor_code: VENDOR_CODE,
                    mpuid: mpuid,
                    location_id: locationId,
                    source: 'rad3',
                    pin: pin || ''
                };
                
                const response = await fetch(`${RADSRV_URL}/v2/auth/registration`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'User-Agent': 'PcmPlatform'
                    },
                    body: JSON.stringify(payload)
                });
                
                if (response.status === 201) {
                    const data = await response.json();
                    console.log(`[AutoSetup] ✅ Znaleziono wolne stanowisko: ${posNumStr}`);
                    return {
                        posNum: posNumStr,
                        mpuid: mpuid,
                        token: data.token,
                        cryptoKey: data.crypto_key
                    };
                } else if (response.status === 494) {
                    console.log(`[AutoSetup]    ⚠️  Stanowisko ${posNumStr} zajęte`);
                } else {
                    console.log(`[AutoSetup]    ❌ Błąd ${response.status}`);
                }
            } catch (e) {
                console.error(`[AutoSetup]    ❌ Błąd testowania ${posNumStr}:`, e.message);
            }
            
            // Small delay between attempts
            await new Promise(r => setTimeout(r, 500));
        }
        
        throw new Error('Nie znaleziono wolnego stanowiska w zakresie 0020-0099');
    }

    /**
     * Potwierdza autoryzację (PATCH /v2/auth/confirm)
     */
    async function confirmAuthorization(mpuid, locationId, pin, token, cryptoKey) {
        console.log('[AutoSetup] 🔐 Potwierdzam autoryzację...');
        
        const payload = {
            mp_vendor_code: VENDOR_CODE,
            mpuid: mpuid,
            location_id: locationId,
            source: 'rad3',
            pin: pin || ''
        };
        
        // Encrypt payload if electronAPI available
        let bodyToSend = JSON.stringify(payload);
        if (window.electronAPI && window.electronAPI.encryptEuroplatform) {
            const encryptResult = await window.electronAPI.encryptEuroplatform(bodyToSend, cryptoKey);
            if (encryptResult.success) {
                bodyToSend = encryptResult.encrypted;
            }
        }
        
        const response = await fetch(`${RADSRV_URL}/v2/auth/confirm`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'User-Agent': 'PcmPlatform'
            },
            body: bodyToSend
        });
        
        if (response.status === 200 || response.status === 496) {
            console.log('[AutoSetup] ✅ Autoryzacja potwierdzona');
            return true;
        } else {
            throw new Error(`Błąd potwierdzenia: Status ${response.status}`);
        }
    }

    /**
     * Restartuje RadServ
     */
    async function restartRadServ() {
        console.log('[AutoSetup] 🔄 Restartuję RadServ...');
        
        try {
            // Get session cookie
            const loginRes = await fetch(`${RADSRV_URL}/menu/login`, { method: 'GET' });
            const cookies = loginRes.headers.get('set-cookie') || '';
            
            // Login to service menu
            const serviceLoginRes = await fetch(`${RADSRV_URL}/menu/service/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Cookie': cookies
                },
                body: `password=${SERVICE_PASSWORD}`
            });
            
            const sessionCookies = serviceLoginRes.headers.get('set-cookie') || cookies;
            
            // Trigger restart (will cause ECONNRESET - that's OK)
            await fetch(`${RADSRV_URL}/menu/service/restart`, {
                method: 'GET',
                headers: { 'Cookie': sessionCookies }
            }).catch(() => {
                console.log('[AutoSetup]    ℹ️  RadServ przerwał połączenie (normalne)');
            });
            
            console.log('[AutoSetup]    ⏳ Czekam 25s na restart...');
            await new Promise(r => setTimeout(r, 25000));
            
            console.log('[AutoSetup] ✅ RadServ zrestartowany');
            return true;
        } catch (e) {
            // ECONNRESET is expected
            if (e.message.includes('ECONNRESET') || e.name === 'AbortError') {
                console.log('[AutoSetup]    ℹ️  Restart w trakcie...');
                console.log('[AutoSetup]    ⏳ Czekam 25s...');
                await new Promise(r => setTimeout(r, 25000));
                console.log('[AutoSetup] ✅ RadServ zrestartowany');
                return true;
            }
            throw e;
        }
    }

    /**
     * Wysyła diagnostykę POS
     */
    async function sendDiagnostics(mpuid, locationId, token, cryptoKey) {
        console.log('[AutoSetup] 📡 Wysyłam diagnostykę POS...');
        
        // Get NIP from company data or localStorage
        let nip = localStorage.getItem('company_nip') || '9999999999';
        
        if (window.electronAPI && window.electronAPI.readFile) {
            try {
                const content = await window.electronAPI.readFile('company-data.json');
                if (content) {
                    const companyData = JSON.parse(content);
                    nip = companyData.tax_id || companyData.nip || nip;
                }
            } catch (e) {
                console.warn('[AutoSetup] Nie można pobrać NIP z company-data.json');
            }
        }
        
        const diagData = {
            mp_ver: '7.9.66.158',
            companies: [{
                nip: nip,
                locations: [{
                    devices: [{
                        mcuid: mpuid,
                        pos_ver: '1.0.0',
                        pos_sub_ver: 'NEXUS-PRO-2026',
                        last_receipt_no: '1'
                    }],
                    id: locationId
                }]
            }],
            mpuid: mpuid,
            mp_vendor_code: VENDOR_CODE
        };
        
        // Encrypt
        let bodyToSend = JSON.stringify(diagData);
        if (window.electronAPI && window.electronAPI.encryptEuroplatform) {
            const encryptResult = await window.electronAPI.encryptEuroplatform(bodyToSend, cryptoKey);
            if (encryptResult.success) {
                bodyToSend = encryptResult.encrypted;
            }
        }
        
        const response = await fetch(`${RADSRV_URL}/v2/mp/diagnostics`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'User-Agent': 'PcmPlatform'
            },
            body: bodyToSend
        });
        
        if (response.status === 200) {
            console.log('[AutoSetup] ✅ Diagnostyka wysłana');
            console.log(`[AutoSetup]    NIP: ${nip}`);
            console.log(`[AutoSetup]    Wersja: NEXUS-PRO-2026`);
            return true;
        } else {
            console.warn('[AutoSetup] ⚠️  Błąd diagnostyki:', response.status);
            return false;
        }
    }

    /**
     * Testuje promocję Milka (opcjonalne)
     */
    async function testPromotion(mpuid, token, cryptoKey) {
        console.log('[AutoSetup] 🍫 Testuję promocję Milka...');
        
        const now = new Date();
        const date = now.toISOString().slice(0,10).replace(/-/g, '.');
        const time = now.toTimeString().slice(0,8);
        const receiptNo = Math.floor(Math.random() * 9999).toString();
        
        // ✅ Format z unit value
        const productName = 'MILKA BUBBLY CARAMEL 250G{=}szt{=}0{=}21.99';
        
        const calcData = {
            radId: mpuid,
            receipt: [{
                cardNumber: '9989123456789',
                clientCode: '123456789',
                cash: '0.00',
                currency: 'PLN\t\t2\tkasjer\t\t',
                dailyReportNumber: '0',
                printerId: '',
                printoutNumber: '0',
                receiptNumber: receiptNo,
                timestampDate: date,
                timestampTime: time,
                totalPositions: '2',
                value: '43.98' // ✅ REGULARNA CENA
            }],
            receiptDetails: [
                {
                    currency: 'PLN',
                    discount: '0.00',
                    group: '1',
                    isCancelled: false,
                    isPackage: false,
                    isReturn: false,
                    position: '1',
                    price: '21.99', // ✅ REGULARNA CENA
                    prodBarcode: '7622210217196',
                    prodCode: '7622210217196',
                    prodName: productName,
                    quantity: '1.000',
                    receiptNumber: receiptNo,
                    timestampDate: date,
                    timestampTime: time,
                    totalPositions: '2',
                    value: '21.99',
                    vat: 'A'
                },
                {
                    currency: 'PLN',
                    discount: '0.00',
                    group: '1',
                    isCancelled: false,
                    isPackage: false,
                    isReturn: false,
                    position: '2',
                    price: '21.99',
                    prodBarcode: '7622210217196',
                    prodCode: '7622210217196',
                    prodName: productName,
                    quantity: '1.000',
                    receiptNumber: receiptNo,
                    timestampDate: date,
                    timestampTime: time,
                    totalPositions: '2',
                    value: '21.99',
                    vat: 'A'
                }
            ],
            terminalUniqueNumber: mpuid
        };
        
        // Encrypt
        let bodyToSend = JSON.stringify(calcData);
        if (window.electronAPI && window.electronAPI.encryptEuroplatform) {
            const encryptResult = await window.electronAPI.encryptEuroplatform(bodyToSend, cryptoKey);
            if (encryptResult.success) {
                bodyToSend = encryptResult.encrypted;
            }
        }
        
        const response = await fetch(`${RADSRV_URL}/v2/pos/online/promo/calculate2`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'User-Agent': 'PcmPlatform'
            },
            body: bodyToSend
        });
        
        if (response.status === 200) {
            let responseBody = await response.text();
            
            // Decrypt if encrypted
            if (window.electronAPI && window.electronAPI.decryptEuroplatform) {
                const decryptResult = await window.electronAPI.decryptEuroplatform(responseBody, cryptoKey);
                if (decryptResult.success) {
                    responseBody = decryptResult.decrypted;
                }
            }
            
            const data = JSON.parse(responseBody);
            const totalDiscount = data.receiptDetails.reduce((sum, item) => 
                sum + (parseFloat(item.discount) || 0), 0);
            
            console.log(`[AutoSetup] 📊 Suma rabatów: ${totalDiscount.toFixed(2)} PLN`);
            
            if (totalDiscount > 0) {
                console.log('[AutoSetup] ✅ Promocja działa!');
                return { success: true, discount: totalDiscount, response: data };
            } else {
                console.log('[AutoSetup] ⚠️  Brak rabatu (sprawdź kartę lojalnościową)');
                return { success: false, discount: 0, response: data };
            }
        } else {
            console.error('[AutoSetup] ❌ Błąd calculate2:', response.status);
            return { success: false, error: `Status ${response.status}` };
        }
    }

    /**
     * GŁÓWNA FUNKCJA: Automatyczna rejestracja i test
     * 
     * @param {string} locationId - ID lokacji (np. "36499")
     * @param {string} pin - PIN dealera (opcjonalnie)
     * @param {boolean} testPromo - Czy testować promocję? (domyślnie false)
     * @returns {Promise<Object>} Wynik konfiguracji z tokenem, mpuid, cryptoKey
     */
    async function autoRegisterAndTest(locationId, pin = '', testPromo = false) {
        console.log('\n╔════════════════════════════════════════════════════════════╗');
        console.log('║  🚀 EUROPLATFORM AUTO SETUP                               ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');
        
        try {
            const startTime = Date.now();
            
            // KROK 1: Pobierz EAH
            const eah = await getEAH();
            
            // KROK 2: Znajdź wolne stanowisko i zarejestruj
            const stationData = await findFreeStation(eah, locationId, pin);
            
            // KROK 3: Potwierdź autoryzację
            await confirmAuthorization(
                stationData.mpuid, 
                locationId, 
                pin, 
                stationData.token, 
                stationData.cryptoKey
            );
            
            // KROK 4: Restart RadServ
            await restartRadServ();
            
            // KROK 5: Wyślij diagnostykę
            await sendDiagnostics(
                stationData.mpuid, 
                locationId, 
                stationData.token, 
                stationData.cryptoKey
            );
            
            // KROK 6: Test promocji (opcjonalnie)
            let promoTest = null;
            if (testPromo) {
                promoTest = await testPromotion(
                    stationData.mpuid, 
                    stationData.token, 
                    stationData.cryptoKey
                );
            }
            
            const duration = ((Date.now() - startTime) / 1000).toFixed(1);
            
            console.log('\n╔════════════════════════════════════════════════════════════╗');
            console.log('║  ✅ SUKCES! Stanowisko gotowe do użycia                   ║');
            console.log('╚════════════════════════════════════════════════════════════╝\n');
            console.log(`📊 PODSUMOWANIE:`);
            console.log(`   MPUID: ${stationData.mpuid}`);
            console.log(`   Stanowisko: ${stationData.posNum}`);
            console.log(`   Token: ${stationData.token.substring(0, 20)}...`);
            console.log(`   Czas: ${duration}s\n`);
            
            // Zapisz do localStorage
            localStorage.setItem('europlatform_mpuid', stationData.mpuid);
            localStorage.setItem('europlatform_token', stationData.token);
            localStorage.setItem('europlatform_crypto_key', stationData.cryptoKey);
            localStorage.setItem('europlatform_pos_num', stationData.posNum);
            
            return {
                success: true,
                mpuid: stationData.mpuid,
                posNum: stationData.posNum,
                token: stationData.token,
                cryptoKey: stationData.cryptoKey,
                eah: eah,
                locationId: locationId,
                promoTest: promoTest,
                duration: parseFloat(duration)
            };
            
        } catch (error) {
            console.error('\n❌ BŁĄD AUTO SETUP:', error);
            return {
                success: false,
                error: error.message,
                details: error.toString()
            };
        }
    }

    /**
     * Szybki test czy stanowisko jest już skonfigurowane
     */
    function isConfigured() {
        const mpuid = localStorage.getItem('europlatform_mpuid');
        const token = localStorage.getItem('europlatform_token');
        const cryptoKey = localStorage.getItem('europlatform_crypto_key');
        
        return !!(mpuid && token && cryptoKey);
    }

    /**
     * Pobiera bieżącą konfigurację z localStorage
     */
    function getConfiguration() {
        if (!isConfigured()) {
            return null;
        }
        
        return {
            mpuid: localStorage.getItem('europlatform_mpuid'),
            token: localStorage.getItem('europlatform_token'),
            cryptoKey: localStorage.getItem('europlatform_crypto_key'),
            posNum: localStorage.getItem('europlatform_pos_num'),
            eah: localStorage.getItem('europlatform_eah')
        };
    }

    // Public API
    return {
        autoRegisterAndTest,
        isConfigured,
        getConfiguration,
        getEAH,
        findFreeStation,
        confirmAuthorization,
        restartRadServ,
        sendDiagnostics,
        testPromotion
    };
})();

// Export dla Node.js (jeśli używane jako moduł)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = EuroPlatformAutoSetup;
}
