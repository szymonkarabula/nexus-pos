const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * SKRYPT 114 A: Test Ketchupu (Metoda dotychczasowa: send_receipt)
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function loadToken() {
    return JSON.parse(fs.readFileSync(config.getTokenPath(), 'utf8'));
}

function request(path, method, data, token) {
    const options = {
        hostname: config.host,
        port: config.port,
        path: path,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${token}`,
            'Content-Length': Buffer.byteLength(data)
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function runTestA() {
    console.log(`\n🍅 TEST A: Ketchup Pudliszki (Metoda send_receipt)`);
    
    try {
        const tokenData = loadToken();
        const receiptNo = "TEST_A_" + Math.floor(Math.random() * 1000);
        const date = new Date().toISOString().slice(0,10).replace(/-/g, '.');
        const time = new Date().toTimeString().slice(0,8);

        // 1. CALCULATE
        const calcData = {
            "radId": config.mpuid,
            "receipt": [{
                "cardNumber": "",
                "cash": "0.00",
                "currency": "PLN\t\t2\tkasjer\t\t",
                "dailyReportNumber": "0",
                "printerId": "",
                "printoutNumber": "0",
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": "1",
                "value": "13.00" // 2 * 6.50
            }],
            "receiptDetails": [{
                "currency": "PLN",
                "discount": "0.00",
                "group": "1",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "6.50",
                "prodBarcode": "5900783000424",
                "prodCode": "5900783000424",
                "prodName": "KETCHUP PUDLISZKI LAGODNY 480G",
                "quantity": "2.000",
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": "1",
                "value": "13.00",
                "vat": "A"
            }],
            "terminalUniqueNumber": config.mpuid
        };

        const encCalc = encryption.encrypt(JSON.stringify(calcData), tokenData.crypto_key);
        const resCalc = await request('/v2/pos/online/promo/calculate2', 'POST', encCalc, tokenData.token);
        
        if (resCalc.status !== 200) {
            console.error('❌ Błąd Calculate2');
            return;
        }

        const decryptedCalc = JSON.parse(encryption.decrypt(resCalc.body, tokenData.crypto_key));
        const item = decryptedCalc.receiptDetails[0];
        console.log(`💰 Rabat: ${item.discount}, Nowa wartość: ${item.value}`);

        // 2. SEND RECEIPT
        const receiptData = {
            "radId": config.mpuid,
            "receipt": [{
                "cardNumber": "",
                "cash": item.value,
                "currency": `PLN\t2\tkasjer\tPLN 0 ${item.value}\t`,
                "dailyReportNumber": "552",
                "fiscalization": "true",
                "printerId": "EBT2101695501",
                "printoutNumber": Math.floor(Math.random() * 100000).toString(),
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": "1",
                "value": item.value
            }],
            "receiptDetails": decryptedCalc.receiptDetails,
            "terminalUniqueNumber": config.mpuid
        };

        const encReceipt = encryption.encrypt(JSON.stringify(receiptData), tokenData.crypto_key);
        const resReceipt = await request('/v2/pos/online/receipts/send_receipt', 'POST', encReceipt, tokenData.token);
        
        console.log(`🧾 Send Receipt Status: ${resReceipt.status}`);
        if (resReceipt.status === 200) console.log('✅ Paragon A wysłany.');

    } catch (e) {
        console.error(e);
    }
}

runTestA();
