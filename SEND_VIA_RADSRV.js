/**
 * Wysyłka paragonu PRZEZ RADSERV (nie bezpośrednio do chmury)
 * RadServ jest na stanowisku 40 CCI
 */
const https = require('https');
const crypto = require('crypto');

// RadServ credentials (stanowisko 40)
const creds = require('./direct_cci_pos40_token.json');
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = creds.mpuid;  // 676773000000000364990040

console.log('╔════════════════════════════════════════════════════════╗');
console.log('║  📡 WYSYŁKA PARAGONU PRZEZ RADSERV                    ║');
console.log('╚════════════════════════════════════════════════════════╝\n');

console.log(`📍 MCUID: ${MPUID}`);
console.log(`🔑 Token: ${TOKEN.substring(0, 50)}...`);

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function requestRad(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: path,
            method: method,
            headers: {
                'Content-Type': headers['Content-Type'] || 'application/text',
                'User-Agent': 'PcmPlatform',
                'Authorization': `Bearer ${TOKEN}`,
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
    const now = new Date();
    const price = (Math.random() * 8 + 1).toFixed(2);
    const receiptNo = Math.floor(Date.now() / 1000).toString();
    
    // KROK 1: Calculate2 (przed fiskalizacją)
    console.log('\n[1/2] Calculate2 (przed fiskalizacją)...');
    
    const calcPayload = {
        "terminalUniqueNumber": MPUID,
        "radId": MPUID,
        "receipt": [{
            "totalPositions": "1",
            "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
            "timestampTime": now.toTimeString().slice(0, 8),
            "printoutNumber": receiptNo,
            "currency": "PLN",
            "fiscalization": "false",
            "value": price,
            "cash": price,
            "receiptNumber": receiptNo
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
            "prodBarcode": "5900001000001",
            "price": price,
            "prodName": "PRODUKT TESTOWY",
            "currency": "PLN",
            "position": "1",
            "value": price,
            "receiptNumber": receiptNo,
            "group": "16"
        }]
    };
    
    const encCalc = encrypt(JSON.stringify(calcPayload), KEY);
    const calcRes = await requestRad('/v2/pos/online/promo/calculate2', 'POST', encCalc);
    
    console.log(`   Status: ${calcRes.status}`);
    
    if (calcRes.status === 200) {
        console.log('   ✅ Calculate2 OK!');
        
        // KROK 2: Send Receipt (po fiskalizacji)
        console.log('\n[2/2] Send Receipt (po fiskalizacji)...');
        
        // Aktualizuj payload dla fiskalizacji
        calcPayload.receipt[0].fiscalization = "true";
        calcPayload.receipt[0].dailyReportNumber = "1";
        calcPayload.receipt[0].printerId = "CCI40";
        
        const encReceipt = encrypt(JSON.stringify(calcPayload), KEY);
        const receiptRes = await requestRad('/v2/pos/online/receipts/send_receipt', 'POST', encReceipt);
        
        console.log(`   Status: ${receiptRes.status}`);
        
        if (receiptRes.status === 200) {
            console.log('\n╔════════════════════════════════════════════════════════╗');
            console.log('║  🎉 SUKCES! PARAGON WYSŁANY PRZEZ RADSERV!            ║');
            console.log('╚════════════════════════════════════════════════════════╝');
            console.log(`\n📋 Paragon #${receiptNo}`);
            console.log(`💰 Kwota: ${price} PLN`);
        } else {
            console.log(`   ❌ ${receiptRes.body}`);
        }
    } else {
        console.log(`   ❌ ${calcRes.body}`);
        
        // Próba bezpośrednia (bez calculate2)
        console.log('\n[RETRY] Próba bezpośrednia send_receipt...');
        
        calcPayload.receipt[0].fiscalization = "true";
        calcPayload.receipt[0].dailyReportNumber = "1";
        calcPayload.receipt[0].printerId = "CCI40";
        
        const encDirect = encrypt(JSON.stringify(calcPayload), KEY);
        const directRes = await requestRad('/v2/pos/online/receipts/send_receipt', 'POST', encDirect);
        
        console.log(`   Status: ${directRes.status}`);
        if (directRes.status === 200) {
            console.log('   ✅ Send Receipt OK!');
        } else {
            console.log(`   ❌ ${directRes.body}`);
        }
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
