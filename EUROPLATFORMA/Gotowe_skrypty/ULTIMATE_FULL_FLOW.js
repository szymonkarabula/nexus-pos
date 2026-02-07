const https = require('https');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

/**
 * ╔════════════════════════════════════════════════════════════╗
 * ║  ULTIMATE EUROPLATFORM FLOW                                ║
 * ║  Od MCUID 0000000000000000 do Pełnej Transakcji z Rabatem ║
 * ╚════════════════════════════════════════════════════════════╝
 * 
 * Ten skrypt automatycznie:
 * 1. Wyczyści MCUID (ustawi na 0000000000000000)
 * 2. Znajdzie wolne stanowisko w zakresie 0001-0099
 * 3. Zarejestruje stanowisko przez RadServ
 * 4. Potwierdzi autoryzację (encrypted)
 * 5. Zrestartuje RadServ
 * 6. Wyśle diagnostykę POS
 * 7. Przetestuje promocję Milka (calculate2)
 * 8. Wyśle paragon z rabatem (confirm)
 */

// === POBIERZ LOCATION_ID, PIN i NIP Z ARGUMENTÓW LUB ZMIENNYCH ŚRODOWISKOWYCH ===
// Użycie: node ULTIMATE_FULL_FLOW.js <locationId> <pin> <nip>
// Lub: EUROPLATFORM_LOCATION_ID=36499 EUROPLATFORM_PIN=399975 EUROPLATFORM_NIP=1234567890 node ULTIMATE_FULL_FLOW.js
const args = process.argv.slice(2);
const argLocationId = args[0] || process.env.EUROPLATFORM_LOCATION_ID || '';
const argPin = args[1] || process.env.EUROPLATFORM_PIN || '';
const argNip = args[2] || process.env.EUROPLATFORM_NIP || '';

// Fallback do domyślnych wartości tylko jeśli brak argumentów
const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    locationId: argLocationId || '36499',
    pin: argPin || '399975',
    vendor: 'INSFT',
    servicePassword: '202020',
    baseMpuid: '737883797084000364990000', // Base MPUID (last 4 digits will be replaced)
    tokenDir: path.join(__dirname, 'tokens'),
    nip: argNip || '9451570046',
    // Zakres stanowisk do wyszukiwania (zmieniono z 20-99 na 1-99)
    posRangeStart: 1,
    posRangeEnd: 99
};

// Log konfiguracji
console.log('═══════════════════════════════════════════════════════════');
console.log('📋 KONFIGURACJA:');
console.log(`   Location ID: ${CONFIG.locationId}${argLocationId ? ' (z argumentów)' : ' (domyślne)'}`);
console.log(`   PIN: ${CONFIG.pin}${argPin ? ' (z argumentów)' : ' (domyślne)'}`);
console.log(`   NIP: ${CONFIG.nip}${argNip ? ' (z argumentów)' : ' (domyślne)'}`);
console.log(`   Zakres stanowisk: ${CONFIG.posRangeStart}-${CONFIG.posRangeEnd}`);
console.log('═══════════════════════════════════════════════════════════');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// ═════════════════════════════════════════════════════════════
// ENCRYPTION FUNCTIONS
// ═════════════════════════════════════════════════════════════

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

// ═════════════════════════════════════════════════════════════
// HTTP REQUEST HELPERS
// ═════════════════════════════════════════════════════════════

async function rawRequest(endpoint, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: endpoint,
            method: method,
            headers: {
                'User-Agent': 'PcmPlatform',
                'Content-Length': Buffer.byteLength(body),
                ...headers
            }
        };

        const req = https.request(options, (res) => {
            let responseBody = '';
            res.on('data', chunk => responseBody += chunk);
            res.on('end', () => resolve({ 
                status: res.statusCode, 
                body: responseBody,
                headers: res.headers
            }));
        });

        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

