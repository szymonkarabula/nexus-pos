/**
 * TEST: Promocja LECH - sprawdzenie dla różnych ilości
 * 
 * INSTRUKCJA:
 * 1. Otwórz Nexus
 * 2. Naciśnij F12 (DevTools)
 * 3. Przejdź do zakładki "Console"
 * 4. Wklej cały ten kod i naciśnij Enter
 * 
 * Test sprawdzi czy promocja działa poprawnie dla 1, 2, 3, 4, 5 sztuk.
 */

(async function testLechPromotion() {
    console.log('='.repeat(70));
    console.log('🧪 TEST: Promocja LECH - sprawdzenie dla różnych ilości');
    console.log('='.repeat(70));
    
    // Sprawdź czy RadSrvClient jest dostępny
    if (typeof RadSrvClient === 'undefined') {
        console.error('❌ RadSrvClient nie jest dostępny! Upewnij się, że jesteś w Nexusie.');
        return;
    }
    
    // Sprawdź dane połączenia
    const epData = window.EuroplatformStatus ? window.EuroplatformStatus.getConnectionData() : {};
    if (!epData.mpuid) {
        console.error('❌ Brak MPUID! Upewnij się, że EuroPlatform jest połączona.');
        return;
    }
    
    console.log(`✅ MPUID: ${epData.mpuid}`);
    console.log(`✅ Token: ${epData.token ? 'OK' : 'BRAK'}`);
    console.log(`✅ CryptoKey: ${epData.cryptoKey ? 'OK' : 'BRAK'}`);
    
    const CONFIG = {
        cardRegistered: '9989005870768',
        cardUnregistered: '9989123456789',
        lechEan: '5900490000427',
        lechPrice: 4.00,
        lechName: 'LECH PREMIUM 500ML BT'
    };
    
    console.log(`\nProdukt: ${CONFIG.lechName}`);
    console.log(`EAN: ${CONFIG.lechEan}`);
    console.log(`Cena regularna: ${CONFIG.lechPrice} zł`);
    console.log(`Oczekiwana promocja: 2,99 zł/szt przy zakupie 3+ szt.\n`);
    
    const quantities = [1, 2, 3, 4, 5];
    const results = [];
    
    for (const qty of quantities) {
        console.log('-'.repeat(60));
        console.log(`📦 TEST: ${qty} szt. (wartość: ${(CONFIG.lechPrice * qty).toFixed(2)} zł)`);
        
        const items = [{
            ean: CONFIG.lechEan,
            quantity: qty,
            price: CONFIG.lechPrice,
            name: CONFIG.lechName
        }];
        
        try {
            // Test z kartą zarejestrowaną
            const resultReg = await RadSrvClient.calculatePromotions(items, CONFIG.cardRegistered, {
                mpuid: epData.mpuid,
                token: epData.token,
                cryptoKey: epData.cryptoKey
            });
            
            let regDiscount = 0;
            let regValue = CONFIG.lechPrice * qty;
            let regPromoText = '(brak)';
            
            if (resultReg.receiptDetails && resultReg.receiptDetails[0]) {
                const detail = resultReg.receiptDetails[0];
                regDiscount = parseFloat(detail.discount) || 0;
                regValue = parseFloat(detail.value) || regValue;
                regPromoText = detail.discountText || '(brak)';
            }
            
            const regPricePerUnit = regValue / qty;
            
            console.log(`  🟢 Karta zarejestrowana: rabat -${regDiscount.toFixed(2)} zł, cena/szt: ${regPricePerUnit.toFixed(2)} zł`);
            if (regPromoText !== '(brak)') console.log(`     Promocja: ${regPromoText}`);
            
            // Sprawdź błąd
            if (qty < 3 && regDiscount > 0) {
                console.log(`  ⚠️ UWAGA: Rabat dla ${qty} szt., ale promocja powinna od 3 szt.!`);
            }
            
            results.push({
                qty,
                discount: regDiscount,
                value: regValue,
                pricePerUnit: regPricePerUnit,
                promoText: regPromoText,
                hasPromo: regDiscount > 0
            });
            
        } catch (err) {
            console.log(`  ❌ Błąd: ${err.message}`);
            results.push({ qty, error: err.message });
        }
        
        // Krótka pauza
        await new Promise(r => setTimeout(r, 300));
    }
    
    // Podsumowanie
    console.log('\n' + '='.repeat(70));
    console.log('📊 PODSUMOWANIE');
    console.log('='.repeat(70));
    console.log('\n| Ilość | Rabat      | Cena/szt | Promocja aktywna |');
    console.log('|-------|------------|----------|------------------|');
    
    for (const r of results) {
        if (r.error) {
            console.log(`|   ${r.qty}   |   BŁĄD    |   ---    |       ---        |`);
        } else {
            const status = r.hasPromo ? (r.qty < 3 ? '⚠️ TAK (błąd!)' : '✅ TAK') : '❌ NIE';
            console.log(`|   ${r.qty}   | -${r.discount.toFixed(2)} zł   | ${r.pricePerUnit.toFixed(2)} zł  | ${status.padEnd(16)} |`);
        }
    }
    
    // Analiza
    console.log('\n📈 ANALIZA:');
    const r1 = results.find(r => r.qty === 1);
    const r3 = results.find(r => r.qty === 3);
    
    if (r1 && r3 && !r1.error && !r3.error) {
        if (r1.hasPromo && r3.hasPromo) {
            if (Math.abs(r1.pricePerUnit - r3.pricePerUnit) < 0.01) {
                console.log('⚠️ Ta sama cena dla 1 i 3 szt. - promocja działa od 1 szt.!');
                console.log('   Możliwe przyczyny:');
                console.log('   - Inna promocja "Mega Hit" bez progu ilościowego');
                console.log('   - Promocja proporcjonalna');
            } else if (r1.pricePerUnit > r3.pricePerUnit) {
                console.log('✅ Cena maleje wraz z ilością - promocja działa progowo');
                console.log(`   1 szt: ${r1.pricePerUnit.toFixed(2)} zł/szt`);
                console.log(`   3 szt: ${r3.pricePerUnit.toFixed(2)} zł/szt`);
            }
        } else if (!r1.hasPromo && r3.hasPromo) {
            console.log('✅ Promocja działa poprawnie - tylko od 3 szt.');
        }
    }
    
    console.log('\n' + '='.repeat(70));
    console.log('KONIEC TESTU');
    console.log('='.repeat(70));
    
    return results;
})();
