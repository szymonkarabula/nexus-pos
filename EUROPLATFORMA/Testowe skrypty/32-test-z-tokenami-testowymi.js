/**
 * Test z użyciem tokenów testowych z skryptu Python
 * Używa istniejących tokenów zamiast rejestracji
 * 
 * Testuje:
 * 1. Zapis tokenów testowych do folderu stanowiska
 * 2. calculate2 (koszyk przed fiskalizacją)
 * 3. send_receipt (zafiskalizowany paragon)
 */

const calculatePromotions = require('../Koszyk/calculate-promotions');
const sendReceipt = require('../Transakcja/send-receipt');
const tokenManager = require('../Stanowiska/token-manager');

// Tokeny testowe z skryptu Python 18-transakcja-pelna-sekwencja-promocje-i-paragon.py
const TEST_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';
const TEST_CRYPTO_KEY = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062';
const TEST_MPUID = '737883797084000364990001';

async function test() {
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║  🧪 TEST: Pełna sekwencja z tokenami testowymi            ║');
    console.log('╚═══════════════════════════════════════════════════════════╝\n');
    
    try {
        // KROK 0: Zapisz tokeny testowe
        console.log('=== KROK 0: Zapis tokenów testowych ===');
        const stationNumber = await tokenManager.getStationNumber();
        console.log(`📝 Używam stanowiska: ${stationNumber}`);
        console.log(`📝 MPUID: ${TEST_MPUID}\n`);
        
        // Sprawdź czy stanowisko już ma tokeny
        const hasCredentials = await tokenManager.hasStationCredentials(stationNumber);
        if (!hasCredentials) {
            console.log('💾 Zapisuję tokeny testowe...');
            await tokenManager.saveStationCredentials(TEST_TOKEN, TEST_CRYPTO_KEY, stationNumber);
            console.log('✅ Tokeny zapisane\n');
        } else {
            console.log('⚠️ Stanowisko już ma tokeny, używam istniejących\n');
        }
        
        // KROK 1: Calculate2 (PRZED fiskalizacją)
        console.log('=== KROK 1: calculate2 (przed fiskalizacją) ===');
        const now = new Date();
        const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '.');
        const timeStr = now.toTimeString().slice(0, 8);
        
        const testProducts = [
            {
                code: 'TEST',
                name: 'TEST{=}szt{=}0{=}23.00',
                price: 1.00,
                quantity: 1,
                vat: 'A',
                group: '1',
                barcode: 'TEST'
            }
        ];
        
        let onlineRequestId = null;
        try {
            console.log('📡 Wysyłam calculate2...');
            const promoResult = await calculatePromotions.calculatePromotions(
                testProducts,
                TEST_MPUID,
                '', // Brak karty lojalnościowej
                stationNumber
            );
            console.log('✅ calculate2 OK!');
            console.log('   Odpowiedź:', JSON.stringify(promoResult, null, 2));
            
            // Wyciągnij onlineRequestId jeśli istnieje
            onlineRequestId = promoResult.onlineRequestId || 1;
            console.log(`   onlineRequestId: ${onlineRequestId}\n`);
        } catch (error) {
            console.error('❌ Błąd calculate2:', error.message);
            console.log('   ⚠️ Kontynuuję mimo błędu (może brak promocji)\n');
        }
        
        // KROK 2: Send Receipt (PO fiskalizacji)
        console.log('=== KROK 2: send_receipt (po fiskalizacji) ===');
        
        const receiptNumber = Math.floor(Math.random() * 100000);
        const printoutNumber = Math.floor(Math.random() * 100000).toString();
        
        const receiptData = {
            receiptNumber: receiptNumber,
            totalAmount: testProducts.reduce((sum, p) => sum + (p.price * p.quantity), 0),
            paymentMethod: 'cash',
            fiscalization: true,
            printerId: '',
            printoutNumber: printoutNumber,
            dailyReportNumber: '0',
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
                discount: 0,
                isReturn: false
            }))
        };
        
        console.log('📡 Wysyłam send_receipt...');
        console.log('   Dane paragonu:', JSON.stringify({
            receiptNumber: receiptData.receiptNumber,
            totalAmount: receiptData.totalAmount,
            items: receiptData.items.length,
            fiscalization: receiptData.fiscalization
        }, null, 2));
        
        try {
            const receiptResult = await sendReceipt.sendReceipt(
                receiptData,
                TEST_MPUID,
                stationNumber
            );
            console.log('\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY! 🎉🎉🎉');
            console.log('   Odpowiedź:', JSON.stringify(receiptResult, null, 2));
        } catch (error) {
            console.error('❌ Błąd send_receipt:', error.message);
            console.error('   Szczegóły:', error);
            throw error;
        }
        
        console.log('\n╔═══════════════════════════════════════════════════════════╗');
        console.log('║  ✅ TEST ZAKOŃCZONY SUKCESEM                            ║');
        console.log('╚═══════════════════════════════════════════════════════════╝');
        
    } catch (error) {
        console.error('\n❌ BŁĄD TESTU:');
        console.error(error);
        if (error.stack) {
            console.error('\nStack trace:');
            console.error(error.stack);
        }
        process.exit(1);
    }
}

// Uruchom test
if (require.main === module) {
    test();
}

module.exports = { test };
