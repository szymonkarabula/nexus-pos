/**
 * Potwierdzenie rejestracji i wysyłka paragonu - stanowisko 12 INSFT
 */
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

const LOCATION_ID = '36499';
const PIN = '399975';

// Wczytaj credentials
const creds = JSON.parse(fs.readFileSync('fresh_insft_pos12_creds.json', 'utf8'));
const MPUID = creds.mpuid;
let TOKEN = creds.token;
let KEY = creds.crypto_key;

console.log('╔════════════════════════════════════════════════════════╗');
console.log('║  ✅ POTWIERDZENIE REJESTRACJI STANOWISKA 12 INSFT     ║');
console.log('╚════════════════════════════════════════════════════════╝\n');

console.log(`📍 MPUID: ${MPUID}`);

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function requestCloud(path, method, body, token = null, contentType = 'application/json') {
    return new Promise((resolve, reject) => {
        const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
        const headers = {
            'Content-Type': contentType,
            'Content-Length': Buffer.byteLength(bodyStr)
        };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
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
            res.on('end', () => resolve({ status: res.statusCode, body: data }));
        });
        req.on('error', reject);
        req.write(bodyStr);
        req.end();
    });
}

async function main() {
    // KROK 1: Potwierdzenie rejestracji (PATCH /v2/auth/confirm)
    console.log('\n[1/3] Potwierdzanie rejestracji (PATCH /v2/auth/confirm)...');
    
    const confirmData = {
        "mp_vendor_code": "INSFT",
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3"
    };
    
    const confirmRes = await requestCloud('/v2/auth/confirm', 'PATCH', confirmData, TOKEN);
    console.log(`   Status: ${confirmRes.status}`);
    
    if (confirmRes.status === 200 || confirmRes.status === 201) {
        console.log('   ✅ Rejestracja potwierdzona!');
        try {
            const bodyJson = JSON.parse(confirmRes.body);
            if (bodyJson.token) {
                TOKEN = bodyJson.token;
                console.log(`   🔑 Nowy token: ${TOKEN.substring(0, 40)}...`);
            }
            if (bodyJson.crypto_key) {
                KEY = bodyJson.crypto_key;
                console.log(`   🔐 Nowy klucz: ${KEY.substring(0, 20)}...`);
            }
            // Aktualizuj plik
            creds.token = TOKEN;
            creds.crypto_key = KEY;
            creds.confirmed = true;
            fs.writeFileSync('fresh_insft_pos12_creds.json', JSON.stringify(creds, null, 2));
        } catch (e) {
            console.log(`   Body: ${confirmRes.body}`);
        }
    } else {
        console.log(`   Body: ${confirmRes.body}`);
        
        // Jeśli błąd, spróbuj ponownej rejestracji z confirm w jednym kroku
        console.log('\n[RETRY] Próba pełnej rejestracji z potwierdzeniem...');
        
        // Najpierw wyczyść
        await requestCloud('/v2/auth/mcuidclear', 'POST', { mpuid: MPUID, pin: PIN });
        
        // Zarejestruj
        const regRes = await requestCloud('/v2/auth/registration', 'POST', confirmData);
        if (regRes.status === 200 || regRes.status === 201) {
            const regBody = JSON.parse(regRes.body);
            TOKEN = regBody.token;
            KEY = regBody.crypto_key;
            console.log(`   ✅ Zarejestrowano! Token: ${TOKEN.substring(0, 40)}...`);
            
            // Potwierdź
            const conf2 = await requestCloud('/v2/auth/confirm', 'PATCH', confirmData, TOKEN);
            console.log(`   Confirm status: ${conf2.status}`);
            if (conf2.status === 200) {
                const confBody = JSON.parse(conf2.body);
                if (confBody.token) TOKEN = confBody.token;
                if (confBody.crypto_key) KEY = confBody.crypto_key;
            }
        }
    }
    
    // KROK 2: Diagnostyka
    console.log('\n[2/3] Wysyłanie diagnostyki...');
    
    const diagPayload = {
        "mp_ver": "3.5.2",
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": MPUID,
                    "pos_ver": "3.5.2",
                    "last_receipt_no": "1"
                }],
                "id": LOCATION_ID
            }]
        }],
        "mp_firmware_ver": "3.5",
        "mpuid": MPUID,
        "mp_firmware_sub_ver": "2",
        "time": Math.floor(Date.now() / 1000).toString(),
        "mp_vendor_code": "INSFT"
    };
    
    const encDiag = encrypt(JSON.stringify(diagPayload), KEY);
    const diagRes = await requestCloud('/v2/mp/diagnostics', 'POST', encDiag, TOKEN, 'application/text');
    console.log(`   Status: ${diagRes.status}`);
    if (diagRes.status === 200) {
        console.log('   ✅ Diagnostyka wysłana!');
    }
    
    // KROK 3: Paragon
    console.log('\n[3/3] Wysyłanie paragonu...');
    
    const now = new Date();
    const price = (Math.random() * 8 + 1).toFixed(2);
    const receiptNo = Math.floor(Date.now() / 1000).toString();
    
    const receiptPayload = {
        "radId": MPUID,
        "terminalUniqueNumber": MPUID,
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "1",
            "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
            "timestampTime": now.toTimeString().slice(0, 8),
            "printerId": "INSFT12",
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
            "prodCode": "TEST",
            "prodBarcode": "5900001000012",
            "price": price,
            "prodName": "PRODUKT TESTOWY",
            "currency": "PLN",
            "position": "1",
            "value": price,
            "receiptNumber": receiptNo,
            "group": "16"
        }]
    };
    
    const encReceipt = encrypt(JSON.stringify(receiptPayload), KEY);
    const receiptRes = await requestCloud('/v2/receipts/send_receipt', 'POST', encReceipt, TOKEN, 'application/text');
    
    console.log(`   Status: ${receiptRes.status}`);
    
    if (receiptRes.status === 200) {
        console.log('\n╔════════════════════════════════════════════════════════╗');
        console.log('║  🎉 SUKCES! STANOWISKO 12 INSFT DZIAŁA!               ║');
        console.log('╚════════════════════════════════════════════════════════╝');
        console.log(`\n📋 Paragon #${receiptNo}`);
        console.log(`💰 Kwota: ${price} PLN`);
        console.log(`📍 MPUID: ${MPUID}`);
        console.log(`🏢 Vendor: INSFT`);
    } else {
        console.log(`   ❌ ${receiptRes.body}`);
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
