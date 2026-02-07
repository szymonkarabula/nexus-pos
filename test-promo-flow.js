const https = require('https');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// === ENCRYPTION MODULE ===
function encrypt(plaintext, keyHex) {
    if (!keyHex) throw new Error('Brak klucza szyfrowania');
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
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

// === CONFIG LOADER ===
function loadConfig() {
    const appData = process.env.USERPROFILE || process.env.HOME;
    const configPath = path.join(appData, 'AppData', 'Roaming', 'nexus-pos', 'europlatform-config.json');
    
    if (!fs.existsSync(configPath)) {
        throw new Error(`Brak pliku konfiguracji: ${configPath}`);
    }
    
    console.log(`📂 Ładowanie konfiguracji z: ${configPath}`);
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

// === REQUEST HELPER ===
function request(endpoint, method, data, token) {
    const options = {
        hostname: 'rad.mparagon.pl',
        port: 10443,
        path: endpoint,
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

// === MAIN TEST ===
async function runTest() {
    try {
        const config = loadConfig();
        
        // Wyciągamy dane z konfiguracji
        const mpuid = config.station.mpuid;
        const token = config.credentials.token;
        const cryptoKey = config.credentials.cryptoKey;
        
        if (!mpuid || !token || !cryptoKey) {
            throw new Error('Brakuje danych w pliku konfiguracyjnym (mpuid, token lub cryptoKey)');
        }

        console.log(`🔧 MPUID: ${mpuid}`);
        console.log(`🔑 Token: ${token.substring(0, 20)}...`);
        console.log(`🔐 CryptoKey: ${cryptoKey.substring(0, 10)}...`);

        // Dane testowe (Kisiel)
        const itemPrice = "2.00";
        const quantity = "3.000";
        const totalValue = (2.00 * 3).toFixed(2);
        
        const calcData = {
            "radId": mpuid,
            "receipt": [{
                "cardNumber": "", 
                "cash": "0.00",
                "currency": "PLN\t\t2\tkasjer\t\t",
                "dailyReportNumber": "0",
                "printerId": "",
                "printoutNumber": "0",
                "receiptNumber": "TEST_" + Math.floor(Math.random() * 1000),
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
                "prodBarcode": "5900437037219", // Kisiel
                "prodCode": "5900437037219",
                "prodName": "KISIEL SLODKA CHWILA TRUSKAWKA",
                "quantity": quantity,
                "receiptNumber": "TEST_" + Math.floor(Math.random() * 1000),
                "timestampDate": new Date().toISOString().slice(0,10).replace(/-/g, '.'),
                "timestampTime": new Date().toTimeString().slice(0,8),
                "totalPositions": "1",
                "value": totalValue,
                "vat": "A"
            }],
            "terminalUniqueNumber": mpuid
        };

        console.log('\n📤 Wysyłam Calculate2...');
        const payload = JSON.stringify(calcData);
        const encryptedBody = encrypt(payload, cryptoKey);

        const res = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedBody, token);
        console.log(`   Status: ${res.status}`);
        
        if (res.status === 200) {
            console.log('✅ Odpowiedź otrzymana!');
            try {
                const decrypted = decrypt(res.body, cryptoKey);
                console.log('\n--- WYNIK PROMOCJI (Odszyfrowany) ---');
                console.log(JSON.stringify(JSON.parse(decrypted), null, 2));
                console.log('-------------------------------------\n');
                
                const responseData = JSON.parse(decrypted);
                const items = responseData.receiptDetails || [];
                if (items.length > 0) {
                    const discount = parseFloat(items[0].discount);
                    console.log(`💰 Naliczony rabat: ${discount} PLN`);
                }
            } catch (e) {
                console.log('⚠️ Nie udało się odszyfrować odpowiedzi:', e.message);
                console.log('Raw body:', res.body);
            }
        } else {
            console.error('❌ Błąd API:', res.status);
            console.error('Body:', res.body);
        }

    } catch (e) {
        console.error('❌ Błąd krytyczny:', e.message);
    }
}

runTest();
