const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * TEST: Mleko z promocją - sprawdzenie czy confirm z promocją działa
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

async function runTest() {
    console.log(`\n🥛 TEST: Mleko z promocją (karta lojalnościowa)\n`);
    
    try {
        const tokenData = loadToken();
        const receiptNo = "PROMO_" + Math.floor(Math.random() * 1000);
        const date = new Date().toISOString().slice(0,10).replace(/-/g, '.');
        const time = new Date().toTimeString().slice(0,8);
        const CARD = "9989123456789";

        // 1. CALCULATE z kartą
        const calcData = {
            "radId": config.mpuid,
            "receipt": [{
                "cardNumber": CARD,
                "cash": "0.00",
                "currency": "PLN\t\t2\tkasjer\t\t",
                "dailyReportNumber": "0",
                "printerId": "",
                "printoutNumber": "0",
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": "1",
                "value": "13.50"  // 3 x 4.50
            }],
            "receiptDetails": [{
                "currency": "PLN",
                "discount": "0.00",
                "group": "1",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "4.50",
                "prodBarcode": "5908235956381",  // EAN mleka z logu
                "prodCode": "5908235956381",
                "prodName": "MLECZNA ZAGRODA MLEKO 2% PET 1L KANKA",
                "quantity": "3.000",
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": "1",
                "value": "13.50",
                "vat": "A"
            }],
            "terminalUniqueNumber": config.mpuid
        };

        console.log('📤 Wysyłam Calculate2...');
        const encCalc = encryption.encrypt(JSON.stringify(calcData), tokenData.crypto_key);
        const resCalc = await request('/v2/pos/online/promo/calculate2', 'POST', encCalc, tokenData.token);
        
        if (resCalc.status !== 200) {
            console.error('❌ Błąd Calculate2:', resCalc.status);
            return;
        }

        const decryptedCalc = JSON.parse(encryption.decrypt(resCalc.body, tokenData.crypto_key));
        const item = decryptedCalc.receiptDetails[0];
        const onlineRequestId = decryptedCalc.onlineRequestId;
        
        console.log(`📊 Rabat: ${item.discount} PLN`);
        console.log(`📊 Nowa wartość: ${item.value} PLN`);
        console.log(`🔑 OnlineRequestId: ${onlineRequestId}`);

        if (parseFloat(item.discount) === 0) {
            console.log('⚠️ Brak promocji dla tego produktu');
            return;
        }

        // 2. CONFIRM z promocją
        console.log('\n📤 Wysyłam Confirm...');
        const totalValue = decryptedCalc.receiptDetails.reduce((sum, i) => sum + parseFloat(i.value), 0).toFixed(2);
        
        const confirmData = {
            "onlineRequestId": onlineRequestId,
            "radId": config.mpuid,
            "receipt": [{
                "cardNumber": CARD,
                "cash": totalValue,
                "currency": `PLN\t\t2\tkasjer\tPLN 0 ${totalValue}\t`,
                "dailyReportNumber": "552",
                "fiscalization": "true",
                "printerId": "EAH982445124",
                "printoutNumber": Math.floor(Math.random() * 100000).toString(),
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": String(decryptedCalc.receiptDetails.length),
                "value": totalValue
            }],
            "receiptDetails": decryptedCalc.receiptDetails,
            "terminalUniqueNumber": config.mpuid
        };

        console.log('\n📋 PEŁNY PAYLOAD CONFIRM:');
        console.log(JSON.stringify(confirmData, null, 2));

        const encConfirm = encryption.encrypt(JSON.stringify(confirmData), tokenData.crypto_key);
        const resConfirm = await request('/v2/pos/online/promo/confirm', 'POST', encConfirm, tokenData.token);
        
        console.log(`\n🧾 Confirm Status: ${resConfirm.status}`);
        
        if (resConfirm.status === 200) {
            try {
                const decConfirm = encryption.decrypt(resConfirm.body, tokenData.crypto_key);
                console.log('📝 Odpowiedź Confirm:', decConfirm);
            } catch (e) {
                console.log('📝 Odpowiedź Confirm (raw):', resConfirm.body);
            }
            console.log('\n✅ Paragon z promocją wysłany pomyślnie!');
        } else {
            console.log('\n❌ Błąd confirm:', resConfirm.body);
        }

    } catch (e) {
        console.error(e);
    }
}

runTest();
