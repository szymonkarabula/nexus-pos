/**
 * TEST: Sprawdzenie czy promocja LECH działa poprawnie dla różnych ilości
 * 
 * Promocja: PIWO LECH 500 ML BUTELKA - w cenie 2,99 zł/szt. przy zakupie 3 szt.
 * - Powinna zaczynać się od 3 sztuk
 * - Cena regularna: 4 zł
 * - Cena promocyjna: 2,99 zł (przy zakupie 3+)
 * 
 * UŻYCIE: node TEST_LECH_QUANTITY.js
 * (Wymaga działającego RadServ na rad.mparagon.pl:10443)
 */

const https = require('https');
const crypto = require('crypto');

// Konfiguracja
const CONFIG = {
    // URL RadServ (taki sam jak w Nexusie)
    baseUrl: 'https://rad.mparagon.pl:10443',
    
    // MPUID z działającego Nexusa
    mpuid: '737883797084000364990031',
    
    // Karty testowe
    cardRegistered: '9989005870768',     // Karta zarejestrowana
    cardUnregistered: '9989123456789',   // Karta niezarejestrowana
    
    // Lech Premium 500ml
    lechEan: '5900490000427',
    lechPrice: 4.00,
    lechName: 'LECH PREMIUM 500ML BT'
};

// Funkcja request z obsługą błędów SSL
function makeRequest(endpoint, data) {
    return new Promise((resolve, reject) => {
        const postData = JSON.stringify(data);
        
        // Parse URL
        const urlObj = new URL(CONFIG.baseUrl + endpoint);
        
        const options = {
            hostname: urlObj.hostname,
            port: urlObj.port || 443,
            path: urlObj.pathname,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData),
                'User-Agent': 'PcmPlatform',  // Ważne dla RadServ
                'Accept': 'application/json'
            },
            timeout: 30000,
            // Ignoruj błędy certyfikatu dla testów
            rejectUnauthorized: false
        };
        
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(body);
                    resolve(parsed);
                } catch (e) {
                    // Może być zaszyfrowana odpowiedź
                    resolve({ raw: body, error: 'Cannot parse JSON - may be encrypted' });
                }
            });
        });
        
        req.on('error', (e) => {
            reject(e);
        });
        
        req.on('timeout', () => {
            req.destroy();
            reject(new Error('Request timeout'));
        });
        
        req.write(postData);
        req.end();
    });
}

// Funkcja budująca request calculate2
function buildCalculate2Request(quantity, cardNumber) {
    const now = new Date();
    const timestampDate = now.toISOString().slice(0,10).replace(/-/g, '.');
    const timestampTime = now.toTimeString().slice(0,8);
    const receiptNo = "TEST_" + Math.floor(Math.random() * 10000);
    
    const price = CONFIG.lechPrice.toFixed(2);
    const value = (CONFIG.lechPrice * quantity).toFixed(2);
    
    // Format nazwy: nazwa{=}jednostka{=}0{=}cena (wymagany przez RadServ)
    const prodName = `${CONFIG.lechName}{=}szt{=}0{=}${price}`;
    
    return {
        radId: CONFIG.mpuid,
        receipt: [{
            cardNumber: cardNumber || "",
            cash: "0.00",
            currency: "PLN\t\t2\tkasjer\t\t",
            dailyReportNumber: "0",
            fiscalization: "false",
            printerId: "",
            printoutNumber: "0",
            receiptNumber: receiptNo,
            timestampDate: timestampDate,
            timestampTime: timestampTime,
            totalPositions: "1",
            value: value
        }],
        receiptDetails: [{
            currency: "PLN",
            discount: "0.00",
            group: "1",
            isCancelled: false,
            isPackage: false,
            isReturn: false,
            position: "1",
            price: price,
            prodBarcode: CONFIG.lechEan,
            prodCode: CONFIG.lechEan,
            prodName: prodName,
            quantity: quantity.toFixed(3),
            receiptNumber: receiptNo,
            timestampDate: timestampDate,
            timestampTime: timestampTime,
            totalPositions: "1",
            value: value,
            vat: "A"
        }],
        terminalUniqueNumber: CONFIG.mpuid
    };
}

// Analiza odpowiedzi
function analyzeResponse(res, qty, expectedMinQty = 3) {
    if (res.error) {
        return { error: res.error };
    }
    
    if (res.receiptDetails && res.receiptDetails.length > 0) {
        const detail = res.receiptDetails[0];
        const discount = parseFloat(detail.discount) || 0;
        const finalValue = parseFloat(detail.value) || 0;
        const pricePerUnit = finalValue / qty;
        const discountText = detail.discountText || '(brak)';
        
        const analysis = {
            discount,
            finalValue,
            pricePerUnit,
            discountText,
            hasPromo: discount > 0
        };
        
        // Sprawdź czy promocja jest poprawna
        if (qty < expectedMinQty && discount > 0) {
            analysis.warning = `⚠️ BŁĄD: Rabat dla ${qty} szt., ale promocja powinna zaczynać się od ${expectedMinQty} szt.!`;
        }
        
        return analysis;
    }
    
    return { error: 'Brak danych receiptDetails', raw: JSON.stringify(res).slice(0, 200) };
}

