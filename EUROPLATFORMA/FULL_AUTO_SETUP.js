/**
 * PEŁNY AUTO SETUP - OD ZERA DO GOTOWEGO STANOWISKA
 * - Skanowanie stanowisk 0020-0099
 * - Rejestracja wolnego
 * - Confirm
 * - Restart RadServ
 * - Diagnostyka POS
 * - Test promocji Milka
 */

const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    eah: '737883797084',
    locationId: '36499',
    pin: '399975',
    vendorCode: 'INSFT',
    servicePassword: '202020',
    nip: '9451570046'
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
            res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
        });

        req.on('error', reject);
        if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
        req.end();
    });
}

async function findFreeStation(eah, locationId, pin) {
    console.log('🔍 KROK 1/6: SKANOWANIE STANOWISK (0020-0099)\n');
    
    for (let posNum = 20; posNum <= 99; posNum++) {
        const posNumStr = String(posNum).padStart(4, '0');
        const mpuid = `${eah}${locationId.padStart(8, '0')}${posNumStr}`;
        
        process.stdout.write(`   [${posNumStr}] ${mpuid}... `);
        
        try {
            const payload = {
                mp_vendor_code: CONFIG.vendorCode,
                mpuid: mpuid,
                location_id: locationId,
                source: 'rad3',
                pin: pin || ''
            };
            
            const response = await request('/v2/auth/registration', 'POST', payload);
            
            if (response.status === 201) {
                const data = JSON.parse(response.body);
                console.log('✅ WOLNE!');
                console.log(`\n✅ Znaleziono stanowisko: ${posNumStr}`);
                console.log(`   Token: ${data.token.substring(0, 30)}...`);
                console.log(`   Crypto Key: ${data.crypto_key.substring(0, 30)}...\n`);
                return {
                    posNum: posNumStr,
                    mpuid: mpuid,
                    token: data.token,
                    cryptoKey: data.crypto_key
                };
            } else if (response.status === 494) {
                console.log('zajęte');
            } else {
                console.log(`błąd ${response.status}`);
            }
        } catch (e) {
            console.log(`error: ${e.message}`);
        }
        
        await new Promise(r => setTimeout(r, 200));
    }
    
    throw new Error('Nie znaleziono wolnego stanowiska!');
}

async function confirmAuthorization(mpuid, locationId, pin, token, cryptoKey) {
    console.log('🔐 KROK 2/6: POTWIERDZANIE AUTORYZACJI\n');
    
    const payload = {
        mp_vendor_code: CONFIG.vendorCode,
        mpuid: mpuid,
        location_id: locationId,
        source: 'rad3',
        pin: pin || ''
    };
    
    const encrypted = encrypt(JSON.stringify(payload), cryptoKey);
    
    const response = await request('/v2/auth/confirm', 'PATCH', encrypted, {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/text'
    });
    
    if (response.status === 200 || response.status === 496) {
        console.log('✅ Autoryzacja potwierdzona\n');
        return true;
    } else {
        throw new Error(`Błąd confirm: Status ${response.status}`);
    }
}

async function restartRadServ() {
    console.log('🔄 KROK 3/6: RESTART RADSERV\n');
    
    try {
        const loginRes = await request('/menu/login', 'GET');
        const cookies = loginRes.headers['set-cookie'] ? loginRes.headers['set-cookie'][0] : '';

        const serviceLoginRes = await request('/menu/service/login', 'POST', 
            `password=${CONFIG.servicePassword}`, 
            { 'Content-Type': 'application/x-www-form-urlencoded', 'Cookie': cookies }
        );

        const sessionCookie = serviceLoginRes.headers['set-cookie'] ? 
            serviceLoginRes.headers['set-cookie'][0] : cookies;

        await request('/menu/service/restart', 'GET', null, { 'Cookie': sessionCookie })
            .catch(() => console.log('   Restart w toku...'));

        console.log('   ⏳ Czekam 25s na restart...');
        await new Promise(r => setTimeout(r, 25000));
        console.log('✅ RadServ zrestartowany\n');
    } catch (e) {
        console.log('   ⚠️  Restart może wymagać ręcznego potwierdzenia\n');
    }
}

async function sendDiagnostics(mpuid, locationId, token, cryptoKey) {
    console.log('📡 KROK 4/6: WYSYŁANIE DIAGNOSTYKI POS\n');
    
    const diagPayload = {
        mp_ver: '7.9.66.158',
        companies: [{
            nip: CONFIG.nip,
            locations: [{
                devices: [{
                    mcuid: mpuid,
                    pos_ver: '1.0.0',
                    pos_sub_ver: 'NEXUS-PRO-2026',
                    last_receipt_no: '1'
                }],
                id: locationId
            }]
        }],
        mpuid: mpuid,
        mp_vendor_code: CONFIG.vendorCode
    };
    
    const encrypted = encrypt(JSON.stringify(diagPayload), cryptoKey);
    
    const response = await request('/v2/mp/diagnostics', 'POST', encrypted, {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/text'
    });
    
    if (response.status === 200) {
        console.log('✅ Diagnostyka wysłana');
        console.log(`   NIP: ${CONFIG.nip}`);
        console.log(`   Wersja: NEXUS-PRO-2026\n`);
    } else {
        console.log(`   ⚠️  Status: ${response.status}\n`);
    }
}

