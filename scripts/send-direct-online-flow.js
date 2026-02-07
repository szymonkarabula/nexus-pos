const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj dane z BEZPOŚREDNIEJ rejestracji w chmurze
const creds = JSON.parse(fs.readFileSync('direct_insft_pos2_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = creds.mpuid;
const LOCATION_ID = "36499";

console.log("🚀 WYSYŁANIE 'ONLINE FLOW' (Calculate -> Confirm) BEZPOŚREDNIO DO CHMURY");
console.log(`MPUID: ${MPUID}`);
console.log("");

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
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
        // console.error("Decryption error:", e.message);
        return null;
    }
}

function requestCloud(path, method, body) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'edge-api.europlatform.pl',
            port: 443,
            path: path,
            method: method,
            headers: { 
                'Content-Type': 'application/text',
                'Authorization': `Bearer ${TOKEN}`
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

async function sendDiagnostics() {
    console.log("1️⃣ Wysyłanie diagnostyki (Wersja 3.5.2)...");
    
    const diagPayload = {
        "mp_ver": "3.5.2",
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": MPUID,
                    "pos_ver": "3.5.2",
                    "last_receipt_no": "20"
                }],
                "id": LOCATION_ID
            }]
        }],
        "mp_firmware_ver": "7.9.66",
        "mpuid": MPUID,
        "mp_firmware_sub_ver": "158",
        "time": Math.floor(Date.now() / 1000).toString(),
        "mp_vendor_code": "INSFT"
    };

    const encryptedDiag = encrypt(JSON.stringify(diagPayload), KEY);
    const res = await requestCloud('/v2/mp/diagnostics', 'POST', encryptedDiag);
    
    console.log(`   Status: ${res.statusCode}`);
}

async function sendTransaction(i) {
    const now = new Date();
    const receiptNo = (Math.floor(Date.now() / 1000) + i).toString();
    const price = (10 + Math.random() * 50).toFixed(2);
    const PRINTER_ID = "EBT2101695543"; 

    console.log(`\n🔄 [${i}] Transakcja ONLINE (kwota: ${price} PLN)...`);

    // DANE WSPÓLNE
    const receiptDetails = [{
        "isReturn": false,
        "totalPositions": "1",
        "isCancelled": false,
        "quantity": "1.000",
        "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
        "vat": "C",
        "timestampTime": now.toTimeString().slice(0, 8),
        "discount": "0.00",
        "isPackage": false,
        "prodCode": "123",
        "prodBarcode": "5900000000123",
        "price": price,
        "prodName": "TESTOWY PRODUKT ONLINE",
        "currency": "PLN",
        "position": "1",
        "value": price,
        "receiptNumber": receiptNo,
        "group": "16"
    }];

    const receiptHeader = [{
        "totalPositions": "1",
        "dailyReportNumber": "802",
        "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
        "timestampTime": now.toTimeString().slice(0, 8),
        "printerId": PRINTER_ID,
        "printoutNumber": receiptNo,
        "currency": `PLN\t\t2\tkasjer\tPLN 0 ${price}\t`,
        "fiscalization": "true",
        "value": price,
        "cash": price,
        "receiptNumber": receiptNo,
        "cardNumber": ""
    }];

    // KROK 1: CALCULATE
    console.log(`   1️⃣ Calculate...`);
    const calcData = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        receiptDetails: receiptDetails,
        receipt: receiptHeader
    };
    
    const encCalc = encrypt(JSON.stringify(calcData), KEY);
    const calcRes = await requestCloud('/v2/pos/online/promo/calculate2', 'POST', encCalc);
    
    if (calcRes.statusCode !== 200) {
        console.log(`   ❌ Błąd Calculate: ${calcRes.statusCode}`);
        return;
    }

    // Deszyfrowanie odpowiedzi, żeby wyciągnąć onlineRequestId
    let onlineReqId = i + 500; // Fallback
    const decryptedBody = decrypt(calcRes.body, KEY);
    
    if (decryptedBody) {
        try {
            const respJson = JSON.parse(decryptedBody);
            if (respJson.onlineRequestId) {
                onlineReqId = respJson.onlineRequestId;
                console.log(`      ID z chmury: ${onlineReqId}`);
            }
        } catch (e) {
            console.log("      Błąd parsowania odpowiedzi calculate");
        }
    } else {
        console.log("      Nie udało się odszyfrować odpowiedzi calculate (może być pusta lub inny format)");
    }

    // KROK 2: CONFIRM
    console.log(`   2️⃣ Confirm (ID: ${onlineReqId})...`);
    
    const confirmData = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        onlineRequestId: onlineReqId,
        receiptDetails: receiptDetails,
        receipt: receiptHeader
    };

    const encConfirm = encrypt(JSON.stringify(confirmData), KEY);
    const confirmRes = await requestCloud('/v2/pos/online/promo/confirm', 'POST', encConfirm);

    console.log(`      Status: ${confirmRes.statusCode}`);
    
    if (confirmRes.statusCode === 200) {
        console.log(`   ✅ SUKCES! Transakcja zakończona.`);
    } else {
        console.log(`   ❌ Błąd Confirm: ${confirmRes.body}`);
    }
}

async function main() {
    await sendDiagnostics();
    await new Promise(r => setTimeout(r, 1000));
    
    for (let i = 1; i <= 5; i++) {
        await sendTransaction(i);
        await new Promise(r => setTimeout(r, 500));
    }
    
    console.log("\n🏁 ZAKOŃCZONO!");
}

main().catch(console.error);
