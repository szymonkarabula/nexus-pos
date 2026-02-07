const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj token z pliku
const creds = JSON.parse(fs.readFileSync('pos21_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = "676773000000000364990022";
const LOCATION_ID = "36499";
const PIN = "399975";

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function request(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: path,
            method: method,
            headers: { 
                'Content-Type': headers.contentType || 'application/json',
                ...headers
            },
            rejectUnauthorized: false
        };

        if (headers.Authorization) {
            options.headers['Authorization'] = headers.Authorization;
        }

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                resolve({ statusCode: res.statusCode, body: data });
            });
        });

        req.on('error', (e) => reject(e));
        if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
        req.end();
    });
}

async function main() {
    console.log("╔═══════════════════════════════════════════════════════════╗");
    console.log("║  🚀 CONFIRM + SEND 5 RECEIPTS (POS 22)                   ║");
    console.log("╚═══════════════════════════════════════════════════════════╝\n");
    console.log(`MPUID: ${MPUID}`);
    console.log(`Token: ${TOKEN.substring(0, 30)}...`);
    console.log(`Key: ${KEY}\n`);

    // 1. POTWIERDZENIE REJESTRACJI
    console.log("1️⃣ Potwierdzanie rejestracji (PATCH /v2/auth/confirm)...");
    
    const confirmPayload = {
        mp_vendor_code: "CCI",
        mpuid: MPUID,
        location_id: LOCATION_ID,
        source: "rad3",
        pin: PIN
    };
    
    // Szyfrujemy payload
    const encryptedConfirm = encrypt(JSON.stringify(confirmPayload), KEY);
    
    const confirmRes = await request('/v2/auth/confirm', 'PATCH', encryptedConfirm, {
        'Authorization': `Bearer ${TOKEN}`,
        'Content-Type': 'application/text'
    });
    
    console.log(`   Status: ${confirmRes.statusCode}`);
    if (confirmRes.statusCode === 200) {
        console.log("   ✅ Potwierdzono!");
    } else {
        console.log(`   ⚠️ Odpowiedź: ${confirmRes.body}`);
    }

    // Czekamy na restart RadServ
    console.log("\n   Czekam 3 sekundy na przetworzenie...\n");
    await new Promise(r => setTimeout(r, 3000));

    // 2. WYSYŁKA 5 PARAGONÓW
    console.log("2️⃣ Wysyłanie 5 paragonów...\n");

    for (let i = 0; i < 5; i++) {
        const now = new Date();
        const receiptNo = (Math.floor(Date.now() / 1000) + i).toString();
        const amount = (Math.random() * 50 + 10).toFixed(2);

        const receiptData = {
            terminalUniqueNumber: MPUID,
            radId: MPUID,
            onlineRequestId: i + 1,
            receiptDetails: [{
                isReturn: false,
                totalPositions: "1",
                isCancelled: false,
                quantity: "1.0000",
                timestampDate: now.toISOString().slice(0, 10).replace(/-/g, '.'),
                vat: "A",
                timestampTime: now.toTimeString().slice(0, 8),
                discount: "0.00",
                isPackage: false,
                prodCode: `NEXUS_${i + 1}`,
                prodBarcode: `590123456789${i}`,
                price: amount,
                prodName: `PRODUKT NEXUS #${i + 1}`,
                currency: "PLN",
                position: "1",
                value: amount,
                receiptNumber: receiptNo,
                group: "1"
            }],
            receipt: [{
                totalPositions: "1",
                dailyReportNumber: "1",
                timestampDate: now.toISOString().slice(0, 10).replace(/-/g, '.'),
                timestampTime: now.toTimeString().slice(0, 8),
                printerId: "NEXUS-POS-22",
                printoutNumber: receiptNo,
                currency: "PLN",
                fiscalization: "true",
                value: amount,
                cash: amount,
                receiptNumber: receiptNo,
                cardNumber: ""
            }]
        };

        // Szyfrujemy paragon
        const encryptedReceipt = encrypt(JSON.stringify(receiptData), KEY);

        console.log(`🧾 [${i + 1}/5] Wysyłanie paragonu (Nr: ${receiptNo}, Kwota: ${amount} PLN)...`);

        const receiptRes = await request('/v2/pos/online/promo/confirm', 'POST', encryptedReceipt, {
            'Authorization': `Bearer ${TOKEN}`,
            'Content-Type': 'application/text'
        });

        if (receiptRes.statusCode === 200) {
            console.log(`   ✅ Sukces!`);
        } else {
            console.log(`   ❌ Błąd: ${receiptRes.statusCode} ${receiptRes.body.substring(0, 50)}`);
        }

        await new Promise(r => setTimeout(r, 1000));
    }

    console.log("\n╔═══════════════════════════════════════════════════════════╗");
    console.log("║  ✅ ZAKOŃCZONO! Sprawdź panel EuroPlatform.              ║");
    console.log("╚═══════════════════════════════════════════════════════════╝");
}

main().catch(console.error);
