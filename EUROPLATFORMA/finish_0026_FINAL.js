const https = require('https');
const crypto = require('crypto');
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const STATION = {
    mpuid: '737883797084000364990026',
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODU1NzM5OTUsImlhdCI6MTc3MDA0OTc1MywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDI2In0.LCJB5m31wHTQ7Yk-cBZCB4GfJwD2WGh6R7HfP2FDjwY',
    cryptoKey: '026BEEDB83B1DE8F462190C791366213026B35EEA2E9A6EB92DAE41A6001E16E',
    posNum: '0026',
    locationId: '36499',
    eah: '737883797084'
};

function encrypt(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    return cipher.update(plaintext, 'utf8', 'base64') + cipher.final('base64');
}

function decrypt(ciphertext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    return decipher.update(ciphertext, 'base64', 'utf8') + decipher.final('utf8');
}

function request(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const req = https.request({
            hostname: '127.0.0.1',
            port: 10443,
            path, method,
            headers: { 'Content-Type': 'application/json', 'User-Agent': 'PcmPlatform', ...headers }
        }, res => {
            let data = '';
            res.on('data', c => data += c);
            res.on('end', () => resolve({ status: res.statusCode, body: data }));
        });
        req.on('error', reject);
        if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
        req.end();
    });
}

(async () => {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  FINISH SETUP 0026 - DIAGNOSTYKA + PROMOCJA + PARAGON    ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    try {
        // Diagnostyka
        console.log('📡 DIAGNOSTYKA POS...');
        const diag = encrypt(JSON.stringify({
            mp_ver: '7.9.66.158',
            companies: [{ nip: '9451570046', locations: [{ devices: [{ mcuid: STATION.mpuid, pos_ver: '1.0.0', pos_sub_ver: 'NEXUS-ULTIMATE', last_receipt_no: '1' }], id: STATION.locationId }] }],
            mpuid: STATION.mpuid, mp_vendor_code: 'INSFT'
        }), STATION.cryptoKey);
        
        const diagRes = await request('/v2/mp/diagnostics', 'POST', diag, { 'Authorization': `Bearer ${STATION.token}`, 'Content-Type': 'application/text' });
        console.log(diagRes.status === 200 ? '✅ Diagnostyka wysłana\n' : `⚠️  Status: ${diagRes.status}\n`);
        
        // Test promocji
        console.log('🍫 TEST PROMOCJI MILKA...');
        const now = new Date();
        const date = now.toISOString().slice(0,10).replace(/-/g, '.');
        const time = now.toTimeString().slice(0,8);
        const receiptNo = Math.floor(Math.random() * 9999).toString();
        
        const calc = encrypt(JSON.stringify({
            radId: STATION.mpuid,
            receipt: [{ cardNumber: '9989123456789', clientCode: '123456789', cash: '0.00', currency: 'PLN\t\t2\tkasjer\t\t', dailyReportNumber: '0', printerId: '', printoutNumber: '0', receiptNumber: receiptNo, timestampDate: date, timestampTime: time, totalPositions: '2', value: '43.98' }],
            receiptDetails: [
                { currency: 'PLN', discount: '0.00', group: '1', isCancelled: false, isPackage: false, isReturn: false, position: '1', price: '21.99', prodBarcode: '7622210217196', prodCode: '7622210217196', prodName: 'MILKA BUBBLY CARAMEL 250G{=}szt{=}0{=}21.99', quantity: '1.000', receiptNumber: receiptNo, timestampDate: date, timestampTime: time, totalPositions: '2', value: '21.99', vat: 'A' },
                { currency: 'PLN', discount: '0.00', group: '1', isCancelled: false, isPackage: false, isReturn: false, position: '2', price: '21.99', prodBarcode: '7622210217196', prodCode: '7622210217196', prodName: 'MILKA BUBBLY CARAMEL 250G{=}szt{=}0{=}21.99', quantity: '1.000', receiptNumber: receiptNo, timestampDate: date, timestampTime: time, totalPositions: '2', value: '21.99', vat: 'A' }
            ],
            terminalUniqueNumber: STATION.mpuid
        }), STATION.cryptoKey);
        
        const calcRes = await request('/v2/pos/online/promo/calculate2', 'POST', calc, { 'Authorization': `Bearer ${STATION.token}`, 'Content-Type': 'application/text' });
        
        if (calcRes.status === 200) {
            const dec = JSON.parse(decrypt(calcRes.body, STATION.cryptoKey));
            const disc = dec.receiptDetails.reduce((s, i) => s + (parseFloat(i.discount) || 0), 0);
            console.log(`   Rabat: ${disc.toFixed(2)} PLN | Do zapłaty: ${dec.receipt[0].value} PLN`);
            
            if (disc > 0) {
                console.log('   ✅ PROMOCJA DZIAŁA!\n');
                
                // Confirm
                console.log('📝 POTWIERDZAM PROMOCJĘ...');
                const conf = encrypt(JSON.stringify({
                    onlineRequestId: dec.onlineRequestId,
                    radId: STATION.mpuid,
                    receipt: [{ cardNumber: '9989123456789', cash: dec.receipt[0].value, currency: `PLN\t\t2\tkasjer\tPLN 0 ${dec.receipt[0].value}\t`, dailyReportNumber: '1', fiscalization: 'true', printerId: '', printoutNumber: String(Math.floor(Math.random() * 100000)), receiptNumber: '1', timestampDate: date, timestampTime: time, totalPositions: '2', value: dec.receipt[0].value }],
                    receiptDetails: dec.receiptDetails,
                    terminalUniqueNumber: STATION.mpuid
                }), STATION.cryptoKey);
                
                const confRes = await request('/v2/pos/online/promo/confirm', 'POST', conf, { 'Authorization': `Bearer ${STATION.token}`, 'Content-Type': 'application/text' });
                console.log(confRes.status === 200 ? '✅ Paragon wysłany!\n' : `⚠️  Status: ${confRes.status}\n`);
            }
        } else {
            console.log(`   ❌ Status: ${calcRes.status}\n`);
        }
        
        console.log('╔════════════════════════════════════════════════════════════╗');
        console.log('║  ✅✅✅ STANOWISKO 0026 GOTOWE! ✅✅✅                     ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');
        
        console.log('💾 WKLEJ W NEXUS (F12):\n');
        console.log(`localStorage.setItem('europlatform_mpuid', '${STATION.mpuid}');\nlocalStorage.setItem('europlatform_token', '${STATION.token}');\nlocalStorage.setItem('europlatform_crypto_key', '${STATION.cryptoKey}');\nlocalStorage.setItem('europlatform_pos_num', '${STATION.posNum}');\nlocalStorage.setItem('europlatform_location_id', '${STATION.locationId}');\nlocalStorage.setItem('europlatform_eah', '${STATION.eah}');\nlocalStorage.setItem('europlatform_enabled', 'true');\nconsole.log("✅ Odśwież (F5)");`);
        
    } catch (e) {
        console.error('\n❌ BŁĄD:', e.message);
    }
})();