async function encryptedRequest(endpoint, data, token, cryptoKey, method = 'POST') {
    const encrypted = encrypt(JSON.stringify(data), cryptoKey);
    return rawRequest(endpoint, method, encrypted, {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    });
}

// ═════════════════════════════════════════════════════════════
// STEP 0: CLEAR MCUID (Set to 0000000000000000)
// ═════════════════════════════════════════════════════════════

async function clearMcuid() {
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 0: Czyszczenie MCUID                                 ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    try {
        // Get session cookie
        const loginRes = await rawRequest('/menu/login', 'GET', '', {});
        const cookies = loginRes.headers['set-cookie'] || [];
        
        // Login to service menu
        const serviceLoginRes = await rawRequest(
            '/menu/service/login',
            'POST',
            `password=${CONFIG.servicePassword}`,
            {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Cookie': cookies.map(c => c.split(';')[0]).join('; ')
            }
        );
        
        const sessionCookies = serviceLoginRes.headers['set-cookie'] || cookies;
        const cookieHeader = sessionCookies.map(c => c.split(';')[0]).join('; ');
        
        // Clear MCUID
        const clearRes = await rawRequest(
            '/menu/service/clear_mcuid',
            'GET',
            '',
            { 'Cookie': cookieHeader }
        );
        
        if (clearRes.status === 200) {
            console.log('✅ MCUID wyczyszczony (ustawiony na 0000000000000000)');
            console.log('⏳ Czekam 5s na zastosowanie zmian...\n');
            await new Promise(r => setTimeout(r, 5000));
            return true;
        } else {
            console.error(`❌ Błąd czyszczenia MCUID: Status ${clearRes.status}`);
            return false;
        }
    } catch (e) {
        console.error(`❌ Błąd w clearMcuid: ${e.message}`);
        return false;
    }
}

// ═════════════════════════════════════════════════════════════
// STEP 1: FIND FREE STATION AND REGISTER
// ═════════════════════════════════════════════════════════════

