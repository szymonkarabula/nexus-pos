/**
 * SKRYPT TESTOWY - Wklej to w konsoli Nexus POS (F12)
 * 
 * Testuje integrację EuroPlatform z Nexus POS
 */

(async () => {
    console.log('=== TEST EUROPLATFORM W NEXUS POS ===\n');
    
    // 1. Sprawdź proxy
    console.log('1. Sprawdzam proxy...');
    try {
        const proxyStatus = await fetch('http://localhost:10444/proxy/status').then(r => r.json());
        console.log('✅ Proxy działa:', proxyStatus);
    } catch (e) {
        console.error('❌ Proxy nie działa! Uruchom: node europlatform-proxy.js');
        return;
    }
    
    // 2. Sprawdź RadSrvClient
    console.log('\n2. Sprawdzam RadSrvClient...');
    if (typeof RadSrvClient === 'undefined') {
        console.error('❌ RadSrvClient nie jest załadowany!');
        return;
    }
    console.log('✅ RadSrvClient załadowany');
    
    // 3. Sprawdź ustawienia EuroPlatform
    console.log('\n3. Sprawdzam ustawienia EuroPlatform...');
    const settings = AppState?.settings?.europlatform || {};
    if (!settings.enabled) {
        console.warn('⚠️ EuroPlatform jest WYŁĄCZONE!');
        console.log('   Włącz w: Ustawienia -> EuroPlatform -> Włącz integrację');
    } else {
        console.log('✅ EuroPlatform włączone');
    }
    
    // 4. Test calculatePromotions
    console.log('\n4. Test calculatePromotions...');
    const testItems = [
        { ean: '5901234123457', quantity: 3, price: 5.99, name: 'Mleko' },
        { ean: '5900000000001', quantity: 2, price: 10.00, name: 'Ser' }
    ];
    
    try {
        const result = await RadSrvClient.calculatePromotions(testItems);
        console.log('✅ Wynik calculatePromotions:', result);
        
        if (result.success) {
            console.log(`   Suma oryginalna: ${result.total_original} PLN`);
            console.log(`   Suma po rabatach: ${result.total_final} PLN`);
            console.log(`   Oszczędność: ${result.total_discount} PLN`);
            
            result.items.forEach(item => {
                if (item.applied_promotions.length > 0) {
                    console.log(`   ✅ ${item.name}: ${item.applied_promotions[0].name}`);
                }
            });
        }
    } catch (e) {
        console.error('❌ Błąd calculatePromotions:', e);
    }
    
    // 5. Test z produktem bez EAN (używa nazwy)
    console.log('\n5. Test z produktem bez EAN (nazwa: "12")...');
    const testItemsNoEan = [
        { ean: '12', quantity: 4, price: 1.00, name: '12' }
    ];
    
    try {
        const result2 = await RadSrvClient.calculatePromotions(testItemsNoEan);
        console.log('✅ Wynik (produkt bez EAN):', result2);
    } catch (e) {
        console.error('❌ Błąd:', e);
    }
    
    console.log('\n=== KONIEC TESTU ===');
    console.log('\n💡 Wskazówki:');
    console.log('   - Dodaj produkt z EAN zaczynającym się od "5901234" (3+ sztuki)');
    console.log('   - Dodaj produkt z EAN zaczynającym się od "590" (rabat 10%)');
    console.log('   - Sprawdź logi w konsoli podczas dodawania produktów');
})();
