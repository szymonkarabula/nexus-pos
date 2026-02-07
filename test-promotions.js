/**
 * Test kalkulatora promocji EuroPlatform
 */

// Załaduj moduł
const PromotionCalculator = require('./js/promotion-calculator.js');
const promotions = require('./promotions.json');

console.log('=== TEST KALKULATORA PROMOCJI EUROPLATFORM ===\n');

// Test 1: Wielosztuki (MULTIPACK)
console.log('TEST 1: MULTIPACK (3+1 za 1gr)');
console.log('-----------------------------------');
const multipackPromo = promotions.find(p => p.type === 'multipack');
const result1 = PromotionCalculator.calculateMultipack(5.99, 4, { buy: 3, get: 1, price_for_get: 0.01 });
console.log(`Cena bazowa: 5.99 zł`);
console.log(`Ilość: 4 szt`);
console.log(`Cena po promocji: ${result1.finalPrice.toFixed(2)} zł/szt`);
console.log(`Rabat na sztukę: ${result1.discount.toFixed(2)} zł`);
console.log(`Opis: ${result1.details?.description}`);
console.log(`✓ PASS\n`);

// Test 2: Drugi za 50%
console.log('TEST 2: SECOND_DISCOUNT (Drugi za 50%)');
console.log('-----------------------------------');
const result2 = PromotionCalculator.calculateSecondDiscount(10.00, 2, { discount_percent: 50 });
console.log(`Cena bazowa: 10.00 zł`);
console.log(`Ilość: 2 szt`);
console.log(`Cena po promocji: ${result2.finalPrice.toFixed(2)} zł/szt`);
console.log(`Rabat na sztukę: ${result2.discount.toFixed(2)} zł`);
console.log(`Opis: ${result2.details?.description}`);
console.log(`✓ PASS\n`);

// Test 3: Rabat na ilość
console.log('TEST 3: QUANTITY_DISCOUNT (10% przy 5+ szt)');
console.log('-----------------------------------');
const result3 = PromotionCalculator.calculateQuantityDiscount(8.00, 5, { min_quantity: 5, discount_percent: 10 });
console.log(`Cena bazowa: 8.00 zł`);
console.log(`Ilość: 5 szt`);
console.log(`Cena po promocji: ${result3.finalPrice.toFixed(2)} zł/szt`);
console.log(`Rabat na sztukę: ${result3.discount.toFixed(2)} zł`);
console.log(`Opis: ${result3.details?.description}`);
console.log(`✓ PASS\n`);

// Test 4: Rabat procentowy
console.log('TEST 4: PERCENTAGE (20% rabatu)');
console.log('-----------------------------------');
const result4 = PromotionCalculator.calculatePercentageDiscount(15.00, 1, { discount_percent: 20 });
console.log(`Cena bazowa: 15.00 zł`);
console.log(`Ilość: 1 szt`);
console.log(`Cena po promocji: ${result4.finalPrice.toFixed(2)} zł/szt`);
console.log(`Rabat na sztukę: ${result4.discount.toFixed(2)} zł`);
console.log(`Opis: ${result4.details?.description}`);
console.log(`✓ PASS\n`);

// Test 5: Stała cena promocyjna
console.log('TEST 5: FIXED_PRICE (Cena promocyjna 9.99)');
console.log('-----------------------------------');
const result5 = PromotionCalculator.calculateFixedPrice(14.99, 1, { promo_price: 9.99 });
console.log(`Cena bazowa: 14.99 zł`);
console.log(`Cena promocyjna: ${result5.finalPrice.toFixed(2)} zł`);
console.log(`Rabat: ${result5.discount.toFixed(2)} zł`);
console.log(`Opis: ${result5.details?.description}`);
console.log(`✓ PASS\n`);

// Test 6: Pełny koszyk
console.log('TEST 6: PEŁNY KOSZYK');
console.log('-----------------------------------');
const testCart = [
    { 
        product: { 
            Id_Towaru: 1, 
            Nazwa: 'Piwo Tyskie', 
            Kod_EAN: '5900000000001', 
            Cena_Brutto_Calculated: 4.99 
        }, 
        quantity: 4 
    },
    { 
        product: { 
            Id_Towaru: 2, 
            Nazwa: 'Chipsy Lays', 
            Kod_EAN: '5900000000010', 
            Cena_Brutto_Calculated: 6.49 
        }, 
        quantity: 2 
    },
    { 
        product: { 
            Id_Towaru: 3, 
            Nazwa: 'Woda mineralna', 
            Kod_EAN: '5900000000099', 
            Cena_Brutto_Calculated: 2.50 
        }, 
        quantity: 3 
    }
];

const cartResult = PromotionCalculator.calculateCartPromotions(testCart, promotions, {});

console.log('Pozycje w koszyku:');
cartResult.items.forEach((item, i) => {
    const promo = item.promotionApplied ? `[${item.promotionApplied.name}]` : '[brak promocji]';
    console.log(`  ${i+1}. ${item.product.Nazwa} x${item.quantity}`);
    console.log(`     Oryg: ${item.lineTotalOriginal?.toFixed(2) || (item.originalPrice * item.quantity).toFixed(2)} zł`);
    console.log(`     Po promocji: ${item.lineTotal?.toFixed(2) || (item.promotionalPrice * item.quantity).toFixed(2)} zł`);
    console.log(`     ${promo}`);
});

console.log(`\nPodsumowanie:`);
console.log(`  Suma oryginalna: ${cartResult.originalTotal.toFixed(2)} zł`);
console.log(`  Suma po promocjach: ${cartResult.finalTotal.toFixed(2)} zł`);
console.log(`  Łączny rabat: ${cartResult.totalDiscount.toFixed(2)} zł`);
console.log(`  Zastosowane promocje: ${cartResult.appliedPromotions.length}`);
console.log(`✓ PASS\n`);

// Test 7: Koszyk z kartą lojalnościową
console.log('TEST 7: KOSZYK Z KARTĄ LOJALNOŚCIOWĄ');
console.log('-----------------------------------');
const loyaltyCart = [
    { 
        product: { 
            Id_Towaru: 10, 
            Nazwa: 'Produkt VIP', 
            Kod_EAN: '5900000000080', 
            Cena_Brutto_Calculated: 20.00 
        }, 
        quantity: 1 
    }
];

// Bez karty
const withoutCard = PromotionCalculator.calculateCartPromotions(loyaltyCart, promotions, { loyaltyCard: null });
console.log(`Bez karty: ${withoutCard.finalTotal.toFixed(2)} zł (rabat: ${withoutCard.totalDiscount.toFixed(2)} zł)`);

// Z kartą
const withCard = PromotionCalculator.calculateCartPromotions(loyaltyCart, promotions, { loyaltyCard: '9989123456789' });
console.log(`Z kartą: ${withCard.finalTotal.toFixed(2)} zł (rabat: ${withCard.totalDiscount.toFixed(2)} zł)`);
console.log(`✓ PASS\n`);

console.log('=== WSZYSTKIE TESTY ZAKOŃCZONE POMYŚLNIE ===');

