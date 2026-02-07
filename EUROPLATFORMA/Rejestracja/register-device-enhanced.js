/**
 * Ulepszona rejestracja urządzenia Nexus POS w systemie EuroPlatform przez RadServ
 * Zapisuje tokeny do folderów stanowisk
 * 
 * @module Rejestracja
 * @description Główny skrypt do rejestracji urządzenia w EuroPlatform z zapisem do folderów stanowisk
 */

const https = require('https');
const path = require('path');
const tokenManager = require('../Stanowiska/token-manager');

// Konfiguracja
const CONFIG = {
    radServUrl: 'https://127.0.0.1:10443',
    locationId: '36499', // TODO: Pobierz z konfiguracji
    mpVendorCode: 'INSFT', // Insoft PC POS 3.5.2
    skipCertValidation: true // Tylko dla developmentu!
};

/**
 * Generuje MPUID dla Insoft PC POS
 * Format: 737883797084000 + location_id (5 znaków) + pos_num (4 znaki) = 24 znaki
 * @param {string} locationId - ID lokacji
 * @param {string} posNum - Numer stanowiska (4 cyfry)
 * @returns {string} MPUID
 */
function generateMpuid(locationId, posNum) {
    const prefix = '737883797084000'; // Prefix dla Insoft
    const locationPadded = locationId.padStart(5, '0');
    const posPadded = posNum.padStart(4, '0');
    return `${prefix}${locationPadded}${posPadded}`;
}

/**
 * Inicjuje rejestrację urządzenia
 * @param {string} mpuid - Unikalny identyfikator urządzenia
 * @returns {Promise<Object>} Odpowiedź z rejestracji (zawiera token i crypto_key)
 */
async function initiateRegistration(mpuid) {
    const requestData = {
        mp_vendor_code: CONFIG.mpVendorCode,
        mpuid: mpuid,
        location_id: CONFIG.locationId,
        source: 'rad3',
        pin: '399975' // PIN dealera
    };

    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/auth/registration',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            rejectUnauthorized: !CONFIG.skipCertValidation
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 201) {
                    try {
                        resolve(JSON.parse(data));
                    } catch (e) {
                        resolve({ token: data, crypto_key: '' });
                    }
                } else {
                    reject(new Error(`Registration failed: ${res.statusCode} - ${data}`));
                }
            });
        });

        req.on('error', reject);
        req.write(JSON.stringify(requestData));
        req.end();
    });
}

/**
 * Potwierdza rejestrację urządzenia
 * @param {string} mpuid - Unikalny identyfikator urządzenia
 * @param {string} token - Token JWT z rejestracji
 * @param {string} cryptoKey - Klucz kryptograficzny z rejestracji
 * @returns {Promise<Object>} Odpowiedź z potwierdzenia
 */
async function confirmRegistration(mpuid, token, cryptoKey) {
    const crypto = require('crypto');
    
    // Konwertuj klucz na bajty
    const keyBytes = [];
    for (let i = 0; i < cryptoKey.length && keyBytes.length < 32; i += 3) {
        const byte = parseInt(cryptoKey.substr(i, 3));
        keyBytes.push(byte % 256);
    }
    const keyBuffer = Buffer.from(keyBytes);
    
    // Przygotuj dane do potwierdzenia
    const confirmData = {
        mp_vendor_code: CONFIG.mpVendorCode,
        mpuid: mpuid,
        location_id: CONFIG.locationId,
        source: 'rad3'
    };
    
    // Zaszyfruj dane
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', keyBuffer, iv);
    let encrypted = cipher.update(JSON.stringify(confirmData), 'utf8', 'base64');
    encrypted += cipher.final('base64');

    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/auth/confirm',
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/text',
                'Authorization': `Bearer ${token}`
            },
            rejectUnauthorized: !CONFIG.skipCertValidation
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    resolve({ success: true, status: res.statusCode, body: data });
                } else {
                    reject(new Error(`Confirmation failed: ${res.statusCode} - ${data}`));
                }
            });
        });

        req.on('error', reject);
        req.write(encrypted);
        req.end();
    });
}