async function findFreeStationAndRegister() {
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 1: Wyszukiwanie Wolnego Stanowiska                  ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    console.log(`   📋 Szukam w zakresie stanowisk: ${CONFIG.posRangeStart}-${CONFIG.posRangeEnd}`);
    
    const baseMpuid = CONFIG.baseMpuid.slice(0, -4);
    
    for (let i = CONFIG.posRangeStart; i <= CONFIG.posRangeEnd; i++) {
        const posNum = String(i).padStart(4, '0');
        const testMpuid = `${baseMpuid}${posNum}`;
        
        console.log(`   🔍 Testuję stanowisko: ${testMpuid}...`);
        
        try {
            const payload = {
                "mp_vendor_code": CONFIG.vendor,
                "mpuid": testMpuid,
                "location_id": CONFIG.locationId,
                "source": "rad3",
                "pin": CONFIG.pin
            };
            
            const res = await rawRequest(
                '/v2/auth/registration',
                'POST',
                JSON.stringify(payload),
                { 'Content-Type': 'application/json' }
            );
            
            if (res.status === 201) {
                console.log(`   ✅ Znaleziono wolne stanowisko: ${testMpuid}\n`);
                const tokenData = JSON.parse(res.body);
                tokenData.mpuid = testMpuid;
                
                // ═══════════════════════════════════════════════════════════
                // KLUCZOWE: Zapisz token w TRZECH miejscach
                // ═══════════════════════════════════════════════════════════
                
                // 1. Backup do katalogu projektu (tokens/) - może być read-only w wersji produkcyjnej
                let tokenPath = null;
                try {
                    if (!fs.existsSync(CONFIG.tokenDir)) {
                        fs.mkdirSync(CONFIG.tokenDir, { recursive: true });
                    }
                    tokenPath = path.join(CONFIG.tokenDir, `station_${testMpuid}.json`);
                    fs.writeFileSync(tokenPath, JSON.stringify(tokenData, null, 2));
                    console.log(`   💾 Token zapisany (backup): ${tokenPath}`);
                } catch (backupErr) {
                    console.log(`   ⚠️  Nie można zapisać backup (read-only): ${backupErr.message}`);
                    tokenPath = path.join(appDataStationFolder, `station_${testMpuid}.json`);
                }
                
                // 2. AppData - dla generatora konfiguracji
                const appDataPath = process.env.APPDATA 
                    ? path.join(process.env.APPDATA, 'nexus-pos', 'RAD3')
                    : path.join(require('os').homedir(), '.nexus-pos', 'RAD3');
                
                const posNumStr = testMpuid.slice(-4); // Ostatnie 4 cyfry = numer stanowiska
                const appDataStationFolder = path.join(appDataPath, `stanowisko_${posNumStr}`);
                
                if (!fs.existsSync(appDataStationFolder)) {
                    fs.mkdirSync(appDataStationFolder, { recursive: true });
                    console.log(`   📁 Utworzono folder: ${appDataStationFolder}`);
                }
                
                // Zapisz token JWT (plain text)
                const appDataTokenPath = path.join(appDataStationFolder, 'rad3_token.dat');
                fs.writeFileSync(appDataTokenPath, tokenData.token, 'utf8');
                console.log(`   ✅ Token zapisany (AppData): ${appDataTokenPath}`);
                
                // Zapisz cryptoKey (hex)
                const appDataCryptoPath = path.join(appDataStationFolder, 'rad3_cryptokey.dat');
                fs.writeFileSync(appDataCryptoPath, tokenData.crypto_key, 'utf8');
                console.log(`   ✅ CryptoKey zapisany (AppData): ${appDataCryptoPath}`);
                
                // Zapisz info o stanowisku
                const stationInfo = {
                    mpuid: testMpuid,
                    stationNumber: posNumStr,
                    locationId: CONFIG.locationId,
                    lastUpdate: new Date().toISOString(),
                    retailerName: tokenData.location_data?.fullName || 'N/A'
                };
                const infoPath = path.join(appDataStationFolder, 'station_info.json');
                fs.writeFileSync(infoPath, JSON.stringify(stationInfo, null, 2), 'utf8');
                console.log(`   📋 Info zapisane: ${infoPath}`);
                
                // 3. Katalog projektu rad3/XX/ - dla bezpośredniego użycia przez Nexus
                // W wersji dev: nexus_pos/rad3/XX/
                // W wersji prod: %APPDATA%/nexus-pos/rad3/XX/ (bo resources jest read-only)
                
                // Wykrycie wersji produkcyjnej - skrypt w extraResources ma ścieżkę z 'resources'
                // LUB folder nazywa się 'europlatform' (nie 'EUROPLATFORMA')
                const isProduction = __dirname.includes('resources') && 
                                    (__dirname.includes('europlatform') || !__dirname.includes('EUROPLATFORMA'));
                
                let projectRoot = (__dirname.includes('EUROPLATFORMA') || __dirname.includes('europlatform'))
                    ? path.join(__dirname, '..', '..')
                    : __dirname;
                
                // W wersji produkcyjnej użyj AppData dla rad3/ (bo resources jest read-only)
                if (isProduction || projectRoot.includes('app.asar') || projectRoot.includes('resources')) {
                    projectRoot = appDataPath.replace(path.sep + 'RAD3', '');
                    console.log(`   📦 Wykryto wersję produkcyjną, używam AppData: ${projectRoot}`);
                }
                
                const rad3ProjectFolder = path.join(projectRoot, 'rad3', posNumStr);
                
                if (!fs.existsSync(rad3ProjectFolder)) {
                    fs.mkdirSync(rad3ProjectFolder, { recursive: true });
                    console.log(`   📁 Utworzono folder: ${rad3ProjectFolder}`);
                }
                
                // Zapisz token i cryptoKey
                fs.writeFileSync(path.join(rad3ProjectFolder, 'rad3_token.dat'), tokenData.token, 'utf8');
                fs.writeFileSync(path.join(rad3ProjectFolder, 'rad3_cryptokey.dat'), tokenData.crypto_key, 'utf8');
                console.log(`   ✅ Token zapisany (rad3): ${rad3ProjectFolder}`);
                
                console.log('');
                console.log('   🎯 Token zapisany w 3 lokalizacjach:');
                console.log('      1. Backup projektu (tokens/)');
                console.log('      2. AppData (RAD3/stanowisko_XX/)');
                console.log('      3. Projekt (rad3/XX/)');
                console.log('');
                
                return { mpuid: testMpuid, tokenData, tokenPath, posNum: posNumStr };
            } else if (res.status === 494) {
                console.log(`   ⚠️  Stanowisko ${testMpuid} już zajęte (Status 494)`);
            } else {
                console.log(`   ❌ Status ${res.status}`);
            }
        } catch (e) {
            console.error(`   ❌ Błąd: ${e.message}`);
        }
        
        await new Promise(r => setTimeout(r, 500)); // Small delay between attempts
    }
    
    console.error(`❌ Nie znaleziono wolnego stanowiska w zakresie ${String(CONFIG.posRangeStart).padStart(4, '0')}-${String(CONFIG.posRangeEnd).padStart(4, '0')}`);
    return null;
}

