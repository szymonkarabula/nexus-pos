/**
 * Test wariantów klucza Node.js
 */

const crypto = require('crypto');

function encryptData(plaintext, key) {
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

const key_raw = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062';
const data = '{"radId": "737883797084000364990001"}';

// Wariant HEX
const key_hex = Buffer.from(key_raw, 'hex').slice(0, 32);
console.log(`HEX B64: ${encryptData(data, key_hex)}`);

// Wariant 3-DIGIT
const bytes = [];
for (let i = 0; i < 96; i += 3) {
    bytes.push(parseInt(key_raw.substr(i, 3)));
}
const key_3dig = Buffer.from(bytes);
console.log(`3DIG B64: ${encryptData(data, key_3dig)}`);
