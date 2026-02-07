const { runPromoTest } = require('./test_utils');

/**
 * SKRYPT 9: Test Promocji "PromoMix" - WAFEL PRINCE POLO XXL
 * Zasada: Kup 5 sztuk, cena 1.99 zł/szt.
 * Testujemy 5 sztuk (mix EANów).
 */

const items = [
    {
        name: "WAFEL PRINCE POLO ORZECH",
        ean: "7622202314629",
        quantity: "3.000",
        price: "2.50"
    },
    {
        name: "WAFEL PRINCE POLO CLASSIC",
        ean: "7622202314698",
        quantity: "2.000",
        price: "2.50"
    }
];

runPromoTest("PromoMix Prince Polo (5 sztuk mix)", items);
