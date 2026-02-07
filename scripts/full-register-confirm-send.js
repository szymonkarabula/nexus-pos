const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// KONFIGURACJA
const LOCATION_ID = "36499";
const PIN = "399975";

// Stan globalny
let TOKEN = null;
let KEY = null;
let MPUID = null;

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
        const headers = { 'Content-Type': contentType };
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

async function register(posNum) {
    const posStr = posNum.toString().padStart(4, '0');
    // Prefix INSOFT: 737883797084000 (15 znaków) + LOCATION_ID (5) + POS (4) = 24 znaki
    MPUID = `737883797084000${LOCATION_ID}${posStr}`;
    
    console.log(`\n1️⃣ REJESTRACJA POS ${posStr} jako INSFT...`);
    console.log(`   MPUID: ${MPUID}`);

    const regData = {
        "mp_vendor_code": "INSFT",
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };

    const res = await requestCloud('/v2/auth/registration', 'POST', JSON.stringify(regData));
    
    console.log(`   Status: ${res.statusCode}`);
    
    if (res.statusCode === 201 || res.statusCode === 200) {
        console.log(`   ✅ Rejestracja OK!`);
        try {
            const bodyJson = JSON.parse(res.body);
            TOKEN = bodyJson.token;
            KEY = bodyJson.crypto_key;
            console.log(`   Token: ${TOKEN.substring(0, 50)}...`);
            console.log(`   Key: ${KEY.substring(0, 20)}...`);
            return true;
        } catch (e) {
            console.log(`   ⚠️ Błąd parsowania: ${e.message}`);
            return false;
        }
    } else if (res.statusCode === 494) {
        console.log(`   ⚠️ Już zarejestrowane - próbuję załadować zapisany token...`);
        // Spróbuj załadować z pliku
        try {
            const saved = JSON.parse(fs.readFileSync(`direct_insft_pos${posNum}_token.json`, 'utf8'));
            TOKEN = saved.token;
            KEY = saved.crypto_key;
            MPUID = saved.mpuid;
            console.log(`   ✅ Załadowano token z pliku`);
            return true;
        } catch (e) {
            console.log(`   ❌ Brak zapisanego tokena`);
            return false;
        }
    } else {
        console.log(`   ❌ Błąd: ${res.body}`);
        return false;
    }
}

async function confirmRegistration() {
    console.log(`\n2️⃣ POTWIERDZANIE REJESTRACJI (PATCH /v2/auth/confirm)...`);
    
    const confirmData = {
        "mp_vendor_code": "INSFT",
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };

    // Szyfrujemy payload
    const encryptedBody = encrypt(JSON.stringify(confirmData), KEY);
    
    const res = await requestCloud('/v2/auth/confirm', 'PATCH', encryptedBody, 'application/text', true);
    
    console.log(`   Status: ${res.statusCode}`);
    
    if (res.statusCode === 200) {
        console.log(`   ✅ Rejestracja potwierdzona!`);
        return true;
    } else if (res.statusCode === 404) {
        console.log(`   ⚠️ Endpoint /confirm nie istnieje, próbuję PATCH /registration...`);
        const res2 = await requestCloud('/v2/auth/registration', 'PATCH', encryptedBody, 'application/text', true);
        console.log(`   Status: ${res2.statusCode}`);
        if (res2.statusCode === 200) {
            console.log(`   ✅ Potwierdzono przez PATCH /registration!`);
            return true;
        }
    }
    
    console.log(`   ⚠️ Confirm nie zadziałał, kontynuuję mimo to...`);
    return false;
}

async function sendDiagnostics() {
    console.log(`\n3️⃣ WYSYŁANIE DIAGNOSTYKI...`);
    
    const diagPayload = {
        "mp_ver": "7.9.66.158",
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": MPUID,
                    "pos_ver": "7.9.66.158",
                    "last_receipt_no": "5"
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
    const res = await requestCloud('/v2/mp/diagnostics', 'POST', encryptedDiag, 'application/text', true);
    
    console.log(`   Status: ${res.statusCode}`);
    if (res.statusCode === 200) {
        console.log(`   ✅ Diagnostyka wysłana!`);
        return true;
    } else {
        console.log(`   ❌ Błąd: ${res.body}`);
        return false;
    }
}

async function sendReceipts() {
    console.log(`\n4️⃣ WYSYŁANIE 5 PARAGONÓW...`);
    
    let successCount = 0;
    
    for (let i = 1; i <= 5; i++) {
        const now = new Date();
        const receiptNo = (Math.floor(Date.now() / 1000) + i).toString();
        const price = (5 + Math.random() * 20).toFixed(2);

        console.log(`   🧾 [${i}] Paragon ${receiptNo} (${price} PLN)...`);

        const receiptPayload = {
            "radId": MPUID,
            "terminalUniqueNumber": MPUID,
            "receipt": [{
                "totalPositions": "1",
                "dailyReportNumber": "553",
                "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
                "timestampTime": now.toTimeString().slice(0, 8),
                "printerId": "EBT2101695502",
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
        const res = await requestCloud('/receipts/send_receipt', 'POST', encryptedReceipt, 'application/text', true);

        if (res.statusCode === 200) {
            console.log(`      ✅ OK`);
            successCount++;
        } else {
            console.log(`      ❌ ${res.statusCode}: ${res.body}`);
        }
        
        await new Promise(r => setTimeout(r, 500));
    }
    
    console.log(`\n   Wysłano: ${successCount}/5 paragonów`);
    return successCount;
}

async function main() {
    console.log("╔═══════════════════════════════════════════════════════════╗");
    console.log("║  🚀 PEŁNA REJESTRACJA + CONFIRM + PARAGONY               ║");
    console.log("╚═══════════════════════════════════════════════════════════╝");

    // Próbuj stanowiska 2-10
    for (let posNum = 2; posNum <= 10; posNum++) {
        if (await register(posNum)) {
            // Zapisz dane
            const data = { token: TOKEN, crypto_key: KEY, mpuid: MPUID, vendor: "INSFT" };
            fs.writeFileSync(`direct_insft_pos${posNum}_token.json`, JSON.stringify(data, null, 2));
            
            // Potwierdź rejestrację
            await confirmRegistration();
            
            // Wyślij diagnostykę
            await sendDiagnostics();
            
            // Poczekaj chwilę
            await new Promise(r => setTimeout(r, 2000));
            
            // Wyślij paragony
            const sent = await sendReceipts();
            
            console.log("\n🏁 ZAKOŃCZONO!");
            if (sent > 0) {
                console.log("✅ Sprawdź dashboard EuroPlatform!");
            }
            
            return;
        }
    }
    
    console.log("\n❌ Nie udało się zarejestrować żadnego stanowiska.");
}

main().catch(console.error);
