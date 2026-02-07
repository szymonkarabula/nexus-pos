const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * ========================================================
 * TEST: PRINCESSA - Format identyczny jak Nexus
 * ========================================================
 * Wykorzystuje dokładnie ten sam format co Nexus POS
 * 
 * MCUID: 737883797084000364990031 (stanowisko 31)
 * Karta lojalnościowa: 9989005870768 (pełne rabaty)
 * 
 * Promocja PRINCESSA: 1,14 zł/szt. przy zakupie 4 szt.
 * EAN: 7613036090650 (WAFEL PRINCESSA KLASYCZNA 41g)
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// DANE Z NEXUSA
const MPUID = '737883797084000364990031';
const LOYALTY_CARD = '9989005870768'; // Pełne rabaty

// Produkt testowy - Princessa
const PRODUCT_EAN = '7613036090650';
const PRODUCT_NAME = 'WAFEL PRINCESSA KLASYCZNA 41g';
const PRODUCT_PRICE = '2.29'; // Cena regularna

function loadToken() {
    const tokenPath = `${config.tokenDir}/station_${MPUID}.json`;
    if (!fs.existsSync(tokenPath)) throw new Error('Brak tokenu dla stanowiska 31');
    return JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
}

function request(path, method, data, token) {
    const options = {
        hostname: config.host,
        port: config.port,
        path: path,
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${token}`,
            'Content-Length': Buffer.byteLength(data)
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function testWithNexusFormat(testName, items, loyaltyCard) {
    console.log(`\n========================================================`);
    console.log(`TEST: ${testName}`);
    console.log(`========================================================`);
    console.log(`💳 Karta lojalnościowa: ${loyaltyCard || 'BRAK'}`);
    console.log(`📦 Produkty:`);
    items.forEach((item, i) => {
        console.log(`   ${i+1}. ${item.name} (EAN: ${item.ean}) x${item.quantity} @ ${item.price} PLN`);
    });
    
    try {
        const tokenData = loadToken();
        
        const date = new Date().toISOString().slice(0,10).replace(/-/g, '.');
        const time = new Date().toTimeString().slice(0,8);
        const receiptNo = 'CALC_' + Math.floor(Math.random() * 1000);
        
        // Format prodName jak w Nexusie: "NAZWA{=}szt{=}0{=}cena"
        const receiptDetails = items.map((item, index) => {
            const val = (parseFloat(item.price) * parseFloat(item.quantity)).toFixed(2);
            const prodName = `${item.name}{=}szt{=}0{=}${parseFloat(item.price).toFixed(2)}`;
            
            return {
                "currency": "PLN",
                "discount": "0.00",
                "group": "1",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": (index + 1).toString(),
                "price": parseFloat(item.price).toFixed(2),
                "prodBarcode": item.ean,
                "prodCode": item.ean,
                "prodName": prodName,
                "quantity": parseFloat(item.quantity).toFixed(3),
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": items.length.toString(),
                "value": val,
                "vat": "A"
            };
        });
        
        const totalValue = receiptDetails.reduce((sum, d) => sum + parseFloat(d.value), 0).toFixed(2);
        
        const calcData = {
            "radId": MPUID,
            "receipt": [{
                "cardNumber": loyaltyCard || "",
                "cash": "0.00",
                "currency": "PLN\t\t2\tkasjer\t\t",
                "dailyReportNumber": "0",
                "fiscalization": "false",
                "printerId": "",
                "printoutNumber": "0",
                "receiptNumber": receiptNo,
                "timestampDate": date,
                "timestampTime": time,
                "totalPositions": items.length.toString(),
                "value": totalValue
            }],
            "receiptDetails": receiptDetails,
            "terminalUniqueNumber": MPUID
        };

        console.log('\n📤 Wysyłam Calculate2...');
        
        const payload = JSON.stringify(calcData);
        const encryptedBody = encryption.encrypt(payload, tokenData.crypto_key);

        const res = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedBody, tokenData.token);
        console.log(`📥 Status: ${res.status}`);
        
        if (res.status === 200) {
            const decrypted = encryption.decrypt(res.body, tokenData.crypto_key);
            const responseData = JSON.parse(decrypted);
            
            // Analiza wyników
            let totalDiscount = 0;
            let finalValue = 0;
            
            console.log('\n📊 WYNIKI:');
            responseData.receiptDetails.forEach((item, idx) => {
                const disc = parseFloat(item.discount || 0);
                const val = parseFloat(item.value || 0);
                totalDiscount += disc;
                finalValue += val;
                
                const hasDiscount = disc > 0;
                console.log(`   ${idx + 1}. ${item.prodName.split('{=}')[0]}`);
                console.log(`      Ilość: ${item.quantity}, Cena: ${item.price}, Wartość: ${item.value}`);
                if (hasDiscount) {
                    console.log(`      ✅ RABAT: -${item.discount} PLN (${item.discountText || ''})`);
                } else {
                    console.log(`      ⬜ Brak rabatu`);
                }
            });
            
            console.log('\n💰 PODSUMOWANIE:');
            console.log(`   Wartość przed: ${totalValue} PLN`);
            console.log(`   Rabat: ${totalDiscount.toFixed(2)} PLN`);
            console.log(`   Do zapłaty: ${finalValue.toFixed(2)} PLN`);
            
            return { success: true, totalDiscount, finalValue, details: responseData.receiptDetails };
        } else {
            console.error(`❌ Błąd: ${res.status}`);
            console.log('Body:', res.body);
            return { success: false, error: res.status };
        }
    } catch (e) {
        console.error('❌ Błąd:', e.message);
        return { success: false, error: e.message };
    }
}

async function runAllTests() {
    console.log('\n🔬 TESTY PROMOCJI PRINCESSA - FORMAT NEXUS\n');
    console.log('Promocja: WAFEL PRINCESSA 30-40G - 1,14 zł/szt przy zakupie 4 szt.\n');
    
    // ============ TEST 1: 4 takie same jako 1 pozycja (quantity=4) ============
    const result1 = await testWithNexusFormat(
        '1️⃣ 4 takie same Princessa - 1 pozycja (quantity=4)',
        [
            { name: PRODUCT_NAME, ean: PRODUCT_EAN, quantity: 4, price: PRODUCT_PRICE }
        ],
        LOYALTY_CARD
    );
    
    // ============ TEST 2: 4 takie same jako 4 pozycje (quantity=1) ============
    const result2 = await testWithNexusFormat(
        '2️⃣ 4 takie same Princessa - 4 pozycje (quantity=1)',
        [
            { name: PRODUCT_NAME, ean: PRODUCT_EAN, quantity: 1, price: PRODUCT_PRICE },
            { name: PRODUCT_NAME, ean: PRODUCT_EAN, quantity: 1, price: PRODUCT_PRICE },
            { name: PRODUCT_NAME, ean: PRODUCT_EAN, quantity: 1, price: PRODUCT_PRICE },
            { name: PRODUCT_NAME, ean: PRODUCT_EAN, quantity: 1, price: PRODUCT_PRICE }
        ],
        LOYALTY_CARD
    );
    
    // ============ TEST 3: 4 RÓŻNE Princesay (jak działa w Nexusie) ============
    const result3 = await testWithNexusFormat(
        '3️⃣ 4 RÓŻNE Princessa - 4 pozycje',
        [
            { name: 'WAFEL PRINCESSA KLASYCZNA 41g', ean: '7613036090650', quantity: 1, price: PRODUCT_PRICE },
            { name: 'WAFEL PRINCESSA INTENSE PEANUT BUTT.31g', ean: '7613036699235', quantity: 1, price: PRODUCT_PRICE },
            { name: 'WAFEL PRINCESSA LONGA KOKOS.40g', ean: '8445291034761', quantity: 1, price: PRODUCT_PRICE },
            { name: 'WAFEL PRINCESSA LONGA ORZECH.40g', ean: '8445291115828', quantity: 1, price: PRODUCT_PRICE }
        ],
        LOYALTY_CARD
    );
    
    // ============ PODSUMOWANIE ============
    console.log('\n========================================================');
    console.log('📊 PODSUMOWANIE TESTÓW');
    console.log('========================================================\n');
    
    const expected = 4 * 1.14; // 4.56 PLN
    
    console.log('Oczekiwana cena po promocji: ' + expected.toFixed(2) + ' PLN\n');
    
    if (result1.success) {
        console.log(`TEST 1 (1 pozycja, qty=4): ${result1.finalValue.toFixed(2)} PLN, rabat: ${result1.totalDiscount.toFixed(2)} PLN`);
        console.log(`   ${Math.abs(result1.finalValue - expected) < 0.02 ? '✅' : '❌'} ${Math.abs(result1.finalValue - expected) < 0.02 ? 'ZGODNE' : 'NIEZGODNE'}`);
    } else {
        console.log(`TEST 1: ❌ BŁĄD - ${result1.error}`);
    }
    
    if (result2.success) {
        console.log(`TEST 2 (4 pozycje, qty=1): ${result2.finalValue.toFixed(2)} PLN, rabat: ${result2.totalDiscount.toFixed(2)} PLN`);
        console.log(`   ${Math.abs(result2.finalValue - expected) < 0.02 ? '✅' : '❌'} ${Math.abs(result2.finalValue - expected) < 0.02 ? 'ZGODNE' : 'NIEZGODNE'}`);
    } else {
        console.log(`TEST 2: ❌ BŁĄD - ${result2.error}`);
    }
    
    if (result3.success) {
        console.log(`TEST 3 (4 różne): ${result3.finalValue.toFixed(2)} PLN, rabat: ${result3.totalDiscount.toFixed(2)} PLN`);
        console.log(`   ${Math.abs(result3.finalValue - expected) < 0.02 ? '✅' : '❌'} ${Math.abs(result3.finalValue - expected) < 0.02 ? 'ZGODNE' : 'NIEZGODNE'}`);
    } else {
        console.log(`TEST 3: ❌ BŁĄD - ${result3.error}`);
    }
    
    // WNIOSEK
    console.log('\n🔍 WNIOSEK:');
    if (result1.success && result2.success && result3.success) {
        if (result2.totalDiscount > result1.totalDiscount && Math.abs(result2.totalDiscount - result3.totalDiscount) < 0.02) {
            console.log('   ⚡ Problem potwierdzony! EuroPlatforma wymaga OSOBNYCH POZYCJI dla każdego produktu!');
            console.log('   ⚡ Nexus musi rozbijać produkty na osobne linie (quantity=1 dla każdej)');
        } else if (Math.abs(result1.totalDiscount - result2.totalDiscount) < 0.02) {
            console.log('   ✅ Oba formaty dają ten sam wynik - problem leży gdzie indziej');
        } else {
            console.log('   ⚠️ Wyniki niejednoznaczne - wymaga dalszej analizy');
        }
    }
}

runAllTests().catch(console.error);
