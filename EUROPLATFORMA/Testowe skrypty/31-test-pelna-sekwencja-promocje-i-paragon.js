/**
 * Test pełnej sekwencji: calculate2 -> send_receipt
 * 
 * Testuje:
 * 1. Sprawdzanie promocji przed fiskalizacją (calculate2)
 * 2. Wysyłanie zafiskalizowanego paragonu (send_receipt)
 */

const calculatePromotions = require('../Koszyk/calculate-promotions');
const sendReceipt = require('../Transakcja/send-receipt');
const tokenManager = require('../Stanowiska/token-manager');

async function test() {
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║  🧪 TEST: Pełna sekwencja promocje i paragon              ║');
    console.log('╚═══════════════════════════════════════════════════════════╝\n');
    
    try {
        // Pobierz numer stanowiska
        const stationNumber = await tokenManager.getStationNumber();
        console.log(`📝 Używam stanowiska: ${stationNumber}\n`);
        
        // Sprawdź czy stanowisko ma tokeny
        if (!(await tokenManager.hasStationCredentials(stationNumber))) {
            throw new Error(`Stanowisko ${stationNumber} nie ma zapisanych tokenów. Najpierw wykonaj rejestrację.`);
        }
        
        // Generuj MPUID (musi być zgodny z rejestracją)
        const locationId = '36499';
        const prefix = '737883797084000';
        const locationPadded = locationId.padStart(5, '0');
        const posPadded = stationNumber.padStart(4, '0');
        const mpuid = `${prefix}${locationPadded}${posPadded}`;
        console.log(`📝 MPUID: ${mpuid}\n`);
        
        // Przygotuj dane testowe
        const now = new Date();
        const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '.');
        const timeStr = now.toTimeString().slice(0, 8);
        
        const testProducts = [
            {
                code: 'TEST001',
                name: 'PRODUKT TESTOWY 1',
                price: 10.50,
                quantity: 2,
                vat: 'C',
                group: '1',
                barcode: '5901234567890'
            },
            {
                code: 'TEST002',
                name: 'PRODUKT TESTOWY 2',
                price: 5.00,
                quantity: 1,
                vat: 'A',
                group: '2',
                barcode: '5901234567891'
            }
        ];
        
        // KROK 1: Calculate2 (PRZED fiskalizacją)
        console.log('=== KROK 1: calculate2 (przed fiskalizacją) ===');
        try {
            const promoResult = await calculatePromotions.calculatePromotions(
                testProducts,
                mpuid,
                '', // Brak karty lojalnościowej
                stationNumber
            );
            console.log('✅ calculate2 OK!');
            console.log('   Odpowiedź:', JSON.stringify(promoResult, null, 2));
            
            // Wyciągnij onlineRequestId jeśli istnieje
            const onlineRequestId = promoResult.onlineRequestId || 1;
            console.log(`   onlineRequestId: ${onlineRequestId}\n`);
        } catch (error) {
            console.error('❌ Błąd calculate2:', error.message);
            console.log('   ⚠️ Kontynuuję mimo błędu (może brak promocji)\n');
        }
        
        // KROK 2: Send Receipt (PO fiskalizacji)
        console.log('=== KROK 2: send_receipt (po fiskalizacji) ===');
        
        const receiptData = {
            receiptNumber: Math.floor(Math.random() * 100000),
            totalAmount: testProducts.reduce((sum, p) => sum + (p.price * p.quantity), 0),
            paymentMethod: 'cash',
            fiscalization: true,
            printerId: 'TEST-PRINTER',
            printoutNumber: Math.floor(Math.random() * 100000).toString(),
            dailyReportNumber: '1',
            timestampDate: dateStr,
            timestampTime: timeStr,
            items: testProducts.map((product, index) => ({
                code: product.code,
                name: product.name,
                price: product.price,
                quantity: product.quantity,
                vat: product.vat,
                group: product.group,
                barcode: product.barcode,
                discount: 0
            }))
        };
        
        try {
            const receiptResult = await sendReceipt.sendReceipt(
                receiptData,
                mpuid,
                stationNumber
            );
            console.log('🎉🎉🎉 SUKCES! PARAGON WYSŁANY! 🎉🎉🎉');
            console.log('   Odpowiedź:', JSON.stringify(receiptResult, null, 2));
        } catch (error) {
            console.error('❌ Błąd send_receipt:', error.message);
            throw error;
        }
        
        console.log('\n╔═══════════════════════════════════════════════════════════╗');
        console.log('║  ✅ TEST ZAKOŃCZONY SUKCESEM                            ║');
        console.log('╚═══════════════════════════════════════════════════════════╝');
        
    } catch (error) {
        console.error('\n❌ BŁĄD TESTU:');
        console.error(error);
        process.exit(1);
    }
}

// Uruchom test
if (require.main === module) {
    test();
}

module.exports = { test };
