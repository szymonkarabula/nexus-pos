/**
 * Skrypt do budowania wersji DEMO 32-bit NEXUS POS
 */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

console.log('========================================');
console.log('BUDOWANIE WERSJI DEMO 32-BIT NEXUS POS');
console.log('========================================');

// Funkcje szyfrowania (kopiowane z build-demo.js)
function generateEncryptionKey() {
    const keyParts = [
        'NEXUS_DEMO_2025_SECURE_KEY',
        process.platform || 'unknown',
        process.arch || 'unknown',
        'DEMO_BUILD_2025_SECURE',
        'a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456',
        'SECURE_ENCRYPTION_LAYER_V2'
    ];
    const combined = keyParts.join('|');
    return crypto.createHash('sha256').update(combined, 'utf8').digest('hex');
}

function encryptDemoConfig(jsonData) {
    try {
        const jsonString = JSON.stringify(jsonData);
        const key = generateEncryptionKey();

        // WARSTWA 1: XOR encryption z wieloma kluczami
        let encrypted = jsonString;
        const xorKeys = [0x5A, 0x3F, 0x8C, 0x2D, 0x7E, 0x1A, 0x9B, 0x4C];
        let xorResult = '';
        for (let i = 0; i < encrypted.length; i++) {
            const charCode = encrypted.charCodeAt(i);
            const xorKey = xorKeys[i % xorKeys.length];
            xorResult += String.fromCharCode(charCode ^ xorKey);
        }

        // WARSTWA 2: Permutacja znaków
        let permuted = '';
        for (let i = 0; i < xorResult.length; i += 2) {
            if (i + 1 < xorResult.length) {
                permuted += xorResult[i + 1] + xorResult[i];
            } else {
                permuted += xorResult[i];
            }
        }

        // WARSTWA 3: Base64 encoding
        let base64 = Buffer.from(permuted, 'utf8').toString('base64');

        // WARSTWA 4: Dodatkowe XOR z kluczem
        const keyBytes = Buffer.from(key, 'hex');
        let finalEncrypted = '';
        for (let i = 0; i < base64.length; i++) {
            const keyByte = keyBytes[i % keyBytes.length];
            const charCode = base64.charCodeAt(i);
            finalEncrypted += String.fromCharCode(charCode ^ keyByte);
        }

        // WARSTWA 5: Ostateczne Base64 encoding
        const finalBase64 = Buffer.from(finalEncrypted, 'utf8').toString('base64');

        // WARSTWA 6: Hash weryfikacyjny
        const hash = crypto.createHash('sha256').update(finalBase64 + key, 'utf8').digest('hex').substring(0, 32);
        return finalBase64 + '::' + hash;
    } catch (error) {
        console.error('Błąd szyfrowania:', error.message);
        return null;
    }
}

// Tworzenie pliku konfiguracyjnego demo
const demoConfig = {
    isDemo: true,
    demoVersion: '1.0',
    buildDate: new Date().toISOString(),
    restrictions: {
        maxProducts: 50,
        maxTransactions: 100,
        expiryDays: 30
    }
};

// Ścieżki do plików
const configDir = path.join(__dirname, '..', 'app', 'config');
const configPath = path.join(configDir, 'app_config_v2.dat');

// Utwórz folder config jeśli nie istnieje
if (!fs.existsSync(configDir)) {
    fs.mkdirSync(configDir, { recursive: true });
    console.log('✓ Utworzono folder app/config');
}

// Zaszyfruj i zapisz konfigurację
const encryptedConfig = encryptDemoConfig(demoConfig);
if (encryptedConfig) {
    fs.writeFileSync(configPath, encryptedConfig, 'utf8');
    console.log('✓ Utworzono zaszyfrowany plik konfiguracyjny demo');
} else {
    console.error('❌ Nie udało się zaszyfrować konfiguracji demo');
    process.exit(1);
}

// Ustaw zmienną środowiskową dla build-32bit.js
process.env.DEMO_BUILD_FLAG = 'DEMO_BUILD_2025_SECURE';

// Uruchom build-32bit.js
console.log('Uruchamiam budowanie wersji demo 32-bit...');
try {
    require('./build-32bit.js');
} catch (error) {
    console.error('❌ Błąd podczas budowania:', error.message);
    
    // Usuń plik konfiguracyjny w razie błędu
    if (fs.existsSync(configPath)) {
        fs.unlinkSync(configPath);
        console.log('✓ Usunięto plik konfiguracyjny po błędzie');
    }
    
    process.exit(1);
}
