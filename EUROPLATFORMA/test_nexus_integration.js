/**
 * Test integracji Nexusa z poprawkami formatu prodName
 * Ten test symuluje dokładnie to, jak Nexus wysyła dane do RadServ
 */

const RadSrvClient = require('../js/radsrv-client.js');

async function test() {
    console.log('╔═══════════════════════════════════════════════════════════════╗');
    console.log('║  🧪 TEST: NEXUS → RADSRV (Z POPRAWKĄ prodName)              ║');
    console.log('╚═══════════════════════════════════════════════════════════════╝\n');
    
    // Symuluj koszyk Nexusa
    const cartItems = [
        {
            name: "MILKA BUBBLY CARAMEL 250G",
            ean: "7622210217196",
            price: 21.99,
            quantity: 1,
            vat: "A",
            unit: "szt"
        },
        {
            name: "MILKA BUBBLY CARAMEL 250G",
            ean: "7622210217196",
            price: 21.99,
            quantity: 1,
            vat: "A",
            unit: "szt"
        }
    ];
    
    const loyaltyCard = "9989123456789";
    
    // Symuluj ustawienia Nexusa (jak z AppState.settings.europlatform)
    const options = {
        mpuid: "737883797084000364990020",
        token: require('./Gotowe skrypty/tokens/station_737883797084000364990020.json').token,
        cryptoKey: require('./Gotowe skrypty/tokens/station_737883797084000364990020.json').crypto_key
    };
    
    console.log('📦 Koszyk:');
    cartItems.forEach((item, i) => {
        console.log(`   ${i+1}. ${item.name} - ${item.price} PLN`);
    });
    console.log(`   SUMA: ${(cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0)).toFixed(2)} PLN\n`);
    
    console.log('💳 Karta lojalnościowa:', loyaltyCard);
    console.log('🔑 MPUID:', options.mpuid);
    console.log();
    
    try {
        console.log('📤 Wysyłam zapytanie przez RadSrvClient.calculatePromotions()...\n');
        
        const result = await RadSrvClient.calculatePromotions(cartItems, loyaltyCard, options);
        
        console.log('═══════════════════════════════════════════════════════════════');
        console.log('📥 ODPOWIEDŹ:');
        console.log('═══════════════════════════════════════════════════════════════\n');
        
        if (result.receiptDetails) {
            let totalDiscount = 0;
            
            result.receiptDetails.forEach((item, i) => {
                const discount = parseFloat(item.discount) || parseFloat(item.discountValue) || 0;
                totalDiscount += discount;
                
                console.log(`📦 Produkt ${i+1}:`);
                console.log(`   Nazwa: ${item.prodName}`);
                console.log(`   Cena przed: ${item.price} PLN`);
                console.log(`   Rabat: ${discount > 0 ? '✅' : '❌'} ${discount.toFixed(2)} PLN`);
                console.log(`   Cena po: ${item.value} PLN`);
                if (item.discountText) {
                    console.log(`   💬 "${item.discountText}"`);
                }
                console.log();
            });
            
            console.log('═══════════════════════════════════════════════════════════════');
            console.log(`💰 ŁĄCZNY RABAT: ${totalDiscount.toFixed(2)} PLN`);
            console.log(`💵 DO ZAPŁATY: ${result.receipt[0].value} PLN`);
            
            if (result.onlineRequestId) {
                console.log(`🔑 OnlineRequestId: ${result.onlineRequestId} (do CONFIRM)`);
            }
            console.log('═══════════════════════════════════════════════════════════════\n');
            
            if (totalDiscount > 0) {
                console.log('╔═══════════════════════════════════════════════════════════════╗');
                console.log('║  ✅✅✅ SUKCES! PROMOCJA DZIAŁA W NEXUSIE! ✅✅✅              ║');
                console.log('╚═══════════════════════════════════════════════════════════════╝');
                console.log('\n🎯 Twoja aplikacja Nexus będzie teraz naliczać rabaty poprawnie!');
                console.log('🎯 Każda transakcja z kartą lojalnościową zostanie sprawdzona.');
            } else {
                console.log('╔═══════════════════════════════════════════════════════════════╗');
                console.log('║  ⚠️ BRAK RABATU - SPRAWDŹ LOGI RADSRV                        ║');
                console.log('╚═══════════════════════════════════════════════════════════════╝');
            }
        } else {
            console.log('❌ Brak receiptDetails w odpowiedzi');
            console.log('Pełna odpowiedź:', JSON.stringify(result, null, 2));
        }
        
    } catch (error) {
        console.error('\n💥 BŁĄD:', error.message);
        console.error(error.stack);
    }
}

test();
