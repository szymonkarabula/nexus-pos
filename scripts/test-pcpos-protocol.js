/**
 * Test protokołu PC POS z prawdziwymi credentials
 * Uruchom: node scripts/test-pcpos-protocol.js
 */

const https = require('https');
const crypto = require('crypto');

// =====================================================
// CREDENTIALS Z PC POS (z dokumentacji)
// =====================================================

const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';

const CRYPTO_KEY_RAW = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062';

const MPUID = '737883797084000364990001';

// =====================================================
// FUNKCJE SZYFROWANIA
// =====================================================

function parseKey3Digit(rawKey) {
    const result = [];
    for (let i = 0; i < rawKey.length && result.length < 32; i += 3) {
        const chunk = rawKey.substring(i, i + 3);
        if (chunk.length === 3) {
            result.push(parseInt(chunk, 10) % 256);
        }
    }
    return Buffer.from(result);
}

function encrypt(plaintext, key) {
    const iv = Buffer.alloc(16, 0); // 16 bajtów zer
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function decrypt(ciphertext, key) {
    const iv = Buffer.alloc(16, 0);
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

// =====================================================
// WYSYŁANIE ŻĄDAŃ
// =====================================================

function sendRequest(endpoint, body, isEncrypted = true) {
    return new Promise((resolve, reject) => {
        const key = parseKey3Digit(CRYPTO_KEY_RAW);
        
        let requestBody = body;
        if (isEncrypted && typeof body === 'object') {
            requestBody = encrypt(JSON.stringify(body), key);
        } else if (typeof body === 'object') {
            requestBody = JSON.stringify(body);
        }
        
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: endpoint,
            method: 'POST',
            headers: {
                'Content-Type': isEncrypted ? 'application/text' : 'application/json',
                'Authorization': `Bearer ${TOKEN}`,
                'Cache-Control': 'no-cache',
                'User-Agent': 'NexusPOS-Test'
            },
            rejectUnauthorized: false
        };
        
        console.log(`\n📤 POST ${endpoint}`);
        console.log(`   Content-Type: ${options.headers['Content-Type']}`);
        if (isEncrypted) {
            console.log(`   Plaintext: ${JSON.stringify(body).substring(0, 100)}...`);
            console.log(`   Encrypted: ${requestBody.substring(0, 50)}...`);
        }
        
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                console.log(`📥 Response: ${res.statusCode}`);
                
                let responseData = data;
                
                // Spróbuj odszyfrować jeśli to nie JSON
                if (isEncrypted && data && !data.startsWith('{')) {
                    try {
                        responseData = decrypt(data, key);
                        console.log(`   Decrypted: ${responseData.substring(0, 200)}...`);
                    } catch (e) {
                        console.log(`   Raw: ${data.substring(0, 200)}`);
                    }
                } else {
                    console.log(`   Response: ${data.substring(0, 200)}`);
                }
                
                try {
                    resolve({ status: res.statusCode, data: JSON.parse(responseData) });
                } catch {
                    resolve({ status: res.statusCode, data: responseData });
                }
            });
        });
        
        req.on('error', reject);
        req.write(requestBody);
        req.end();
    });
}

// =====================================================
// TESTY
// =====================================================

async function testEncryption() {
    console.log('\n' + '='.repeat(60));
    console.log('🔐 TEST SZYFROWANIA');
    console.log('='.repeat(60));
    
    const key = parseKey3Digit(CRYPTO_KEY_RAW);
    console.log('Klucz (hex):', key.toString('hex'));
    console.log('Klucz (długość):', key.length, 'bajtów');
    
    const testData = '{"radId": "737883797084000364990001"}';
    console.log('\nPlaintext:', testData);
    
    const encrypted = encrypt(testData, key);
    console.log('Encrypted:', encrypted);
    
    // Porównaj z oczekiwanym (z dokumentacji)
    const expected = 'j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj';
    console.log('Expected:', expected);
    console.log('Match:', encrypted === expected ? '✅ TAK!' : '❌ NIE');
    
    const decrypted = decrypt(encrypted, key);
    console.log('Decrypted:', decrypted);
    console.log('Roundtrip:', testData === decrypted ? '✅ OK' : '❌ FAIL');
}

async function testGetEvents() {
    console.log('\n' + '='.repeat(60));
    console.log('📡 TEST get_events (zaszyfrowany)');
    console.log('='.repeat(60));
    
    const result = await sendRequest('/v2/devices/get_events', {
        radId: MPUID
    }, true);
    
    console.log('Status:', result.status === 200 ? '✅ OK' : '❌ FAIL');
    console.log('Data:', JSON.stringify(result.data, null, 2));
}

async function testStatus() {
    console.log('\n' + '='.repeat(60));
    console.log('📊 TEST status (niezaszyfrowany)');
    console.log('='.repeat(60));
    
    const result = await sendRequest('/v2/mp/status', {}, false);
    
    console.log('Status:', result.status === 200 ? '✅ OK' : '❌ FAIL');
    console.log('Version:', result.data?.version);
    console.log('Uptime:', result.data?.uptime);
}