// ═════════════════════════════════════════════════════════════
// STEP 2: CONFIRM AUTHORIZATION
// ═════════════════════════════════════════════════════════════

async function confirmAuthorization(stationData) {
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 2: Potwierdzanie Autoryzacji                        ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    const { mpuid, tokenData } = stationData;
    
    const payload = {
        "mp_vendor_code": CONFIG.vendor,
        "mpuid": mpuid,
        "location_id": CONFIG.locationId,
        "source": "rad3",
        "pin": CONFIG.pin
    };
    
    const res = await encryptedRequest(
        '/v2/auth/confirm',
        payload,
        tokenData.token,
        tokenData.crypto_key,
        'PATCH' // ✅ Confirm wymaga PATCH, nie POST
    );
    
    if (res.status === 200 || res.status === 496) {
        console.log('✅ Autoryzacja potwierdzona!\n');
        return true;
    } else {
        console.error(`❌ Błąd potwierdzenia: Status ${res.status}\n`);
        return false;
    }
}

// ═════════════════════════════════════════════════════════════
// STEP 3: RESTART RADSERV
// ═════════════════════════════════════════════════════════════

async function restartRadServ() {
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 3: Restartowanie RadServ                            ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    try {
        const loginRes = await rawRequest('/menu/login', 'GET', '', {});
        const cookies = loginRes.headers['set-cookie'] || [];
        
        const serviceLoginRes = await rawRequest(
            '/menu/service/login',
            'POST',
            `password=${CONFIG.servicePassword}`,
            {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Cookie': cookies.map(c => c.split(';')[0]).join('; ')
            }
        );
        
        const sessionCookies = serviceLoginRes.headers['set-cookie'] || cookies;
        const cookieHeader = sessionCookies.map(c => c.split(';')[0]).join('; ');
        
        // Trigger restart (connection will be reset, that's OK)
        await rawRequest('/menu/service/restart', 'GET', '', { 'Cookie': cookieHeader })
            .catch((err) => {
                // ECONNRESET is expected when RadServ restarts
                console.log('   ℹ️  RadServ przerwał połączenie (normalne przy restarcie)');
            });
        
        console.log('   ⏳ Czekam 25s na pełny restart RadServ...\n');
        await new Promise(r => setTimeout(r, 25000));
        
        console.log('✅ RadServ zrestartowany!\n');
        return true;
    } catch (e) {
        // ECONNRESET is expected, treat as success
        if (e.message.includes('ECONNRESET')) {
            console.log('   ℹ️  RadServ przerwał połączenie (normalne przy restarcie)');
            console.log('   ⏳ Czekam 25s na pełny restart RadServ...\n');
            await new Promise(r => setTimeout(r, 25000));
            console.log('✅ RadServ zrestartowany!\n');
            return true;
        }
        console.error(`❌ Błąd restartu: ${e.message}\n`);
        return false;
    }
}