// Test dla różnych ilości
async function runTests() {
    console.log('='.repeat(70));
    console.log('TEST: Promocja LECH - sprawdzenie dla różnych ilości');
    console.log('='.repeat(70));
    console.log(`URL: ${CONFIG.baseUrl}`);
    console.log(`MPUID: ${CONFIG.mpuid}`);
    console.log(`Promocja: PIWO LECH 500 ML - 2,99 zł/szt przy zakupie 3 szt.`);
    console.log(`Cena regularna: ${CONFIG.lechPrice} zł`);
    console.log(`EAN: ${CONFIG.lechEan}`);
    console.log('');
    console.log('UWAGA: Ten test wymaga działającego RadServ i może wymagać szyfrowania.');
    console.log('Jeśli widzisz błędy, uruchom test przez Nexus (F12 Console).');
    console.log('');
    
    const quantities = [1, 2, 3, 4, 5];
    const results = [];
    
    for (const qty of quantities) {
        console.log('-'.repeat(70));
        console.log(`\n📦 TEST: ${qty} szt. Lecha (wartość: ${(CONFIG.lechPrice * qty).toFixed(2)} zł)`);
        console.log('-'.repeat(70));
        
        const testResult = { qty, registered: null, unregistered: null, noCard: null };
        
        // Test z kartą zarejestrowaną
        console.log(`\n🟢 Karta ZAREJESTROWANA (${CONFIG.cardRegistered}):`);
        try {
            const reqReg = buildCalculate2Request(qty, CONFIG.cardRegistered);
            const resReg = await makeRequest('/v2/pos/online/promo/calculate2', reqReg);
            const analysis = analyzeResponse(resReg, qty);
            testResult.registered = analysis;
            
            if (analysis.error) {
                console.log(`   ❌ ${analysis.error}`);
            } else {
                console.log(`   Rabat: -${analysis.discount.toFixed(2)} zł`);
                console.log(`   Wartość po rabacie: ${analysis.finalValue.toFixed(2)} zł`);
                console.log(`   Cena/szt: ${analysis.pricePerUnit.toFixed(2)} zł`);
                console.log(`   Promocja: ${analysis.discountText}`);
                if (analysis.warning) console.log(`   ${analysis.warning}`);
            }
        } catch (err) {
            console.log(`   ❌ Błąd: ${err.message}`);
            testResult.registered = { error: err.message };
        }
        
        // Test z kartą niezarejestrowaną
        console.log(`\n🟠 Karta NIEZAREJESTROWANA (${CONFIG.cardUnregistered}):`);
        try {
            const reqUnreg = buildCalculate2Request(qty, CONFIG.cardUnregistered);
            const resUnreg = await makeRequest('/v2/pos/online/promo/calculate2', reqUnreg);
            const analysis = analyzeResponse(resUnreg, qty);
            testResult.unregistered = analysis;
            
            if (analysis.error) {
                console.log(`   ❌ ${analysis.error}`);
            } else {
                console.log(`   Rabat: -${analysis.discount.toFixed(2)} zł`);
                console.log(`   Wartość po rabacie: ${analysis.finalValue.toFixed(2)} zł`);
                console.log(`   Cena/szt: ${analysis.pricePerUnit.toFixed(2)} zł`);
                console.log(`   Promocja: ${analysis.discountText}`);
                if (analysis.warning) console.log(`   ${analysis.warning}`);
            }
        } catch (err) {
            console.log(`   ❌ Błąd: ${err.message}`);
            testResult.unregistered = { error: err.message };
        }
        
        // Test BEZ karty
        console.log(`\n⚪ BEZ karty lojalnościowej:`);
        try {
            const reqNoCard = buildCalculate2Request(qty, "");
            const resNoCard = await makeRequest('/v2/pos/online/promo/calculate2', reqNoCard);
            const analysis = analyzeResponse(resNoCard, qty);
            testResult.noCard = analysis;
            
            if (analysis.error) {
                console.log(`   ❌ ${analysis.error}`);
            } else {
                console.log(`   Rabat: -${analysis.discount.toFixed(2)} zł`);
                console.log(`   Wartość po rabacie: ${analysis.finalValue.toFixed(2)} zł`);
            }
        } catch (err) {
            console.log(`   ❌ Błąd: ${err.message}`);
            testResult.noCard = { error: err.message };
        }
        
        results.push(testResult);
        
        // Krótka pauza między requestami
        await new Promise(r => setTimeout(r, 500));
    }
    
    // Podsumowanie
    console.log('\n' + '='.repeat(70));
    console.log('PODSUMOWANIE');
    console.log('='.repeat(70));
    console.log('\nIlość | Rabat (zarejestr.) | Cena/szt | Promocja aktywna?');
    console.log('-'.repeat(60));
    
    for (const r of results) {
        const reg = r.registered;
        if (reg && !reg.error) {
            const promoStatus = reg.hasPromo ? (r.qty < 3 ? '⚠️ TAK (błąd!)' : '✅ TAK') : '❌ NIE';
            console.log(`  ${r.qty}   |     -${reg.discount.toFixed(2)} zł        | ${reg.pricePerUnit.toFixed(2)} zł  | ${promoStatus}`);
        } else {
            console.log(`  ${r.qty}   |     BŁĄD           |   ---    | ---`);
        }
    }
    
    console.log('\n' + '='.repeat(70));
    console.log('KONIEC TESTÓW');
    console.log('='.repeat(70));
    
    // Wnioski
    const qty1 = results.find(r => r.qty === 1);
    const qty3 = results.find(r => r.qty === 3);
    
    if (qty1?.registered?.hasPromo && qty3?.registered?.hasPromo) {
        console.log('\n🔍 WNIOSKI:');
        if (qty1.registered.discount > 0 && qty1.registered.discount < qty3.registered.discount / 3) {
            console.log('   API zwraca PROPORCJONALNE rabaty nawet poniżej progu ilościowego.');
            console.log('   To może być celowe zachowanie API lub inna promocja.');
        } else if (Math.abs(qty1.registered.pricePerUnit - qty3.registered.pricePerUnit) < 0.01) {
            console.log('   ⚠️ API daje TĘ SAMĄ cenę dla 1 i 3 szt. - to może być błąd!');
        }
    }
}

runTests().catch(console.error);