async function testCalculate2() {
    console.log('\n' + '='.repeat(60));
    console.log('🧮 TEST calculate2 (przed fiskalizacją)');
    console.log('='.repeat(60));
    
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth()+1).padStart(2,'0')}.${String(now.getDate()).padStart(2,'0')}`;
    const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
    
    const data = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        receiptDetails: [{
            isReturn: false,
            totalPositions: "1",
            isCancelled: false,
            quantity: "1.000",
            timestampDate: dateStr,
            vat: "A",
            timestampTime: timeStr,
            discount: "0.00",
            isPackage: false,
            prodCode: "TEST001",
            prodBarcode: "TEST001",
            price: "9.99",
            prodName: "PRODUKT TESTOWY NEXUS{=}szt{=}0{=}23.00",
            currency: "PLN",
            position: "1",
            value: "9.99",
            receiptNumber: "99999",
            group: "1"
        }],
        receipt: [{
            totalPositions: "1",
            dailyReportNumber: "0",
            timestampDate: dateStr,
            timestampTime: timeStr,
            printerId: "",
            printoutNumber: "0",
            currency: "PLN\\t\\t2\\tnexus\\t\\t",
            value: "9.99",
            cash: "0.00",
            receiptNumber: "99999",
            cardNumber: ""
        }]
    };
    
    const result = await sendRequest('/v2/pos/online/promo/calculate2', data, true);
    
    console.log('Status:', result.status === 200 ? '✅ OK' : '❌ FAIL');
    console.log('onlineRequestId:', result.data?.onlineRequestId);
}

async function testSendReceipt() {
    console.log('\n' + '='.repeat(60));
    console.log('🧾 TEST send_receipt (po fiskalizacji - SYMULACJA)');
    console.log('='.repeat(60));
    
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth()+1).padStart(2,'0')}.${String(now.getDate()).padStart(2,'0')}`;
    const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
    
    const data = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        receiptDetails: [{
            isReturn: false,
            totalPositions: "1",
            isCancelled: false,
            quantity: "1.0000",
            timestampDate: dateStr,
            vat: "A",
            timestampTime: timeStr,
            discount: "0.00",
            isPackage: false,
            prodCode: "TEST001",
            prodBarcode: "TEST001",
            price: "9.99",
            prodName: "PRODUKT TESTOWY NEXUS{=}szt{=}0{=}23.00",
            currency: "PLN",
            position: "1",
            value: "9.99",
            receiptNumber: "99999",
            group: "1"
        }],
        receipt: [{
            totalPositions: "1",
            dailyReportNumber: "999",  // Symulacja
            timestampDate: dateStr,
            timestampTime: timeStr,
            printerId: "NEXUS_TEST_001",  // Symulacja
            printoutNumber: "99999",  // Symulacja
            currency: "PLN\\t2\\tnexus\\tPLN 0 9.99\\t",
            fiscalization: "true",
            value: "9.99",
            cash: "9.99",
            receiptNumber: "99999",
            cardNumber: ""
        }]
    };
    
    console.log('⚠️  UWAGA: To jest test z symulowanymi danymi fiskalnymi!');
    console.log('   Nie powinno to trafić do prawdziwego systemu EuroPlatform.');
    
    const result = await sendRequest('/v2/pos/online/receipts/send_receipt', data, true);
    
    console.log('Status:', result.status === 200 ? '✅ OK' : '❌ FAIL');
    console.log('isAccepted:', result.data?.isAccepted);
}

// =====================================================
// MAIN
// =====================================================

async function main() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║     TEST PROTOKOŁU PC POS - NEXUS POS                      ║');
    console.log('║     Credentials z PC POS (PRODUKCJA!)                      ║');
    console.log('╚════════════════════════════════════════════════════════════╝');
    
    console.log('\n📋 CREDENTIALS:');
    console.log('   MPUID:', MPUID);
    console.log('   Token:', TOKEN.substring(0, 50) + '...');
    console.log('   Key:', CRYPTO_KEY_RAW.substring(0, 30) + '...');
    
    try {
        // Test 1: Szyfrowanie
        await testEncryption();
        
        // Test 2: Status (bez szyfrowania)
        await testStatus();
        
        // Test 3: get_events (z szyfrowaniem)
        await testGetEvents();
        
        // Test 4: calculate2 (opcjonalny)
        const args = process.argv.slice(2);
        if (args.includes('--full')) {
            await testCalculate2();
            
            // Test 5: send_receipt (tylko z --send)
            if (args.includes('--send')) {
                await testSendReceipt();
            }
        }
        
        console.log('\n' + '='.repeat(60));
        console.log('✅ WSZYSTKIE TESTY ZAKOŃCZONE');
        console.log('='.repeat(60));
        
        if (!args.includes('--full')) {
            console.log('\n💡 Uruchom z --full aby przetestować calculate2');
            console.log('💡 Uruchom z --full --send aby przetestować send_receipt (OSTROŻNIE!)');
        }
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        console.error(error.stack);
    }
}

main();