/**
 * Główna funkcja rejestracji
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 * @returns {Promise<Object>} Wynik rejestracji z zapisanymi ścieżkami
 */
async function registerDevice(stationNumber = null) {
    try {
        // Pobierz numer stanowiska
        if (!stationNumber) {
            stationNumber = await tokenManager.getStationNumber();
        }
        
        console.log(`[RegisterDevice] 🚀 Rozpoczynam rejestrację stanowiska ${stationNumber}...`);
        
        // Sprawdź czy stanowisko już ma tokeny
        if (await tokenManager.hasStationCredentials(stationNumber)) {
            console.log(`[RegisterDevice] ⚠️ Stanowisko ${stationNumber} już ma zapisane tokeny. Użyj funkcji re-register aby nadpisać.`);
            return {
                success: false,
                error: 'Stanowisko już zarejestrowane',
                stationNumber
            };
        }
        
        // Generuj MPUID
        const mpuid = generateMpuid(CONFIG.locationId, stationNumber);
        console.log(`[RegisterDevice] 📝 Wygenerowany MPUID: ${mpuid}`);
        
        // Krok 1: Inicjuj rejestrację
        console.log('[RegisterDevice] 📡 Inicjowanie rejestracji...');
        const registrationResponse = await initiateRegistration(mpuid);
        console.log('[RegisterDevice] ✅ Rejestracja zainicjowana');
        
        const { token, crypto_key } = registrationResponse;
        if (!token || !crypto_key) {
            throw new Error('Brak tokena lub klucza w odpowiedzi rejestracji');
        }
        
        // Krok 2: Potwierdź rejestrację
        console.log('[RegisterDevice] 🔐 Potwierdzanie rejestracji...');
        await confirmRegistration(mpuid, token, crypto_key);
        console.log('[RegisterDevice] ✅ Rejestracja potwierdzona');
        
        // Krok 3: Zapisz tokeny do folderu stanowiska
        console.log(`[RegisterDevice] 💾 Zapisuję tokeny do folderu stanowiska ${stationNumber}...`);
        const savedPaths = await tokenManager.saveStationCredentials(token, crypto_key, stationNumber);
        console.log('[RegisterDevice] ✅ Tokeny zapisane:', savedPaths);
        
        return {
            success: true,
            mpuid,
            stationNumber,
            tokenPath: savedPaths.tokenPath,
            keyPath: savedPaths.keyPath,
            message: `Stanowisko ${stationNumber} zarejestrowane pomyślnie!`
        };
    } catch (error) {
        console.error('[RegisterDevice] ❌ Błąd rejestracji:', error);
        throw error;
    }
}

/**
 * Re-rejestracja (nadpisanie istniejących tokenów)
 * @param {string} stationNumber - Numer stanowiska
 * @returns {Promise<Object>} Wynik rejestracji
 */
async function reregisterDevice(stationNumber = null) {
    if (!stationNumber) {
        stationNumber = await tokenManager.getStationNumber();
    }
    
    console.log(`[RegisterDevice] 🔄 Re-rejestracja stanowiska ${stationNumber}...`);
    return await registerDevice(stationNumber);
}

// Eksport funkcji
module.exports = {
    registerDevice,
    reregisterDevice,
    initiateRegistration,
    confirmRegistration,
    generateMpuid
};

// Uruchom jeśli wywołane bezpośrednio
if (require.main === module) {
    registerDevice()
        .then(result => {
            console.log('\n=== WYNIK REJESTRACJI ===');
            console.log(JSON.stringify(result, null, 2));
        })
        .catch(error => {
            console.error('\n=== BŁĄD REJESTRACJI ===');
            console.error(error);
            process.exit(1);
        });
}