// ═════════════════════════════════════════════════════════════
// STEP 4: SEND DIAGNOSTICS
// ═════════════════════════════════════════════════════════════

async function sendDiagnostics(stationData) {
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 4: Wysyłanie Diagnostyki POS                        ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    const { mpuid, tokenData } = stationData;
    
    const diagData = {
        "mp_ver": "7.9.66.158",
        "companies": [{
            "nip": CONFIG.nip,
            "locations": [{
                "devices": [{
                    "mcuid": mpuid,
                    "pos_ver": "1.0.0",
                    "pos_sub_ver": "NEXUS-PRO-2026",
                    "last_receipt_no": "1"
                }],
                "id": CONFIG.locationId
            }]
        }],
        "mpuid": mpuid,
        "mp_vendor_code": CONFIG.vendor
    };
    
    const res = await encryptedRequest(
        '/v2/mp/diagnostics',
        diagData,
        tokenData.token,
        tokenData.crypto_key
    );
    
    if (res.status === 200) {
        console.log('✅ Diagnostyka wysłana pomyślnie!');
        console.log(`   NIP: ${CONFIG.nip}`);
        console.log(`   Wersja POS: 1.0.0`);
        console.log(`   Podwersja: NEXUS-PRO-2026\n`);
        return true;
    } else {
        console.error(`❌ Błąd diagnostyki: Status ${res.status}\n`);
        return false;
    }
}

// ═════════════════════════════════════════════════════════════
// STEP 5: TEST PROMOTION (Calculate2)
// ═════════════════════════════════════════════════════════════

async function testPromotion(stationData) {
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 5: Test Promocji Milka (Calculate2)                 ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    const { mpuid, tokenData } = stationData;
    const now = new Date();
    const date = now.toISOString().slice(0,10).replace(/-/g, '.');
    const time = now.toTimeString().slice(0,8);
    const receiptNo = Math.floor(Math.random() * 9999).toString();
    
    // ✅ KLUCZOWE: Format z {=}szt{=}0{=}21.99
    const productName = "MILKA BUBBLY CARAMEL 250G{=}szt{=}0{=}21.99";
    
    const calcData = {
        "radId": mpuid,
        "receipt": [{
            "cardNumber": "9989123456789",
            "clientCode": "123456789",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "0",
            "printerId": "",
            "printoutNumber": "0",
            "receiptNumber": receiptNo,
            "timestampDate": date,
            "timestampTime": time,
            "totalPositions": "2",
            "value": "43.98" // ✅ REGULARNA CENA: 21.99 * 2
        }],
        "receiptDetails": [
            {
                "currency": "PLN",
                "discount": "0.00",
                "group": "1",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "21.99", // ✅ REGULARNA CENA!
                "prodBarcode": "7622210217196",
                "prodCode": "7622210217196",
                "prodName": productName,
                "quantity": "1.000",
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": "2",
                "value": "21.99", // ✅ REGULARNA WARTOŚĆ!
                "vat": "A"
            },
            {
                "currency": "PLN",
                "discount": "0.00",
                "group": "1",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "2",
                "price": "21.99",
                "prodBarcode": "7622210217196",
                "prodCode": "7622210217196",
                "prodName": productName,
                "quantity": "1.000",
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": "2",
                "value": "21.99",
                "vat": "A"
            }
        ],
        "terminalUniqueNumber": mpuid
    };
    
    console.log('📦 Produkt: MILKA BUBBLY CARAMEL 250G');
    console.log('💳 Karta: 9989123456789');
    console.log('💰 Cena: 21.99 PLN × 2 = 43.98 PLN');
    console.log('📤 Wysyłam Calculate2...\n');
    
    const res = await encryptedRequest(
        '/v2/pos/online/promo/calculate2',
        calcData,
        tokenData.token,
        tokenData.crypto_key
    );
    
    if (res.status !== 200) {
        console.error(`❌ Błąd Calculate2: Status ${res.status}\n`);
        return null;
    }
    
    const decrypted = JSON.parse(decrypt(res.body, tokenData.crypto_key));
    
    // Analyze discounts
    let totalDiscount = 0;
    decrypted.receiptDetails.forEach((item, i) => {
        const disc = parseFloat(item.discount) || 0;
        totalDiscount += disc;
        
        if (disc > 0) {
            console.log(`   💰 Produkt ${i+1}: RABAT ${disc.toFixed(2)} PLN`);
            console.log(`      Tekst: "${item.discountText}"`);
        }
    });
    
    console.log(`\n📊 SUMA RABATÓW: ${totalDiscount.toFixed(2)} PLN`);
    console.log(`💵 DO ZAPŁATY: ${decrypted.receipt[0].value} PLN`);
    console.log(`🔑 Online Request ID: ${decrypted.onlineRequestId}\n`);
    
    if (totalDiscount > 0) {
        console.log('✅ PROMOCJA DZIAŁA! Przechodzimy do finalizacji...\n');
        return { calcResponse: decrypted, totalDiscount, receiptNo, date, time };
    } else {
        console.error('❌ Brak rabatu. Sprawdź kartę lojalnościową.\n');
        return null;
    }
}

