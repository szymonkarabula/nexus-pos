const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj token z pliku
const creds = JSON.parse(fs.readFileSync('pos21_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = "676773000000000364990022";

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
                'Content-Type': 'application/text', // Zawsze text dla zaszyfrowanych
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

async function sendFullReceipt(i) {
    const now = new Date();
    const receiptNo = (Math.floor(Date.now() / 1000) + i).toString();
    const amount = (Math.random() * 50 + 10).toFixed(2);

    console.log(`\n🧾 [${i + 1}] Przetwarzanie paragonu ${receiptNo} (${amount} PLN)...`);

    // DANE PARAGONU (wspólne)
    const receiptDetails = [{
        isReturn: false,
        totalPositions: "1",
        isCancelled: false,
        quantity: "1.0000",
        timestampDate: now.toISOString().slice(0, 10).replace(/-/g, '.'),
        vat: "A",
        timestampTime: now.toTimeString().slice(0, 8),
        discount: "0.00",
        isPackage: false,
        prodCode: `FULL_FLOW_${i}`,
        prodBarcode: `590123456789${i}`,
        price: amount,
        prodName: `PRODUKT FULL FLOW #${i}`,
        currency: "PLN",
        position: "1",
        value: amount,
        receiptNumber: receiptNo,
        group: "1"
    }];

    const receiptHeader = [{
        totalPositions: "1",
        dailyReportNumber: "0", // 0 dla calculate
        timestampDate: now.toISOString().slice(0, 10).replace(/-/g, '.'),
        timestampTime: now.toTimeString().slice(0, 8),
        printerId: "", // Puste dla calculate
        printoutNumber: "0", // 0 dla calculate
        currency: "PLN",
        // fiscalization: "false", // Brak w calculate
        value: amount,
        cash: "0.00",
        receiptNumber: receiptNo,
        cardNumber: ""
    }];

    // 1. CALCULATE (Oblicz promocje)
    console.log(`   1️⃣ Calculate...`);
    const calcData = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        receiptDetails: receiptDetails,
        receipt: receiptHeader
    };
    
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

// ... (wewnątrz sendFullReceipt)

    const encCalc = encrypt(JSON.stringify(calcData), KEY);
    const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', encCalc);
    
    if (calcRes.statusCode !== 200) {
        console.log(`   ❌ Błąd Calculate: ${calcRes.statusCode}`);
        return;
    }
    
    // Odszyfruj odpowiedź Calculate
    const calcResponse = decrypt(calcRes.body, KEY);
    console.log(`   ✅ Calculate OK. Odpowiedź: ${calcResponse}`);
    
    // Parsuj odpowiedź, może tam jest ID?
    let onlineReqId = i + 1;
    try {
        const calcJson = JSON.parse(calcResponse);
        if (calcJson.onlineRequestId) {
            onlineReqId = calcJson.onlineRequestId;
            console.log(`   🔑 Znaleziono onlineRequestId w odpowiedzi: ${onlineReqId}`);
        }
    } catch (e) {}

    // 2. CONFIRM (Potwierdź fiskalizację)
    console.log(`   2️⃣ Confirm (ID: ${onlineReqId})...`);
    
    // Aktualizujemy nagłówek o dane fiskalne
    // Klonujemy głęboko, żeby nie modyfikować oryginału (referencje!)
    const confirmHeader = JSON.parse(JSON.stringify(receiptHeader));
    confirmHeader[0].dailyReportNumber = "1";
    confirmHeader[0].printerId = "NEXUS-POS-22";
    confirmHeader[0].printoutNumber = receiptNo;
    confirmHeader[0].fiscalization = "true";
    confirmHeader[0].cash = amount;

    const confirmData = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        onlineRequestId: onlineReqId, // Używamy ID z odpowiedzi
        receiptDetails: receiptDetails,
        receipt: confirmHeader
    };

    const encConfirm = encrypt(JSON.stringify(confirmData), KEY);
    const confirmRes = await request('/v2/pos/online/promo/confirm', 'POST', encConfirm);

    if (confirmRes.statusCode === 200) {
        console.log(`   ✅ SUKCES! Paragon wysłany.`);
    } else {
        console.log(`   ❌ Błąd Confirm: ${confirmRes.statusCode}`);
        // console.log(`   Body: ${confirmRes.body}`);
    }
}

async function main() {
    console.log("🚀 START PEŁNEGO PROCESU (CALCULATE -> CONFIRM)");
    console.log(`MPUID: ${MPUID}\n`);

    for (let i = 0; i < 5; i++) {
        await sendFullReceipt(i);
        await new Promise(r => setTimeout(r, 1000));
    }
}

main().catch(console.error);
