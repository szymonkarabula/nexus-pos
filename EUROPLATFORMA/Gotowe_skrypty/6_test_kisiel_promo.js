const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * SKRYPT 6: Test Promocji "KISIEL SŁODKA CHWILA"
 * EAN: 5900437037219
 * Zasada: 3 sztuki = 0.99 zł/szt (razem 2.97 zł)
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function loadToken() {
    const path = config.getTokenPath();
    if (!fs.existsSync(path)) throw new Error('Brak tokenu. Uruchom 1_register.js');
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

async function testPromo() {
    console.log(`🛒 TEST PROMOCJI: Kisiel Słodka Chwila (3 sztuki)`);
    console.log(`📦 EAN: 5900437037219`);
    
    try {
        const tokenData = loadToken();
        
        // Symulujemy koszyk z 3 kisielami
        // Cena regularna np. 2.00 zł (żeby zobaczyć rabat)
        const itemPrice = "2.00";
        const quantity = "3.000";
        const totalValue = (2.00 * 3).toFixed(2); // 6.00

        const calcData = {
            "radId": config.mpuid,
            "receipt": [{
                "cardNumber": "", // Tu ewentualnie numer karty lojalnościowej?
                "cash": "0.00",
                "currency": "PLN\t\t2\tkasjer\t\t",
                "dailyReportNumber": "0",
                "printerId": "",
                "printoutNumber": "0",
                "receiptNumber": "103",
                "timestampDate": new Date().toISOString().slice(0,10).replace(/-/g, '.'),
                "timestampTime": new Date().toTimeString().slice(0,8),
                "totalPositions": "1",
                "value": totalValue
            }],
            "receiptDetails": [{
                "currency": "PLN",
                "discount": "0.00",
                "group": "1",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": itemPrice,
                "prodBarcode": "5900437037219",
                "prodCode": "5900437037219",
                "prodName": "KISIEL SLODKA CHWILA TRUSKAWKA",
                "quantity": quantity,
                "receiptNumber": "103",
                "timestampDate": new Date().toISOString().slice(0,10).replace(/-/g, '.'),
                "timestampTime": new Date().toTimeString().slice(0,8),
                "totalPositions": "1",
                "value": totalValue,
                "vat": "A"
            }],
            "terminalUniqueNumber": config.mpuid
        };

        console.log('📤 Wysyłam Calculate2...');
        const payload = JSON.stringify(calcData);
        const encryptedBody = encryption.encrypt(payload, tokenData.crypto_key);

        const res = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedBody, tokenData.token);
        console.log(`   Status: ${res.status}`);
        
        if (res.status === 200) {
            console.log('✅ Odpowiedź otrzymana!');
            try {
                const decrypted = encryption.decrypt(res.body, tokenData.crypto_key);
                console.log('\n--- WYNIK PROMOCJI (Odszyfrowany) ---');
                console.log(JSON.stringify(JSON.parse(decrypted), null, 2));
                console.log('-------------------------------------\n');
                
                // Analiza
                const responseData = JSON.parse(decrypted);
                const items = responseData.receiptDetails || [];
                if (items.length > 0) {
                    const discount = parseFloat(items[0].discount);
                    console.log(`💰 Naliczony rabat: ${discount} PLN`);
                    if (discount > 0) {
                        console.log('🎉 SUKCES! Promocja zadziałała.');
                    } else {
                        console.log('⚠️ Brak rabatu. Może brakować karty lojalnościowej?');
                    }
                }
            } catch (e) {
                console.log('⚠️ Nie udało się odszyfrować odpowiedzi:', e.message);
                console.log('Raw body:', res.body);
            }
        } else {
            console.error('❌ Błąd API:', res.status);
        }
    } catch (e) {
        console.error('❌ Błąd:', e.message);
    }
}

testPromo();
