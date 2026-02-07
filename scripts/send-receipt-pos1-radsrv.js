const https = require('https');
const crypto = require('crypto');

// KONFIGURACJA POS 1
const MPUID = "737883797084000364990001";
const TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc";
const KEY_DECIMAL_STRING = "240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062";

// Parsowanie klucza (Decimal String -> Buffer)
function parseKey(decimalString) {
    // String to ciąg bajtów w formacie dziesiętnym, np. "240196..."
    // Musimy go pociąć na bajty. Ale nie ma separatorów?
    // Czekaj, "240" "196" "219"... to są 3 cyfrowe liczby?
    // "240196219089..."
    // 240, 196, 219, 089? Nie, 89.
    // W raporcie mamy: f0c4db59...
    // F0 = 240
    // C4 = 196
    // DB = 219
    // 59 = 89
    // F7 = 247
    // A5 = 165
    // B7 = 183
    // 40 = 64
    // 50 = 80
    // FE = 254
    // 1A = 26
    // 35 = 53
    // CE = 206
    // C8 = 200
    // 61 = 97
    // 4E = 78
    // 1D = 29
    // 44 = 68
    // 70 = 112
    // 73 = 115
    // 65 = 101
    // 8A = 138
    // 1E = 30
    // DF = 223
    // 7D = 125
    // B3 = 179
    // D6 = 214
    // 4F = 79
    // E4 = 228
    // 54 = 84
    // 3D = 61
    // 86 = 134
    
    // Wygląda na to, że liczby są sklejone i mają zmienną długość (1-3 cyfry)? 
    // To niemożliwe do jednoznacznego sparsowania bez separatorów, chyba że każda ma 3 cyfry?
    // 240 196 219 089 (89 ma 2 cyfry, ale może jest 089?)
    // Sprawdźmy długość stringa: 216 znaków.
    // Klucz ma zazwyczaj 64 bajty (lub więcej).
    // Jeśli PC POS używa 32 bajtów (AES-256), to potrzebujemy pierwszych 32 bajtów.
    
    // W raporcie "RAPORT_KONCOWY_HACKER.md" mamy gotowy klucz HEX:
    // f0c4db59f7a5b74050fe1a35cec8614e1d447073658a1edf7db3d64fe4543d86
    
    return Buffer.from("f0c4db59f7a5b74050fe1a35cec8614e1d447073658a1edf7db3d64fe4543d86", "hex");
}

function encrypt(text, key) {
    const iv = Buffer.alloc(16, 0); // Zero IV
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function sendReceipt() {
    const key = parseKey(KEY_DECIMAL_STRING);
    console.log("Klucz (HEX):", key.toString('hex'));
    
    const now = new Date();
    const receiptNo = Math.floor(Date.now() / 1000).toString();
    
    const receiptData = {
        "terminalUniqueNumber": MPUID,
        "radId": MPUID,
        "receiptDetails": [{
            "isReturn": false,
            "totalPositions": "1",
            "isCancelled": false,
            "quantity": "1.0000",
            "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
            "vat": "A",
            "timestampTime": now.toTimeString().slice(0, 8),
            "discount": "0.00",
            "isPackage": false,
            "prodCode": "TEST_POS1",
            "prodBarcode": "5900000000001",
            "price": "1.00",
            "prodName": "TEST RADSERV POS 1",
            "currency": "PLN",
            "position": "1",
            "value": "1.00",
            "receiptNumber": receiptNo,
            "group": "1"
        }],
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "1",
            "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
            "timestampTime": now.toTimeString().slice(0, 8),
            "printerId": "EBT2101695501", // ID z raportu
            "printoutNumber": receiptNo,
            "currency": "PLN",
            "fiscalization": "true",
            "value": "1.00",
            "cash": "1.00",
            "receiptNumber": receiptNo,
            "cardNumber": ""
        }]
    };

    const encryptedBody = encrypt(JSON.stringify(receiptData), key);

    const options = {
        hostname: '127.0.0.1',
        port: 10443,
        path: '/v2/pos/online/promo/confirm',
        method: 'POST',
        headers: {
            'Content-Type': 'application/text',
            'Authorization': `Bearer ${TOKEN}`
        },
        rejectUnauthorized: false
    };

    console.log(`Wysyłanie paragonu do RadServ (POS 1)...`);
    
    const req = https.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
            console.log(`Status: ${res.statusCode}`);
            console.log(`Body (raw): ${data}`);
            try {
                const decrypted = decrypt(data, key);
                console.log(`Body (decrypted): ${decrypted}`);
            } catch (e) {
                console.log(`Nie udało się odszyfrować: ${e.message}`);
            }
        });
    });

    req.on('error', (e) => {
        console.error(`Błąd: ${e.message}`);
    });

    req.write(encryptedBody);
    req.end();
}

function decrypt(encryptedB64, key) {
    const iv = Buffer.alloc(16, 0); // Zero IV
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(encryptedB64, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

sendReceipt();
