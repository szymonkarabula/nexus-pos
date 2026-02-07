const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * SKRYPT 5: Finalizacja Paragonu (Send Receipt)
 * Wysłanie zafiskalizowanego paragonu.
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function loadToken() {
    const path = config.getTokenPath();
    if (!fs.existsSync(path)) throw new Error('Brak tokenu');
    return JSON.parse(fs.readFileSync(path, 'utf8'));
}

function request(path, method, data, token) {
    const options = {
        hostname: config.host,
        port: config.port,
        path: path,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${token}`,
            'Content-Length': Buffer.byteLength(data)
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function sendReceipt() {
    console.log(`🧾 [5/5] Wysyłanie paragonu (Send Receipt)...`);
    
    try {
        const tokenData = loadToken();
        
        const receiptData = {
            "radId": config.mpuid,
            "receipt": [{
                "cardNumber": "",
                "cash": "1.00",
                "currency": "PLN\t2\tkasjer\tPLN 0 1.00\t",
                "dailyReportNumber": "552",
                "fiscalization": "true",
                "printerId": "EBT2101695501",
                "printoutNumber": "29981",
                "receiptNumber": "102",
                "timestampDate": new Date().toISOString().slice(0,10).replace(/-/g, '.'),
                "timestampTime": new Date().toTimeString().slice(0,8),
                "totalPositions": "1",
                "value": "1.00"
            }],
            "receiptDetails": [{
                "currency": "PLN",
                "discount": "0.00",
                "group": "1",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "1.00",
                "prodBarcode": "123",
                "prodCode": "123",
                "prodName": "TEST PRODUCT",
                "quantity": "1.000",
                "receiptNumber": "102",
                "timestampDate": new Date().toISOString().slice(0,10).replace(/-/g, '.'),
                "timestampTime": new Date().toTimeString().slice(0,8),
                "totalPositions": "1",
                "value": "1.00",
                "vat": "A"
            }],
            "terminalUniqueNumber": config.mpuid
        };

        const payload = JSON.stringify(receiptData);
        const encryptedBody = encryption.encrypt(payload, tokenData.crypto_key);

        const res = await request('/v2/pos/online/receipts/send_receipt', 'POST', encryptedBody, tokenData.token);
        console.log(`   Status: ${res.status}`);
        
        if (res.status === 200) {
            console.log('✅✅✅ PARAGON WYSŁANY POMYŚLNIE! ✅✅✅');
            return true;
        } else {
            console.error('❌ Błąd wysyłania:', res.status);
            return false;
        }
    } catch (e) {
        console.error('❌ Błąd:', e.message);
        return false;
    }
}

if (require.main === module) {
    sendReceipt();
}

module.exports = sendReceipt;
