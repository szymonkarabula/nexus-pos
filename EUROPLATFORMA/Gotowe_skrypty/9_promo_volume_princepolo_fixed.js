const { runPromoTest } = require('./test_utils');

/**
 * SKRYPT 9: Test Promocji "PromoMix" - WAFEL PRINCE POLO XXL (POPRAWIONY)
 * Zasada: Kup 5 sztuk, cena 1.99 zł/szt.
 * Testujemy 5 sztuk tego samego EANu, bo mix nie zadziałał (może EANy z obrazka są inne?)
 * Sprawdzam EANy z obrazka: 7622202314629, 7622202314698
 */

const items = [
    {
        name: "WAFEL PRINCE POLO ORZECH",
        ean: "7622202314629",
        quantity: "5.000", // Wszystkie 5 takie same
        price: "2.50"
    }
];

runPromoTest("PromoMix Prince Polo (5 sztuk takich samych)", items);
