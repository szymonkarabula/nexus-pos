/**
 * Ponowna rejestracja stanowiska 10 jako INSFT w chmurze
 */
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

const LOCATION_ID = '36499';
const PIN = '399975';
const POS_NUM = '10';
const MPUID_PREFIX_INSFT = '737883797084000364990010'; // Stanowisko 10 INSFT

console.log('╔════════════════════════════════════════════════════════╗');
console.log('║  🔄 PONOWNA REJESTRACJA STANOWISKA 10 (INSFT)         ║');
console.log('╚════════════════════════════════════════════════════════╝\n');

function requestCloud(path, method, body) {
    return new Promise((resolve, reject) => {
        const bodyStr = JSON.stringify(body);
        const options = {
            hostname: 'edge-api.europlatform.pl',
            port: 443,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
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
    console.log(`📍 MPUID: ${MPUID_PREFIX_INSFT}`);
    console.log(`🏢 Vendor: INSFT`);
    console.log(`📍 Location: ${LOCATION_ID}`);
    console.log(`🔢 POS: ${POS_NUM}\n`);

    // Próba rejestracji
    console.log('[1/2] Próba rejestracji w chmurze...');
    
    const regData = {
        "mp_vendor_code": "INSFT",
        "mpuid": MPUID_PREFIX_INSFT,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };

    const regRes = await requestCloud('/v2/auth/registration', 'POST', regData);
    
    console.log(`   Status: ${regRes.status}`);
    
    if (regRes.status === 201 || regRes.status === 200) {
        console.log('   ✅ Rejestracja OK!');
        try {
            const bodyJson = JSON.parse(regRes.body);
            const newCreds = {
                mpuid: MPUID_PREFIX_INSFT,
                mcuid: MPUID_PREFIX_INSFT,
                token: bodyJson.token,
                crypto_key: bodyJson.crypto_key,
                vendor: "INSFT",
                location_id: LOCATION_ID,
                pos_num: POS_NUM,
                registered_at: new Date().toISOString()
            };
            
            fs.writeFileSync('fresh_insft_pos10_creds.json', JSON.stringify(newCreds, null, 2));
            console.log('   💾 Nowe credentials zapisane: fresh_insft_pos10_creds.json');
            console.log(`   🔑 Token: ${newCreds.token.substring(0, 50)}...`);
            
            // Teraz wyślij paragon z nowymi credentials
            console.log('\n[2/2] Wysyłanie paragonu z nowymi credentials...');
            
            function encrypt(text, keyHex) {
                const key = Buffer.from(keyHex, 'hex').slice(0, 32);
                const iv = Buffer.alloc(16, 0);
                const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
                let encrypted = cipher.update(text, 'utf8', 'base64');
                encrypted += cipher.final('base64');
                return encrypted;
            }
            
            const now = new Date();
            const price = (Math.random() * 8 + 1).toFixed(2);
            const receiptNo = Math.floor(Date.now() / 1000).toString();
            
            const receiptPayload = {
                "radId": MPUID_PREFIX_INSFT,
                "terminalUniqueNumber": MPUID_PREFIX_INSFT,
                "receipt": [{
                    "totalPositions": "1",
                    "dailyReportNumber": "1",
                    "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
                    "timestampTime": now.toTimeString().slice(0, 8),
                    "printerId": "INSFT10",
                    "printoutNumber": receiptNo,
                    "currency": "PLN",
                    "fiscalization": "true",
                    "value": price,
                    "cash": price,
                    "receiptNumber": receiptNo,
                    "cardNumber": ""
                }],
                "receiptDetails": [{
                    "isReturn": false,
                    "totalPositions": "1",
                    "isCancelled": false,
                    "quantity": "1.000",
                    "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
                    "vat": "C",
                    "timestampTime": now.toTimeString().slice(0, 8),
                    "discount": "0.00",
                    "isPackage": false,
                    "prodCode": "INSFT10",
                    "prodBarcode": "5900001000010",
                    "price": price,
                    "prodName": "TEST REJESTRACJA POS10",
                    "currency": "PLN",
                    "position": "1",
                    "value": price,
                    "receiptNumber": receiptNo,
                    "group": "16"
                }]
            };
            
            const encrypted = encrypt(JSON.stringify(receiptPayload), newCreds.crypto_key);
            
            const receiptRes = await new Promise((resolve, reject) => {
                const options = {
                    hostname: 'edge-api.europlatform.pl',
                    port: 443,
                    path: '/v2/receipts/send_receipt',
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/text',
                        'Authorization': `Bearer ${newCreds.token}`,
                        'Content-Length': Buffer.byteLength(encrypted)
                    },
                    rejectUnauthorized: false
                };
                const req = https.request(options, (res) => {
                    let data = '';
                    res.on('data', chunk => data += chunk);
                    res.on('end', () => resolve({ status: res.statusCode, body: data }));
                });
                req.on('error', reject);
                req.write(encrypted);
                req.end();
            });
            
            console.log(`   Status: ${receiptRes.status}`);
            
            if (receiptRes.status === 200) {
                console.log('\n╔════════════════════════════════════════════════════════╗');
                console.log('║  🎉 SUKCES! STANOWISKO 10 INSFT DZIAŁA!               ║');
                console.log('╚════════════════════════════════════════════════════════╝');
                console.log(`\n📋 Paragon #${receiptNo}`);
                console.log(`💰 Kwota: ${price} PLN`);
                console.log(`📍 MPUID: ${MPUID_PREFIX_INSFT}`);
                console.log(`🏢 Vendor: INSFT`);
            } else {
                console.log(`   ❌ ${receiptRes.body}`);
            }
            
        } catch (e) {
            console.log(`   ⚠️ Parse error: ${e.message}`);
            console.log(`   Body: ${regRes.body}`);
        }
    } else if (regRes.status === 494) {
        console.log('   ⚠️ Stanowisko 10 już zarejestrowane - próbuję pobrać token...');
        console.log(`   Body: ${regRes.body}`);
    } else {
        console.log(`   ❌ Błąd: ${regRes.body}`);
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
