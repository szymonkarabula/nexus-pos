const https = require('https');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// MCUID z RadServ - stanowisko 21
const MCUID = '676773000000000364990021';

function request(path, method, body) {
    return new Promise((resolve, reject) => {
        const bodyStr = JSON.stringify(body);
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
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
    console.log('║  🚀 WYSYŁKA PRZEZ RADSRV - STANOWISKO 21          ║');
    console.log('╚════════════════════════════════════════════════════╝');
    console.log(`\n📍 MCUID: ${MCUID}`);
    
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNo = Math.floor(Date.now() / 1000).toString();
    const price = (Math.random() * 8 + 1).toFixed(2);  // 1-9 PLN
    
    // Struktura jak PC POS (bez szyfrowania - RadServ to zrobi!)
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
            "currency": "PLN\t\t2\tkasjer\t\t",
            "value": price,
            "cash": "0.00",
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
    
    // KROK 1: Calculate2 (bez szyfrowania - RadServ szyfruje sam)
    console.log('\n[1/2] Calculate2 (przez RadServ)...');
    const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', receiptPayload);
    console.log(`   Status: ${calcRes.status}`);
    
    if (calcRes.status !== 200) {
        console.log(`   Body: ${calcRes.body.substring(0, 200)}`);
        
        // Może RadServ wymaga zaszyfrowanych danych?
        console.log('\n⚠️ Może RadServ wymaga autoryzacji. Sprawdzam status...');
        const statusRes = await request('/v2/mp/status', 'POST', { mpuid: MCUID });
        console.log(`   Status /v2/mp/status: ${statusRes.status}`);
        console.log(`   Body: ${statusRes.body.substring(0, 200)}`);
        return;
    }
    
    console.log('   ✅ Calculate2 OK');
    
    // KROK 2: Confirm
    console.log('\n[2/2] Confirm...');
    const confirmPayload = { ...receiptPayload };
    confirmPayload.receipt[0].cash = price;
    confirmPayload.receipt[0].fiscalization = "true";
    
    const confirmRes = await request('/v2/pos/online/promo/confirm', 'POST', confirmPayload);
    console.log(`   Status: ${confirmRes.status}`);
    
    if (confirmRes.status === 200) {
        console.log('\n╔════════════════════════════════════════════════════╗');
        console.log('║  🎉 SUKCES! PARAGON WYSŁANY!                       ║');
        console.log('╚════════════════════════════════════════════════════╝');
        console.log(`\n📋 Paragon #${receiptNo}`);
        console.log(`💰 Kwota: ${price} PLN`);
        console.log(`📍 MCUID: ${MCUID}`);
        console.log(`\n✅ Sprawdź portal EuroPlatform!`);
    } else {
        console.log(`   Body: ${confirmRes.body.substring(0, 200)}`);
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
