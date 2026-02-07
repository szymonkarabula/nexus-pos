const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj token z pliku
const creds = JSON.parse(fs.readFileSync('pos21_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = "676773000000000364990022";

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function sendReceipt(i) {
    return new Promise((resolve) => {
        const now = new Date();
        const receiptNo = (Math.floor(Date.now() / 1000) + i).toString();
        const amount = (Math.random() * 50 + 10).toFixed(2);

        const receiptData = {
            terminalUniqueNumber: MPUID,
            radId: MPUID,
            onlineRequestId: i + 1,
            receiptDetails: [{
                isReturn: false,
                totalPositions: "1",
                isCancelled: false,
                quantity: "1.0000",
                timestampDate: now.toISOString().slice(0, 10).replace(/-/g, '.'),
                vat: "A",
                timestampTime: now.toTimeString().slice(0, 8),
                discount: "0.00",
                isPackage: false,
                prodCode: `NEXUS_FINAL_${i + 1}`,
                prodBarcode: `590123456789${i}`,
                price: amount,
                prodName: `PRODUKT NEXUS FINAL #${i + 1}`,
                currency: "PLN",
                position: "1",
                value: amount,
                receiptNumber: receiptNo,
                group: "1"
            }],
            receipt: [{
                totalPositions: "1",
                dailyReportNumber: "1",
                timestampDate: now.toISOString().slice(0, 10).replace(/-/g, '.'),
                timestampTime: now.toTimeString().slice(0, 8),
                printerId: "NEXUS-POS-22",
                printoutNumber: receiptNo,
                currency: "PLN",
                fiscalization: "true",
                value: amount,
                cash: amount,
                receiptNumber: receiptNo,
                cardNumber: ""
            }]
        };

        // Szyfrujemy paragon
        const encryptedReceipt = encrypt(JSON.stringify(receiptData), KEY);

        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/pos/online/promo/confirm',
            method: 'POST',
            headers: {
                'Content-Type': 'application/text',
                'Authorization': `Bearer ${TOKEN}`
            },
            rejectUnauthorized: false
        };

        console.log(`🧾 [${i + 1}/5] Wysyłanie paragonu (Nr: ${receiptNo}, Kwota: ${amount} PLN)...`);

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    console.log(`   ✅ Sukces!`);
                } else {
                    console.log(`   ❌ Błąd: ${res.statusCode}`);
                    console.log(`   Odpowiedź: ${data}`);
                }
                resolve(res.statusCode);
            });
        });

        req.on('error', (e) => {
            console.error(`   ❌ Błąd połączenia: ${e.message}`);
            resolve(0);
        });

        req.write(encryptedReceipt);
        req.end();
    });
}

async function main() {
    console.log("╔═══════════════════════════════════════════════════════════╗");
    console.log("║  🚀 WYSYŁANIE 5 PARAGONÓW PRZEZ RADSERV (POS 22)         ║");
    console.log("╚═══════════════════════════════════════════════════════════╝\n");
    console.log(`MPUID: ${MPUID}`);
    console.log(`Token: ${TOKEN.substring(0, 30)}...`);
    console.log(`Key: ${KEY}\n`);

    for (let i = 0; i < 5; i++) {
        await sendReceipt(i);
        await new Promise(r => setTimeout(r, 1500));
    }

    console.log("\n╔═══════════════════════════════════════════════════════════╗");
    console.log("║  ✅ ZAKOŃCZONO! Sprawdź panel EuroPlatform.              ║");
    console.log("╚═══════════════════════════════════════════════════════════╝");
}

main().catch(console.error);
