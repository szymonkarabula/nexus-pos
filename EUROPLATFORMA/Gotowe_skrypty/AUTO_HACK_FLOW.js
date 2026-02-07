const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// --- KONFIGURACJA BAZOWA ---
const BASE_CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    locationId: '36499',
    pin: '399975',
    vendor: 'INSFT',
    servicePassword: '202020',
    nip: '9451570046'
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// --- MODUŁ SZYFROWANIA ---
const encryption = {
    encrypt(plaintext, keyHex) {
        const key = Buffer.from(keyHex, 'hex').slice(0, 32);
        const iv = Buffer.alloc(16, 0);
        const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
        cipher.setAutoPadding(true);
        let encrypted = cipher.update(plaintext, 'utf8', 'base64');
        encrypted += cipher.final('base64');
        return encrypted;
    },
    decrypt(ciphertext, keyHex) {
        const key = Buffer.from(keyHex, 'hex').slice(0, 32);
        const iv = Buffer.alloc(16, 0);
        const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
        decipher.setAutoPadding(true);
        let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    }
};

// --- HELPERY HTTP ---
async function request(path, method, body, token = null, cookies = null) {
    const options = {
        hostname: BASE_CONFIG.host,
        port: BASE_CONFIG.port,
        path: path,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform'
        },
        rejectUnauthorized: false
    };

    if (token) options.headers['Authorization'] = `Bearer ${token}`;
    if (cookies) options.headers['Cookie'] = cookies;

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
        });
        req.on('error', reject);
        if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
        req.end();
    });
}

