/**
 * Obliczanie promocji dla produktów w koszyku
 * 
 * @module Koszyk
 * @description Skrypt do obliczania promocji EuroPlatform dla koszyka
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
 * Oblicza promocje dla produktów w koszyku
 * @param {Array} products - Lista produktów w koszyku
 * @param {string} mpuid - Unikalny identyfikator urządzenia
 * @param {string} cardNumber - Numer karty lojalnościowej (opcjonalnie)
 * @param {string} stationNumber - Numer stanowiska (opcjonalnie)
 * @returns {Promise<Object>} Odpowiedź z promocjami
 */
async function calculatePromotions(products, mpuid, cardNumber = '', stationNumber = null) {
    const token = await loadToken(stationNumber);
    const finalKey = await loadCryptoKey(stationNumber);

    // Przygotuj dane requestu (zgodnie z formatem Python)
    const receiptDetails = products.map((product, index) => ({
        isReturn: false,
        totalPositions: products.length.toString(),
        isCancelled: false,
        quantity: product.quantity.toFixed(3), // 3 miejsca dla calculate2
        timestampDate: new Date().toISOString().split('T')[0].replace(/-/g, '.'),
        vat: product.vat || 'C',
        timestampTime: new Date().toTimeString().split(' ')[0],
        discount: '0.00',
        isPackage: false,
        prodCode: product.code,
        prodBarcode: product.barcode || product.code,
        price: product.price.toFixed(2),
        prodName: product.name,
        currency: 'PLN',
        position: (index + 1).toString(),
        value: (product.price * product.quantity).toFixed(2),
        receiptNumber: '9999', // Tymczasowy
        group: product.group || '1'
    }));

    const requestData = {
        terminalUniqueNumber: mpuid,
        radId: mpuid,
        receiptDetails: receiptDetails,
        receipt: [{
            totalPositions: products.length.toString(),
            dailyReportNumber: '0',
            timestampDate: new Date().toISOString().split('T')[0].replace(/-/g, '.'),
            timestampTime: new Date().toTimeString().split(' ')[0],
            printerId: '',
            printoutNumber: '0',
            currency: 'PLN\t\t2\ttest\t\t', // Specjalny format z tabami
            value: products.reduce((sum, p) => sum + (p.price * p.quantity), 0).toFixed(2),
            cash: '0.00',
            receiptNumber: '9999',
            cardNumber: cardNumber || ''
        }]
    };

    // Python: json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    const jsonString = JSON.stringify(requestData);
    const encryptedBody = encryptData(jsonString, finalKey);

    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/pos/online/promo/calculate2',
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
                        resolve({ rawResponse: data });
                    }
                } else {
                    reject(new Error(`Promocje calculation failed: ${res.statusCode} - ${data.substring(0, 500)}`));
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
    calculatePromotions,
    encryptData,
    loadToken,
    loadCryptoKey
};

// Przykład użycia
if (require.main === module) {
    const products = [
        { code: '1', name: 'Produkt 1', price: 10.50, quantity: 2, vat: 'C' },
        { code: '2', name: 'Produkt 2', price: 5.00, quantity: 1, vat: 'C' }
    ];
    
    calculatePromotions(products, '737883797084000364990001', '9989123456789')
        .then(result => console.log('Promocje:', result))
        .catch(error => console.error('Błąd:', error));
}
