/**
 * Zarządzanie tokenami EuroPlatform dla stanowisk
 * 
 * @module Stanowiska
 * @description Moduł do zapisywania i odczytywania tokenów dla poszczególnych stanowisk
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Pobiera ścieżkę do userData (działa w Electron i Node.js)
 * @returns {string} Ścieżka do userData
 */
function getUserDataPath() {
    try {
        // Spróbuj użyć Electron
        const { app } = require('electron');
        return app.getPath('userData');
    } catch (error) {
        // Fallback dla środowiska testowego (Node.js)
        // Użyj folderu w home directory
        return path.join(os.homedir(), '.nexus_pos_test');
    }
}

/**
 * Pobiera numer stanowiska z konfiguracji
 * @returns {Promise<string>} Numer stanowiska (np. "1", "2")
 */
async function getStationNumber() {
    try {
        // Spróbuj pobrać z pos-config.json
        const userDataPath = getUserDataPath();
        const configPath = path.join(userDataPath, 'pos-config.json');
        
        if (fs.existsSync(configPath)) {
            const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            // terminalId może być w formacie "Nexus_Pos_1" lub podobnym
            // Wyciągnij numer stanowiska
            const terminalId = config.terminalId || '';
            const match = terminalId.match(/(\d+)$/);
            if (match) {
                return match[1];
            }
        }
        
        // Fallback: użyj domyślnego stanowiska 1
        return '1';
    } catch (error) {
        console.warn('[TokenManager] Nie można pobrać numeru stanowiska, używam domyślnego:', error.message);
        return '1';
    }
}

/**
 * Pobiera ścieżkę do folderu stanowiska
 * @param {string} stationNumber - Numer stanowiska
 * @returns {string} Ścieżka do folderu stanowiska
 */
function getStationFolderPath(stationNumber) {
    // Używamy folderu RAD3 w userData z podfolderami per stanowisko
    const userDataPath = getUserDataPath();
    const stationFolder = path.join(userDataPath, 'RAD3', `stanowisko_${stationNumber}`);
    
    // Utwórz folder jeśli nie istnieje
    if (!fs.existsSync(stationFolder)) {
        fs.mkdirSync(stationFolder, { recursive: true });
    }
    
    return stationFolder;
}

/**
 * Zapisuje token JWT do pliku stanowiska
 * @param {string} token - Token JWT
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 * @returns {Promise<string>} Ścieżka do zapisanego pliku
 */
async function saveToken(token, stationNumber = null) {
    try {
        if (!stationNumber) {
            stationNumber = await getStationNumber();
        }
        
        const stationFolder = getStationFolderPath(stationNumber);
        const tokenPath = path.join(stationFolder, 'rad3_token.dat');
        
        fs.writeFileSync(tokenPath, token, 'utf8');
        console.log(`[TokenManager] ✅ Token zapisany do: ${tokenPath}`);
        
        return tokenPath;
    } catch (error) {
        console.error('[TokenManager] ❌ Błąd zapisu tokena:', error);
        throw error;
    }
}

/**
 * Zapisuje klucz kryptograficzny do pliku stanowiska
 * @param {string} cryptoKey - Klucz kryptograficzny (216 znaków)
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 * @returns {Promise<string>} Ścieżka do zapisanego pliku
 */
async function saveCryptoKey(cryptoKey, stationNumber = null) {
    try {
        if (!stationNumber) {
            stationNumber = await getStationNumber();
        }
        
        const stationFolder = getStationFolderPath(stationNumber);
        const keyPath = path.join(stationFolder, 'rad3_cryptokey.dat');
        
        fs.writeFileSync(keyPath, cryptoKey, 'utf8');
        console.log(`[TokenManager] ✅ Klucz zapisany do: ${keyPath}`);
        
        return keyPath;
    } catch (error) {
        console.error('[TokenManager] ❌ Błąd zapisu klucza:', error);
        throw error;
    }
}

