const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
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

async function getToken() {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify({
            mp_vendor_code: "INSFT",
            mpuid: CONFIG.mpuid,
            location_id: "36499",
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

async function main() {
    console.log('🚀 START: Wysyłanie paragonu dla stanowiska 146');
    console.log('⏳ Czekam 10 sekund na pełny restart RadServ...\n');
    
    await new Promise(r => setTimeout(r, 10000));
    
    try {
        console.log('📡 Pobieram token...');
        const tokenData = await getToken();
        console.log('✅ Token pobrany!');
        console.log(`   Token: ${tokenData.token.substring(0, 40)}...`);
        console.log(`   Crypto Key: ${tokenData.crypto_key}\n`);
        
        const now = new Date();
        const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
        const timeStr = now.toTimeString().split(' ')[0];
        const receiptNum = Math.floor(Math.random() * 9000) + 1000;

        // Calculate2
        console.log('1️⃣  Calculate2...');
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
                "value": "29.99"
            }],
            "receiptDetails": [{
                "currency": "PLN",
                "discount": "0.00",
                "group": "1",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "29.99",
                "prodBarcode": "5900146146146",
                "prodCode": "EP-POS-146",
                "prodName": "EUROPLATFORMA-SUKCES-146",
                "quantity": "1.000",
                "receiptNumber": receiptNum.toString(),
                "timestampDate": dateStr,
                "timestampTime": timeStr,
                "totalPositions": "1",
                "value": "29.99",
                "vat": "A"
            }],
            "terminalUniqueNumber": CONFIG.mpuid
        };

        const calcRes = await sendRequest('/v2/pos/online/promo/calculate2', calcData, tokenData.token, tokenData.crypto_key);
        console.log(`   Status: ${calcRes.status}`);
        
        if (calcRes.status !== 200) {
            console.log(`   ❌ Błąd: ${calcRes.body}`);
            process.exit(1);
        }

        // Send Receipt
        console.log('2️⃣  Send Receipt...');
        const receiptData = {
            "radId": CONFIG.mpuid,
            "receipt": [{
                "cardNumber": "",
                "cash": "29.99",
                "currency": "PLN\t2\tkasjer\tPLN 0 29.99\t",
                "dailyReportNumber": "1",
                "fiscalization": "true",
                "printerId": "NEXUS-POS-146",
                "printoutNumber": receiptNum.toString(),
                "receiptNumber": receiptNum.toString(),
                "timestampDate": dateStr,
                "timestampTime": timeStr,
                "totalPositions": "1",
                "value": "29.99"
            }],
            "receiptDetails": [{
                "currency": "PLN",
                "discount": "0.00",
                "group": "1",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "29.99",
                "prodBarcode": "5900146146146",
                "prodCode": "EP-POS-146",
                "prodName": "EUROPLATFORMA-SUKCES-146",
                "quantity": "1.000",
                "receiptNumber": receiptNum.toString(),
                "timestampDate": dateStr,
                "timestampTime": timeStr,
                "totalPositions": "1",
                "value": "29.99",
                "vat": "A"
            }],
            "terminalUniqueNumber": CONFIG.mpuid
        };

        const receiptRes = await sendRequest('/v2/pos/online/receipts/send_receipt', receiptData, tokenData.token, tokenData.crypto_key);
        console.log(`   Status: ${receiptRes.status}`);
        
        if (receiptRes.status === 200) {
            console.log('\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY DO EUROPLATFORMY! 🎉🎉🎉');
            console.log(`📋 Numer paragonu: ${receiptNum}`);
            console.log(`🛒 Produkt: EUROPLATFORMA-SUKCES-146`);
            console.log(`💰 Wartość: 29.99 PLN`);
            console.log(`📍 MPUID: ${CONFIG.mpuid}`);
            process.exit(0);
        } else {
            console.log(`\n❌ Błąd wysyłania paragonu: ${receiptRes.body}`);
            process.exit(1);
        }
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        process.exit(1);
    }
}

main();
