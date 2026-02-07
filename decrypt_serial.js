const fs = require('fs');
const crypto = require('crypto');

// Funkcja generowania klucza (z main.js)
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

// Wczytaj plik
const encryptedData = fs.readFileSync('serial.enc');
console.log('Rozmiar pliku:', encryptedData.length, 'bajtów');
console.log('Pierwsze 20 bajtów (hex):', encryptedData.slice(0, 20).toString('hex'));
console.log('\n=== Próby deszyfrowania ===\n');

// Próba 1: Prosty XOR z kluczami z main.js
console.log('1. XOR z kluczami [0x5A, 0x3F, 0x8C, 0x2D, 0x7E, 0x1A, 0x9B, 0x4C]');
const xorKeys = [0x5A, 0x3F, 0x8C, 0x2D, 0x7E, 0x1A, 0x9B, 0x4C];
let decrypted1 = Buffer.alloc(encryptedData.length);
for (let i = 0; i < encryptedData.length; i++) {
    decrypted1[i] = encryptedData[i] ^ xorKeys[i % xorKeys.length];
}
console.log('Pierwsze 100 znaków:', decrypted1.slice(0, 100).toString('utf8').substring(0, 100));
console.log('Czy wygląda na tekst?', /^[\x20-\x7E\s]*$/.test(decrypted1.slice(0, 100).toString('utf8')));

// Próba 2: XOR z kluczem z generateEncryptionKey
console.log('\n2. XOR z kluczem SHA256 z generateEncryptionKey()');
const key = generateEncryptionKey();
const keyBytes = Buffer.from(key, 'hex');
let decrypted2 = Buffer.alloc(encryptedData.length);
for (let i = 0; i < encryptedData.length; i++) {
    decrypted2[i] = encryptedData[i] ^ keyBytes[i % keyBytes.length];
}
console.log('Pierwsze 100 znaków:', decrypted2.slice(0, 100).toString('utf8').substring(0, 100));
console.log('Czy wygląda na tekst?', /^[\x20-\x7E\s]*$/.test(decrypted2.slice(0, 100).toString('utf8')));

// Próba 3: XOR z pojedynczym bajtem (brute force dla pierwszych kilku)
console.log('\n3. XOR z pojedynczymi bajtami (0x00-0xFF)');
let bestMatch = null;
let bestScore = 0;
for (let keyByte = 0; keyByte < 256; keyByte++) {
    let decrypted = Buffer.alloc(Math.min(100, encryptedData.length));
    for (let i = 0; i < decrypted.length; i++) {
        decrypted[i] = encryptedData[i] ^ keyByte;
    }
    const text = decrypted.toString('utf8');
    // Licz znaki drukowalne
    const printableCount = (text.match(/[\x20-\x7E]/g) || []).length;
    if (printableCount > bestScore) {
        bestScore = printableCount;
        bestMatch = { keyByte, text: text.substring(0, 100) };
    }
}
if (bestMatch && bestScore > 50) {
    console.log(`Najlepszy klucz: 0x${bestMatch.keyByte.toString(16).padStart(2, '0')} (${bestScore} znaków drukowalnych)`);
    console.log('Przykład:', bestMatch.text);
}

// Próba 4: Sprawdź czy to Base64
console.log('\n4. Sprawdzenie czy to Base64');
try {
    const base64Str = encryptedData.toString('utf8');
    const decoded = Buffer.from(base64Str, 'base64');
    console.log('Rozmiar po dekodowaniu Base64:', decoded.length);
    console.log('Pierwsze 50 bajtów (hex):', decoded.slice(0, 50).toString('hex'));
} catch (e) {
    console.log('Nie jest Base64:', e.message);
}

// Próba 5: XOR z różnymi sekwencjami
console.log('\n5. XOR z sekwencjami znalezionymi w kodzie');
const sequences = [
    Buffer.from('NEXUS_DEMO_2025_SECURE_KEY'),
    Buffer.from('serial'),
    Buffer.from('SERIAL'),
    Buffer.from('NEXUS'),
    Buffer.from('POS'),
];

sequences.forEach((seq, idx) => {
    let decrypted = Buffer.alloc(Math.min(200, encryptedData.length));
    for (let i = 0; i < decrypted.length; i++) {
        decrypted[i] = encryptedData[i] ^ seq[i % seq.length];
    }
    const text = decrypted.toString('utf8');
    const printableCount = (text.match(/[\x20-\x7E]/g) || []).length;
    if (printableCount > 80) {
        console.log(`Sekwencja ${idx + 1} (${seq.toString('utf8')}): ${printableCount} znaków drukowalnych`);
        console.log('Przykład:', text.substring(0, 100));
    }
});

// Próba 6: Sprawdź czy to może być plik ZIP/archiwum zaszyfrowane
console.log('\n6. Sprawdzenie magic bytes (typ pliku)');
const magic = encryptedData.slice(0, 4).toString('hex');
console.log('Magic bytes:', magic);
if (magic === '504b0304') {
    console.log('To może być ZIP!');
} else if (magic === '7f454c46') {
    console.log('To może być ELF (Linux executable)!');
} else if (magic === '4d5a9000') {
    console.log('To może być PE (Windows executable)!');
} else {
    console.log('Nieznany format pliku');
}

// Próba 7: Sprawdź czy pierwsze bajty po XOR dają sensowny wynik
console.log('\n7. Analiza pierwszych bajtów po różnych transformacjach');
const firstBytes = encryptedData.slice(0, 20);
console.log('Oryginalne (hex):', firstBytes.toString('hex'));

// Sprawdź czy po XOR z różnymi wartościami otrzymamy znane magic bytes
for (let testKey = 0; testKey < 256; testKey++) {
    const test = firstBytes[0] ^ testKey;
    if (test === 0x50 || test === 0x7F || test === 0x4D || test === 0x89) {
        console.log(`Możliwy klucz XOR: 0x${testKey.toString(16).padStart(2, '0')} (pierwszy bajt po XOR: 0x${test.toString(16).padStart(2, '0')})`);
    }
}

console.log('\n=== Koniec analizy ===');




