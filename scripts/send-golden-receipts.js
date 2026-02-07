const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj dane z BEZPOŚREDNIEJ rejestracji w chmurze
const creds = JSON.parse(fs.readFileSync('direct_insft_pos2_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = creds.mpuid;
const LOCATION_ID = "36499";

console.log("🚀 WYSYŁANIE 'ZŁOTYCH' PARAGONÓW (POS 0002)");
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
                    "last_receipt_no": "15"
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
    const receiptNo = (Math.floor(Date.now() / 1000) + i).toString();
    const price = (10 + Math.random() * 50).toFixed(2);

    console.log(`\n🧾 [${i}] Wysyłanie paragonu (kwota: ${price} PLN)...`);

    // UNIKALNY PRINTER ID (żeby nie kolidował z POS 1)
    const PRINTER_ID = "EBT2101695543"; 

    const receiptPayload = {
        "radId": MPUID,
        "terminalUniqueNumber": MPUID,
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "801", // Wysoki numer raportu
            "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
            "timestampTime": now.toTimeString().slice(0, 8),
            "printerId": PRINTER_ID, 
            "printoutNumber": receiptNo,
            "currency": `PLN\t\t2\tkasjer\tPLN 0 ${price}\t`, // Format z tabulatorami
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
            "vat": "C", // Stawka C jak w PC POS
            "timestampTime": now.toTimeString().slice(0, 8),
            "discount": "0.00",
            "isPackage": false,
            "prodCode": "123",
            "prodBarcode": "5900000000123",
            "price": price,
            "prodName": "TESTOWY PRODUKT NEXUS",
            "currency": "PLN",
            "position": "1",
            "value": price,
            "receiptNumber": receiptNo,
            "group": "16" // Grupa 16 jak w PC POS
        }]
    };

    const encryptedReceipt = encrypt(JSON.stringify(receiptPayload), KEY);
    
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
    await new Promise(r => setTimeout(r, 1000));
    
    for (let i = 1; i <= 5; i++) {
        await sendReceipt(i);
        await new Promise(r => setTimeout(r, 500));
    }
    
    console.log("\n🏁 ZAKOŃCZONO!");
}

main().catch(console.error);
