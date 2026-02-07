const { runPromoTest } = require('./test_utils');

/**
 * SKRYPT 7: Test Promocji "PromoMix" - PIWO ZATECKY
 * Zasada: Kup 3 sztuki, cena 2.89 zł/szt.
 * Testujemy mix różnych EANów z tej samej grupy.
 */

const items = [
    {
        name: "PIWO ZATECKY SVETLY LEZAK",
        ean: "5900014003019",
        quantity: "1.000",
        price: "4.00" // Cena regularna wyższa niż promocyjna
    },
    {
        name: "PIWO ZATECKY 0.0%",
        ean: "5900014003477",
        quantity: "1.000",
        price: "4.00"
    },
    {
        name: "PIWO ZATECKY CERNY",
        ean: "5900014003644",
        quantity: "1.000",
        price: "4.00"
    }
];

runPromoTest("PromoMix Piwo Zatecky (3 różne)", items);
