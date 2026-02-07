const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// KONFIGURACJA
const LOCATION_ID = "36499";
const PIN = "399975";
const POS_NUM = "0006"; // NOWE STANOWISKO
const VENDOR = "INSFT";
const TARGET_VER = "3.5.2"; // Celujemy w tę wersję
const PRINTER_ID = "EBT2101695543";

// Prefix INSOFT
const MPUID = `737883797084000${LOCATION_ID}${POS_NUM}`;

console.log("╔═══════════════════════════════════════════════════════════╗");
console.log("║  🚀 FRESH START: POS 0006 (FIX VERSION & RECEIPTS)       ║");
console.log("╚═══════════════════════════════════════════════════════════╝");
console.log(`MPUID: ${MPUID}`);

let TOKEN = null;
let KEY = null;

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function requestCloud(path, method, body, contentType = 'application/json', useToken = false) {
    return new Promise((resolve, reject) => {
        const headers = { 
            'Content-Type': contentType,
            'Content-Length': Buffer.byteLength(body)
        };
        if (useToken && TOKEN) {
            headers['Authorization'] = `Bearer ${TOKEN}`;
        }
        
        const options = {
            hostname: 'edge-api.europlatform.pl',
            port: 443,
            path: path,
            method: method,
            headers: headers,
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

async function step1_Register() {
    console.log(`\n1️⃣ REJESTRACJA...`);
    const regData = {
        "mp_vendor_code": VENDOR,
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };

    const res = await requestCloud('/v2/auth/registration', 'POST', JSON.stringify(regData));
    console.log(`   Status: ${res.statusCode}`);

    if (res.statusCode === 201 || res.statusCode === 200) {
        const json = JSON.parse(res.body);
        TOKEN = json.token;
        KEY = json.crypto_key;
        console.log(`   ✅ Token odebrany!`);
        return true;
    } else {
        console.log(`   ❌ Błąd rejestracji: ${res.body}`);
        return false;
    }
}

async function step2_Confirm() {
    console.log(`\n2️⃣ POTWIERDZENIE...`);
    const confirmData = {
        "mp_vendor_code": VENDOR,
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };
    const encrypted = encrypt(JSON.stringify(confirmData), KEY);
    const res = await requestCloud('/v2/auth/confirm', 'PATCH', encrypted, 'application/text', true);
    console.log(`   Status: ${res.statusCode}`);
}

async function step3_Diagnostics() {
    console.log(`\n3️⃣ DIAGNOSTYKA (Wymuszanie wersji ${TARGET_VER})...`);
    
    // Ustawiamy wersję 3.5.2 WSZĘDZIE gdzie się da
    const diagPayload = {
        "mp_ver": TARGET_VER,
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": MPUID,
                    "pos_ver": TARGET_VER,
                    "last_receipt_no": "0"
                }],
                "id": LOCATION_ID
            }]
        }],
        "mp_firmware_ver": "3.5",     // Zmienione z 7.9.66
        "mpuid": MPUID,
        "mp_firmware_sub_ver": "2",   // Zmienione z 158
        "time": Math.floor(Date.now() / 1000).toString(),
        "mp_vendor_code": VENDOR
    };

    const encrypted = encrypt(JSON.stringify(diagPayload), KEY);
    const res = await requestCloud('/v2/mp/diagnostics', 'POST', encrypted, 'application/text', true);
    console.log(`   Status: ${res.statusCode}`);
}

async function step4_Receipts() {
    console.log(`\n4️⃣ WYSYŁANIE REALISTYCZNYCH PARAGONÓW...`);
    
    for (let i = 1; i <= 3; i++) {
        const now = new Date();
        const receiptNo = (200 + i).toString();
        const price = "6.30"; // Cena chleba z logów

        console.log(`   🧾 Paragon nr ${receiptNo}...`);

        const receiptPayload = {
            "radId": MPUID,
            "terminalUniqueNumber": MPUID,
            "onlineRequestId": 1000 + i,
            "receipt": [{
                "totalPositions": "1",
                "dailyReportNumber": "600", // Wysoki numer raportu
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
            }],
            "receiptDetails": [{
                "isReturn": false,
                "totalPositions": "1",
                "isCancelled": false,
                "quantity": "1.000",
                "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
                "vat": "C",
                "timestampTime": now.toTimeString().slice(0, 8),
                "discount": "0.00",
                "isPackage": false,
                "prodCode": "1", // Kod z logów
                "prodBarcode": "1", // Kod z logów
                "price": price,
                "prodName": "CHLEB OKRĄGŁY KROJONY 1KG", // Nazwa z logów
                "currency": "PLN",
                "position": "1",
                "value": price,
                "receiptNumber": receiptNo,
                "group": "16"
            }]
        };

        const encrypted = encrypt(JSON.stringify(receiptPayload), KEY);
        const res = await requestCloud('/receipts/send_receipt', 'POST', encrypted, 'application/text', true);
        
        if (res.statusCode === 200) {
            console.log(`      ✅ OK`);
        } else {
            console.log(`      ❌ Błąd: ${res.statusCode}`);
        }
        
        await new Promise(r => setTimeout(r, 500));
    }
}

async function main() {
    if (await step1_Register()) {
        await step2_Confirm();
        await step3_Diagnostics();
        await new Promise(r => setTimeout(r, 2000));
        await step4_Receipts();
        console.log("\n🏁 GOTOWE! Sprawdź POS 0006.");
    }
}

main().catch(console.error);
