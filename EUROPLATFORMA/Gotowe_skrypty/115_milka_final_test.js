const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * SKRYPT 115: Test Promocji Milka (2 sztuki) dla stanowiska 0020
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function loadToken() {
    const path = config.getTokenPath();
    if (!fs.existsSync(path)) throw new Error('Brak tokenu');
    return JSON.parse(fs.readFileSync(path, 'utf8'));
}

async function request(path, method, data, token) {
    return new Promise((resolve, reject) => {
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

async function runMilkaPromoTest() {
    console.log(`🍫 START: Test promocji Milka (2 sztuki) dla stanowiska: ${config.mpuid}`);
    
    try {
        const tokenData = loadToken();
        const timestampDate = new Date().toISOString().slice(0,10).replace(/-/g, '.');
        const timestampTime = new Date().toTimeString().slice(0,8);
        const cardNumber = "9989123456789";

        // 1. CALCULATE2 (2 sztuki Milki z listy)
        const receiptNum = Math.floor(Math.random() * 9999).toString();
        
        const calcData = {
            "radId": config.mpuid,
            "receipt": [{
                "cardNumber": cardNumber,
                "clientCode": cardNumber.replace(/^998[89]/, ''),
                "cash": "0.00",
                "currency": "PLN\t\t2\tkasjer\t\t",
                "dailyReportNumber": "0",
                "fiscalization": "false",
                "printerId": "",
                "printoutNumber": "0",
                "receiptNumber": receiptNum,
                "timestampDate": timestampDate,
                "timestampTime": timestampTime,
                "totalPositions": "2",
                "value": "43.98" // ✅ REGULARNA SUMA: 21.99 * 2
            }],
            "receiptDetails": [
                {
                    "currency": "PLN",
                    "discount": "0.00",
                    "group": "1",
                    "isCancelled": false,
                    "isPackage": false,
                    "isReturn": false,
                    "position": "1",
                    "price": "21.99", // ✅ REGULARNA CENA RYNKOWA!
                    "prodBarcode": "7622210217196",
                    "prodCode": "7622210217196",
                    "prodName": "MILKA BUBBLY CARAMEL 250G",
                    "quantity": "1.000",
                    "receiptNumber": receiptNum,
                    "timestampDate": timestampDate,
                    "timestampTime": timestampTime,
                    "totalPositions": "2",
                    "value": "21.99", // ✅ REGULARNA WARTOŚĆ!
                    "vat": "A"
                },
                {
                    "currency": "PLN",
                    "discount": "0.00",
                    "group": "1",
                    "isCancelled": false,
                    "isPackage": false,
                    "isReturn": false,
                    "position": "2",
                    "price": "21.99", // ✅ REGULARNA CENA RYNKOWA!
                    "prodBarcode": "7622210217196",
                    "prodCode": "7622210217196",
                    "prodName": "MILKA BUBBLY CARAMEL 250G",
                    "quantity": "1.000",
                    "receiptNumber": receiptNum,
                    "timestampDate": timestampDate,
                    "timestampTime": timestampTime,
                    "totalPositions": "2",
                    "value": "21.99", // ✅ REGULARNA WARTOŚĆ!
                    "vat": "A"
                }
            ],
            "terminalUniqueNumber": config.mpuid
        };

        console.log(`🛒 KROK 1: Wysyłanie Calculate2 (Karta: ${cardNumber})...`);
        const encryptedCalc = encryption.encrypt(JSON.stringify(calcData), tokenData.crypto_key);
        const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedCalc, tokenData.token);
        
        if (calcRes.status !== 200) throw new Error(`Błąd Calculate2: ${calcRes.status}`);
        
        const decryptedCalc = JSON.parse(encryption.decrypt(calcRes.body, tokenData.crypto_key));
        console.log("   ✅ Odpowiedź Calculate2 odebrana!");
        console.log("\n📋 PEŁNA ODPOWIEDŹ Z CHMURY:");
        console.log(JSON.stringify(decryptedCalc, null, 2));
        console.log("\n");

        let foundDiscount = false;
        decryptedCalc.receiptDetails.forEach(item => {
            const discount = parseFloat(item.discount) || 0; // ✅ Poprawione: discount zamiast discountValue
            if (discount > 0) {
                console.log(`   💰 ZNALEZIONO RABAT: ${discount.toFixed(2)} PLN na produkcie ${item.prodBarcode} (${item.prodName})`);
                console.log(`      Tekst rabatu: "${item.discountText}"`);
                foundDiscount = true;
            }
        });

        const totalDiscount = decryptedCalc.receiptDetails.reduce((sum, item) => sum + (parseFloat(item.discount) || 0), 0); // ✅ Poprawione
        console.log(`   📊 Suma rabatów: ${totalDiscount.toFixed(2)} PLN`);

        if (foundDiscount) {
            console.log("\n🚀 KROK 2: Wysyłanie Confirm (Finalizacja z rabatami)...");
            
            const finalValue = decryptedCalc.receipt[0].value;
            const printoutNumber = String(Math.floor(Math.random() * 100000));
            
            const confirmData = {
                onlineRequestId: decryptedCalc.onlineRequestId,
                radId: config.mpuid,
                receipt: [{
                    cardNumber: cardNumber,
                    cash: finalValue,
                    currency: `PLN\t\t2\tkasjer\tPLN 0 ${finalValue}\t`,
                    dailyReportNumber: "552",
                    fiscalization: "true", // ✅ true dla confirm
                    printerId: "EBT2101695501",
                    printoutNumber: printoutNumber,
                    receiptNumber: "1045",
                    timestampDate: timestampDate,
                    timestampTime: timestampTime,
                    totalPositions: "2",
                    value: finalValue
                }],
                receiptDetails: decryptedCalc.receiptDetails,
                terminalUniqueNumber: config.mpuid
            };

            const encryptedConfirm = encryption.encrypt(JSON.stringify(confirmData), tokenData.crypto_key);
            const confirmRes = await request('/v2/pos/online/promo/confirm', 'POST', encryptedConfirm, tokenData.token);
            
            if (confirmRes.status === 200) {
                const decryptedConfirm = JSON.parse(encryption.decrypt(confirmRes.body, tokenData.crypto_key));
                console.log("   ✅✅✅ TRANSAKCJA MILKA SFINALIZOWANA Z RABATEM! ✅✅✅");
                console.log(`   💰 Zaoszczędzono łącznie: ${totalDiscount.toFixed(2)} PLN`);
                console.log(`   🧾 Online Request ID: ${decryptedCalc.onlineRequestId}`);
                console.log(`   🖨️  Numer wydruku: ${printoutNumber}`);
                console.log("\n📋 Odpowiedź Confirm:");
                console.log(JSON.stringify(decryptedConfirm, null, 2));
            } else {
                console.error("   ❌ Błąd Confirm:", confirmRes.status);
                console.error("   Body:", confirmRes.body);
            }
        } else {
            console.log("\n⚠️ Chmura nie naliczyła rabatu dla Milki. Sprawdzam listę produktów...");
        }

    } catch (e) {
        console.error("💥 BŁĄD:", e.message);
    }
}

runMilkaPromoTest();
