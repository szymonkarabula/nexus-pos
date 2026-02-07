const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

const LOCATION_ID = '36499';
const PIN = '399975';
const CCI_PREFIX = '676773000000000';

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function requestCloud(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
        const options = {
            hostname: 'edge-api.europlatform.pl',
            port: 443,
            path: path,
            method: method,
            headers: {
                'Content-Type': headers['Content-Type'] || 'application/json',
                ...headers,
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
    console.log('🔍 SZUKAM WOLNEGO STANOWISKA CCI (40-70)...\n');
    
    for (let i = 40; i <= 70; i++) {
        const mpuid = `${CCI_PREFIX}${LOCATION_ID}${i.toString().padStart(4, '0')}`;
        process.stdout.write(`[${i}] ${mpuid.slice(-8)}... `);
        
        const regRes = await requestCloud('/v2/auth/registration', 'POST', {
            mp_vendor_code: "CCI",
            mpuid: mpuid,
            location_id: LOCATION_ID,
            source: "rad3",
            pin: PIN
        });
        
        if (regRes.status === 201 || regRes.status === 200) {
            console.log('✅ WOLNE!\n');
            
            const tokenData = JSON.parse(regRes.body);
            console.log(`📍 MCUID: ${mpuid}`);
            console.log(`✅ Token: ${tokenData.token.substring(0, 35)}...`);
            
            // Zapisz token
            fs.writeFileSync(`direct_cci_pos${i}_token.json`, JSON.stringify({
                mpuid,
                token: tokenData.token,
                crypto_key: tokenData.crypto_key,
                vendor: 'CCI',
                posNum: i
            }, null, 2));
            console.log(`💾 Zapisano: direct_cci_pos${i}_token.json`);
            
            // Wyślij paragon
            console.log('\n📤 Wysyłanie paragonu...');
            
            const now = new Date();
            const price = (Math.random() * 8 + 1).toFixed(2);
            const receiptNo = Math.floor(Date.now() / 1000).toString();
            
            const receiptPayload = {
                "radId": mpuid,
                "terminalUniqueNumber": mpuid,
                "receipt": [{
                    "totalPositions": "1",
                    "dailyReportNumber": "1",
                    "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
                    "timestampTime": now.toTimeString().slice(0, 8),
                    "printerId": `NEXUS${i}`,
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
                    "prodCode": `TEST${i}`,
                    "prodBarcode": `590000100${i.toString().padStart(4, '0')}`,
                    "price": price,
                    "prodName": `TEST NEXUS POS${i}`,
                    "currency": "PLN",
                    "position": "1",
                    "value": price,
                    "receiptNumber": receiptNo,
                    "group": "16"
                }]
            };
            
            const encrypted = encrypt(JSON.stringify(receiptPayload), tokenData.crypto_key);
            const receiptRes = await requestCloud('/receipts/send_receipt', 'POST', encrypted, {
                'Authorization': `Bearer ${tokenData.token}`,
                'Content-Type': 'application/text'
            });
            
            console.log(`   Status: ${receiptRes.status}`);
            
            if (receiptRes.status === 200) {
                console.log('\n🎉🎉🎉 SUKCES! 🎉🎉🎉');
                console.log(`📋 Paragon #${receiptNo}`);
                console.log(`💰 Kwota: ${price} PLN`);
                console.log(`📍 MCUID: ${mpuid}`);
                console.log(`\n⚠️ TERAZ ZAREJESTRUJ RAD NA STANOWISKO ${i}!`);
                console.log(`   curl.exe -k "https://127.0.0.1:10443/menu/register?location_id=36499&pos_num=${i}"`);
            }
            
            return;
        } else if (regRes.status === 494) {
            console.log('❌ Zajęte');
        } else if (regRes.status === 493) {
            console.log('❌ Niedostępne');
        } else {
            console.log(`? (${regRes.status})`);
        }
        
        await new Promise(r => setTimeout(r, 300));
    }
    
    console.log('\n❌ Nie znaleziono wolnego stanowiska w zakresie 40-70.');
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
