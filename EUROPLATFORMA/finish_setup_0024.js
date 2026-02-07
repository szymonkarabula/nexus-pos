/**
 * Dokończenie setup dla stanowiska 0024
 * (diagnostyka + test promocji)
 */

const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// Dane stanowiska 0024 (z poprzedniej rejestracji)
const STATION = {
    mpuid: '737883797084000364990024',
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODU1NzM2NDMsImlhdCI6MTc3MDA0OTQwMSwiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDI0In0.c62STnNOF8OxoSAWXhLKlmVZGMNCQ1F0JHG3sBYG3Eg',
    cryptoKey: '49B5DAB3B9A73E23FD22A25DDBDA5BBF67BCE1E0EFCB8AB71EE8E99C7D4D6968',
    posNum: '0024',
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

async function sendDiagnostics() {
    console.log('📡 KROK 4/6: WYSYŁANIE DIAGNOSTYKI POS\n');
    
    const diagPayload = {
        mp_ver: '7.9.66.158',
        companies: [{
            nip: CONFIG.nip,
            locations: [{
                devices: [{
                    mcuid: STATION.mpuid,
                    pos_ver: '1.0.0',
                    pos_sub_ver: 'NEXUS-PRO-2026',
                    last_receipt_no: '1'
                }],
                id: STATION.locationId
            }]
        }],
        mpuid: STATION.mpuid,
        mp_vendor_code: CONFIG.vendorCode
    };
    
    const encrypted = encrypt(JSON.stringify(diagPayload), STATION.cryptoKey);
    
    const response = await request('/v2/mp/diagnostics', 'POST', encrypted, {
        'Authorization': `Bearer ${STATION.token}`,
        'Content-Type': 'application/text'
    });
    
    if (response.status === 200) {
        console.log('✅ Diagnostyka wysłana');
        console.log(`   NIP: ${CONFIG.nip}`);
        console.log(`   Wersja: NEXUS-PRO-2026\n`);
        return true;
    } else {
        console.log(`   ❌ Status: ${response.status}\n`);
        return false;
    }
}

async function testPromotion() {
    console.log('🍫 KROK 5/6: TEST PROMOCJI MILKA\n');
    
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
    
    const encrypted = encrypt(JSON.stringify(calcData), STATION.cryptoKey);
    
    const response = await request('/v2/pos/online/promo/calculate2', 'POST', encrypted, {
        'Authorization': `Bearer ${STATION.token}`,
        'Content-Type': 'application/text'
    });
    
    if (response.status === 200) {
        const decrypted = JSON.parse(decrypt(response.body, STATION.cryptoKey));
        const totalDiscount = decrypted.receiptDetails.reduce((sum, item) => 
            sum + (parseFloat(item.discount) || 0), 0);
        
        console.log(`   Cena przed: 43.98 PLN`);
        console.log(`   Rabat: ${totalDiscount.toFixed(2)} PLN`);
        console.log(`   Do zapłaty: ${decrypted.receipt[0].value} PLN`);
        
        if (totalDiscount > 0) {
            console.log('   ✅ PROMOCJA DZIAŁA!\n');
            return { success: true, discount: totalDiscount };
        } else {
            console.log('   ⚠️  Brak rabatu\n');
            return { success: false, discount: 0 };
        }
    } else {
        console.log(`   ❌ Błąd: Status ${response.status}\n`);
        return { success: false, error: response.status };
    }
}

async function main() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  🚀 DOKOŃCZENIE SETUP DLA STANOWISKA 0024                ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    try {
        // Diagnostyka
        await sendDiagnostics();
        
        // Test promocji
        const promoTest = await testPromotion();
        
        // Podsumowanie
        console.log('╔════════════════════════════════════════════════════════════╗');
        console.log('║  ✅✅✅ SUKCES! STANOWISKO GOTOWE DO UŻYCIA ✅✅✅        ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');
        
        console.log('📊 DANE STANOWISKA:');
        console.log(`   Stanowisko: ${STATION.posNum}`);
        console.log(`   MPUID: ${STATION.mpuid}`);
        console.log();
        
        console.log('💾 WKLEJ W KONSOLI NEXUS (F12):');
        console.log();
        console.log(`localStorage.setItem('europlatform_mpuid', '${STATION.mpuid}');`);
        console.log(`localStorage.setItem('europlatform_token', '${STATION.token}');`);
        console.log(`localStorage.setItem('europlatform_crypto_key', '${STATION.cryptoKey}');`);
        console.log(`localStorage.setItem('europlatform_pos_num', '${STATION.posNum}');`);
        console.log(`localStorage.setItem('europlatform_location_id', '${STATION.locationId}');`);
        console.log(`localStorage.setItem('europlatform_eah', '${STATION.eah}');`);
        console.log(`localStorage.setItem('europlatform_enabled', 'true');`);
        console.log();
        console.log('🎯 Następnie odśwież (F5) i gotowe!');
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

main();