/**
 * Zapisuje oba pliki (token i klucz) dla stanowiska
 * @param {string} token - Token JWT
 * @param {string} cryptoKey - Klucz kryptograficzny
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 * @returns {Promise<Object>} Obiekt z ścieżkami do plików
 */
async function saveStationCredentials(token, cryptoKey, stationNumber = null) {
    const tokenPath = await saveToken(token, stationNumber);
    const keyPath = await saveCryptoKey(cryptoKey, stationNumber);
    
    return {
        tokenPath,
        keyPath,
        stationNumber: stationNumber || await getStationNumber()
    };
}

/**
 * Ładuje token JWT z pliku stanowiska
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 * @returns {Promise<string>} Token JWT
 */
async function loadToken(stationNumber = null) {
    try {
        if (!stationNumber) {
            stationNumber = await getStationNumber();
        }
        
        const stationFolder = getStationFolderPath(stationNumber);
        const tokenPath = path.join(stationFolder, 'rad3_token.dat');
        
        if (!fs.existsSync(tokenPath)) {
            throw new Error(`Token nie istnieje dla stanowiska ${stationNumber}`);
        }
        
        return fs.readFileSync(tokenPath, 'utf8').trim();
    } catch (error) {
        console.error(`[TokenManager] ❌ Błąd odczytu tokena dla stanowiska ${stationNumber}:`, error);
        throw error;
    }
}

/**
 * Ładuje klucz kryptograficzny z pliku stanowiska
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 * @returns {Promise<string>} Klucz kryptograficzny
 */
async function loadCryptoKey(stationNumber = null) {
    try {
        if (!stationNumber) {
            stationNumber = await getStationNumber();
        }
        
        const stationFolder = getStationFolderPath(stationNumber);
        const keyPath = path.join(stationFolder, 'rad3_cryptokey.dat');
        
        if (!fs.existsSync(keyPath)) {
            throw new Error(`Klucz nie istnieje dla stanowiska ${stationNumber}`);
        }
        
        return fs.readFileSync(keyPath, 'utf8').trim();
    } catch (error) {
        console.error(`[TokenManager] ❌ Błąd odczytu klucza dla stanowiska ${stationNumber}:`, error);
        throw error;
    }
}

/**
 * Sprawdza czy stanowisko ma zapisane tokeny
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 * @returns {Promise<boolean>} True jeśli tokeny istnieją
 */
async function hasStationCredentials(stationNumber = null) {
    try {
        if (!stationNumber) {
            stationNumber = await getStationNumber();
        }
        
        const stationFolder = getStationFolderPath(stationNumber);
        const tokenPath = path.join(stationFolder, 'rad3_token.dat');
        const keyPath = path.join(stationFolder, 'rad3_cryptokey.dat');
        
        return fs.existsSync(tokenPath) && fs.existsSync(keyPath);
    } catch (error) {
        return false;
    }
}

/**
 * Pobiera listę wszystkich zarejestrowanych stanowisk
 * @returns {Promise<Array<string>>} Lista numerów stanowisk
 */
async function getRegisteredStations() {
    try {
        const userDataPath = getUserDataPath();
        const rad3Path = path.join(userDataPath, 'RAD3');
        
        if (!fs.existsSync(rad3Path)) {
            return [];
        }
        
        const entries = fs.readdirSync(rad3Path, { withFileTypes: true });
        const stations = [];
        
        for (const entry of entries) {
            if (entry.isDirectory() && entry.name.startsWith('stanowisko_')) {
                const stationNumber = entry.name.replace('stanowisko_', '');
                if (await hasStationCredentials(stationNumber)) {
                    stations.push(stationNumber);
                }
            }
        }
        
        return stations.sort((a, b) => parseInt(a) - parseInt(b));
    } catch (error) {
        console.error('[TokenManager] ❌ Błąd pobierania listy stanowisk:', error);
        return [];
    }
}

// Eksport funkcji
module.exports = {
    getStationNumber,
    getStationFolderPath,
    saveToken,
    saveCryptoKey,
    saveStationCredentials,
    loadToken,
    loadCryptoKey,
    hasStationCredentials,
    getRegisteredStations
};
