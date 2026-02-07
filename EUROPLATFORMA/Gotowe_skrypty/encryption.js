const crypto = require('crypto');

/**
 * Moduł szyfrowania zgodny z RadServ (AES-256-CBC)
 */

function encrypt(plaintext, keyHex) {
    if (!keyHex) throw new Error('Brak klucza szyfrowania');
    
    // Konwersja klucza HEX na bajty i przycięcie do 32 bajtów (AES-256)
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    
    // IV to zawsze 16 bajtów zerowych
    const iv = Buffer.alloc(16, 0);
    
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true); // PKCS7 padding
    
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    
    return encrypted;
}

function decrypt(encryptedBase64, keyHex) {
    if (!keyHex) throw new Error('Brak klucza szyfrowania');

    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    decipher.setAutoPadding(true);
    
    let decrypted = decipher.update(encryptedBase64, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
}

module.exports = {
    encrypt,
    decrypt
};
