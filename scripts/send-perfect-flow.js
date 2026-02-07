const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj dane z BEZPOŚREDNIEJ rejestracji w chmurze
const creds = JSON.parse(fs.readFileSync('direct_insft_pos2_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = creds.mpuid;
const LOCATION_ID = "36499";

// Konfiguracja "Perfect Flow"
const PRINTER_ID = "EBT2101695543";
const POS_VER = "3.5.2"; // To ma się wyświetlać w dashboardzie
const MP_VER = "3.5.2";

console.log("🚀 WYSYŁANIE 'PERFECT FLOW' (POS 0002)");
console.log(`MPUID: ${MPUID}`);
console.log(`Printer ID: ${PRINTER_ID}`);
console.log("");

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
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
    console.log(`1️⃣ Wysyłanie diagnostyki (pos_ver: ${POS_VER})...`);
    
    const diagPayload = {
        "mp_ver": MP_VER,
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": MPUID,
                    "pos_ver": POS_VER, // <--- To decyduje o wersji w dashboardzie
                    "last_receipt_no": "100"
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

async function sendReceipt(i) {
    const now = new Date();
    const receiptNo = (100 + i).toString(); // Sekwencyjne numery
    const price = (10 + i * 1.5).toFixed(2);

    console.log(`\n🧾 [${i}] Wysyłanie paragonu nr ${receiptNo} (${price} PLN)...`);

    const receiptPayload = {
        "radId": MPUID,
        "terminalUniqueNumber": MPUID,
        "onlineRequestId": 500 + i, // Symulujemy ID z calculate
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "850",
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
            "prodCode": "123",
            "prodBarcode": "5900000000123",
            "price": price,
            "prodName": "TESTOWY PRODUKT",
            "currency": "PLN",
            "position": "1",
            "value": price,
            "receiptNumber": receiptNo,
            "group": "16"
        }]
    };

    const encryptedReceipt = encrypt(JSON.stringify(receiptPayload), KEY);
    
    // Używamy endpointu /receipts/send_receipt (to tam trafiają potwierdzone paragony)
    const res = await requestCloud('/receipts/send_receipt', 'POST', encryptedReceipt);

    console.log(`   Status: ${res.statusCode}`);
    if (res.statusCode === 200) {
        console.log(`   ✅ Wysłano.`);
    } else {
        console.log(`   ❌ Błąd: ${res.body}`);
    }
}

async function main() {
    await sendDiagnostics();
    await new Promise(r => setTimeout(r, 2000));
    
    for (let i = 1; i <= 3; i++) {
        await sendReceipt(i);
        await new Promise(r => setTimeout(r, 1000));
    }
    
    console.log("\n🏁 ZAKOŃCZONO!");
}

main().catch(console.error);
