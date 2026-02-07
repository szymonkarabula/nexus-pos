/**
 * Szyfrowanie komunikacji Nexus POS → RadServ
 * Algorytm: AES/CBC/PKCS5Padding
 * Na podstawie dekompilacji PC POS (klasa aeh)
 */

const crypto = require('crypto');
const fs = require('fs');

/**
 * Parsuje klucz z pliku rad3_cryptokey.dat
 * Format: 3-cyfrowe liczby (bajty 0-255) połączone razem
 * Np. "240196219..." = [240, 196, 219, ...]
 */
function parseKeyFrom3Digits(raw) {
    const bytes = [];
    for (let i = 0; i < raw.length; i += 3) {
        const num = parseInt(raw.substring(i, i + 3), 10);
        if (num >= 0 && num <= 255) {
            bytes.push(num);
        }
    }
    return Buffer.from(bytes);
}

/**
 * Parsuje klucz jako hex (2 znaki = 1 bajt)
 */
function parseKeyFromHex(raw) {
    // Sprawdź czy to prawidłowy hex
    if (!/^[0-9a-fA-F]+$/.test(raw)) {
        return null;
    }
    return Buffer.from(raw, 'hex');
}

/**
 * Szyfruje tekst algorytmem AES/CBC/PKCS5Padding
 * IV = 16 bajtów zer (jak w PC POS)
 */
function encrypt(plaintext, key) {
    // AES wymaga 16, 24 lub 32 bajtów
    let aesKey;
    if (key.length >= 32) {
        aesKey = key.slice(0, 32); // AES-256
    } else if (key.length >= 24) {
        aesKey = key.slice(0, 24); // AES-192
    } else if (key.length >= 16) {
        aesKey = key.slice(0, 16); // AES-128
    } else {
        throw new Error(`Klucz za krótki: ${key.length} bajtów`);
    }

    // IV = 16 bajtów zer
    const iv = Buffer.alloc(16, 0);

    const cipher = crypto.createCipheriv(
        `aes-${aesKey.length * 8}-cbc`,
        aesKey,
        iv
    );

    let encrypted = cipher.update(plaintext, 'utf8');
    encrypted = Buffer.concat([encrypted, cipher.final()]);

    return encrypted.toString('base64');
}

/**
 * Deszyfruje tekst
 */
function decrypt(ciphertext, key) {
    let aesKey;
    if (key.length >= 32) {
        aesKey = key.slice(0, 32);
    } else if (key.length >= 24) {
        aesKey = key.slice(0, 24);
    } else if (key.length >= 16) {
        aesKey = key.slice(0, 16);
    } else {
        throw new Error(`Klucz za krótki: ${key.length} bajtów`);
    }

    const iv = Buffer.alloc(16, 0);

    const decipher = crypto.createDecipheriv(
        `aes-${aesKey.length * 8}-cbc`,
        aesKey,
        iv
    );

    let decrypted = decipher.update(ciphertext, 'base64');
    decrypted = Buffer.concat([decrypted, decipher.final()]);

    return decrypted.toString('utf8');
}

// ============ TESTY ============

console.log('=== RADSRV CRYPTO TEST ===\n');

// Załaduj klucz
const cryptoKeyRaw = fs.readFileSync('C:\\rad\\rad3_cryptokey.dat', 'utf8').trim();
console.log('Surowy klucz (długość):', cryptoKeyRaw.length, 'znaków');
console.log('Pierwsze 50 znaków:', cryptoKeyRaw.substring(0, 50));

// Spróbuj różnych formatów klucza
console.log('\n--- Test 1: Klucz jako 3-cyfrowe liczby ---');
const key3digit = parseKeyFrom3Digits(cryptoKeyRaw);
console.log('Klucz (bajty):', key3digit.length);
console.log('Pierwsze 16 bajtów (hex):', key3digit.slice(0, 16).toString('hex'));

console.log('\n--- Test 2: Klucz jako hex ---');
const keyHex = parseKeyFromHex(cryptoKeyRaw);
if (keyHex) {
    console.log('Klucz (bajty):', keyHex.length);
} else {
    console.log('Nie jest prawidłowym hex');
}

// Test szyfrowania
const testPayload = '{"radId": "737883797084000364990001"}';
console.log('\n--- Test szyfrowania ---');
console.log('Plaintext:', testPayload);

try {
    const encrypted = encrypt(testPayload, key3digit);
    console.log('Zaszyfrowane (3-digit key):', encrypted);
    
    // Spróbuj odszyfrować
    const decrypted = decrypt(encrypted, key3digit);
    console.log('Odszyfrowane:', decrypted);
    console.log('✓ Szyfrowanie/deszyfrowanie działa!');
} catch (e) {
    console.log('✗ Błąd:', e.message);
}

// Porównaj z przykładem z logów PC POS
console.log('\n--- Porównanie z przykładem z PC POS ---');
const expectedEncrypted = 'j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj';
console.log('Oczekiwane (z logów PC POS):', expectedEncrypted);

// Spróbuj odszyfrować przykład z PC POS
console.log('\n--- Próba odszyfrowania przykładu z PC POS ---');
try {
    const decrypted = decrypt(expectedEncrypted, key3digit);
    console.log('Odszyfrowane:', decrypted);
    console.log('✓ SUKCES! Klucz jest prawidłowy!');
} catch (e) {
    console.log('✗ Błąd deszyfrowania:', e.message);
    
    // Spróbuj różnych rozmiarów klucza
    console.log('\nPróbuję różne rozmiary klucza...');
    for (const size of [16, 24, 32]) {
        if (key3digit.length >= size) {
            try {
                const testKey = key3digit.slice(0, size);
                const iv = Buffer.alloc(16, 0);
                const decipher = crypto.createDecipheriv(`aes-${size * 8}-cbc`, testKey, iv);
                let dec = decipher.update(expectedEncrypted, 'base64');
                dec = Buffer.concat([dec, decipher.final()]);
                console.log(`✓ AES-${size * 8} działa:`, dec.toString('utf8'));
            } catch (e2) {
                console.log(`✗ AES-${size * 8}:`, e2.message);
            }
        }
    }
}

// Eksportuj funkcje
module.exports = { encrypt, decrypt, parseKeyFrom3Digits };
