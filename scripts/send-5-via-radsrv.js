const https = require('https');

// KONFIGURACJA - Stanowisko 20
const MPUID = "676773000000000364990020";
const LOCATION_ID = "36499";

function sendReceipt(i) {
    return new Promise((resolve) => {
        const now = new Date();
        const receiptNo = (Math.floor(Date.now() / 1000) + i).toString();
        const amount = (Math.random() * 50 + 10).toFixed(2);

        const receiptData = {
            "terminalUniqueNumber": MPUID,
            "radId": MPUID,
            "onlineRequestId": i + 1,
            "receiptDetails": [{
                "isReturn": false,
                "totalPositions": "1",
                "isCancelled": false,
                "quantity": "1.0000",
                "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
                "vat": "A",
                "timestampTime": now.toTimeString().slice(0, 8),
                "discount": "0.00",
                "isPackage": false,
                "prodCode": `NEXUS_${i + 1}`,
                "prodBarcode": `590123456789${i}`,
                "price": amount,
                "prodName": `PRODUKT NEXUS #${i + 1}`,
                "currency": "PLN",
                "position": "1",
                "value": amount,
                "receiptNumber": receiptNo,
                "group": "1"
            }],
            "receipt": [{
                "totalPositions": "1",
                "dailyReportNumber": "1",
                "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
                "timestampTime": now.toTimeString().slice(0, 8),
                "printerId": "NEXUS-POS-20",
                "printoutNumber": receiptNo,
                "currency": "PLN",
                "fiscalization": "true",
                "value": amount,
                "cash": amount,
                "receiptNumber": receiptNo,
                "cardNumber": ""
            }]
        };

        const body = JSON.stringify(receiptData);

        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/pos/online/promo/confirm',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body)
            },
            rejectUnauthorized: false
        };

        console.log(`🧾 [${i + 1}/5] Wysyłanie paragonu (Nr: ${receiptNo}, Kwota: ${amount} PLN)...`);

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    console.log(`   ✅ Sukces! Status: ${res.statusCode}`);
                } else {
                    console.log(`   ❌ Błąd! Status: ${res.statusCode}`);
                    console.log(`   Odpowiedź: ${data.substring(0, 100)}`);
                }
                resolve(res.statusCode);
            });
        });

        req.on('error', (e) => {
            console.error(`   ❌ Błąd połączenia: ${e.message}`);
            resolve(0);
        });

        req.write(body);
        req.end();
    });
}

async function main() {
    console.log("╔═══════════════════════════════════════════════════════════╗");
    console.log("║  🚀 WYSYŁANIE 5 PARAGONÓW PRZEZ RADSERV (POS 20)         ║");
    console.log("╚═══════════════════════════════════════════════════════════╝\n");
    console.log(`MPUID: ${MPUID}\n`);

    for (let i = 0; i < 5; i++) {
        await sendReceipt(i);
        await new Promise(r => setTimeout(r, 1000)); // 1 sekunda przerwy
    }

    console.log("\n✅ Zakończono wysyłanie. Sprawdź panel EuroPlatform!");
}

main();
