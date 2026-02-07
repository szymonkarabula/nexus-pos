#!/usr/bin/env node
/**
 * Test wysyłania paragonu przez RadServ Proxy
 * 
 * Użycie:
 *   node test-europlatform-proxy.js [IP_RADSERV]
 * 
 * Przykład:
 *   node test-europlatform-proxy.js 192.168.1.100
 */

const { EuroPlatformProxy } = require('../js/europlatform-proxy.js');

// Konfiguracja - ZMIEŃ NA IP SERWERA Z PC POS!
const RADSERV_HOST = process.argv[2] || '192.168.1.100';

const config = {
    radservHost: RADSERV_HOST,
    radservPort: 10443,
    mpuid: '737883797084000364990001',
    printerId: 'EBT2101695501',
    onlineRequestId: 100
};

console.log('╔═══════════════════════════════════════════════════════════╗');
console.log('║  🧪 TEST WYSYŁANIA PARAGONU PRZEZ RADSERV PROXY          ║');
console.log('╚═══════════════════════════════════════════════════════════╝\n');

console.log(`RadServ Host: ${config.radservHost}`);
console.log(`MPUID: ${config.mpuid}`);
console.log(`Printer ID: ${config.printerId}\n`);

async function runTest() {
    const proxy = new EuroPlatformProxy(config);
    
    // Test 1: Sprawdź połączenie
    console.log('=== TEST 1: Sprawdzanie połączenia ===\n');
    const connectionResult = await proxy.checkConnection();
    
    if (!connectionResult.success) {
        console.error('\n❌ Nie można połączyć się z RadServ!');
        console.error(`   Błąd: ${connectionResult.error}`);
        console.error('\nSprawdź:');
        console.error('1. Czy RadServ działa na serwerze PC POS');
        console.error('2. Czy port 10443 jest otwarty w firewall');
        console.error('3. Czy config2.json ma "address": "0.0.0.0"');
        console.error('4. Czy podałeś poprawne IP serwera');
        process.exit(1);
    }
    
    // Test 2: Wyślij przykładowy paragon
    console.log('\n=== TEST 2: Wysyłanie przykładowego paragonu ===\n');
    
    const testReceipt = {
        receiptNumber: Math.floor(Math.random() * 10000),
        dailyReportNumber: 552,
        printoutNumber: 30000 + Math.floor(Math.random() * 1000),
        totalValue: 25.50,
        cashPaid: 25.50,
        items: [
            {
                name: 'CHLEB PSZENNY 500G',
                code: '001',
                barcode: '5901234567890',
                quantity: 1,
                price: 5.50,
                vat: 'C'
            },
            {
                name: 'MLEKO 2% 1L',
                code: '002',
                barcode: '5901234567891',
                quantity: 2,
                price: 4.50,
                vat: 'C'
            },
            {
                name: 'MASLO 200G',
                code: '003',
                barcode: '5901234567892',
                quantity: 1,
                price: 11.00,
                vat: 'C'
            }
        ]
    };
    
    console.log('Paragon testowy:');
    console.log(`  Numer: ${testReceipt.receiptNumber}`);
    console.log(`  Pozycji: ${testReceipt.items.length}`);
    console.log(`  Suma: ${testReceipt.totalValue.toFixed(2)} PLN\n`);
    
    const result = await proxy.sendReceipt(testReceipt);
    
    if (result.success) {
        console.log('\n╔═══════════════════════════════════════════════════════════╗');
        console.log('║  ✅ SUKCES! Paragon wysłany do EuroPlatform!              ║');
        console.log('╚═══════════════════════════════════════════════════════════╝');
        console.log(`\nOnline Request ID: ${result.onlineRequestId}`);
    } else {
        console.log('\n╔═══════════════════════════════════════════════════════════╗');
        console.log('║  ❌ BŁĄD! Paragon nie został wysłany                      ║');
        console.log('╚═══════════════════════════════════════════════════════════╝');
        console.log(`\nBłąd: ${result.message}`);
    }
}

runTest().catch(console.error);
