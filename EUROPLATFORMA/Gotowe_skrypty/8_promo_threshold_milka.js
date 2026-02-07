const { runPromoTest } = require('./test_utils');

/**
 * SKRYPT 8: Test Promocji "PromoMix" - CZEKOLADA MILKA
 * Zasada: Kup 2 sztuki, cena 15.99 zł/szt.
 * Testujemy 2 sztuki tego samego EANu (wysoka wartość).
 */

const items = [
    {
        name: "CZEK.MILKA CHOCO BISQUIT 300g",
        ean: "7622200009084",
        quantity: "2.000",
        price: "21.99" // Cena regularna wyższa niż promocyjna
    }
];

runPromoTest("PromoMix Milka (2 sztuki tego samego)", items);
