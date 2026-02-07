const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const locationId = '36499';
const pin = '399975';
const printerPart = '737883797084000';

function encryptData(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function tryRegister(stationNum) {
    const mpuid = `${printerPart}${locationId}${stationNum.padStart(4, '0')}`;
    
    return new Promise((resolve) => {
        const data = JSON.stringify({
            mp_vendor_code: "INSFT",
            mpuid: mpuid,
            location_id: locationId,
            source: "rad3",
            pin: pin
        });

        const options = {
            hostname: '127.0.0.1',
            port: 10443,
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
                resolve({ status: res.statusCode, mpuid, body });
            });
        });

        req.on('error', () => resolve({ status: 0, mpuid, body: 'ERROR' }));
        req.write(data);
        req.end();
    });
}

async function sendReceipt(token, cryptoKey, mpuid) {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    const receiptNum = Math.floor(Math.random() * 9000) + 1000;

    // Calculate2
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
            "value": "25.00"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "25.00",
            "prodBarcode": "5900000099999",
            "prodCode": "FINAL-TEST",
            "prodName": "EUROPLATFORMA-FINAL",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "25.00",
            "vat": "A"
        }],
        "terminalUniqueNumber": mpuid
    };

    const plaintext = JSON.stringify(calcData);
    const encryptedBody = encryptData(plaintext, cryptoKey);

    const calcResult = await new Promise((resolve) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/pos/online/promo/calculate2',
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
            res.on('end', () => resolve({ status: res.statusCode }));
        });

        req.on('error', () => resolve({ status: 0 }));
        req.write(encryptedBody);
        req.end();
    });

    if (calcResult.status !== 200) {
        console.log(`   ❌ Calculate2 failed: ${calcResult.status}`);
        return false;
    }

    // Send Receipt
    const receiptData = {
        "radId": mpuid,
        "receipt": [{
            "cardNumber": "",
            "cash": "25.00",
            "currency": "PLN\t2\tkasjer\tPLN 0 25.00\t",
            "dailyReportNumber": "1",
            "fiscalization": "true",
            "printerId": "NEXUS-FINAL",
            "printoutNumber": receiptNum.toString(),
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "25.00"
        }],
        "receiptDetails": [{
            "currency": "PLN",
            "discount": "0.00",
            "group": "1",
            "isCancelled": false,
            "isPackage": false,
            "isReturn": false,
            "position": "1",
            "price": "25.00",
            "prodBarcode": "5900000099999",
            "prodCode": "FINAL-TEST",
            "prodName": "EUROPLATFORMA-FINAL",
            "quantity": "1.000",
            "receiptNumber": receiptNum.toString(),
            "timestampDate": dateStr,
            "timestampTime": timeStr,
            "totalPositions": "1",
            "value": "25.00",
            "vat": "A"
        }],
        "terminalUniqueNumber": mpuid
    };

    const plaintext2 = JSON.stringify(receiptData);
    const encryptedBody2 = encryptData(plaintext2, cryptoKey);

    const receiptResult = await new Promise((resolve) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/pos/online/receipts/send_receipt',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                'Authorization': `Bearer ${token}`,
                'Content-Length': Buffer.byteLength(encryptedBody2)
            }
        };

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode }));
        });

        req.on('error', () => resolve({ status: 0 }));
        req.write(encryptedBody2);
        req.end();
    });

    if (receiptResult.status === 200) {
        console.log('\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY! 🎉🎉🎉');
        console.log(`📋 Paragon: ${receiptNum}`);
        console.log(`🛒 Produkt: EUROPLATFORMA-FINAL`);
        console.log(`💰 Wartość: 25.00 PLN`);
        return true;
    }

    console.log(`   ❌ Send Receipt failed: ${receiptResult.status}`);
    return false;
}

async function main() {
    console.log('🔍 Skanowanie stanowisk od 2 do 150...\n');
    
    for (let i = 2; i <= 150; i++) {
        console.log(`[${i}] Próba stanowiska ${i}...`);
        const result = await tryRegister(i.toString());
        
        if (result.status === 200 || result.status === 201) {
            console.log(`✅ WOLNE STANOWISKO ZNALEZIONE: ${i}`);
            const data = JSON.parse(result.body);
            console.log(`🔑 Token: ${data.token.substring(0, 30)}...`);
            console.log(`🔐 Crypto Key: ${data.crypto_key}`);
            
            console.log('\n📤 Wysyłam paragon...');
            const success = await sendReceipt(data.token, data.crypto_key, result.mpuid);
            
            if (success) {
                process.exit(0);
            } else {
                console.log('⚠️  Paragon nie przeszedł, próbuję kolejne stanowisko...\n');
            }
        } else if (result.status === 494) {
            console.log(`   ⏭️  Zajęte`);
        } else if (result.status === 493) {
            console.log(`   ❌ Brak uprawnień`);
        } else {
            console.log(`   ⚠️  Status ${result.status}`);
        }
        
        await new Promise(r => setTimeout(r, 300));
    }
    
    console.log('\n❌ Nie znaleziono wolnego stanowiska!');
}

main();