// --- GŁÓWNA LOGIKA ---
async function runHackerFlow() {
    console.log("🚀 START: PEŁNY AUTOMATYCZNY FLOW HAKERSKI\n");

    let currentMpuid = null;
    let tokenData = null;

    // 1. WYSZUKIWANIE WOLNEGO STANOWISKA (od 13 w górę)
    console.log("🔍 KROK 1: Wyszukiwanie wolnego stanowiska...");
    for (let i = 13; i <= 20; i++) {
        const posStr = i.toString().padStart(4, '0');
        const mpuid = `73788379708400036499${posStr}`;
        console.log(`   Sprawdzam MPUID: ${mpuid}...`);

        const regRes = await request('/v2/auth/registration', 'POST', {
            "mp_vendor_code": BASE_CONFIG.vendor,
            "mpuid": mpuid,
            "location_id": BASE_CONFIG.locationId,
            "source": "rad3",
            "pin": BASE_CONFIG.pin
        });

        if (regRes.status === 201) {
            console.log(`   ✅ Znalazłem wolne stanowisko: ${mpuid}`);
            currentMpuid = mpuid;
            tokenData = JSON.parse(regRes.body);
            break;
        } else {
            console.log(`   ❌ Status ${regRes.status}`);
        }
    }

    if (!currentMpuid) throw new Error("Nie znaleziono wolnego stanowiska!");

    // 2. POTWIERDZENIE (CONFIRM)
    console.log("\n🔐 KROK 2: Potwierdzanie autoryzacji...");
    const confirmPayload = JSON.stringify({
        "mp_vendor_code": BASE_CONFIG.vendor,
        "mpuid": currentMpuid,
        "location_id": BASE_CONFIG.locationId,
        "source": "rad3",
        "pin": BASE_CONFIG.pin
    });
    const encryptedConfirm = encryption.encrypt(confirmPayload, tokenData.crypto_key);
    const confirmRes = await request('/v2/auth/confirm', 'PATCH', encryptedConfirm, tokenData.token);
    
    if (confirmRes.status !== 200) throw new Error(`Błąd potwierdzenia: ${confirmRes.status}`);
    console.log("   ✅ Autoryzacja potwierdzona!");

    // 3. RESTART RADSERV
    console.log("\n🔄 KROK 3: Restartowanie RadServ...");
    try {
        const loginPage = await request('/menu/login', 'GET');
        const cookies = loginPage.headers['set-cookie'];
        await request('/menu/service/login', 'POST', `password=${BASE_CONFIG.servicePassword}`, null, cookies);
        await request('/menu/service/restart', 'GET', null, null, cookies).catch(() => {});
    } catch (e) {
        console.log("   ℹ️ RadServ przerwał połączenie (normalne przy restarcie)");
    }
    console.log("   ⏳ Czekam 20s na pełny restart...");
    await new Promise(r => setTimeout(r, 20000));

    // 4. DIAGNOSTYKA
    console.log("\n📡 KROK 4: Wysyłanie pełnej diagnostyki...");
    const diagPayload = JSON.stringify({
        "mp_ver": "7.9.66.158",
        "companies": [{
            "nip": BASE_CONFIG.nip,
            "locations": [{
                "devices": [{
                    "mcuid": currentMpuid,
                    "pos_ver": "1.0.0",
                    "pos_sub_ver": "NEXUS-HACK-AUTO",
                    "last_receipt_no": "200"
                }],
                "id": BASE_CONFIG.locationId
            }]
        }],
        "mpuid": currentMpuid,
        "mp_vendor_code": BASE_CONFIG.vendor
    });
    const encryptedDiag = encryption.encrypt(diagPayload, tokenData.crypto_key);
    const diagRes = await request('/v2/mp/diagnostics', 'POST', encryptedDiag, tokenData.token);
    console.log(`   ✅ Diagnostyka wysłana (Status: ${diagRes.status})`);

    // 5. TRANSAKCJA Z PROMOCJĄ (MILKA)
    console.log("\n🍫 KROK 5: Test promocji Milka (Calculate2)...");
    const calcPayload = JSON.stringify({
        "radId": currentMpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "0",
            "printerId": "EBT2101695501",
            "printoutNumber": "0",
            "receiptNumber": "201",
            "timestampDate": new Date().toISOString().slice(0,10).replace(/-/g, '.'),
            "timestampTime": new Date().toTimeString().slice(0,8),
            "totalPositions": "1",
            "value": "37.98"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "18.99",
            "prodBarcode": "7622300313357",
            "prodCode": "7622300313357",
            "prodName": "MILKA TOFFEE 300G",
            "quantity": "2.000",
            "receiptNumber": "201",
            "timestampDate": new Date().toISOString().slice(0,10).replace(/-/g, '.'),
            "timestampTime": new Date().toTimeString().slice(0,8),
            "totalPositions": "1",
            "value": "37.98",
            "vat": "A"
        }],
        "terminalUniqueNumber": currentMpuid
    });

    const encryptedCalc = encryption.encrypt(calcPayload, tokenData.crypto_key);
    const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedCalc, tokenData.token);
    
    if (calcRes.status === 200) {
        const decryptedCalc = JSON.parse(encryption.decrypt(calcRes.body, tokenData.crypto_key));
        console.log("   ✅ Odpowiedź Calculate2 odebrana!");
        
        const totalDiscount = decryptedCalc.receiptDetails.reduce((sum, item) => sum + (parseFloat(item.discountValue) || 0), 0);
        console.log(`   💰 WYKRYTY RABAT: ${totalDiscount.toFixed(2)} PLN`);

        if (totalDiscount > 0) {
            console.log("\n✅ PROMOCJA DZIAŁA! Finalizuję transakcję (Confirm)...");
            const confirmData = {
                onlineRequestId: decryptedCalc.onlineRequestId,
                radId: currentMpuid,
                receipt: decryptedCalc.receipt,
                receiptDetails: decryptedCalc.receiptDetails,
                terminalUniqueNumber: currentMpuid
            };
            // Specyficzny format waluty dla EuroPlatform
            const finalValue = decryptedCalc.receipt[0].totalValue;
            confirmData.receipt[0].currency = `PLN\t\t2\tkasjer\tPLN 0 ${finalValue}\t`;

            const encryptedFinal = encryption.encrypt(JSON.stringify(confirmData), tokenData.crypto_key);
            const finalRes = await request('/v2/pos/online/promo/confirm', 'POST', encryptedFinal, tokenData.token);
            console.log(`   ✅ Transakcja sfinalizowana (Status: ${finalRes.status})`);
        } else {
            console.log("   ⚠️ Brak naliczonego rabatu. Sprawdź czy promocja jest aktywna w chmurze.");
        }
    } else {
        console.log(`   ❌ Błąd Calculate2: ${calcRes.status}`);
    }

    console.log("\n🏁 KONIEC FLOW: Stanowisko w pełni gotowe!");
}

runHackerFlow().catch(err => console.error("\n💥 KRYTYCZNY BŁĄD:", err));
