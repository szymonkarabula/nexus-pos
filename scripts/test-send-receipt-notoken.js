/**
 * Test wysyłania paragonu BEZ tokena (lokalny RadServ może nie wymagać)
 */

const https = require('https');

// MCUID z lokalnego RadServ (stanowisko 6, sklep 36499)
const MPUID = '676773000000000364990006';

function formatDate(date) {
    return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`;
}

function formatTime(date) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
}

function createTestReceipt() {
    const now = new Date();
    const receiptNumber = String(Date.now()).slice(-6);
    
    return {
        onlineRequestId: parseInt(receiptNumber),
        radId: MPUID,
        receipt: [{
            cardNumber: '',
            cash: '7.49',
            currency: 'PLN',
            dailyReportNumber: '0',
            fiscalization: 'false',
            printerId: 'NEXUS-TEST',
            printoutNumber: '0',
            receiptNumber: receiptNumber,
            timestampDate: formatDate(now),
            timestampTime: formatTime(now),
            totalPositions: '1',
            value: '7.49'
        }],
        receiptDetails: [{
            currency: 'PLN',
            discount: '0.00',
            group: '21',
            isCancelled: false,
            isPackage: false,
            isReturn: false,
            position: '1',
            price: '7.49',
            prodBarcode: '5901234123457',
            prodCode: '5901234123457',
            prodName: 'TEST NEXUS BEZ TOKENA',
            quantity: '1.000',
            receiptNumber: receiptNumber,
            timestampDate: formatDate(now),
            timestampTime: formatTime(now),
            totalPositions: '1',
            value: '7.49',
            vat: 'A'
        }],
        terminalUniqueNumber: MPUID
    };
}

function sendReceipt(receiptData, withToken = false) {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(receiptData);
        
        const headers = {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body)
        };
        
        // Opcjonalnie dodaj token
        if (withToken) {
            headers['Authorization'] = 'Bearer test';
        }
        
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/pos/online/promo/confirm',
            method: 'POST',
            headers: headers,
            rejectUnauthorized: false
        };

        console.log('\n📤 Wysyłanie paragonu do RadServ...');
        console.log('   Endpoint: /v2/pos/online/promo/confirm');
        console.log('   MPUID:', MPUID);
        console.log('   Token:', withToken ? 'TAK' : 'NIE (bez tokena)');
        console.log('   Kwota:', receiptData.receipt[0].value, 'PLN');
        
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                console.log(`\n📊 Odpowiedź: ${res.statusCode}`);
                
                if (res.statusCode === 200) {
                    console.log('✅ SUKCES!');
                    resolve({ success: true, data });
                } else {
                    console.log('❌ Błąd:', res.statusCode);
                    console.log('   Odpowiedź:', data.substring(0, 200));
                    resolve({ success: false, status: res.statusCode, data });
                }
            });
        });

        req.on('error', (e) => {
            console.error('❌ Błąd połączenia:', e.message);
            reject(e);
        });

        req.write(body);
        req.end();
    });
}

async function main() {
    console.log('🧪 TEST PARAGONU Z POPRAWNYM MCUID (lokalny RadServ)');
    console.log('=====================================================');
    console.log('Lokalny MCUID:', MPUID);
    console.log('');
    
    const receipt = createTestReceipt();
    
    // Test 1: Bez tokena
    console.log('\n--- TEST 1: Bez tokena ---');
    const result1 = await sendReceipt(receipt, false);
    
    if (!result1.success) {
        // Test 2: Z pustym tokenem
        console.log('\n--- TEST 2: Próba z endpoint send_receipt ---');
        await testSendReceiptEndpoint(receipt);
    }
}

function testSendReceiptEndpoint(receiptData) {
    return new Promise((resolve) => {
        const body = JSON.stringify(receiptData);
        
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/pos/online/receipts/send_receipt',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body)
            },
            rejectUnauthorized: false
        };

        console.log('\n📤 Próba z /v2/pos/online/receipts/send_receipt...');
        
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                console.log(`📊 Odpowiedź: ${res.statusCode}`);
                if (res.statusCode === 200) {
                    console.log('✅ SUKCES!');
                } else {
                    console.log('❌ Błąd:', data.substring(0, 200));
                }
                resolve();
            });
        });

        req.on('error', (e) => {
            console.error('❌ Błąd:', e.message);
            resolve();
        });

        req.write(body);
        req.end();
    });
}

main();
