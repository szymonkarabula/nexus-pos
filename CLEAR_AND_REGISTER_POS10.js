/**
 * Wyczyszczenie i ponowna rejestracja stanowiska 10 INSFT
 */
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

const LOCATION_ID = '36499';
const PIN = '399975';
const MPUID = '737883797084000364990010';

console.log('╔════════════════════════════════════════════════════════╗');
console.log('║  🧹 CZYSZCZENIE I REJESTRACJA STANOWISKA 10 INSFT     ║');
console.log('╚════════════════════════════════════════════════════════╝\n');

function requestCloud(path, method, body, token = null) {
    return new Promise((resolve, reject) => {
        const bodyStr = JSON.stringify(body);
        const headers = {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(bodyStr)
        };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        const options = {
            hostname: 'edge-api.europlatform.pl',
            port: 443,
            path: path,
            method: method,
            headers: headers,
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
    // Krok 1: Próba wyczyszczenia MCUID
    console.log('[1/3] Próba wyczyszczenia stanowiska 10...');
    
    const clearData = {
        "mp_vendor_code": "INSFT",
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };
    
    // Różne metody czyszczenia
    const methods = [
        { path: '/v2/auth/mcuidclear', method: 'POST' },
        { path: '/v2/auth/mcuidclear', method: 'DELETE' },
        { path: '/v2/auth/unregister', method: 'POST' },
        { path: '/v2/auth/logout', method: 'POST' }
    ];
    
    for (const m of methods) {
        const res = await requestCloud(m.path, m.method, clearData);
        console.log(`   ${m.method} ${m.path}: ${res.status}`);
        if (res.status === 200 || res.status === 201 || res.status === 204) {
            console.log(`   ✅ Sukces! ${res.body}`);
            break;
        }
    }
    
    // Krok 2: Próba ponownej rejestracji
    console.log('\n[2/3] Próba ponownej rejestracji...');
    
    const regData = {
        "mp_vendor_code": "INSFT",
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };
    
    const regRes = await requestCloud('/v2/auth/registration', 'POST', regData);
    console.log(`   Status: ${regRes.status}`);
    
    if (regRes.status === 201 || regRes.status === 200) {
        console.log('   ✅ Rejestracja OK!');
        const bodyJson = JSON.parse(regRes.body);
        
        // Zapisz nowe credentials
        const newCreds = {
            mpuid: MPUID,
            token: bodyJson.token,
            crypto_key: bodyJson.crypto_key,
            vendor: "INSFT",
            location_id: LOCATION_ID,
            pos_num: "10"
        };
        fs.writeFileSync('fresh_insft_pos10_creds.json', JSON.stringify(newCreds, null, 2));
        console.log('   💾 Zapisano: fresh_insft_pos10_creds.json');
        
        // Krok 3: Wyślij paragon
        console.log('\n[3/3] Wysyłanie paragonu...');
        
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
            "radId": MPUID,
            "terminalUniqueNumber": MPUID,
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
                "prodName": "PRODUKT TESTOWY",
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
            console.log('║  🎉 SUKCES!                                            ║');
            console.log('╚════════════════════════════════════════════════════════╝');
            console.log(`📋 Paragon #${receiptNo} | 💰 ${price} PLN`);
        }
    } else {
        console.log(`   Body: ${regRes.body}`);
        
        // Jeśli nadal 494, spróbuj szukać wolnego stanowiska
        if (regRes.status === 494) {
            console.log('\n[ALTERNATYWA] Szukam wolnego stanowiska INSFT...');
            
            for (let i = 12; i <= 30; i++) {
                const posStr = i.toString().padStart(4, '0');
                const mpuid = `7378837970840003${LOCATION_ID}${posStr}`;
                
                const tryReg = {
                    "mp_vendor_code": "INSFT",
                    "mpuid": mpuid,
                    "location_id": LOCATION_ID,
                    "source": "rad3",
                    "pin": PIN
                };
                
                process.stdout.write(`   [${i}] ${mpuid}... `);
                const tryRes = await requestCloud('/v2/auth/registration', 'POST', tryReg);
                
                if (tryRes.status === 201 || tryRes.status === 200) {
                    console.log('✅ WOLNE!');
                    const bodyJson = JSON.parse(tryRes.body);
                    const newCreds = {
                        mpuid: mpuid,
                        token: bodyJson.token,
                        crypto_key: bodyJson.crypto_key,
                        vendor: "INSFT",
                        location_id: LOCATION_ID,
                        pos_num: i.toString()
                    };
                    fs.writeFileSync(`fresh_insft_pos${i}_creds.json`, JSON.stringify(newCreds, null, 2));
                    console.log(`   💾 Zapisano: fresh_insft_pos${i}_creds.json`);
                    console.log(`   🔑 Token: ${newCreds.token.substring(0, 40)}...`);
                    return newCreds;
                } else if (tryRes.status === 494) {
                    console.log('❌ Zajęte');
                } else {
                    console.log(`❌ ${tryRes.status}`);
                }
                
                await new Promise(r => setTimeout(r, 200));
            }
        }
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
