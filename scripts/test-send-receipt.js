/**
 * Test wysyłania paragonu do RadServ/EuroPlatform
 * Używa tokena z PC POS i endpointu /v2/pos/online/promo/confirm
 */

const https = require('https');
const fs = require('fs');

// Token z PC POS
const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';

// MCUID z tokena PC POS (stanowisko 1, sklep 36499)
const MPUID = '737883797084000364990001';

// Funkcja formatująca datę
function formatDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}.${m}.${d}`;
}

function formatTime(date) {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    const s = String(date.getSeconds()).padStart(2, '0');
    return `${h}:${m}:${s}`;
}

// Tworzenie testowego paragonu
function createTestReceipt() {
    const now = new Date();
    const receiptNumber = String(Date.now()).slice(-6);
    
    return {
        onlineRequestId: parseInt(receiptNumber),
        radId: MPUID,
        receipt: [{
            cardNumber: '',
            cash: '5.99',
            currency: 'PLN',
            dailyReportNumber: '0',
            fiscalization: 'false',  // Paragon niefiskalny (testowy)
            printerId: 'NEXUS-TEST',
            printoutNumber: '0',
            receiptNumber: receiptNumber,
            timestampDate: formatDate(now),
            timestampTime: formatTime(now),
            totalPositions: '1',
            value: '5.99'
        }],
        receiptDetails: [{
            currency: 'PLN',
            discount: '0.00',
            group: '21',
            isCancelled: false,
            isPackage: false,
            isReturn: false,
            position: '1',
            price: '5.99',
            prodBarcode: '5901234123457',
            prodCode: '5901234123457',
            prodName: 'TESTOWY PRODUKT NEXUS',
            quantity: '1.000',
            receiptNumber: receiptNumber,
            timestampDate: formatDate(now),
            timestampTime: formatTime(now),
            totalPositions: '1',
            value: '5.99',
            vat: 'A'
        }],
        terminalUniqueNumber: MPUID
    };
}

// Wysyłanie paragonu
function sendReceipt(receiptData) {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(receiptData);
        
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/pos/online/promo/confirm',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body),
                'Authorization': `Bearer ${TOKEN}`
            },
            rejectUnauthorized: false
        };

        console.log('\n📤 Wysyłanie paragonu do RadServ...');
        console.log('   Endpoint: /v2/pos/online/promo/confirm');
        console.log('   MPUID:', MPUID);
        console.log('   Kwota:', receiptData.receipt[0].value, 'PLN');
        console.log('   Produkt:', receiptData.receiptDetails[0].prodName);
        console.log('   Data:', receiptData.receipt[0].timestampDate, receiptData.receipt[0].timestampTime);
        
        const req = https.request(options, (res) => {
            let data = '';
            
            res.on('data', chunk => data += chunk);
            
            res.on('end', () => {
                console.log(`\n📊 Odpowiedź RadServ: ${res.statusCode} ${res.statusMessage}`);
                
                if (res.statusCode === 200) {
                    console.log('✅ PARAGON WYSŁANY POMYŚLNIE!');
                    try {
                        const json = JSON.parse(data);
                        console.log('   Odpowiedź:', JSON.stringify(json, null, 2));
                        resolve(json);
                    } catch (e) {
                        console.log('   Odpowiedź (raw):', data);
                        resolve(data);
                    }
                } else if (res.statusCode === 499) {
                    console.log('❌ Błąd 499: Token nie znaleziony');
                    console.log('   Odpowiedź:', data);
                    reject(new Error('Token nie znaleziony (499)'));
                } else if (res.statusCode === 498) {
                    console.log('❌ Błąd 498: Nieprawidłowy token');
                    console.log('   Odpowiedź:', data);
                    reject(new Error('Nieprawidłowy token (498)'));
                } else {
                    console.log('❌ Błąd HTTP', res.statusCode);
                    console.log('   Odpowiedź:', data);
                    reject(new Error(`HTTP ${res.statusCode}: ${data}`));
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

// Sprawdzenie statusu przed wysłaniem
function checkStatus() {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/mp/status',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${TOKEN}`
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    resolve(JSON.parse(data));
                } else {
                    reject(new Error(`Status check failed: ${res.statusCode}`));
                }
            });
        });

        req.on('error', reject);
        req.write('{}');
        req.end();
    });
}

// Main
async function main() {
    console.log('🧪 TEST WYSYŁANIA PARAGONU DO EUROPLATFORM');
    console.log('==========================================\n');
    
    try {
        // 1. Sprawdź status
        console.log('1️⃣ Sprawdzanie statusu RadServ...');
        const status = await checkStatus();
        console.log('   ✅ RadServ działa');
        console.log('   Wersja:', status.version);
        console.log('   Uptime:', status.uptime);
        console.log('   Oczekujące paragony:', status.number_of_pending_receipts || 0);
        
        // 2. Utwórz i wyślij paragon
        console.log('\n2️⃣ Tworzenie testowego paragonu...');
        const receipt = createTestReceipt();
        
        console.log('\n3️⃣ Wysyłanie paragonu...');
        const result = await sendReceipt(receipt);
        
        // 3. Sprawdź status ponownie
        console.log('\n4️⃣ Sprawdzanie statusu po wysłaniu...');
        const statusAfter = await checkStatus();
        console.log('   Oczekujące paragony:', statusAfter.number_of_pending_receipts || 0);
        
        console.log('\n==========================================');
        console.log('✅ TEST ZAKOŃCZONY POMYŚLNIE!');
        console.log('\n📋 Sprawdź w panelu EuroPlatform czy paragon się pojawił:');
        console.log('   https://panel.europlatform.pl');
        
    } catch (error) {
        console.error('\n==========================================');
        console.error('❌ TEST ZAKOŃCZONY BŁĘDEM:', error.message);
        process.exit(1);
    }
}

main();
