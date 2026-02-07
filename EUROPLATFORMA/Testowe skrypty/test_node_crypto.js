/**
 * Test szyfrowania Node.js vs Python
 */

const crypto = require('crypto');

function encryptData(plaintext, key) {
    const iv = Buffer.alloc(16, 0); // 16 zer
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true); // PKCS7 padding (domyślne)
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

const key_raw = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062';
const data = {"terminalUniqueNumber":"737883797084000364990001","radId":"737883797084000364990001","receiptDetails":[{"isReturn":false,"totalPositions":"1","isCancelled":false,"quantity":"1.000","timestampDate":"2026.01.25","vat":"A","timestampTime":"14:30:02","discount":"0.00","isPackage":false,"prodCode":"TEST","prodBarcode":"TEST","price":"1.00","prodName":"TEST{=}szt{=}0{=}23.00","currency":"PLN","position":"1","value":"1.00","receiptNumber":"9999","group":"1"}],"receipt":[{"totalPositions":"1","dailyReportNumber":"0","timestampDate":"2026.01.25","timestampTime":"14:30:02","printerId":"","printoutNumber":"0","currency":"PLN\t\t2\ttest\t\t","value":"1.00","cash":"0.00","receiptNumber":"9999","cardNumber":""}]};

const bytes = [];
for (let i = 0; i < 96; i += 3) {
    bytes.push(parseInt(key_raw.substr(i, 3)));
}
const finalKey = Buffer.from(bytes);

const jsonString = JSON.stringify(data);
console.log(`JSON: ${jsonString}`);

const b64 = encryptData(jsonString, finalKey);
console.log(`B64: ${b64}`);
