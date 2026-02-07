const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj token z pliku
const creds = JSON.parse(fs.readFileSync('pos21_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = "676773000000000364990022"; // Nexus POS 22

// DANE Z LOGÓW PC POS
const PCPOS_PRINTER_ID = "EBT2101695501";
const PCPOS_CURRENCY_FMT = "PLN\t\t2\tkasjer\tPLN 0 22.00\t"; // To może być dynamiczne, ale spróbujmy stałe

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
                'Content-Type': 'application/text',
                'Authorization': `Bearer ${TOKEN}`,
                ...headers
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                resolve({ statusCode: res.statusCode, body: data });
            });
        });

        req.on('error', (e) => reject(e));
        req.write(body);
        req.end();
    });
}

function decrypt(encryptedB64, keyHex) {
    try {
        const key = Buffer.from(keyHex, 'hex');
        const iv = Buffer.alloc(16, 0);
        const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
        let decrypted = decipher.update(encryptedB64, 'base64', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch (e) {
        return null;
    }
}

async function sendImpersonatedReceipt(i, variant) {
    const now = new Date();
    const receiptNo = (Math.floor(Date.now() / 1000) + i).toString();
    const amount = "22.00"; // Stała kwota jak w logu

    console.log(`\n🧾 [${i + 1}] Wysyłanie paragonu (Wariant: ${variant})...`);

    // DANE PARAGONU (Kopia z logów PC POS)
    const receiptDetails = [
        {
            "isReturn": false,
            "totalPositions": "5",
            "isCancelled": false,
            "quantity": "1.000",
            "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
            "vat": "C",
            "timestampTime": now.toTimeString().slice(0, 8),
            "discount": "0.00",
            "isPackage": false,
            "prodCode": "1",
            "prodBarcode": "1",
            "price": "6.30",
            "prodName": "CHLEB OKRĄGŁY KROJONY 1KG{=}szt{=}0{=}5.00", // Format PC POS
            "currency": "PLN",
            "position": "1",
            "value": "6.30",
            "receiptNumber": receiptNo,
            "group": "16"
        },
        // ... można dodać więcej, ale jeden wystarczy do testu
    ];

    let printerId = PCPOS_PRINTER_ID;
    if (variant === "NEXUS_PRINTER") printerId = "NEXUS-POS-22";

    const receiptHeader = [{
        "totalPositions": "1", // Zmieniam na 1 bo wysyłam 1 pozycję w details
        "dailyReportNumber": "553", // +1 względem logu
        "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
        "timestampTime": now.toTimeString().slice(0, 8),
        "printerId": printerId,
        "printoutNumber": receiptNo,
        "currency": PCPOS_CURRENCY_FMT, // Format PC POS
        "fiscalization": "true",
        "value": "6.30",
        "cash": "6.30",
        "receiptNumber": receiptNo,
        "cardNumber": ""
    }];

    // 1. CALCULATE
    console.log(`   1️⃣ Calculate...`);
    const calcData = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        receiptDetails: receiptDetails,
        receipt: receiptHeader
    };
    
    const encCalc = encrypt(JSON.stringify(calcData), KEY);
    const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', encCalc);
    
    if (calcRes.statusCode !== 200) {
        console.log(`   ❌ Błąd Calculate: ${calcRes.statusCode}`);
        return;
    }
    
    const calcResponse = decrypt(calcRes.body, KEY);
    let onlineReqId = i + 100;
    try {
        const calcJson = JSON.parse(calcResponse);
        if (calcJson.onlineRequestId) onlineReqId = calcJson.onlineRequestId;
    } catch (e) {}

    // 2. CONFIRM
    console.log(`   2️⃣ Confirm (ID: ${onlineReqId})...`);
    
    const confirmData = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        onlineRequestId: onlineReqId,
        receiptDetails: receiptDetails,
        receipt: receiptHeader
    };

    const encConfirm = encrypt(JSON.stringify(confirmData), KEY);
    const confirmRes = await request('/v2/pos/online/promo/confirm', 'POST', encConfirm);

    if (confirmRes.statusCode === 200) {
        console.log(`   ✅ SUKCES! Paragon wysłany.`);
    } else {
        console.log(`   ❌ Błąd Confirm: ${confirmRes.statusCode}`);
    }
}

async function main() {
    console.log("🚀 START IMPERSONACJI PC POS");
    console.log(`MPUID: ${MPUID}\n`);

    // Wariant 1: Pełna kopia (PrinterID z PC POS)
    await sendImpersonatedReceipt(1, "FULL_COPY");
    
    await new Promise(r => setTimeout(r, 2000));

    // Wariant 2: Nexus Printer ID (dla porównania)
    await sendImpersonatedReceipt(2, "NEXUS_PRINTER");
}

main().catch(console.error);