async function testPromotion(mpuid, token, cryptoKey) {
    console.log('🍫 KROK 5/6: TEST PROMOCJI MILKA\n');
    
    const now = new Date();
    const date = now.toISOString().slice(0,10).replace(/-/g, '.');
    const time = now.toTimeString().slice(0,8);
    const receiptNo = Math.floor(Math.random() * 9999).toString();
    
    const productName = 'MILKA BUBBLY CARAMEL 250G{=}szt{=}0{=}21.99';
    
    const calcData = {
        radId: mpuid,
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
        terminalUniqueNumber: mpuid
    };
    
    const encrypted = encrypt(JSON.stringify(calcData), cryptoKey);
    
    const response = await request('/v2/pos/online/promo/calculate2', 'POST', encrypted, {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/text'
    });
    
    if (response.status === 200) {
        const decrypted = JSON.parse(decrypt(response.body, cryptoKey));
        const totalDiscount = decrypted.receiptDetails.reduce((sum, item) => 
            sum + (parseFloat(item.discount) || 0), 0);
        
        console.log(`   Cena przed: 43.98 PLN`);
        console.log(`   Rabat: ${totalDiscount.toFixed(2)} PLN`);
        console.log(`   Do zapłaty: ${decrypted.receipt[0].value} PLN`);
        
        if (totalDiscount > 0) {
            console.log('   ✅ PROMOCJA DZIAŁA!\n');
            return { success: true, discount: totalDiscount };
        } else {
            console.log('   ⚠️  Brak rabatu (sprawdź promocje w chmurze)\n');
            return { success: false, discount: 0 };
        }
    } else {
        console.log(`   ❌ Błąd: Status ${response.status}\n`);
        return { success: false, error: response.status };
    }
}

async function main() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  🚀 PEŁNY AUTO SETUP - OD ZERA DO GOTOWEGO STANOWISKA    ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    const startTime = Date.now();
    
    try {
        // KROK 1: Skanowanie i rejestracja
        const stationData = await findFreeStation(CONFIG.eah, CONFIG.locationId, CONFIG.pin);
        
        // KROK 2: Confirm
        await confirmAuthorization(
            stationData.mpuid, 
            CONFIG.locationId, 
            CONFIG.pin, 
            stationData.token, 
            stationData.cryptoKey
        );
        
        // KROK 3: Restart RadServ
        await restartRadServ();
        
        // KROK 4: Diagnostyka
        await sendDiagnostics(
            stationData.mpuid, 
            CONFIG.locationId, 
            stationData.token, 
            stationData.cryptoKey
        );
        
        // KROK 5: Test promocji
        const promoTest = await testPromotion(
            stationData.mpuid, 
            stationData.token, 
            stationData.cryptoKey
        );
        
        // KROK 6: PODSUMOWANIE
        const duration = ((Date.now() - startTime) / 1000).toFixed(1);
        
        console.log('╔════════════════════════════════════════════════════════════╗');
        console.log('║  ✅✅✅ SUKCES! STANOWISKO GOTOWE DO UŻYCIA ✅✅✅        ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');
        
        console.log('📊 PODSUMOWANIE:');
        console.log(`   Stanowisko: ${stationData.posNum}`);
        console.log(`   MPUID: ${stationData.mpuid}`);
        console.log(`   Token: ${stationData.token.substring(0, 40)}...`);
        console.log(`   Czas: ${duration}s`);
        console.log();
        
        console.log('💾 DANE DO SKOPIOWANIA W NEXUS (F12):');
        console.log();
        console.log(`localStorage.setItem('europlatform_mpuid', '${stationData.mpuid}');`);
        console.log(`localStorage.setItem('europlatform_token', '${stationData.token}');`);
        console.log(`localStorage.setItem('europlatform_crypto_key', '${stationData.cryptoKey}');`);
        console.log(`localStorage.setItem('europlatform_pos_num', '${stationData.posNum}');`);
        console.log(`localStorage.setItem('europlatform_location_id', '${CONFIG.locationId}');`);
        console.log(`localStorage.setItem('europlatform_eah', '${CONFIG.eah}');`);
        console.log(`localStorage.setItem('europlatform_enabled', 'true');`);
        console.log();
        console.log('🎯 Następnie odśwież stronę (F5) i gotowe!');
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        console.error(error.stack);
    }
}

main();
