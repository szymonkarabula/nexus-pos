const https = require('https');
const fs = require('fs');

const LOCATION_ID = "36499";
const PIN = "399975";
const POS_NUM = "22"; // Stanowisko 22 (istniejące)
const MPUID = `676773000000000${LOCATION_ID}00${POS_NUM}`; // CCI prefix (zgodny z obecnym)

console.log("=".repeat(60));
console.log("  PEŁNY TEST DWUETAPOWY: CALCULATE -> CONFIRM");
console.log("=".repeat(60));
console.log(`  Location ID: ${LOCATION_ID}`);
console.log(`  POS Number: ${POS_NUM}`);
console.log(`  MPUID: ${MPUID}`);
console.log("=".repeat(60));
console.log("");

function request(path, method, body, contentType = 'application/json') {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: path,
            method: method,
            headers: { 
                'Content-Type': contentType
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                console.log(`\n${method} ${path}`);
                console.log(`   Status: ${res.statusCode}`);
                if (data.length < 500) {
                    console.log(`   Body: ${data}`);
                } else {
                    console.log(`   Body: ${data.substring(0, 200)}...`);
                }
                resolve({ statusCode: res.statusCode, body: data });
            });
        });

        req.on('error', (e) => reject(e));
        if (body) {
            if (typeof body === 'string') {
                req.write(body);
            } else {
                req.write(JSON.stringify(body));
            }
        }
        req.end();
    });
}

