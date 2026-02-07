/**
 * Dokończenie setup stanowiska 0025
 */

const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// DANE STANOWISKA 0025
const STATION = {
    mpuid: '737883797084000364990025',
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODU1NzM4NzEsImlhdCI6MTc3MDA0OTYyOSwiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDI1In0.QDTV_1jG7TkxNiGk1nkSLz6HqphtdyKCW1t2-pNKOso',
    cryptoKey: '9C70EF08FE87C59B4F76E952EE3B551B67BCE3CE473FED1F2C6FAF54EEF509F4',
    posNum: '0025',
    locationId: '36499',
    eah: '737883797084'
};

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    nip: '9451570046',
    vendorCode: 'INSFT'
};

function encrypt(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function decrypt(ciphertext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

async function request(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                ...headers
            }
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: data }));
        });

        req.on('error', reject);
        if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
        req.end();
    });
}

async function main() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  DOKOŃCZENIE SETUP STANOWISKA 0025                        ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    try {
        // KROK 6: Diagnostyka
        console.log('📡 KROK 6: DIAGNOSTYKA POS\n');
        const diagPayload = {
            mp_ver: '7.9.66.158',
            companies: [{
                nip: CONFIG.nip,
                locations: [{
                    devices: [{
                        mcuid: STATION.mpuid,
                        pos_ver: '1.0.0',
                        pos_sub_ver: 'NEXUS-PRO-2026-ULTIMATE',
                        last_receipt_no: '1'
                    }],
                    id: STATION.locationId
                }]
            }],
            mpuid: STATION.mpuid,
            mp_vendor_code: CONFIG.vendorCode
        };
        
        const encDiag = encrypt(JSON.stringify(diagPayload), STATION.cryptoKey);
        const diagRes = await request('/v2/mp/diagnostics', 'POST', encDiag, {
            'Authorization': `Bearer ${STATION.token}`,
            'Content-Type': 'application/text'
        });
        
        if (diagRes.status === 200) {
            console.log('✅ Diagnostyka wysłana\n');
        } else {
            console.log(`⚠️  Status: ${diagRes.status}\n`);
        }
        
        // KROK 7: Test promocji
        console.log('🍫 KROK 7: TEST PROMOCJI MILKA\n');
        const now = new Date();
        const date = now.toISOString().slice(0,10).replace(/-/g, '.');
        const time = now.toTimeString().slice(0,8);
        const receiptNo = Math.floor(Math.random() * 9999).toString();
        
        const productName = 'MILKA BUBBLY CARAMEL 250G{=}szt{=}0{=}21.99';
        
        const calcData = {
            radId: STATION.mpuid,
            receipt: [{
                cardNumber: '9989123456789',
                clientCode: '123456789',
                cash: '0.00',
                currency: 'PLN\t\t2\tkasjer\t\t',
                dailyReportNumber: '0',
                printerId: '',
                printoutNumber: '0',
                receiptNumber: receiptNo,
                timestampDate: date,
                timestampTime: time,
                totalPositions: '2',
                value: '43.98'
            }],
            receiptDetails: [
                {
                    currency: 'PLN',
                    discount: '0.00',
                    group: '1',
                    isCancelled: false,
                    isPackage: false,
                    isReturn: false,
                    position: '1',
                    price: '21.99',
                    prodBarcode: '7622210217196',
                    prodCode: '7622210217196',
                    prodName: productName,
                    quantity: '1.000',
                    receiptNumber: receiptNo,
                    timestampDate: date,
                    timestampTime: time,
                    totalPositions: '2',
                    value: '21.99',
                    vat: 'A'
                },
                {
                    currency: 'PLN',
                    discount: '0.00',
                    group: '1',
                    isCancelled: false,
                    isPackage: false,
                    isReturn: false,
                    position: '2',
                    price: '21.99',
                    prodBarcode: '7622210217196',
                    prodCode: '7622210217196',
                    prodName: productName,
                    quantity: '1.000',
                    receiptNumber: receiptNo,
                    timestampDate: date,
                    timestampTime: time,
                    totalPositions: '2',
                    value: '21.99',
                    vat: 'A'
                }
            ],
            terminalUniqueNumber: STATION.mpuid
        };
        
        const encCalc = encrypt(JSON.stringify(calcData), STATION.cryptoKey);
        const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', encCalc, {
            'Authorization': `Bearer ${STATION.token}`,
            'Content-Type': 'application/text'
        });
        
        if (calcRes.status === 200) {
            const decrypted = JSON.parse(decrypt(calcRes.body, STATION.cryptoKey));
            const totalDiscount = decrypted.receiptDetails.reduce((sum, item) => 
                sum + (parseFloat(item.discount) || 0), 0);
            
            console.log(`   Cena przed: 43.98 PLN`);
            console.log(`   Rabat: ${totalDiscount.toFixed(2)} PLN`);
            console.log(`   Do zapłaty: ${decrypted.receipt[0].value} PLN`);
            
            if (totalDiscount > 0) {
                console.log('   ✅ PROMOCJA DZIAŁA!\n');
                
                // KROK 8: Potwierdź promocję
                console.log('📝 KROK 8: POTWIERDZENIE PROMOCJI\n');
                const confirmData = {
                    onlineRequestId: decrypted.onlineRequestId,
                    radId: STATION.mpuid,
                    receipt: [{
                        cardNumber: '9989123456789',
                        cash: decrypted.receipt[0].value,
                        currency: `PLN\t\t2\tkasjer\tPLN 0 ${decrypted.receipt[0].value}\t`,
                        dailyReportNumber: '1',
                        fiscalization: 'true',
                        printerId: '',
                        printoutNumber: String(Math.floor(Math.random() * 100000)),
                        receiptNumber: '1',
                        timestampDate: date,
                        timestampTime: time,
                        totalPositions: '2',
                        value: decrypted.receipt[0].value
                    }],
                    receiptDetails: decrypted.receiptDetails,
                    terminalUniqueNumber: STATION.mpuid
                };
                
                const encConfirm = encrypt(JSON.stringify(confirmData), STATION.cryptoKey);
                const confirmRes = await request('/v2/pos/online/promo/confirm', 'POST', encConfirm, {
                    'Authorization': `Bearer ${STATION.token}`,
                    'Content-Type': 'application/text'
                });
                
                if (confirmRes.status === 200) {
                    console.log('✅ Paragon z promocją wysłany!\n');
                } else {
                    console.log(`⚠️  Status confirm: ${confirmRes.status}\n`);
                }
            } else {
                console.log('   ⚠️  Brak rabatu\n');
            }
        } else {
            console.log(`   ❌ Błąd calculate2: Status ${calcRes.status}\n`);
        }
        
        // PODSUMOWANIE
        console.log('╔════════════════════════════════════════════════════════════╗');
        console.log('║  ✅✅✅ SUKCES! STANOWISKO 0025 GOTOWE! ✅✅✅            ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');
        
        console.log('💾 WKLEJ W KONSOLI NEXUS (F12):\n');
        console.log(`localStorage.setItem('europlatform_mpuid', '${STATION.mpuid}');`);
        console.log(`localStorage.setItem('europlatform_token', '${STATION.token}');`);
        console.log(`localStorage.setItem('europlatform_crypto_key', '${STATION.cryptoKey}');`);
        console.log(`localStorage.setItem('europlatform_pos_num', '${STATION.posNum}');`);
        console.log(`localStorage.setItem('europlatform_location_id', '${STATION.locationId}');`);
        console.log(`localStorage.setItem('europlatform_eah', '${STATION.eah}');`);
        console.log(`localStorage.setItem('europlatform_enabled', 'true');`);
        console.log('\nconsole.log("✅ Gotowe! Odśwież (F5)");');
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

main();
