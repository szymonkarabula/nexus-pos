/**
 * Test równoległego drukowania i otwierania szuflady
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

// ============ DRUKOWANIE ============
async function printViaCpp(printData, counters) {
    const start = Date.now();
    const payload = JSON.stringify({ printData, counters });
    const tempFile = path.join(os.tmpdir(), `print_${Date.now()}.json`);
    fs.writeFileSync(tempFile, payload, 'utf8');
    
    const cppExe = path.join(__dirname, 'backend', 'paragon_niefiskalny_cpp.exe');
    
    return new Promise((resolve) => {
        const child = spawn(cppExe, [tempFile], { windowsHide: true });
        child.on('close', (code) => {
            try { fs.unlinkSync(tempFile); } catch(e) {}
            resolve({ success: code === 0, duration: Date.now() - start, operation: 'print' });
        });
    });
}

// ============ SZUFLADA ============
async function openDrawer(printerName) {
    const start = Date.now();
    const drawerFast = require('./backend/open_drawer_fast.js');
    const result = await drawerFast.openDrawerFast(printerName);
    return { ...result, duration: Date.now() - start, operation: 'drawer' };
}

// ============ TESTY ============
async function main() {
    const printerName = 'XP-80C (copy 1)';
    
    const printData = {
        transaction: {
            timestamp: new Date().toISOString(),
            isFiscal: false,
            totalAmount: 25.99,
            items: [
                { product: { Nazwa: 'Produkt testowy', Cena_Brutto_Calculated: 25.99, Stawka_VAT: 23 }, quantity: 1 }
            ],
            paymentDetails: { paymentType: 'cash' },
            cashierName: 'Kasjer'
        },
        settings: {
            selectedPrinter: printerName,
            fiscal: { companyData: { name: 'TESTOWA FIRMA', nip: '123-456-78-90' } }
        }
    };
    const counters = { receiptCounter: 200, fiscalReceiptCounter: 0 };

    console.log('================================================================================');
    console.log('TEST SEKWENCYJNY vs RÓWNOLEGŁY');
    console.log('================================================================================\n');

    // ===== TEST 1: SEKWENCYJNIE =====
    console.log('>>> TEST 1: SEKWENCYJNIE (szuflada -> drukowanie)');
    const seqStart = Date.now();
    
    const drawerResult1 = await openDrawer(printerName);
    console.log(`    Szuflada: ${drawerResult1.duration}ms`);
    
    const printResult1 = await printViaCpp(printData, counters);
    console.log(`    Drukowanie: ${printResult1.duration}ms`);
    
    const seqTotal = Date.now() - seqStart;
    console.log(`    RAZEM SEKWENCYJNIE: ${seqTotal}ms\n`);

    // Poczekaj chwilę
    await new Promise(r => setTimeout(r, 2000));

    // ===== TEST 2: RÓWNOLEGLE =====
    console.log('>>> TEST 2: RÓWNOLEGLE (szuflada + drukowanie jednocześnie)');
    const parStart = Date.now();
    
    const [drawerResult2, printResult2] = await Promise.all([
        openDrawer(printerName),
        printViaCpp(printData, { ...counters, receiptCounter: 201 })
    ]);
    
    const parTotal = Date.now() - parStart;
    console.log(`    Szuflada: ${drawerResult2.duration}ms`);
    console.log(`    Drukowanie: ${printResult2.duration}ms`);
    console.log(`    RAZEM RÓWNOLEGLE: ${parTotal}ms\n`);

    // ===== PODSUMOWANIE =====
    console.log('================================================================================');
    console.log('PODSUMOWANIE');
    console.log('================================================================================');
    console.log(`Sekwencyjnie: ${seqTotal}ms`);
    console.log(`Równolegle:   ${parTotal}ms`);
    console.log(`Oszczędność:  ${seqTotal - parTotal}ms (${Math.round((1 - parTotal/seqTotal) * 100)}% szybciej)`);
    console.log('================================================================================\n');
}

main().catch(console.error);
