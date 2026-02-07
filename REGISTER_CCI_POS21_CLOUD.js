const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// MCUID ze stanowiska 21 w RadServ
const MCUID = '676773000000000364990021';
const LOCATION_ID = '36499';
const PIN = '399975';

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function requestCloud(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
        const options = {
            hostname: 'edge-api.europlatform.pl',
            port: 443,
            path: path,
            method: method,
            headers: {
                'Content-Type': headers['Content-Type'] || 'application/json',
                ...headers,
                'Content-Length': Buffer.byteLength(bodyStr)
            },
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
    console.log('╔════════════════════════════════════════════════════╗');
    console.log('║  🚀 REJESTRACJA CCI POS21 + PARAGON (DIRECT CLOUD)║');
    console.log('╚════════════════════════════════════════════════════╝');
    console.log(`\n📍 MCUID: ${MCUID} (ten sam co w RadServ!)`);
    console.log(`🏢 Vendor: CCI`);
    
    // KROK 1: Rejestracja w chmurze
    console.log('\n[1/2] Rejestracja w chmurze...');
    
    const regRes = await requestCloud('/v2/auth/registration', 'POST', {
        mp_vendor_code: "CCI",
        mpuid: MCUID,
        location_id: LOCATION_ID,
        source: "rad3",
        pin: PIN
    });
    
    console.log(`   Status: ${regRes.status}`);
    
    if (regRes.status !== 200 && regRes.status !== 201) {
        if (regRes.status === 494) {
            console.log('   ⚠️ Stanowisko już zarejestrowane w chmurze!');
            console.log('   💡 Używam Direct Cloud do wysłania paragonu...');
        } else {
            console.log(`   Body: ${regRes.body}`);
            return;
        }
    }
    
    let token, cryptoKey;
    
    if (regRes.body && regRes.body.trim().length > 0) {
        try {
            const tokenData = JSON.parse(regRes.body);
            token = tokenData.token;
            cryptoKey = tokenData.crypto_key;
            console.log(`   ✅ Token: ${token.substring(0, 35)}...`);
            
            // Zapisz token
            fs.writeFileSync('direct_cci_pos21_token.json', JSON.stringify({
                mpuid: MCUID,
                token,
                crypto_key: cryptoKey,
                vendor: 'CCI',
                registered: new Date().toISOString()
            }, null, 2));
            console.log('   💾 Token zapisany: direct_cci_pos21_token.json');
        } catch (e) {
            console.log('   ⚠️ Brak tokenu w odpowiedzi 494');
            return;
        }
    }
    
    if (!token || !cryptoKey) {
        console.log('\n❌ Brak tokenu - nie można wysłać paragonu.');
        return;
    }
    
    // KROK 2: Wysyłka paragonu
    console.log('\n[2/2] Wysyłanie paragonu (max 10 PLN)...');
    
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNo = Math.floor(Date.now() / 1000).toString();
    const price = (Math.random() * 8 + 1).toFixed(2);
    
    const receiptPayload = {
        "radId": MCUID,
        "terminalUniqueNumber": MCUID,
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "1",
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "printerId": "NEXUS21",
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
            "timestampDate": dateStr,
            "vat": "C",
            "timestampTime": timeStr,
            "discount": "0.00",
            "isPackage": false,
            "prodCode": "TEST21",
            "prodBarcode": "5900001000021",
            "price": price,
            "prodName": "TEST NEXUS POS21",
            "currency": "PLN",
            "position": "1",
            "value": price,
            "receiptNumber": receiptNo,
            "group": "16"
        }]
    };
    
    const encrypted = encrypt(JSON.stringify(receiptPayload), cryptoKey);
    
    const receiptRes = await requestCloud('/receipts/send_receipt', 'POST', encrypted, {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/text'
    });
    
    console.log(`   Status: ${receiptRes.status}`);
    
    if (receiptRes.status === 200) {
        console.log('\n╔════════════════════════════════════════════════════╗');
        console.log('║  🎉 SUKCES! PARAGON WYSŁANY!                       ║');
        console.log('╚════════════════════════════════════════════════════╝');
        console.log(`\n📋 Paragon #${receiptNo}`);
        console.log(`💰 Kwota: ${price} PLN`);
        console.log(`📍 MCUID: ${MCUID} (ten sam co w RadServ!)`);
        console.log(`🏢 Vendor: CCI`);
        console.log(`\n✅ Sprawdź portal EuroPlatform - paragon powinien być widoczny!`);
    } else {
        console.log(`   Body: ${receiptRes.body}`);
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