// ═════════════════════════════════════════════════════════════
// STEP 6: SEND RECEIPT (Confirm with Promotion)
// ═════════════════════════════════════════════════════════════

async function sendReceipt(stationData, promoData) {
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║  KROK 6: Wysyłanie Paragonu (Confirm z Rabatem)           ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

    const { mpuid, tokenData } = stationData;
    const { calcResponse, date, time } = promoData;
    
    const finalValue = calcResponse.receipt[0].value;
    const printoutNumber = String(Math.floor(Math.random() * 100000));
    
    const confirmData = {
        "onlineRequestId": calcResponse.onlineRequestId,
        "radId": mpuid,
        "receipt": [{
            "cardNumber": "9989123456789",
            "cash": finalValue,
            "currency": `PLN\t\t2\tkasjer\tPLN 0 ${finalValue}\t`,
            "dailyReportNumber": "552",
            "fiscalization": "true",
            "printerId": "EBT2101695501",
            "printoutNumber": printoutNumber,
            "receiptNumber": "1050",
            "timestampDate": date,
            "timestampTime": time,
            "totalPositions": "2",
            "value": finalValue
        }],
        "receiptDetails": calcResponse.receiptDetails,
        "terminalUniqueNumber": mpuid
    };
    
    console.log(`🧾 Numer wydruku: ${printoutNumber}`);
    console.log(`💵 Wartość: ${finalValue} PLN`);
    console.log(`🔑 Online Request ID: ${calcResponse.onlineRequestId}`);
    console.log('📤 Wysyłam Confirm...\n');
    
    const res = await encryptedRequest(
        '/v2/pos/online/promo/confirm',
        confirmData,
        tokenData.token,
        tokenData.crypto_key
    );
    
    if (res.status === 200) {
        const decrypted = JSON.parse(decrypt(res.body, tokenData.crypto_key));
        
        if (decrypted.isAccepted) {
            console.log('✅✅✅ PARAGON WYSŁANY I ZAAKCEPTOWANY! ✅✅✅');
            console.log(`💰 Zaoszczędzono: ${promoData.totalDiscount.toFixed(2)} PLN\n`);
            return true;
        } else {
            console.error('❌ Paragon odrzucony przez chmurę.\n');
            return false;
        }
    } else {
        console.error(`❌ Błąd Confirm: Status ${res.status}\n`);
        return false;
    }
}

// ═════════════════════════════════════════════════════════════
// MAIN FLOW
// ═════════════════════════════════════════════════════════════