async function main() {
    console.log("🔄 KROK 1: Rejestracja POS w RadServ...\n");
    
    const regResult = await request('/v2/auth/registration', 'POST', {
        mp_vendor_code: "CCI",
        mpuid: MPUID,
        location_id: LOCATION_ID,
        source: "rad3",
        pin: PIN
    });

    if (regResult.statusCode !== 200 && regResult.statusCode !== 201) {
        if (regResult.statusCode === 494) {
            console.log("\n⚠️ POS już zarejestrowany (494). Próbuję użyć istniejącego tokena...");
            try {
                if (fs.existsSync('pos21_token.json')) {
                    const savedToken = JSON.parse(fs.readFileSync('pos21_token.json', 'utf8'));
                    console.log("   ✅ Załadowano token z pos21_token.json");
                    // Kontynuujemy z załadowanym tokenem (chociaż w tym skrypcie token nie jest jawnie używany w requestach,
                    // bo RadServ zarządza nim wewnętrznie dla danego MPUID, ale warto go mieć).
                } else {
                    console.log("   ❌ Brak pliku pos21_token.json");
                }
            } catch (e) {
                console.log("   ❌ Błąd odczytu tokena:", e.message);
            }
        } else {
            console.log("\n❌ Rejestracja nieudana. Sprawdzam status diagnostyki...");
            // Check diagnostics
            await request('/menu/diagnostics', 'GET', null);
            return;
        }
    } else {
        console.log("\n✅ Rejestracja udana!");
        try {
            const tokenData = JSON.parse(regResult.body);
            fs.writeFileSync('pos21_token.json', JSON.stringify(tokenData, null, 2));
            console.log("   Token zapisany do pos21_token.json");
        } catch (e) {
            console.log("   Błąd parsowania odpowiedzi rejestracji");
        }
    }

    // Poczekaj chwilę na propagację
    if (regResult.statusCode === 200 || regResult.statusCode === 201) {
        await new Promise(r => setTimeout(r, 2000));
    }

    console.log("\n🔄 KROK 2: Wysyłanie diagnostyki...\n");
    
    const diagResult = await request('/v2/mp/diagnostics', 'POST', {
        radId: MPUID,
        diagnostics: {
            mp_vendor_code: "INSFT",
            mp_ver: "3.5.2",
            pos_ver: "3.5.2",
            mp_firmware_ver: "3.5.2",
            mp_firmware_sub_ver: "1",
            last_receipt_no: "0",
            location_id: LOCATION_ID,
            nip: "9451570046"
        }
    });

    await new Promise(r => setTimeout(r, 1000));

    console.log("\n🔄 KROK 3: CALCULATE (obliczanie promocji)...\n");
    
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '.');
    const timeStr = now.toTimeString().split(' ')[0];
    
    const calculatePayload = {
        radId: MPUID,
        receipt: [{
            cardNumber: "",
            cash: "0.00",
            currency: "PLN",
            dailyReportNumber: "0",
            printerId: "",
            printoutNumber: "0",
            receiptNumber: "1",
            timestampDate: dateStr,
            timestampTime: timeStr,
            totalPositions: "1",
            value: "12.99"
        }],
        receiptDetails: [{
            currency: "PLN",
            discount: "0.00",
            group: "16",
            isCancelled: false,
            isPackage: false,
            isReturn: false,
            position: "1",
            price: "12.99",
            prodBarcode: "5900000000001",
            prodCode: "5900000000001",
            prodName: "NEXUS TEST PRODUCT",
            quantity: "1.000",
            receiptNumber: "1",
            value: "12.99",
            vat: "C"
        }],
        terminalUniqueNumber: MPUID
    };

    const calcResult = await request('/v2/pos/online/promo/calculate2', 'POST', calculatePayload);
    
    let onlineRequestId = 1;
    if (calcResult.statusCode === 200) {
        try {
            const calcData = JSON.parse(calcResult.body);
            if (calcData.onlineRequestId) {
                onlineRequestId = calcData.onlineRequestId;
                console.log(`   ✅ Otrzymano onlineRequestId: ${onlineRequestId}`);
            }
        } catch (e) {
            console.log("   ⚠️ Nie można sparsować odpowiedzi calculate");
        }
    }

    await new Promise(r => setTimeout(r, 1000));

    console.log("\n🔄 KROK 4: CONFIRM (potwierdzenie paragonu)...\n");
    
    const confirmPayload = {
        onlineRequestId: onlineRequestId,
        radId: MPUID,
        receipt: [{
            cardNumber: "",
            cash: "12.99",
            currency: "PLN\t\t2\tkasjer\tPLN 0 12.99\t",
            dailyReportNumber: "600",
            fiscalization: "true",
            printerId: "EBT2101695543",
            printoutNumber: "30001",
            receiptNumber: "1",
            timestampDate: dateStr,
            timestampTime: timeStr,
            totalPositions: "1",
            value: "12.99"
        }],
        receiptDetails: [{
            currency: "PLN",
            discount: "0.00",
            group: "16",
            isCancelled: false,
            isPackage: false,
            isReturn: false,
            position: "1",
            price: "12.99",
            prodBarcode: "5900000000001",
            prodCode: "5900000000001",
            prodName: "NEXUS TEST PRODUCT",
            quantity: "1.000",
            receiptNumber: "1",
            value: "12.99",
            vat: "C"
        }],
        terminalUniqueNumber: MPUID
    };

    const confirmResult = await request('/v2/pos/online/promo/confirm', 'POST', confirmPayload);

    console.log("\n" + "=".repeat(60));
    console.log("  PODSUMOWANIE");
    console.log("=".repeat(60));
    console.log(`  Rejestracja: ${regResult.statusCode === 200 || regResult.statusCode === 201 ? '✅' : '❌'}`);
    console.log(`  Diagnostyka: ${diagResult.statusCode === 200 ? '✅' : '❌'}`);
    console.log(`  Calculate:   ${calcResult.statusCode === 200 ? '✅' : '❌'}`);
    console.log(`  Confirm:     ${confirmResult.statusCode === 200 ? '✅' : '❌'}`);
    console.log("=".repeat(60));
    
    if (confirmResult.statusCode === 200) {
        console.log("\n🎉 SUKCES! Paragon wysłany przez RadServ!");
        console.log("   Sprawdź EuroPlatform: https://panel.europlatform.pl/reports/diagnostics");
    }
}

main().catch(console.error);
