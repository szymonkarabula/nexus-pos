/**
 * Test wysyłania paragonu bezpośrednio do Edge API
 */

const edgeApiClient = require('../Transakcja/edge-api-client');

const TEST_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';
const MPUID = '737883797084000364990001';

async function testSendReceiptDirect() {
    console.log('🧪 TEST: Wysyłanie paragonu bezpośrednio do Edge API (bez szyfrowania body)');
    
    const receiptData = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        receiptDetails: [
            {
                isReturn: false,
                totalPositions: "1",
                isCancelled: false,
                quantity: "1.0000",
                timestampDate: "2026.01.25",
                vat: "A",
                timestampTime: "14:30:00",
                discount: "0.00",
                isPackage: false,
                prodCode: "TEST",
                prodBarcode: "TEST",
                price: "1.00",
                prodName: "TEST PRODUKT",
                currency: "PLN",
                position: "1",
                value: "1.00",
                receiptNumber: "12345",
                group: "1"
            }
        ],
        receipt: [{
            totalPositions: "1",
            dailyReportNumber: "1",
            timestampDate: "2026.01.25",
            timestampTime: "14:30:00",
            printerId: "TEST_PRINTER",
            printoutNumber: "1",
            currency: "PLN",
            fiscalization: "true",
            value: "1.00",
            cash: "1.00",
            receiptNumber: "12345",
            cardNumber: ""
        }]
    };

    try {
        const response = await edgeApiClient.edgeApiRequest(
            '/v2/receipts/send_receipt',
            receiptData,
            TEST_TOKEN,
            null, // Bez szyfrowania na razie
            true  // Test environment
        );
        console.log('✅ Sukces:', response);
    } catch (error) {
        console.error('❌ Błąd:', error.message);
    }
}

testSendReceiptDirect();