async function runUltimateFlow() {
    console.log('\n');
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║                                                            ║');
    console.log('║       🚀 ULTIMATE EUROPLATFORM AUTOMATION 🚀              ║');
    console.log('║                                                            ║');
    console.log('║   Od Pustego MCUID do Pełnej Transakcji z Promocją        ║');
    console.log('║                                                            ║');
    console.log('╚════════════════════════════════════════════════════════════╝');

    const startTime = Date.now();

    // STEP 0: Clear MCUID (POMINIETE - RadServ automatycznie obsługuje nowe stanowiska)
    console.log('\nℹ️  MCUID będzie automatycznie ustawiony przez RadServ podczas rejestracji\n');

    // STEP 1: Find free station and register
    const stationData = await findFreeStationAndRegister();
    if (!stationData) {
        console.error('\n❌ FLOW PRZERWANY: Nie znaleziono wolnego stanowiska');
        return;
    }

    // STEP 2: Confirm authorization
    if (!await confirmAuthorization(stationData)) {
        console.error('\n❌ FLOW PRZERWANY: Błąd potwierdzenia autoryzacji');
        return;
    }

    // STEP 3: Restart RadServ
    if (!await restartRadServ()) {
        console.error('\n❌ FLOW PRZERWANY: Błąd restartu RadServ');
        return;
    }

    // STEP 4: Send diagnostics
    if (!await sendDiagnostics(stationData)) {
        console.error('\n❌ FLOW PRZERWANY: Błąd wysyłania diagnostyki');
        return;
    }

    // STEP 5: Test promotion
    const promoData = await testPromotion(stationData);
    if (!promoData) {
        console.error('\n❌ FLOW PRZERWANY: Błąd testu promocji');
        return;
    }

    // STEP 6: Send receipt
    if (!await sendReceipt(stationData, promoData)) {
        console.error('\n❌ FLOW PRZERWANY: Błąd wysyłania paragonu');
        return;
    }

    // SUCCESS!
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║                                                            ║');
    console.log('║        🎉🎉🎉 SUKCES TOTALNY! 🎉🎉🎉                      ║');
    console.log('║                                                            ║');
    console.log('║   Pełny flow wykonany pomyślnie!                          ║');
    console.log('║                                                            ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    console.log('📊 PODSUMOWANIE:');
    console.log(`   ✅ MPUID: ${stationData.mpuid}`);
    console.log(`   ✅ Numer stanowiska: ${stationData.posNum}`);
    console.log(`   ✅ Autoryzacja: Potwierdzona`);
    console.log(`   ✅ Diagnostyka: Wysłana`);
    console.log(`   ✅ Promocja: ${promoData.totalDiscount.toFixed(2)} PLN rabatu`);
    console.log(`   ✅ Paragon: Zaakceptowany przez chmurę`);
    console.log(`   ⏱️  Czas: ${duration}s\n`);
    
    console.log('💾 TOKENY ZAPISANE AUTOMATYCZNIE:');
    console.log(`   1️⃣  Backup: ${stationData.tokenPath}`);
    console.log(`   2️⃣  AppData: %APPDATA%\\nexus-pos\\RAD3\\stanowisko_${stationData.posNum}`);
    console.log(`   3️⃣  Projekt: rad3\\${stationData.posNum}\\`);
    console.log('');
    console.log('🔄 NEXUS AUTOMATYCZNIE ZAŁADUJE NOWĄ KONFIGURACJĘ PO RESTARCIE!');
    console.log(`   Token: ${stationData.tokenData.token.substring(0, 40)}...`);
    console.log(`   CryptoKey: ${stationData.tokenData.crypto_key.substring(0, 40)}...\n`);
}

// ═════════════════════════════════════════════════════════════
// EXECUTE
// ═════════════════════════════════════════════════════════════

if (require.main === module) {
    runUltimateFlow().catch(err => {
        console.error('\n💥 BŁĄD KRYTYCZNY:', err.message);
        console.error(err.stack);
        process.exit(1);
    });
}

module.exports = { runUltimateFlow };
