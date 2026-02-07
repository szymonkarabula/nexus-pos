const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    locationId: '36499',
    pin: '399975',
    printerPart: '737883797084000'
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

async function request(endpoint, method, data, headers = {}) {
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
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let responseBody = '';
            res.on('data', chunk => responseBody += chunk);
            res.on('end', () => {
                resolve({ status: res.statusCode, body: responseBody });
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function findFreeStation() {
    console.log('🔍 Skanowanie wolnych stanowisk...\n');
    
    for (let i = 11; i <= 100; i++) {
        const mpuid = `${CONFIG.printerPart}${CONFIG.locationId}${i.toString().padStart(4, '0')}`;
        process.stdout.write(`   [${i}] ${mpuid}...`);
        
        try {
            const result = await request('/v2/auth/registration', 'POST', {
                mp_vendor_code: "INSFT",
                mpuid: mpuid,
                location_id: CONFIG.locationId,
                source: "rad3",
                pin: CONFIG.pin
            });
            
            if (result.status === 200 || result.status === 201) {
                console.log(` ✅ WOLNE!`);
                const tokenData = JSON.parse(result.body);
                return { mpuid, posNum: i, ...tokenData };
            } else if (result.status === 494) {
                console.log(` ⏭️  zajęte`);
            } else if (result.status === 493) {
                console.log(` ❌ brak uprawnień`);
            } else {
                console.log(` ⚠️  ${result.status}`);
            }
        } catch (e) {
            console.log(` ⚠️  ${e.message}`);
        }
        
        await new Promise(r => setTimeout(r, 300));
    }
    
    throw new Error('Nie znaleziono wolnego stanowiska!');
}

async function sendReceipt(mpuid, token, cryptoKey) {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNum = Math.floor(Math.random() * 9000) + 1000;

    console.log('📊 Calculate2...');
    const calcData = {
        "radId": mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "1",
            "printerId": "NEXUS-FINAL",
            "printoutNumber": "1",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "99.99"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "99.99",
            "prodBarcode": "5900000999999",
            "prodCode": "NEXUS-FINAL",
            "prodName": "Nexus POS - Test finalny",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "99.99",
            "vat": "A"
        }],
        "terminalUniqueNumber": mpuid
    };

    const encrypted = encryptData(JSON.stringify(calcData), cryptoKey);
    const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', encrypted, {
        'Authorization': `Bearer ${token}`
    });
    
    console.log(`   Status: ${calcRes.status}`);
    if (calcRes.status !== 200) {
        console.log(`   Body: ${calcRes.body}`);
        return false;
    }

    console.log('📤 Send Receipt...');
    const receiptData = { ...calcData };
    receiptData.receipt[0].cash = "99.99";
    receiptData.receipt[0].currency = "PLN\t2\tkasjer\tPLN 0 99.99\t";
    receiptData.receipt[0].fiscalization = "true";

    const encrypted2 = encryptData(JSON.stringify(receiptData), cryptoKey);
    const receiptRes = await request('/v2/pos/online/receipts/send_receipt', 'POST', encrypted2, {
        'Authorization': `Bearer ${token}`
    });

    console.log(`   Status: ${receiptRes.status}`);
    if (receiptRes.status === 200) {
        console.log('\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY! 🎉🎉🎉');
        console.log(`📋 #${receiptNum} | 💰 99.99 PLN`);
        console.log(`📍 ${mpuid}`);
        console.log(`\n✅ Nexus POS ←SSL→ RadServ ←SSL→ EuroPlatform`);
        return true;
    }
    
    console.log(`   Body: ${receiptRes.body}`);
    return false;
}

async function main() {
    console.log('🚀 AUTO-FIND & SEND - Szukam wolnego stanowiska i wysyłam paragon');
    console.log('='.repeat(70));
    
    try {
        const station = await findFreeStation();
        console.log(`\n✅ Znaleziono wolne stanowisko: ${station.posNum}`);
        console.log(`📍 MPUID: ${station.mpuid}`);
        console.log(`🔑 Token: ${station.token.substring(0, 30)}...`);
        
        console.log('\n📤 Wysyłanie paragonu...');
        const success = await sendReceipt(station.mpuid, station.token, station.crypto_key);
        
        if (success) {
            console.log('\n🎊 ZADANIE WYKONANE!');
        } else {
            console.log('\n❌ Paragon nie przeszedł');
        }
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        process.exit(1);
    }
}

main();
