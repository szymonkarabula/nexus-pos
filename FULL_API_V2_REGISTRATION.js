const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    locationId: '36499',
    pin: '399975',
    posNum: 146,
    mpuid: '737883797084000364990146'
};

function encryptData(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function httpsRequest(endpoint, method, data, headers = {}, useSSL = true) {
    return new Promise((resolve, reject) => {
        const isJson = typeof data === 'object' && data !== null;
        const body = isJson ? JSON.stringify(data) : data;
        
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: endpoint,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                ...headers,
                ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
            },
            rejectUnauthorized: false  // Akceptuj self-signed cert
        };

        const req = https.request(options, (res) => {
            let responseBody = '';
            res.on('data', chunk => responseBody += chunk);
            res.on('end', () => {
                resolve({ status: res.statusCode, body: responseBody, headers: res.headers });
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function step1_Registration() {
    console.log('\n[KROK 1/5] Rejestracja przez POST /v2/auth/registration');
    console.log('─'.repeat(70));
    
    const data = {
        mp_vendor_code: "INSFT",
        mpuid: CONFIG.mpuid,
        location_id: CONFIG.locationId,
        source: "rad3",
        pin: CONFIG.pin
    };
    
    const result = await httpsRequest('/v2/auth/registration', 'POST', data);
    console.log(`Status: ${result.status}`);
    
    if (result.status === 200 || result.status === 201) {
        const tokenData = JSON.parse(result.body);
        console.log(`✅ Token otrzymany: ${tokenData.token.substring(0, 40)}...`);
        console.log(`✅ Crypto Key: ${tokenData.crypto_key}`);
        return tokenData;
    } else if (result.status === 494) {
        console.log('⚠️ Stanowisko już zarejestrowane (494)');
        // Spróbuj pobrać token ponownie
        const result2 = await httpsRequest('/v2/auth/registration', 'POST', data);
        if (result2.status === 200) {
            const tokenData = JSON.parse(result2.body);
            console.log(`✅ Token pobrany dla istniejącego stanowiska`);
            return tokenData;
        }
    }
    
    throw new Error(`Rejestracja nie powiodła się: ${result.status} - ${result.body}`);
}

async function step2_Confirm(token) {
    console.log('\n[KROK 2/5] Potwierdzenie przez PATCH /v2/auth/confirm');
    console.log('─'.repeat(70));
    
    const data = {
        mp_vendor_code: "INSFT",
        mpuid: CONFIG.mpuid,
        location_id: CONFIG.locationId,
        source: "rad3"
    };
    
    const result = await httpsRequest('/v2/auth/confirm', 'PATCH', data, {
        'Authorization': `Bearer ${token}`
    });
    
    console.log(`Status: ${result.status}`);
    console.log(`Body: ${result.body}`);
    
    if (result.status === 200) {
        console.log('✅ Potwierdzenie OK');
        return true;
    } else if (result.status === 500) {
        console.log('⚠️ Błąd 500 - RadServ wymaga restartu po rejestracji');
        return false;
    } else {
        throw new Error(`Potwierdzenie nie powiodło się: ${result.status}`);
    }
}

async function step3_RestartRadServ() {
    console.log('\n[KROK 3/5] Restart RadServ przez /menu/service/restart');
    console.log('─'.repeat(70));
    
    try {
        // Restart często zrywa połączenie, więc timeout jest normalny
        await Promise.race([
            httpsRequest('/menu/service/restart', 'GET', null),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
        ]);
    } catch (e) {
        if (e.message === 'timeout' || e.code === 'ECONNRESET') {
            console.log('✅ Restart zainicjowany (połączenie zerwane - normalne)');
        } else {
            console.log(`⚠️ ${e.message}`);
        }
    }
    
    console.log('⏳ Czekam 25 sekund na restart RadServ...');
    await new Promise(r => setTimeout(r, 25000));
    
    // Sprawdź czy RadServ działa
    try {
        const result = await httpsRequest('/v2/mp/version', 'POST', {});
        if (result.status === 200) {
            console.log('✅ RadServ jest online');
            return true;
        }
    } catch (e) {
        console.log('❌ RadServ nie odpowiada po restarcie');
        return false;
    }
}

async function step4_SendDiagnostics(token) {
    console.log('\n[KROK 4/5] Wysyłanie diagnostyki POS');
    console.log('─'.repeat(70));
    
    const diagData = {
        "mp_vendor_code": "INSFT",
        "mp_version": "3.5.2",
        "mpuid": CONFIG.mpuid,
        "location_id": CONFIG.locationId,
        "source": "rad3",
        "timestamp": new Date().toISOString()
    };
    
    const result = await httpsRequest('/v2/mp/status', 'POST', diagData, {
        'Authorization': `Bearer ${token}`
    });
    
    console.log(`Status: ${result.status}`);
    console.log(`Body: ${result.body.substring(0, 200)}...`);
    
    if (result.status === 200) {
        console.log('✅ Diagnostyka POS wysłana');
        return true;
    } else {
        console.log('⚠️ Diagnostyka zwróciła błąd, ale kontynuujemy...');
        return false;
    }
}

async function step5_SendReceipt(token, cryptoKey) {
    console.log('\n[KROK 5/5] Wysyłanie testowego paragonu');
    console.log('─'.repeat(70));
    
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNum = Math.floor(Math.random() * 9000) + 1000;

    // Calculate2
    console.log('📊 Krok 1: Calculate2...');
    const calcData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "1",
            "printerId": "NEXUS-POS-146",
            "printoutNumber": "1",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "75.50"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "75.50",
            "prodBarcode": "5900146000001",
            "prodCode": "TEST-001",
            "prodName": "Produkt testowy EuroPlatform",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "75.50",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    const encryptedCalc = encryptData(JSON.stringify(calcData), cryptoKey);
    const calcResult = await httpsRequest('/v2/pos/online/promo/calculate2', 'POST', encryptedCalc, {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    });
    
    console.log(`   Status: ${calcResult.status}`);
    if (calcResult.status !== 200) {
        console.log(`   ❌ Calculate2 failed: ${calcResult.body}`);
        return false;
    }
    console.log('   ✅ Calculate2 OK');

    // Send Receipt
    console.log('📤 Krok 2: Send Receipt...');
    const receiptData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "75.50",
            "currency": "PLN\t2\tkasjer\tPLN 0 75.50\t",
            "dailyReportNumber": "1",
            "fiscalization": "true",
            "printerId": "NEXUS-POS-146",
            "printoutNumber": receiptNum.toString(),
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "75.50"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "75.50",
            "prodBarcode": "5900146000001",
            "prodCode": "TEST-001",
            "prodName": "Produkt testowy EuroPlatform",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "75.50",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    const encryptedReceipt = encryptData(JSON.stringify(receiptData), cryptoKey);
    const receiptResult = await httpsRequest('/v2/pos/online/receipts/send_receipt', 'POST', encryptedReceipt, {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    });

    console.log(`   Status: ${receiptResult.status}`);
    if (receiptResult.status === 200) {
        console.log('\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY DO EUROPLATFORMY! 🎉🎉🎉');
        console.log(`📋 Numer paragonu: ${receiptNum}`);
        console.log(`💰 Wartość: 75.50 PLN`);
        console.log(`📍 MPUID: ${CONFIG.mpuid}`);
        return true;
    } else {
        console.log(`   ❌ Send Receipt failed: ${receiptResult.body}`);
        return false;
    }
}

async function main() {
    console.log('🚀 PEŁNA REJESTRACJA API V2 + WYSYŁKA PARAGONU');
    console.log(`📍 Stanowisko: ${CONFIG.posNum} (MPUID: ${CONFIG.mpuid})`);
    console.log('='.repeat(70));
    
    try {
        const tokenData = await step1_Registration();
        await step2_Confirm(tokenData.token);
        await step3_RestartRadServ();
        
        // Po restarcie pobierz token ponownie
        console.log('\n[POST-RESTART] Pobieranie tokenu po restarcie...');
        const tokenData2 = await step1_Registration();
        
        await step4_SendDiagnostics(tokenData2.token);
        
        const success = await step5_SendReceipt(tokenData2.token, tokenData2.crypto_key);
        
        if (success) {
            console.log('\n✅ WSZYSTKO WYKONANE POMYŚLNIE!');
            console.log('🎊 Nexus POS → RadServ → EuroPlatform działa!');
        } else {
            console.log('\n❌ Paragon nie przeszedł. Sprawdź logi RadServ.');
        }
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

main();
