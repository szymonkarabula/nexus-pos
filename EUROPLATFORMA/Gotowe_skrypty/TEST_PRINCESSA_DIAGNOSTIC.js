const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * ========================================================
 * DIAGNOSTYKA: Szczegółowy test promocji Princessa
 * ========================================================
 * Testuje wszystkie możliwe formaty i pokazuje dokładne dane
 * 
 * UŻYCIE:
 *   node TEST_PRINCESSA_DIAGNOSTIC.js [cena] [ean] [karta]
 * 
 * PRZYKŁAD:
 *   node TEST_PRINCESSA_DIAGNOSTIC.js 2.29 7613036090650 9989005870768
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// PARAMETRY Z LINII POLECEŃ LUB DOMYŚLNE
const args = process.argv.slice(2);
const PRODUCT_PRICE = args[0] || '2.29';  // Cena jednostkowa
const PRODUCT_EAN = args[1] || '7613036090650';  // EAN Princessa Klasyczna
const LOYALTY_CARD = args[2] || '9989005870768';  // Karta z pełnymi rabatami

// STAŁE Z NEXUSA
const MPUID = '737883797084000364990031';
const PRODUCT_NAME = 'WAFEL PRINCESSA KLASYCZNA 41g';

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

async function sendCalculate(receiptDetails, totalValue, cardNumber) {
    const tokenData = loadToken();
    
    const date = new Date().toISOString().slice(0,10).replace(/-/g, '.');
    const time = new Date().toTimeString().slice(0,8);
    const receiptNo = 'DIAG_' + Math.floor(Math.random() * 10000);
    
    // Aktualizuj timestampy
    receiptDetails = receiptDetails.map(d => ({
        ...d,
        receiptNumber: receiptNo,
        timestampDate: date,
        timestampTime: time
    }));
    
    const calcData = {
        "radId": MPUID,
        "receipt": [{
            "cardNumber": cardNumber || "",
            "cash": "0.00",
            "currency": "PLN\t\t2\tkasjer\t\t",
            "dailyReportNumber": "0",
            "fiscalization": "false",
            "printerId": "",
            "printoutNumber": "0",
            "receiptNumber": receiptNo,
            "timestampDate": date,
            "timestampTime": time,
            "totalPositions": receiptDetails.length.toString(),
            "value": totalValue
        }],
        "receiptDetails": receiptDetails,
        "terminalUniqueNumber": MPUID
    };

    const payload = JSON.stringify(calcData);
    const encryptedBody = encryption.encrypt(payload, tokenData.crypto_key);

    const res = await request('/v2/pos/online/promo/calculate2', 'POST', encryptedBody, tokenData.token);
    
    if (res.status === 200) {
        const decrypted = encryption.decrypt(res.body, tokenData.crypto_key);
        return JSON.parse(decrypted);
    } else {
        throw new Error(`HTTP ${res.status}: ${res.body}`);
    }
}

function createReceiptDetail(position, name, ean, quantity, price) {
    const val = (parseFloat(price) * parseFloat(quantity)).toFixed(2);
    const prodName = `${name}{=}szt{=}0{=}${parseFloat(price).toFixed(2)}`;
    
    return {
        "currency": "PLN",
        "discount": "0.00",
        "group": "1",
        "isCancelled": false,
        "isPackage": false,
        "isReturn": false,
        "position": position.toString(),
        "price": parseFloat(price).toFixed(2),
        "prodBarcode": ean,
        "prodCode": ean,
        "prodName": prodName,
        "quantity": parseFloat(quantity).toFixed(3),
        "totalPositions": "1",
        "value": val,
        "vat": "A"
    };
}

