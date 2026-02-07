const fs = require('fs');
const crypto = require('crypto');

const encryptedData = fs.readFileSync('serial.enc');
console.log('Rozmiar pliku:', encryptedData.length, 'bajtów\n');

// Sprawdź czy plik może być zaszyfrowany AES
console.log('=== Sprawdzanie możliwych algorytmów ===\n');

// Próba 1: Sprawdź czy to może być Base64, a potem AES
console.log('1. Próba dekodowania Base64 + analiza');
try {
    const base64Str = encryptedData.toString('utf8');
    const decoded = Buffer.from(base64Str, 'base64');
    console.log('   Rozmiar po Base64:', decoded.length);
    console.log('   Pierwsze 16 bajtów (hex):', decoded.slice(0, 16).toString('hex'));
    
    // Sprawdź czy rozmiar jest wielokrotnością 16 (blok AES)
    if (decoded.length % 16 === 0) {
        console.log('   ✓ Rozmiar jest wielokrotnością 16 (może być AES)');
    }
} catch (e) {
    console.log('   Nie jest Base64');
}

// Próba 2: Sprawdź różne możliwe klucze
console.log('\n2. Próba z różnymi możliwymi kluczami');
const possibleKeys = [
    'serial',
    'SERIAL',
    'Serial',
    'NEXUS',
    'nexus',
    'POS',
    'pos',
    'NEXUS_POS',
    'nexus_pos',
    'winrar',
    'WINRAR',
    'WinRAR',
    '12345678',
    'password',
    'secret',
    generateEncryptionKey(),
];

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

possibleKeys.forEach((key, idx) => {
    try {
        // XOR z kluczem
        const keyBuf = typeof key === 'string' ? Buffer.from(key) : Buffer.from(key, 'hex');
        let decrypted = Buffer.alloc(Math.min(200, encryptedData.length));
        for (let i = 0; i < decrypted.length; i++) {
            decrypted[i] = encryptedData[i] ^ keyBuf[i % keyBuf.length];
        }
        
        const text = decrypted.toString('utf8');
        const printableCount = (text.match(/[\x20-\x7E]/g) || []).length;
        const ratio = (printableCount / decrypted.length) * 100;
        
        if (ratio > 70) {
            console.log(`   Klucz ${idx + 1} (${typeof key === 'string' ? key.substring(0, 20) : 'hex'}): ${ratio.toFixed(1)}% drukowalnych`);
            console.log(`   Przykład: ${text.substring(0, 80)}`);
        }
    } catch (e) {
        // Ignoruj błędy
    }
});

// Próba 3: Sprawdź czy to może być plik z nagłówkiem zaszyfrowanym
console.log('\n3. Analiza struktury pliku');
console.log('   Pierwsze 32 bajty (hex):');
const first32 = encryptedData.slice(0, 32);
for (let i = 0; i < 32; i += 16) {
    const chunk = first32.slice(i, i + 16);
    const hex = chunk.toString('hex');
    const ascii = chunk.toString('ascii').replace(/[^\x20-\x7E]/g, '.');
    console.log(`   ${i.toString(16).padStart(4, '0')}: ${hex}  ${ascii}`);
}

// Próba 4: Sprawdź entropię (wysoka entropia = zaszyfrowane)
console.log('\n4. Analiza entropii (wysoka = zaszyfrowane)');
const byteFreq = new Array(256).fill(0);
const sampleSize = Math.min(10000, encryptedData.length);
for (let i = 0; i < sampleSize; i++) {
    byteFreq[encryptedData[i]]++;
}

let entropy = 0;
for (let i = 0; i < 256; i++) {
    if (byteFreq[i] > 0) {
        const p = byteFreq[i] / sampleSize;
        entropy -= p * Math.log2(p);
    }
}
console.log(`   Entropia: ${entropy.toFixed(2)} bits/byte (max 8.0)`);
if (entropy > 7.5) {
    console.log('   ✓ Wysoka entropia - plik prawdopodobnie zaszyfrowany');
} else if (entropy < 4.0) {
    console.log('   ⚠ Niska entropia - może być tekst lub słabo zaszyfrowany');
}

// Próba 5: Sprawdź czy może być to plik z XOR i rotacją
console.log('\n5. Próba z rotacją bitów');
for (let rot = 1; rot <= 7; rot++) {
    let decrypted = Buffer.alloc(Math.min(100, encryptedData.length));
    for (let i = 0; i < decrypted.length; i++) {
        let byte = encryptedData[i];
        // Rotacja bitów
        byte = ((byte << rot) | (byte >> (8 - rot))) & 0xFF;
        // XOR z prostym kluczem
        byte = byte ^ 0xAA;
        decrypted[i] = byte;
    }
    const text = decrypted.toString('utf8');
    const printableCount = (text.match(/[\x20-\x7E]/g) || []).length;
    if (printableCount > 70) {
        console.log(`   Rotacja ${rot} bitów + XOR 0xAA: ${printableCount}% drukowalnych`);
        console.log(`   Przykład: ${text.substring(0, 60)}`);
    }
}

// Próba 6: Sprawdź czy może być to plik z wieloma warstwami XOR
console.log('\n6. Próba z wieloma warstwami XOR (jak w main.js)');
const xorKeys = [0x5A, 0x3F, 0x8C, 0x2D, 0x7E, 0x1A, 0x9B, 0x4C];
let temp = Buffer.from(encryptedData);
// Odwróć proces z main.js
// WARSTWA 1: XOR z kluczami
for (let i = 0; i < Math.min(200, temp.length); i++) {
    temp[i] = temp[i] ^ xorKeys[i % xorKeys.length];
}

// Sprawdź czy teraz wygląda lepiej
const text = temp.slice(0, 200).toString('utf8');
const printableCount = (text.match(/[\x20-\x7E]/g) || []).length;
console.log(`   Po pierwszej warstwie XOR: ${printableCount}% drukowalnych`);
if (printableCount > 80) {
    console.log(`   Przykład: ${text.substring(0, 100)}`);
}

console.log('\n=== Koniec zaawansowanej analizy ===');




