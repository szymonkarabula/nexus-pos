const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    locationId: '36499',
    pin: '399975',
    eahPrefix: '737883797084000'  // Insoft PC POS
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

async function request(endpoint, method, data, headers = {}) {
    return new Promise((resolve, reject) => {
        const isJson = typeof data === 'object' && data !== null;
        const body = isJson ? JSON.stringify(data) : data;
        
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: endpoint,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                ...headers,
                ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let responseBody = '';
            res.on('data', chunk => responseBody += chunk);
            res.on('end', () => {
                resolve({ status: res.statusCode, body: responseBody });
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function tryRegisterAndSend(posNum) {
    const mpuid = `${CONFIG.eahPrefix}${CONFIG.locationId}${posNum.toString().padStart(4, '0')}`;
    
    try {
        // Step 1: Try registration
        const regData = {
            mp_vendor_code: "INSFT",
            mpuid: mpuid,
            location_id: CONFIG.locationId,
            source: "rad3",
            pin: CONFIG.pin
        };
        
        const regRes = await request('/v2/auth/registration', 'POST', regData);
        
        if (regRes.status === 494) {
            return { success: false, reason: '494 - Zajęte' };
        } else if (regRes.status === 493) {
            return { success: false, reason: '493 - Niedostępne' };
        } else if (regRes.status !== 200 && regRes.status !== 201) {
            return { success: false, reason: `Błąd ${regRes.status}` };
        }
        
        const tokenData = JSON.parse(regRes.body);
        
        // Step 2: Try to send receipt immediately
        const now = new Date();
        const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
        const timeStr = now.toTimeString().split(' ')[0];
        const receiptNum = Math.floor(Math.random() * 9000) + 1000;

        const calcData = {
            "radId": mpuid,
            "receipt": [{
                "cardNumber": "",
                "cash": "0.00",
                "currency": "PLN\t\t2\tkasjer\t\t",
                "dailyReportNumber": "1",
                "printerId": `NEXUS${posNum}`,
                "printoutNumber": "1",
                "receiptNumber": receiptNum.toString(),
                "timestampDate": dateStr,
                "timestampTime": timeStr,
                "totalPositions": "1",
                "value": "5.00"
            }],
            "receiptDetails": [{
                "currency": "PLN",
                "discount": "0.00",
                "group": "1",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "5.00",
                "prodBarcode": `590000100${posNum.toString().padStart(4, '0')}`,
                "prodCode": `TEST${posNum}`,
                "prodName": `Test Nexus ${posNum}`,
                "quantity": "1.000",
                "receiptNumber": receiptNum.toString(),
                "timestampDate": dateStr,
                "timestampTime": timeStr,
                "totalPositions": "1",
                "value": "5.00",
                "vat": "A"
            }],
            "terminalUniqueNumber": mpuid
        };

        const encrypted = encryptData(JSON.stringify(calcData), tokenData.crypto_key);
        const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', encrypted, {
            'Authorization': `Bearer ${tokenData.token}`
        });
        
        if (calcRes.status !== 200) {
            return { success: false, reason: `Calculate2: ${calcRes.status}`, token: tokenData.token.substring(0, 20) };
        }

        const receiptData = { ...calcData };
        receiptData.receipt[0].cash = "5.00";
        receiptData.receipt[0].currency = "PLN\t2\tkasjer\tPLN 0 5.00\t";
        receiptData.receipt[0].fiscalization = "true";

        const encrypted2 = encryptData(JSON.stringify(receiptData), tokenData.crypto_key);
        const receiptRes = await request('/v2/pos/online/receipts/send_receipt', 'POST', encrypted2, {
            'Authorization': `Bearer ${tokenData.token}`
        });

        if (receiptRes.status === 200) {
            return { success: true, mpuid, receiptNum, posNum };
        } else {
            return { success: false, reason: `Send: ${receiptRes.status}` };
        }
        
    } catch (error) {
        return { success: false, reason: `Error: ${error.message}` };
    }
}

async function main() {
    console.log('🔍 AUTO-SCAN & SEND - Skanowanie stanowisk 11-50');
    console.log('='.repeat(70));
    
    // Skip known occupied: 1,2,3,4,5,6,7,8,9,10,12,20,22,30,31,50
    const occupied = [1,2,3,4,5,6,7,8,9,10,12,20,22,30,31,50];
    const toScan = [];
    for (let i = 11; i <= 50; i++) {
        if (!occupied.includes(i)) {
            toScan.push(i);
        }
    }
    
    console.log(`\nSkanowanie ${toScan.length} stanowisk: ${toScan.join(', ')}\n`);
    
    for (const posNum of toScan) {
        process.stdout.write(`[${posNum.toString().padStart(2, ' ')}] `);
        const result = await tryRegisterAndSend(posNum);
        
        if (result.success) {
            console.log(`✅ SUKCES!`);
            console.log('\n🎉🎉🎉 PARAGON WYSŁANY! 🎉🎉🎉');
            console.log(`📋 #${result.receiptNum} | 💰 5.00 PLN`);
            console.log(`📍 Stanowisko ${result.posNum} (${result.mpuid})`);
            console.log(`\n✅ SSL/TLS | VENDOR: INSFT | EUROPLATFORMA`);
            console.log(`🎊 INTEGRACJA KOMPLETNA!`);
            return;
        } else {
            console.log(`❌ ${result.reason}`);
        }
        
        await new Promise(r => setTimeout(r, 500)); // Small delay
    }
    
    console.log('\n❌ Nie znaleziono wolnego stanowiska w zakresie 11-50.');
    console.log('💡 PROBLEM: Wszystkie testowane stanowiska są zajęte lub zwracają 498.');
    console.log('💡 WNIOSEK: Może potrzebna być pełna rejestracja z Confirm + Restart + Diagnostyka POS.');
}

main();
