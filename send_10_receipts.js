const https = require('https');
const crypto = require('crypto');

// === KONFIGURACJA ===
const EDGE_API_HOST = 'edge-api.europlatform.pl';
const LOCATION_ID = 36499;
const PIN = '399975';
const POS_NUM = Math.floor(Math.random() * 800) + 100;

const LOCATION_STR = LOCATION_ID.toString().padStart(6, '0');
const POS_STR = POS_NUM.toString().padStart(4, '0');
const MPUID = `67677300000000${LOCATION_STR}${POS_STR}`;

console.log('=== EUROPLATFORM MASS SENDER (10 RECEIPTS) ===');
console.log(`Target: ${EDGE_API_HOST}`);
console.log(`MPUID: ${MPUID}`);

// === FUNKCJE POMOCNICZE ===

function request(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: EDGE_API_HOST,
            port: 443,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                ...headers
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    if (data.trim().startsWith('{') || data.trim().startsWith('[')) {
                        resolve({ status: res.statusCode, body: JSON.parse(data), raw: data });
                    } else {
                        resolve({ status: res.statusCode, body: data, raw: data });
                    }
                } catch (e) {
                    resolve({ status: res.statusCode, body: data, raw: data });
                }
            });
        });

        req.on('error', reject);
        if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
        req.end();
    });
}

function hexToBytes(hex) {
    const bytes = [];
    for (let c = 0; c < hex.length; c += 2)
        bytes.push(parseInt(hex.substr(c, 2), 16));
    return Buffer.from(bytes);
}

function encrypt(text, keyHex) {
    const key = hexToBytes(keyHex);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function decrypt(encryptedBase64, keyHex) {
    const key = hexToBytes(keyHex);
    const iv = Buffer.alloc(16, 0);
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(encryptedBase64, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

function getRandomItem() {
    const items = [
        { name: 'Mleko 3.2%', price: 3.50, vat: 'A' },
        { name: 'Chleb', price: 4.20, vat: 'B' },
        { name: 'Maslo', price: 7.99, vat: 'A' },
        { name: 'Ser Zolty', price: 12.50, vat: 'A' },
        { name: 'Szynka', price: 25.00, vat: 'A' },
        { name: 'Woda 1.5L', price: 2.50, vat: 'A' },
        { name: 'Piwo', price: 4.50, vat: 'A' },
        { name: 'Czekolada', price: 5.99, vat: 'A' },
        { name: 'Chipsy', price: 6.50, vat: 'A' },
        { name: 'Cola 0.5L', price: 3.99, vat: 'A' }
    ];
    return items[Math.floor(Math.random() * items.length)];
}

// === GŁÓWNA LOGIKA ===

async function run() {
    try {
        // 0. ODKRYWANIE API (OpenAPI)
        console.log('\n[0] Pobieranie dokumentacji API (OpenAPI)...');
        const apiSpec = await request('/openapi.json', 'GET');
        
        let receiptEndpoint = '/receipts/send_receipt'; // Znaleziony wcześniej
        
        if (apiSpec.status === 200 && apiSpec.body.paths) {
            const paths = Object.keys(apiSpec.body.paths);
            const found = paths.find(p => p.includes('receipt') && p.includes('send'));
            if (found) {
                receiptEndpoint = found;
                console.log(`✅ Potwierdzono endpoint: ${receiptEndpoint}`);
            }
        }

        // 1. REJESTRACJA
        console.log('\n[1] Rejestracja...');
        const regRes = await request('/v2/auth/registration', 'POST', {
            mp_vendor_code: "CCI",
            mpuid: MPUID,
            location_id: LOCATION_ID,
            source: "rad3",
            pin: PIN
        });

        if (regRes.status !== 200 && regRes.status !== 201) {
            console.error('❌ Błąd rejestracji:', regRes.body);
            return;
        }

        const token = regRes.body.token;
        const cryptoKey = regRes.body.crypto_key;
        console.log('✅ Zarejestrowano pomyślnie!');

        // 2. PĘTLA WYSYŁANIA PARAGONÓW
        console.log('\n[2] Rozpoczynam wysyłanie 10 paragonów...');
        
        for (let i = 1; i <= 10; i++) {
            console.log(`\n--- Paragon ${i}/10 ---`);
            
            const now = new Date();
            const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '.');
            const timeStr = now.toTimeString().slice(0, 8);
            const receiptNo = Math.floor(Math.random() * 100000).toString();
            
            // Generuj losowe pozycje (1-5 pozycji)
            const numItems = Math.floor(Math.random() * 5) + 1;
            const receiptItems = [];
            let totalValue = 0;
            
            for (let j = 0; j < numItems; j++) {
                const item = getRandomItem();
                const qty = Math.floor(Math.random() * 3) + 1;
                const value = item.price * qty;
                totalValue += value;
                
                receiptItems.push({
                    isReturn: false,
                    totalPositions: String(numItems),
                    isCancelled: false,
                    quantity: qty.toFixed(4),
                    timestampDate: dateStr,
                    vat: item.vat,
                    timestampTime: timeStr,
                    discount: "0.00",
                    isPackage: false,
                    prodCode: Math.floor(Math.random() * 10000).toString(),
                    prodBarcode: "590" + Math.floor(Math.random() * 10000000000).toString().padStart(10, '0'),
                    price: item.price.toFixed(2),
                    prodName: `${item.name}{=}szt{=}0{=}23.00`,
                    currency: "PLN",
                    position: String(j + 1),
                    value: value.toFixed(2),
                    receiptNumber: receiptNo,
                    group: "1"
                });
            }
            
            const receiptPayload = {
                terminalUniqueNumber: MPUID,
                radId: MPUID,
                receiptDetails: receiptItems,
                receipt: [{
                    totalPositions: String(numItems),
                    dailyReportNumber: "1",
                    timestampDate: dateStr,
                    timestampTime: timeStr,
                    printerId: "HACKER-PRINTER",
                    printoutNumber: receiptNo,
                    currency: `PLN\t2\tkasjer\tPLN 0 ${totalValue.toFixed(2)}\t`,
                    fiscalization: "true",
                    value: totalValue.toFixed(2),
                    cash: totalValue.toFixed(2),
                    receiptNumber: receiptNo,
                    cardNumber: ""
                }]
            };

            const encryptedPayload = encrypt(JSON.stringify(receiptPayload), cryptoKey);

            const sendRes = await request(receiptEndpoint, 'POST', encryptedPayload, {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/text'
            });

            if (sendRes.status === 200) {
                try {
                    let result;
                    if (typeof sendRes.body === 'string' && !sendRes.body.startsWith('{')) {
                        const decrypted = decrypt(sendRes.body, cryptoKey);
                        result = JSON.parse(decrypted);
                    } else {
                        result = sendRes.body;
                    }
                    
                    if (result.requestAccepted) {
                        console.log(`✅ Paragon ${receiptNo} przyjęty (Kwota: ${totalValue.toFixed(2)} PLN)`);
                    } else {
                        console.log(`⚠️ Paragon ${receiptNo} odrzucony:`, result);
                    }
                } catch (e) {
                    console.log(`⚠️ Błąd parsowania odpowiedzi dla paragonu ${receiptNo}`);
                }
            } else {
                console.log(`❌ Błąd HTTP ${sendRes.status} dla paragonu ${receiptNo}`);
            }
            
            // Krótkie opóźnienie, żeby nie zalać serwera
            await new Promise(r => setTimeout(r, 500));
        }

        console.log('\n✅ Zakończono wysyłanie 10 paragonów.');

    } catch (e) {
        console.error('❌ Błąd:', e);
    }
}

run();
