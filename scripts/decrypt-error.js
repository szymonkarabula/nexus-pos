const crypto = require('crypto');
const fs = require('fs');

// Wczytaj klucz
const creds = JSON.parse(fs.readFileSync('pos21_token.json', 'utf8'));
const KEY_HEX = creds.crypto_key;
const ENCRYPTED_MSG = "pER68y9U3iWy04d6Jh6w1p+0vZjIVZJZCkzrHIohj2Rlb4FFtWRo5IRDvRI6yRKaWhXgXJnhfTiVHrtv8GldhYVcS8BjQbl9xQhFlGgGzWM5Gm9LufAqjd5M1+1Q7SdC+UCY3AwGsfc01CyrOmQhKQ==";

function decrypt(encryptedB64, keyHex) {
    try {
        const key = Buffer.from(keyHex, 'hex');
        const iv = Buffer.alloc(16, 0); // Zero IV
        const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
        let decrypted = decipher.update(encryptedB64, 'base64', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch (e) {
        console.error('Decryption error:', e.message);
        return null;
    }
}

console.log("Klucz:", KEY_HEX);
console.log("Wiadomość:", ENCRYPTED_MSG);
const decrypted = decrypt(ENCRYPTED_MSG, KEY_HEX);
console.log("Odszyfrowano:", decrypted);
