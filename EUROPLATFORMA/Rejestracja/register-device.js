/**
 * Rejestracja urządzenia Nexus POS w systemie EuroPlatform przez RadServ
 * 
 * @module Rejestracja
 * @description Główny skrypt do rejestracji urządzenia w EuroPlatform
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// Konfiguracja
const CONFIG = {
    radServUrl: 'https://127.0.0.1:10443',
    locationId: '36499', // TODO: Pobierz z konfiguracji
    mpVendorCode: 'NEXUS', // TODO: Uzyskaj od EuroPlatform
    posNum: '2', // TODO: Pobierz z konfiguracji
    skipCertValidation: true // Tylko dla developmentu!
};

/**
 * Inicjuje rejestrację urządzenia
 * @param {string} mpuid - Unikalny identyfikator urządzenia
 * @returns {Promise<Object>} Odpowiedź z rejestracji
 */
async function initiateRegistration(mpuid) {
    const requestData = {
        mp_vendor_code: CONFIG.mpVendorCode,
        mpuid: mpuid,
        location_id: CONFIG.locationId,
        source: 'rad3',
        pin: null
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
                    resolve(JSON.parse(data));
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
 * @returns {Promise<Object>} Odpowiedź z potwierdzenia
 */
async function confirmRegistration(mpuid) {
    const requestData = {
        mp_vendor_code: CONFIG.mpVendorCode,
        mpuid: mpuid,
        location_id: CONFIG.locationId,
        source: 'rad3',
        pin: null
    };

    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/auth/confirm',
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json'
            },
            rejectUnauthorized: !CONFIG.skipCertValidation
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    resolve(JSON.parse(data));
                } else {
                    reject(new Error(`Confirmation failed: ${res.statusCode} - ${data}`));
                }
            });
        });

        req.on('error', reject);
        req.write(JSON.stringify(requestData));
        req.end();
    });
}

/**
 * Generuje MPUID na podstawie danych urządzenia
 * @param {string} printerId - ID drukarki fiskalnej
 * @param {string} locationId - ID sklepu
 * @param {string} posNum - Numer stanowiska
 * @returns {string} MPUID
 */
function generateMpuid(printerId, locationId, posNum) {
    // TODO: Zaimplementuj logikę generowania MPUID
    // Format: [printerId][locationId][posNum]
    return `${printerId}${locationId}${posNum.padStart(4, '0')}`;
}

/**
 * Główna funkcja rejestracji
 */
async function registerDevice() {
    try {
        // TODO: Pobierz dane urządzenia (printerId, locationId, posNum)
        const printerId = 'TODO'; // Pobierz z konfiguracji
        const mpuid = generateMpuid(printerId, CONFIG.locationId, CONFIG.posNum);

        console.log('Inicjowanie rejestracji...');
        const registrationResponse = await initiateRegistration(mpuid);
        console.log('Rejestracja zainicjowana:', registrationResponse);

        // TODO: Zapisz token z odpowiedzi
        // TODO: Poczekaj na restart RadServ (jeśli potrzebne)

        console.log('Potwierdzanie rejestracji...');
        const confirmResponse = await confirmRegistration(mpuid);
        console.log('Rejestracja potwierdzona:', confirmResponse);

        // TODO: Zapisz token i klucz kryptograficzny do plików
        // TODO: Zapis do RAD3/rad3_token.dat i RAD3/rad3_cryptokey.dat

        console.log('Rejestracja zakończona sukcesem!');
    } catch (error) {
        console.error('Błąd rejestracji:', error);
        throw error;
    }
}

// Eksport funkcji
module.exports = {
    registerDevice,
    initiateRegistration,
    confirmRegistration,
    generateMpuid
};

// Uruchom jeśli wywołane bezpośrednio
if (require.main === module) {
    registerDevice().catch(console.error);
}