async function runDiagnostic() {
    console.log('\n========================================================');
    console.log('🔬 DIAGNOSTYKA PROMOCJI PRINCESSA');
    console.log('========================================================\n');
    
    console.log('📋 PARAMETRY TESTU:');
    console.log(`   Cena jednostkowa: ${PRODUCT_PRICE} PLN`);
    console.log(`   EAN: ${PRODUCT_EAN}`);
    console.log(`   Karta lojalnościowa: ${LOYALTY_CARD}`);
    console.log(`   MPUID: ${MPUID}`);
    console.log('');
    
    const expectedTotalAfterPromo = (4 * 1.14).toFixed(2); // 4.56 PLN
    const totalValueBefore = (4 * parseFloat(PRODUCT_PRICE)).toFixed(2);
    
    console.log('📊 OCZEKIWANE WARTOŚCI:');
    console.log(`   Wartość przed promocją (4 x ${PRODUCT_PRICE}): ${totalValueBefore} PLN`);
    console.log(`   Oczekiwana wartość po promocji: ${expectedTotalAfterPromo} PLN`);
    console.log(`   Oczekiwany rabat: ${(parseFloat(totalValueBefore) - parseFloat(expectedTotalAfterPromo)).toFixed(2)} PLN`);
    console.log('');
    
    // ============ TEST A: 1 pozycja z quantity=4 ============
    console.log('═══════════════════════════════════════════════════════');
    console.log('🧪 TEST A: 1 pozycja z quantity=4 (jak agreguje Nexus)');
    console.log('═══════════════════════════════════════════════════════');
    
    try {
        const detailsA = [
            createReceiptDetail(1, PRODUCT_NAME, PRODUCT_EAN, 4, PRODUCT_PRICE)
        ];
        detailsA[0].totalPositions = "1";
        
        console.log('\n📤 WYSYŁANY PAYLOAD:');
        console.log(JSON.stringify(detailsA, null, 2));
        
        const resultA = await sendCalculate(detailsA, totalValueBefore, LOYALTY_CARD);
        
        console.log('\n📥 ODPOWIEDŹ EUROPLATFORMY:');
        console.log(JSON.stringify(resultA.receiptDetails, null, 2));
        
        let totalDiscountA = 0;
        let finalValueA = 0;
        
        resultA.receiptDetails.forEach(d => {
            totalDiscountA += parseFloat(d.discount || 0);
            finalValueA += parseFloat(d.value || 0);
        });
        
        console.log('\n📊 WYNIK TEST A:');
        console.log(`   Liczba pozycji w odpowiedzi: ${resultA.receiptDetails.length}`);
        console.log(`   Suma rabatów: ${totalDiscountA.toFixed(2)} PLN`);
        console.log(`   Suma wartości: ${finalValueA.toFixed(2)} PLN`);
        console.log(`   ${Math.abs(finalValueA - parseFloat(expectedTotalAfterPromo)) < 0.02 ? '✅ ZGODNE' : '❌ NIEZGODNE'} z oczekiwanymi ${expectedTotalAfterPromo} PLN`);
        
        // Symulacja jak Nexus oblicza nową cenę
        if (resultA.receiptDetails.length === 1) {
            const detail = resultA.receiptDetails[0];
            const nexusQuantity = 4; // Nexus wie że w koszyku jest 4
            const newValue = parseFloat(detail.value);
            const newPricePerUnit = newValue / nexusQuantity;
            console.log('\n🔧 SYMULACJA NEXUS:');
            console.log(`   detail.value = ${detail.value}`);
            console.log(`   Ilość w koszyku Nexusa = ${nexusQuantity}`);
            console.log(`   Nowa cena jednostkowa = ${detail.value} / ${nexusQuantity} = ${newPricePerUnit.toFixed(2)} PLN`);
            console.log(`   ✅ Nowa cena jednostkowa powinna być: 1.14 PLN`);
        }
        
    } catch (e) {
        console.error('❌ BŁĄD TEST A:', e.message);
    }
    
    // ============ TEST B: 4 pozycje z quantity=1 ============
    console.log('\n═══════════════════════════════════════════════════════');
    console.log('🧪 TEST B: 4 pozycje z quantity=1 (osobne pozycje)');
    console.log('═══════════════════════════════════════════════════════');
    
    try {
        const detailsB = [];
        for (let i = 1; i <= 4; i++) {
            const detail = createReceiptDetail(i, PRODUCT_NAME, PRODUCT_EAN, 1, PRODUCT_PRICE);
            detail.totalPositions = "4";
            detailsB.push(detail);
        }
        
        console.log('\n📤 WYSYŁANY PAYLOAD:');
        console.log(JSON.stringify(detailsB, null, 2));
        
        const resultB = await sendCalculate(detailsB, totalValueBefore, LOYALTY_CARD);
        
        console.log('\n📥 ODPOWIEDŹ EUROPLATFORMY:');
        console.log(JSON.stringify(resultB.receiptDetails, null, 2));
        
        let totalDiscountB = 0;
        let finalValueB = 0;
        
        resultB.receiptDetails.forEach(d => {
            totalDiscountB += parseFloat(d.discount || 0);
            finalValueB += parseFloat(d.value || 0);
        });
        
        console.log('\n📊 WYNIK TEST B:');
        console.log(`   Liczba pozycji w odpowiedzi: ${resultB.receiptDetails.length}`);
        console.log(`   Suma rabatów: ${totalDiscountB.toFixed(2)} PLN`);
        console.log(`   Suma wartości: ${finalValueB.toFixed(2)} PLN`);
        console.log(`   ${Math.abs(finalValueB - parseFloat(expectedTotalAfterPromo)) < 0.02 ? '✅ ZGODNE' : '❌ NIEZGODNE'} z oczekiwanymi ${expectedTotalAfterPromo} PLN`);
        
    } catch (e) {
        console.error('❌ BŁĄD TEST B:', e.message);
    }
    
    // ============ TEST C: BEZ karty lojalnościowej ============
    console.log('\n═══════════════════════════════════════════════════════');
    console.log('🧪 TEST C: 4 pozycje BEZ karty lojalnościowej');
    console.log('═══════════════════════════════════════════════════════');
    
    try {
        const detailsC = [
            createReceiptDetail(1, PRODUCT_NAME, PRODUCT_EAN, 4, PRODUCT_PRICE)
        ];
        detailsC[0].totalPositions = "1";
        
        const resultC = await sendCalculate(detailsC, totalValueBefore, ''); // BEZ KARTY
        
        let totalDiscountC = 0;
        let finalValueC = 0;
        
        resultC.receiptDetails.forEach(d => {
            totalDiscountC += parseFloat(d.discount || 0);
            finalValueC += parseFloat(d.value || 0);
        });
        
        console.log('\n📊 WYNIK TEST C (bez karty):');
        console.log(`   Suma rabatów: ${totalDiscountC.toFixed(2)} PLN`);
        console.log(`   Suma wartości: ${finalValueC.toFixed(2)} PLN`);
        console.log(`   ${totalDiscountC === 0 ? '✅ Prawidłowo brak rabatu bez karty' : '⚠️ Jest rabat mimo braku karty!'}`);
        
    } catch (e) {
        console.error('❌ BŁĄD TEST C:', e.message);
    }
    
    // ============ WNIOSKI ============
    console.log('\n═══════════════════════════════════════════════════════');
    console.log('🔍 WNIOSKI');
    console.log('═══════════════════════════════════════════════════════\n');
    console.log('Jeśli TEST A i TEST B dają takie same wyniki (4.56 PLN), to:');
    console.log('  1. EuroPlatforma prawidłowo obsługuje oba formaty');
    console.log('  2. Problem leży po stronie Nexusa w:');
    console.log('     - Sposobie jak koszyk agreguje produkty przed wysłaniem');
    console.log('     - Sposobie jak Nexus aplikuje odpowiedź do UI');
    console.log('     - Możliwe że brakuje karty lojalnościowej w momencie obliczania');
    console.log('');
    console.log('Sprawdź w konsoli Nexusa logi [EuroPlatform] żeby zobaczyć:');
    console.log('  - Co dokładnie jest wysyłane (itemsForCalculate)');
    console.log('  - Co wraca z EuroPlatformy (receiptDetails)');
}

runDiagnostic().catch(console.error);
