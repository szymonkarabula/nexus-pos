/**
 * Test pomiaru czasu drukowania - bezpośredni spawn C++
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

async function printViaCpp(printData, counters) {
    const startTotal = Date.now();
    
    // Przygotuj dane
    const payload = JSON.stringify({ printData, counters });
    const tempFile = path.join(os.tmpdir(), `print_${Date.now()}.json`);
    
    const startWrite = Date.now();
    fs.writeFileSync(tempFile, payload, 'utf8');
    const writeTime = Date.now() - startWrite;
    
    const cppExe = path.join(__dirname, 'backend', 'paragon_niefiskalny_cpp.exe');
    
    return new Promise((resolve) => {
        const startSpawn = Date.now();
        const child = spawn(cppExe, [tempFile], { windowsHide: true });
        
        let stdout = '';
        let stderr = '';
        
        child.stdout.on('data', (data) => { stdout += data.toString(); });
        child.stderr.on('data', (data) => { stderr += data.toString(); });
        
        child.on('close', (code) => {
            const spawnTime = Date.now() - startSpawn;
            const totalTime = Date.now() - startTotal;
            
            try { fs.unlinkSync(tempFile); } catch(e) {}
            
            resolve({
                success: code === 0,
                timing: {
                    writeFile: writeTime,
                    spawnAndExecute: spawnTime,
                    total: totalTime
                },
                stdout,
                stderr
            });
        });
    });
}

async function main() {
    const printData = {
        transaction: {
            timestamp: new Date().toISOString(),
            isFiscal: false,
            totalAmount: 25.99,
            nonFiscalReceiptNumber: 999,
            items: [
                { product: { Nazwa: 'Test Produkt 1', Cena_Brutto_Calculated: 10.99, Stawka_VAT: 23 }, quantity: 1 },
                { product: { Nazwa: 'Test Produkt 2', Cena_Brutto_Calculated: 15.00, Stawka_VAT: 8 }, quantity: 1 }
            ],
            paymentDetails: { paymentType: 'cash' },
            cashierName: 'Kasjer'
        },
        settings: {
            selectedPrinter: 'XP-80C (copy 1)',
            fiscal: { companyData: { name: 'TESTOWA FIRMA', nip: '123-456-78-90', address: 'ul. Testowa 1' } }
        }
    };
    const counters = { receiptCounter: 100, fiscalReceiptCounter: 0 };

    console.log('=== TEST POMIARU CZASU DRUKOWANIA (bezpośredni C++) ===\n');
    
    const result = await printViaCpp(printData, counters);
    
    console.log('\n=== WYNIK ===');
    console.log('Sukces:', result.success);
    console.log('Czas zapisu pliku:', result.timing.writeFile, 'ms');
    console.log('Czas spawn + wykonanie C++:', result.timing.spawnAndExecute, 'ms');
    console.log('Czas CAŁKOWITY:', result.timing.total, 'ms');
}

main().catch(console.error);
