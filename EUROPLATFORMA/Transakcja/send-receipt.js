/**
 * Wysyłanie paragonu do EuroPlatform przez RadServ
 * 
 * @module Transakcja
 * @description Skrypt do wysyłania paragonów fiskalnych do EuroPlatform
 */

const https = require('https');
const crypto = require('crypto');
const tokenManager = require('../Stanowiska/token-manager');

// Konfiguracja
const CONFIG = {
    radServUrl: 'https://127.0.0.1:10443',
    skipCertValidation: true
};

/**
 * Ładuje token JWT z pliku stanowiska
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 */
async function loadToken(stationNumber = null) {
    return await tokenManager.loadToken(stationNumber);
}

/**
 * Ładuje i konwertuje klucz kryptograficzny z pliku stanowiska
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 */
async function loadCryptoKey(stationNumber = null) {
    const rawKey = await tokenManager.loadCryptoKey(stationNumber);
    // Konwersja HEX (zgodnie z kodem Java ahh.a() i dokumentacją Discovery Report)
    return Buffer.from(rawKey, 'hex').slice(0, 32);
}

/**
 * Szyfruje dane algorytmem AES/CBC/PKCS7 (kompatybilne z PKCS5)
 * Node.js automatycznie dodaje PKCS7 padding
 */
function encryptData(plaintext, key) {
    const iv = Buffer.alloc(16, 0); // 16 zer
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true); // PKCS7 padding (domyślne)
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

/**
 * Wysyła paragon do RadServ
 * @param {Object} receiptData - Dane paragonu
 * @param {string} mpuid - Unikalny identyfikator urządzenia
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 * @returns {Promise<Object>} Odpowiedź z RadServ
 */
async function sendReceipt(receiptData, mpuid, stationNumber = null) {
    const token = await loadToken(stationNumber);
    const finalKey = await loadCryptoKey(stationNumber);

    // Przygotuj dane requestu zgodnie z formatem EuroPlatform
    const requestData = {
        terminalUniqueNumber: mpuid,
        radId: mpuid,
        receiptDetails: receiptData.items.map((item, index) => ({
            isReturn: item.isReturn || false,
            totalPositions: receiptData.items.length.toString(),
            isCancelled: false,
            quantity: item.quantity.toFixed(4), // 4 miejsca dla send_receipt
            timestampDate: receiptData.timestampDate || new Date().toISOString().split('T')[0].replace(/-/g, '.'),
            vat: item.vat || 'C',
            timestampTime: receiptData.timestampTime || new Date().toTimeString().split(' ')[0],
            discount: (item.discount || 0).toFixed(2),
            isPackage: false,
            prodCode: item.code,
            prodBarcode: item.barcode || item.code,
            price: item.price.toFixed(2),
            prodName: item.name,
            currency: 'PLN',
            position: (index + 1).toString(),
            value: (item.price * item.quantity - (item.discount || 0)).toFixed(2),
            receiptNumber: receiptData.receiptNumber.toString(),
            group: item.group || '1'
        })),
        receipt: [{
            totalPositions: receiptData.items.length.toString(),
            dailyReportNumber: receiptData.dailyReportNumber || '999',
            timestampDate: receiptData.timestampDate || new Date().toISOString().split('T')[0].replace(/-/g, '.'),
            timestampTime: receiptData.timestampTime || new Date().toTimeString().split(' ')[0],
            printerId: receiptData.printerId || 'TEST',
            printoutNumber: receiptData.printoutNumber || '9999',
            currency: `PLN\t2\ttest\tPLN 0 ${receiptData.totalAmount.toFixed(2)}\t`, // Specjalny format z tabami
            fiscalization: receiptData.fiscalization ? 'true' : 'false',
            value: receiptData.totalAmount.toFixed(2),
            cash: receiptData.paymentMethod === 'cash' ? receiptData.totalAmount.toFixed(2) : '0.00',
            receiptNumber: receiptData.receiptNumber.toString(),
            cardNumber: receiptData.paymentMethod === 'card' ? (receiptData.cardNumber || '') : ''
        }]
    };

    // Python: json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    const jsonString = JSON.stringify(requestData);
    const encryptedBody = encryptData(jsonString, finalKey);

    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/pos/online/receipts/send_receipt',
            method: 'POST',
            headers: {
                'Content-Type': 'application/text',
                'Authorization': `Bearer ${token}`,
                'Cache-Control': 'no-cache',
                'Pragma': 'no-cache',
                'User-Agent': 'PcmPlatform'  // Zgodnie z zaleceniami z dokumentacji
            },
            rejectUnauthorized: !CONFIG.skipCertValidation
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    // TODO: Odszyfruj odpowiedź jeśli jest zaszyfrowana
                    try {
                        resolve(JSON.parse(data));
                    } catch (e) {
                        resolve({ isAccepted: true, rawResponse: data });
                    }
                } else {
                    reject(new Error(`Send receipt failed: ${res.statusCode} - ${data.substring(0, 500)}`));
                }
            });
        });

        req.on('error', reject);
        req.write(encryptedBody);
        req.end();
    });
}

// Eksport funkcji
module.exports = {
    sendReceipt,
    encryptData,
    loadToken,
    loadCryptoKey
};

// Przykład użycia
if (require.main === module) {
    const receiptData = {
        receiptNumber: 123,
        totalAmount: 25.50,
        paymentMethod: 'cash',
        fiscalization: true,
        printerId: 'EBT2101695501',
        printoutNumber: '29974',
        dailyReportNumber: '552',
        timestampDate: '2026.01.27',
        timestampTime: '14:30:00',
        items: [
            { code: '1', name: 'Produkt 1', price: 10.50, quantity: 2, vat: 'C' },
            { code: '2', name: 'Produkt 2', price: 4.50, quantity: 1, vat: 'C' }
        ]
    };

    sendReceipt(receiptData, '737883797084000364990001')
        .then(result => console.log('Paragon wysłany:', result))
        .catch(error => console.error('Błąd:', error));
}
