/**
 * WYSYŁANIE PARAGONU BEZPOŚREDNIO DO EUROPLATFORM
 * Omija RadServ - idzie prosto do Edge API
 */

const https = require('https');
const crypto = require('crypto');

// ========== DANE Z PC POS ==========
const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';
const CRYPTO_KEY_RAW = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062';
const MPUID = '737883797084000364990001';

// ========== SZYFROWANIE ==========
function parseKey(raw) {
    const result = [];
    for (let i = 0; i < raw.length && result.length < 32; i += 3) {
        result.push(parseInt(raw.substring(i, i + 3), 10) % 256);
    }
    return Buffer.from(result);
}

function encrypt(plaintext, key) {
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    return Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]).toString('base64');
}

// ========== WYSYŁANIE ==========
function sendToRadServ(endpoint, data) {
    return new Promise((resolve, reject) => {
        const key = parseKey(CRYPTO_KEY_RAW);
        const plaintext = JSON.stringify(data);
        const encrypted = encrypt(plaintext, key);
        
        console.log(`\n📤 POST ${endpoint}`);
        console.log(`   Plaintext: ${plaintext.substring(0, 100)}...`);
        
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: endpoint,
            method: 'POST',
            headers: {
                'Content-Type': 'application/text',
                'Authorization': `Bearer ${TOKEN}`,
                'User-Agent': 'NexusPOS'
            },
            rejectUnauthorized: false
        };
        
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                console.log(`📥 Response: ${res.statusCode}`);
                console.log(`   Body: ${body.substring(0, 200)}`);
                resolve({ status: res.statusCode, body });
            });
        });
        
        req.on('error', reject);
        req.write(encrypted);
        req.end();
    });
}

// ========== PARAGON ==========
async function main() {
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║  🧾 WYSYŁAM PARAGON DO EUROPLATFORM!                      ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    
    const now = new Date();
    const date = `${now.getFullYear()}.${String(now.getMonth()+1).padStart(2,'0')}.${String(now.getDate()).padStart(2,'0')}`;
    const time = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
    const receiptNum = String(Math.floor(Math.random() * 9000) + 1000);
    
    console.log(`\nData: ${date}, Czas: ${time}, Paragon #${receiptNum}`);
    console.log(`MPUID: ${MPUID}`);
    
    // PARAGON TESTOWY
    const paragon = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        receiptDetails: [{
            isReturn: false,
            totalPositions: "1",
            isCancelled: false,
            quantity: "1.0000",
            timestampDate: date,
            vat: "A",
            timestampTime: time,
            discount: "0.00",
            isPackage: false,
            prodCode: "NEXUS001",
            prodBarcode: "5901234567890",
            price: "12.99",
            prodName: "PRODUKT TESTOWY NEXUS POS{=}szt{=}0{=}23.00",
            currency: "PLN",
            position: "1",
            value: "12.99",
            receiptNumber: receiptNum,
            group: "1"
        }],
        receipt: [{
            totalPositions: "1",
            dailyReportNumber: "999",
            timestampDate: date,
            timestampTime: time,
            printerId: "NEXUS_TEST_001",
            printoutNumber: receiptNum,
            currency: "PLN\\t2\\tnexus\\tPLN 0 12.99\\t",
            fiscalization: "true",
            value: "12.99",
            cash: "12.99",
            receiptNumber: receiptNum,
            cardNumber: ""
        }]
    };
    
    console.log('\n=== WYSYŁAM send_receipt ===');
    const result = await sendToRadServ('/v2/pos/online/receipts/send_receipt', paragon);
    
    if (result.status === 200) {
        console.log('\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY! 🎉🎉🎉');
    } else {
        console.log(`\n❌ Błąd: ${result.status}`);
        
        // Jeśli 498/499, spróbuj bez szyfrowania
        if (result.status === 498 || result.status === 499) {
            console.log('\n📡 Próbuję bez szyfrowania (JSON)...');
            
            const options = {
                hostname: '127.0.0.1',
                port: 10443,
                path: '/v2/pos/online/receipts/send_receipt',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${TOKEN}`
                },
                rejectUnauthorized: false
            };
            
            const req = https.request(options, (res) => {
                let body = '';
                res.on('data', chunk => body += chunk);
                res.on('end', () => {
                    console.log(`📥 Response: ${res.statusCode}`);
                    console.log(`   Body: ${body}`);
                    if (res.statusCode === 200) {
                        console.log('\n🎉🎉🎉 SUKCES! 🎉🎉🎉');
                    }
                });
            });
            
            req.write(JSON.stringify(paragon));
            req.end();
        }
    }
}

main().catch(console.error);
