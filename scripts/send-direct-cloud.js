const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj dane z BEZPOŚREDNIEJ rejestracji w chmurze
const creds = JSON.parse(fs.readFileSync('direct_insft_pos2_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = creds.mpuid;
const LOCATION_ID = "36499";

console.log("🚀 WYSYŁANIE BEZPOŚREDNIO DO CHMURY (Token z Edge API)");
console.log(`MPUID: ${MPUID}`);
console.log(`Vendor: INSFT`);
console.log(`Token: ${TOKEN.substring(0, 60)}...`);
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
    console.log("1️⃣ Wysyłanie diagnostyki do chmury...");
    
    const diagPayload = {
        "mp_ver": "7.9.66.158",
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": MPUID,
                    "pos_ver": "7.9.66.158",
                    "last_receipt_no": "0"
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
    if (res.statusCode === 200) {
        console.log("   ✅ Diagnostyka wysłana!");
    } else {
        console.log(`   ❌ Błąd: ${res.body}`);
    }
}

async function sendReceipt(i) {
    const now = new Date();
    const receiptNo = (Math.floor(Date.now() / 1000) + i).toString();
    const price = (5 + Math.random() * 20).toFixed(2);

    console.log(`\n🧾 [${i}] Wysyłanie paragonu (kwota: ${price} PLN)...`);

    // Struktura jak PC POS (grupa 16, VAT C)
    const receiptPayload = {
        "radId": MPUID,
        "terminalUniqueNumber": MPUID,
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "553",
            "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
            "timestampTime": now.toTimeString().slice(0, 8),
            "printerId": "EBT2101695502", // Podobny do PC POS
            "printoutNumber": receiptNo,
            "currency": "PLN",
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
            "prodCode": "1",
            "prodBarcode": "1",
            "price": price,
            "prodName": "CHLEB OKRĄGŁY KROJONY 1KG",
            "currency": "PLN",
            "position": "1",
            "value": price,
            "receiptNumber": receiptNo,
            "group": "16"
        }]
    };

    const encryptedReceipt = encrypt(JSON.stringify(receiptPayload), KEY);
    
    // Endpoint do wysyłki paragonów
    const res = await requestCloud('/receipts/send_receipt', 'POST', encryptedReceipt);

    console.log(`   Status: ${res.statusCode}`);
    
    if (res.statusCode === 200) {
        console.log(`   ✅ SUKCES! Paragon wysłany.`);
    } else {
        console.log(`   ❌ Błąd: ${res.body}`);
    }
}

async function main() {
    // Najpierw diagnostyka
    await sendDiagnostics();
    
    // Czekamy 2 sekundy
    await new Promise(r => setTimeout(r, 2000));
    
    // Wysyłamy 5 paragonów
    for (let i = 1; i <= 5; i++) {
        await sendReceipt(i);
        await new Promise(r => setTimeout(r, 1000));
    }
    
    console.log("\n🏁 ZAKOŃCZONO!");
    console.log("Sprawdź dashboard EuroPlatform!");
}

main().catch(console.error);
