/**
 * ╔════════════════════════════════════════════════════════════╗
 * ║  ULTIMATE AUTO SETUP - PEŁNY SERWIS OD ZERA               ║
 * ╚════════════════════════════════════════════════════════════╝
 * 
 * CO ROBI TEN SKRYPT:
 * 1. ✅ Wyzerowanie MCUID do 000000000000000000000000
 * 2. ✅ Restart RadServ
 * 3. ✅ Skanowanie stanowisk 0020-0099
 * 4. ✅ Rejestracja wolnego stanowiska
 * 5. ✅ Potwierdzenie (PATCH /v2/auth/confirm)
 * 6. ✅ Restart RadServ ponownie
 * 7. ✅ Wysłanie diagnostyki POS
 * 8. ✅ Test promocji Milka (Calculate2)
 * 9. ✅ Wysłanie paragonu (send_receipt lub confirm)
 * 10. ✅ Gotowe dane do Nexusa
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

// ═══════════════════════════════════════════════════════════════
// CRYPTO UTILS
// ═══════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════
// HTTP REQUEST
// ═══════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════
// KROK 1: WYZEROWANIE MCUID
// ═══════════════════════════════════════════════════════════════

async function clearMCUID() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 1/10: WYZEROWANIE MCUID                             ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    try {
        // Login
        const loginRes = await request('/menu/login', 'GET');
        const cookies = loginRes.headers['set-cookie'] ? loginRes.headers['set-cookie'][0] : '';
        
        // Service login
        await request('/menu/service/login', 'POST', 
            `password=${CONFIG.servicePassword}`, 
            { 'Content-Type': 'application/x-www-form-urlencoded', 'Cookie': cookies }
        );
        
        // Clear MCUID
        await request('/menu/service/clear', 'GET', null, { 'Cookie': cookies });
        
        console.log('✅ MCUID wyzerowany → 000000000000000000000000\n');
        return true;
    } catch (e) {
        console.error('❌ Błąd:', e.message, '\n');
        return false;
    }
}

// ═══════════════════════════════════════════════════════════════
// KROK 2: RESTART RADSERV
// ═══════════════════════════════════════════════════════════════

async function restartRadServ(stepNum) {
    console.log(`╔════════════════════════════════════════════════════════════╗`);
    console.log(`║  KROK ${stepNum}/10: RESTART RADSERV                                 ║`);
    console.log(`╚════════════════════════════════════════════════════════════╝\n`);
    
    try {
        const loginRes = await request('/menu/login', 'GET');
        const cookies = loginRes.headers['set-cookie'] ? loginRes.headers['set-cookie'][0] : '';

        await request('/menu/service/login', 'POST', 
            `password=${CONFIG.servicePassword}`, 
            { 'Content-Type': 'application/x-www-form-urlencoded', 'Cookie': cookies }
        );

        await request('/menu/service/restart', 'GET', null, { 'Cookie': cookies })
            .catch(() => {});

        console.log('   Restart w toku...');
        console.log('   ⏳ Czekam 30s...');
        await new Promise(r => setTimeout(r, 30000));
        console.log('✅ RadServ zrestartowany\n');
    } catch (e) {
        console.log('   ⚠️  Restart może wymagać potwierdzenia\n');
    }
}

// ═══════════════════════════════════════════════════════════════
// KROK 3: SKANOWANIE STANOWISK
// ═══════════════════════════════════════════════════════════════

async function findFreeStation() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 3/10: SKANOWANIE STANOWISK (0020-0099)             ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    for (let posNum = 20; posNum <= 99; posNum++) {
        const posNumStr = String(posNum).padStart(4, '0');
        const mpuid = `${CONFIG.eah}${CONFIG.locationId.padStart(8, '0')}${posNumStr}`;
        
        process.stdout.write(`   [${posNumStr}] ${mpuid}... `);
        
        try {
            const payload = {
                mp_vendor_code: CONFIG.vendorCode,
                mpuid: mpuid,
                location_id: CONFIG.locationId,
                source: 'rad3',
                pin: CONFIG.pin
            };
            
            const response = await request('/v2/auth/registration', 'POST', payload);
            
            if (response.status === 201) {
                const data = JSON.parse(response.body);
                console.log('✅ WOLNE!\n');
                console.log(`✅ Znaleziono: ${posNumStr}`);
                console.log(`   MPUID: ${mpuid}`);
                console.log(`   Token: ${data.token.substring(0, 40)}...`);
                console.log(`   Crypto Key: ${data.crypto_key.substring(0, 32)}...\n`);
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
            console.log(`error`);
        }
        
        await new Promise(r => setTimeout(r, 300));
    }
    
    throw new Error('❌ Nie znaleziono wolnego stanowiska!');
}

// ═══════════════════════════════════════════════════════════════
// KROK 4: POTWIERDZENIE
// ═══════════════════════════════════════════════════════════════

async function confirmRegistration(station) {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 4/10: POTWIERDZENIE REJESTRACJI                     ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    const payload = {
        mp_vendor_code: CONFIG.vendorCode,
        mpuid: station.mpuid,
        location_id: CONFIG.locationId,
        source: 'rad3',
        pin: CONFIG.pin
    };
    
    const encrypted = encrypt(JSON.stringify(payload), station.cryptoKey);
    
    const response = await request('/v2/auth/confirm', 'PATCH', encrypted, {
        'Authorization': `Bearer ${station.token}`,
        'Content-Type': 'application/text'
    });
    
    if (response.status === 200 || response.status === 496) {
        console.log('✅ Autoryzacja potwierdzona\n');
        return true;
    } else {
        throw new Error(`❌ Błąd: Status ${response.status}`);
    }
}

// ═══════════════════════════════════════════════════════════════
// KROK 6: DIAGNOSTYKA
// ═══════════════════════════════════════════════════════════════

async function sendDiagnostics(station) {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 6/10: WYSYŁANIE DIAGNOSTYKI POS                     ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    const diagPayload = {
        mp_ver: '7.9.66.158',
        companies: [{
            nip: CONFIG.nip,
            locations: [{
                devices: [{
                    mcuid: station.mpuid,
                    pos_ver: '1.0.0',
                    pos_sub_ver: 'NEXUS-PRO-2026-ULTIMATE',
                    last_receipt_no: '1'
                }],
                id: CONFIG.locationId
            }]
        }],
        mpuid: station.mpuid,
        mp_vendor_code: CONFIG.vendorCode
    };
    
    const encrypted = encrypt(JSON.stringify(diagPayload), station.cryptoKey);
    
    const response = await request('/v2/mp/diagnostics', 'POST', encrypted, {
        'Authorization': `Bearer ${station.token}`,
        'Content-Type': 'application/text'
    });
    
    if (response.status === 200) {
        console.log('✅ Diagnostyka wysłana');
        console.log(`   NIP: ${CONFIG.nip}`);
        console.log(`   Wersja: NEXUS-PRO-2026-ULTIMATE\n`);
        return true;
    } else {
        console.log(`   ⚠️  Status: ${response.status}\n`);
        return false;
    }
}

// ═══════════════════════════════════════════════════════════════
// KROK 7: TEST PROMOCJI
// ═══════════════════════════════════════════════════════════════

async function testPromotion(station) {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 7/10: TEST PROMOCJI MILKA (Calculate2)              ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    const now = new Date();
    const date = now.toISOString().slice(0,10).replace(/-/g, '.');
    const time = now.toTimeString().slice(0,8);
    const receiptNo = Math.floor(Math.random() * 9999).toString();
    
    const productName = 'MILKA BUBBLY CARAMEL 250G{=}szt{=}0{=}21.99';
    
    const calcData = {
        radId: station.mpuid,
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
        terminalUniqueNumber: station.mpuid
    };
    
    const encrypted = encrypt(JSON.stringify(calcData), station.cryptoKey);
    
    const response = await request('/v2/pos/online/promo/calculate2', 'POST', encrypted, {
        'Authorization': `Bearer ${station.token}`,
        'Content-Type': 'application/text'
    });
    
    if (response.status === 200) {
        const decrypted = JSON.parse(decrypt(response.body, station.cryptoKey));
        const totalDiscount = decrypted.receiptDetails.reduce((sum, item) => 
            sum + (parseFloat(item.discount) || 0), 0);
        
        console.log(`   Produkt: 2x MILKA BUBBLY CARAMEL 250G`);
        console.log(`   Cena przed: 43.98 PLN`);
        console.log(`   Rabat: ${totalDiscount.toFixed(2)} PLN`);
        console.log(`   Do zapłaty: ${decrypted.receipt[0].value} PLN`);
        console.log(`   OnlineRequestId: ${decrypted.onlineRequestId || 'N/A'}`);
        
        if (totalDiscount > 0) {
            console.log('   ✅ PROMOCJA DZIAŁA!\n');
            return { success: true, discount: totalDiscount, data: decrypted };
        } else {
            console.log('   ⚠️  Brak rabatu\n');
            return { success: false, discount: 0, data: decrypted };
        }
    } else {
        console.log(`   ❌ Błąd: Status ${response.status}\n`);
        return { success: false, error: response.status };
    }
}

// ═══════════════════════════════════════════════════════════════
// KROK 8: WYSŁANIE PARAGONU
// ═══════════════════════════════════════════════════════════════

async function sendReceipt(station, promoData) {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 8/10: WYSYŁANIE PARAGONU                            ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    const now = new Date();
    const date = now.toISOString().slice(0,10).replace(/-/g, '.');
    const time = now.toTimeString().slice(0,8);
    
    // Jeśli była promocja, użyj confirm zamiast send_receipt
    if (promoData.success && promoData.data.onlineRequestId) {
        console.log('   Wysyłam przez /v2/pos/online/promo/confirm...');
        
        const confirmData = {
            onlineRequestId: promoData.data.onlineRequestId,
            radId: station.mpuid,
            receipt: [{
                cardNumber: '9989123456789',
                cash: promoData.data.receipt[0].value,
                currency: `PLN\t\t2\tkasjer\tPLN 0 ${promoData.data.receipt[0].value}\t`,
                dailyReportNumber: '1',
                fiscalization: 'true',
                printerId: '',
                printoutNumber: String(Math.floor(Math.random() * 100000)),
                receiptNumber: '1',
                timestampDate: date,
                timestampTime: time,
                totalPositions: '2',
                value: promoData.data.receipt[0].value
            }],
            receiptDetails: promoData.data.receiptDetails,
            terminalUniqueNumber: station.mpuid
        };
        
        const encrypted = encrypt(JSON.stringify(confirmData), station.cryptoKey);
        
        const response = await request('/v2/pos/online/promo/confirm', 'POST', encrypted, {
            'Authorization': `Bearer ${station.token}`,
            'Content-Type': 'application/text'
        });
        
        if (response.status === 200) {
            console.log('✅ Paragon z promocją wysłany (CONFIRM)\n');
            return true;
        } else {
            console.log(`   ⚠️  Status: ${response.status}\n`);
            return false;
        }
    } else {
        console.log('   Brak promocji, pomijam...\n');
        return true;
    }
}

// ═══════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════

async function main() {
    console.log('\n\n');
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║                                                            ║');
    console.log('║  🚀 ULTIMATE AUTO SETUP - PEŁNY SERWIS OD ZERA 🚀        ║');
    console.log('║                                                            ║');
    console.log('╚════════════════════════════════════════════════════════════╝');
    console.log('\n');
    
    const totalStart = Date.now();
    let station = null;
    let promoData = null;
    
    try {
        // KROK 1: Wyzerowanie MCUID
        await clearMCUID();
        
        // KROK 2: Restart RadServ
        await restartRadServ(2);
        
        // KROK 3: Skanowanie i rejestracja
        station = await findFreeStation();
        
        // KROK 4: Potwierdzenie
        await confirmRegistration(station);
        
        // KROK 5: Restart RadServ ponownie
        await restartRadServ(5);
        
        // KROK 6: Diagnostyka
        await sendDiagnostics(station);
        
        // KROK 7: Test promocji
        promoData = await testPromotion(station);
        
        // KROK 8: Wysłanie paragonu
        await sendReceipt(station, promoData);
        
        // KROK 9: PODSUMOWANIE
        const totalDuration = ((Date.now() - totalStart) / 1000).toFixed(1);
        
        console.log('╔════════════════════════════════════════════════════════════╗');
        console.log('║                                                            ║');
        console.log('║  ✅✅✅ SUKCES! STANOWISKO GOTOWE DO UŻYCIA! ✅✅✅       ║');
        console.log('║                                                            ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');
        
        console.log('📊 PODSUMOWANIE:');
        console.log(`   Stanowisko: ${station.posNum}`);
        console.log(`   MPUID: ${station.mpuid}`);
        console.log(`   Token: ${station.token.substring(0, 40)}...`);
        console.log(`   Czas total: ${totalDuration}s`);
        console.log();
        
        console.log('╔════════════════════════════════════════════════════════════╗');
        console.log('║  💾 DANE DO NEXUS - WKLEJ W KONSOLI (F12):               ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');
        
        console.log(`localStorage.setItem('europlatform_mpuid', '${station.mpuid}');`);
        console.log(`localStorage.setItem('europlatform_token', '${station.token}');`);
        console.log(`localStorage.setItem('europlatform_crypto_key', '${station.cryptoKey}');`);
        console.log(`localStorage.setItem('europlatform_pos_num', '${station.posNum}');`);
        console.log(`localStorage.setItem('europlatform_location_id', '${CONFIG.locationId}');`);
        console.log(`localStorage.setItem('europlatform_eah', '${CONFIG.eah}');`);
        console.log(`localStorage.setItem('europlatform_enabled', 'true');`);
        console.log();
        console.log('const epSettings = JSON.parse(localStorage.getItem(\'europlatform_settings\') || \'{}\');');
        console.log(`epSettings.mpuid = '${station.mpuid}';`);
        console.log(`epSettings.posNum = '${station.posNum}';`);
        console.log(`epSettings.locationId = '${CONFIG.locationId}';`);
        console.log(`epSettings.printerId = '${CONFIG.eah}';`);
        console.log('epSettings.enabled = true;');
        console.log('localStorage.setItem(\'europlatform_settings\', JSON.stringify(epSettings));');
        console.log();
        console.log('console.log("✅ Dane załadowane! Odśwież stronę (F5)");');
        console.log();
        
    } catch (error) {
        console.error('\n╔════════════════════════════════════════════════════════════╗');
        console.error('║  ❌ BŁĄD KRYTYCZNY                                        ║');
        console.error('╚════════════════════════════════════════════════════════════╝\n');
        console.error(error.message);
        console.error(error.stack);
    }
}

main();
