const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    locationId: '36499',
    posNum: '77',
    mpuid: '737883797084000364990077'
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

async function getToken() {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify({
            mp_vendor_code: "INSFT",
            mpuid: CONFIG.mpuid,
            location_id: CONFIG.locationId,
            source: "rad3"
        });

        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: '/v2/auth/registration',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                'Content-Length': Buffer.byteLength(data)
            }
        };

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                if (res.statusCode === 200 || res.statusCode === 201) {
                    resolve(JSON.parse(body));
                } else {
                    reject(new Error(`Status ${res.statusCode}: ${body}`));
                }
            });
        });

        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function sendRequest(endpoint, data, token, cryptoKey) {
    return new Promise((resolve, reject) => {
        const plaintext = JSON.stringify(data);
        const encryptedBody = encryptData(plaintext, cryptoKey);

        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: endpoint,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                'Authorization': `Bearer ${token}`,
                'Content-Length': Buffer.byteLength(encryptedBody)
            }
        };

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                resolve({ status: res.statusCode, body });
            });
        });

        req.on('error', reject);
        req.write(encryptedBody);
        req.end();
    });
}

async function sendReceipt(token, cryptoKey, attempt = 1) {
    console.log(`\n[PRÓBA ${attempt}] ========================================`);
    
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNum = Math.floor(Math.random() * 9000) + 1000;

    // KROK 1: Calculate2
    console.log('1️⃣  Calculate2...');
    const calcData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "1",
            "printerId": "NEXUS-POS-77",
            "printoutNumber": "1",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "19.99"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "19.99",
            "prodBarcode": "5900000000077",
            "prodCode": "HACKER-77",
            "prodName": "EUROPLATFORMA-POS77",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "19.99",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    try {
        const calcRes = await sendRequest('/v2/pos/online/promo/calculate2', calcData, token, cryptoKey);
        console.log(`   Status: ${calcRes.status}`);
        
        if (calcRes.status !== 200) {
            console.log(`   ❌ Błąd Calculate2: ${calcRes.body}`);
            return false;
        }
    } catch (e) {
        console.log(`   ❌ Wyjątek Calculate2: ${e.message}`);
        return false;
    }

    // KROK 2: Send Receipt
    console.log('2️⃣  Send Receipt...');
    const receiptData = {
        "radId": CONFIG.mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "19.99",
            "currency": "PLN\t2\tkasjer\tPLN 0 19.99\t",
            "dailyReportNumber": "1",
            "fiscalization": "true",
            "printerId": "NEXUS-POS-77",
            "printoutNumber": receiptNum.toString(),
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "19.99"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "19.99",
            "prodBarcode": "5900000000077",
            "prodCode": "HACKER-77",
            "prodName": "EUROPLATFORMA-POS77",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "19.99",
            "vat": "A"
        }],
        "terminalUniqueNumber": CONFIG.mpuid
    };

    try {
        const receiptRes = await sendRequest('/v2/pos/online/receipts/send_receipt', receiptData, token, cryptoKey);
        console.log(`   Status: ${receiptRes.status}`);
        
        if (receiptRes.status === 200) {
            console.log('\n✅✅✅ SUKCES! PARAGON WYSŁANY DO EUROPLATFORMY! ✅✅✅');
            console.log(`Numer paragonu: ${receiptNum}`);
            console.log(`Produkt: EUROPLATFORMA-POS77`);
            console.log(`Wartość: 19.99 PLN`);
            return true;
        } else {
            console.log(`   ❌ Błąd Send Receipt: ${receiptRes.body}`);
            return false;
        }
    } catch (e) {
        console.log(`   ❌ Wyjątek Send Receipt: ${e.message}`);
        return false;
    }
}

async function main() {
    console.log('🚀 START: Pełna procedura rejestracji i wysyłki paragonu');
    console.log(`📍 Stanowisko: ${CONFIG.posNum} (MPUID: ${CONFIG.mpuid})`);
    
    try {
        console.log('\n📡 Pobieram token z RadServ...');
        const tokenData = await getToken();
        console.log('✅ Token pobrany!');
        console.log(`   Token: ${tokenData.token.substring(0, 50)}...`);
        console.log(`   Crypto Key: ${tokenData.crypto_key}`);
        
        // Próbuj wysłać paragon maksymalnie 5 razy
        for (let i = 1; i <= 5; i++) {
            const success = await sendReceipt(tokenData.token, tokenData.crypto_key, i);
            if (success) {
                process.exit(0);
            }
            
            if (i < 5) {
                console.log(`\n⏳ Czekam 3 sekundy przed kolejną próbą...\n`);
                await new Promise(r => setTimeout(r, 3000));
            }
        }
        
        console.log('\n❌ Nie udało się wysłać paragonu po 5 próbach.');
        process.exit(1);
        
    } catch (error) {
        console.error('\n❌ BŁĄD KRYTYCZNY:', error.message);
        process.exit(1);
    }
}

main();
