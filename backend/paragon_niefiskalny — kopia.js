const { BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ZMIANA 2: Tworzymy funkcję, którą będziemy eksportować.
// Zwróć uwagę na nowe argumenty: db i counters, których potrzebujemy z pliku main.
async function print(printData, db, counters) {
    return new Promise(async (resolve) => {
        if (!printData || !printData.transaction || !printData.settings) {
            return resolve({ success: false, error: 'Niekompletne dane do wydruku.' });
        }
        
        const { transaction, settings } = printData;
        
        // === POPRAWIONA LOGIKA WYBORU DRUKARKI ===
        // Deklarujemy zmienną 'printerName' tylko RAZ.
        const isFiscal = transaction.isFiscal || false;
        const printerName = isFiscal 
            ? settings.fiscal?.fiscalPrinter // Użyj drukarki fiskalnej
            : settings.selectedPrinter;      // W przeciwnym razie użyj standardowej

        const titleText = isFiscal 
            ? (transaction.originalTxId ? 'KOREKTA DO PARAGONU' : 'PARAGON FISKALNY')
            : 'PARAGON NIEOFISKALNY';
        // === KONIEC POPRAWIONEJ LOGIKI ===

        const printerFont = settings.printerFont || "'Consolas', 'Menlo', 'Courier New', monospace";
        const RECEIPT_WIDTH = settings.printWidth || 44;
        const useBold = settings.useBoldText !== false;

        if (!printerName) {
            const errorMsg = isFiscal 
                ? 'Nie wybrano drukarki fiskalnej w Ustawieniach.' 
                : 'Nie wybrano drukarki paragonowej w Ustawieniach.';
            return resolve({ success: false, error: errorMsg });
        }

               let printWindow, tempFilePath;
try {
    // Zwiększamy liczniki PRZED operacją
    // POPRAWKA: Używamy obiektu `counters`
    counters.receiptCounter++; 
    if (isFiscal) {
        counters.fiscalReceiptCounter++;
    }
            
            let receiptNumberStr = ''; // Numer wydruku (zawsze generowany)
            if (!isFiscal) {
                receiptNumberStr = `W${String(transaction.nonFiscalReceiptNumber).padStart(3, '0')}`;
            }

            // === OSTATECZNA, POPRAWNA LOGIKA GENEROWANIA NUMERU ===
            // Ta zmienna będzie zawierać numer "F..." dla paragonów fiskalnych
            // LUB numer "W..." dla paragonów niefiskalnych.
            const primaryReceiptIdentifier = isFiscal 
    ? `F${String(counters.fiscalReceiptCounter).padStart(5, '0')}` // POPRAWKA
    : receiptNumberStr;

            // Zapisujemy numer fiskalny w obiekcie transakcji tylko wtedy, gdy jest fiskalny
            if (isFiscal && transaction.paymentDetails) {
                transaction.paymentDetails.fiscalReceiptNumber = primaryReceiptIdentifier;
            }
            
            console.log(`[LICZNIKI] Generowanie paragonu: Identyfikator #${primaryReceiptIdentifier}, Wydruk #${receiptNumberStr}`);
            
            const logoConfig = {
                // WKLEJ TUTAJ SWÓJ SKOPIOWANY KOD BASE64
                base64: 'data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBzdGFuZGFsb25lPSJubyI/Pgo8IURPQ1RZUEUgc3ZnIFBVQkxJQyAiLS8vVzNDLy9EVEQgU1ZHIDIwMDEwOTA0Ly9FTiIKICJodHRwOi8vd3d3LnczLm9yZy9UUi8yMDAxL1JFQy1TVkctMjAwMTA5MDQvRFREL3N2ZzEwLmR0ZCI+CjxzdmcgdmVyc2lvbj0iMS4wIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciCiB3aWR0aD0iMjM5LjAwMDAwMHB0IiBoZWlnaHQ9IjE0OC4wMDAwMDBwdCIgdmlld0JveD0iMCAwIDIzOS4wMDAwMDAgMTQ4LjAwMDAwMCIKIHByZXNlcnZlQXNwZWN0UmF0aW89InhNaWRZTWlkIG1lZXQiPgoKPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMC4wMDAwMDAsMTQ4LjAwMDAwMCkgc2NhbGUoMC4xMDAwMDAsLTAuMTAwMDAwKSIKZmlsbD0iIzAwMDAwMCIgc3Ryb2tlPSJub25lIj4KPHBhdGggZD0iTTMxNiAxNDU4IGMtMTkgLTExIC0yMSAtNjkgLTQgLTg2IDkgLTkgNzMgLTEyIDIyNSAtMTIgMTE3IDAgMjEzIC0yCjIxMyAtNSAwIC0zIC01MyAtOTYgLTExOSAtMjA4IC02NSAtMTExIC0xMzAgLTIyNSAtMTQ0IC0yNTMgLTE0IC0yOCAtMzcgLTY1Ci01MSAtODIgLTE1IC0xNiAtMjYgLTMzIC0yNiAtMzYgMCAtNiAtMzM0IC01ODAgLTM5MiAtNjc0IC05IC0xNSAtMTcgLTM0IC0xNwotNDMgLTEgLTIzIDMxIC00OSA2MCAtNDkgMjEgMCA0OSA0MiAyMjIgMzM5IDExMCAxODcgMjA0IDM0NyAyMTAgMzU2IDEwIDEzCjM4IDE1IDE5OCAxMyBsMTg1IC0zIC0xNzcgLTMyNSBjLTk4IC0xNzkgLTE3OCAtMzMwIC0xNzggLTMzNyAtMSAtNiAxMSAtMjEKMjUgLTMyIDI2IC0yMSAzNCAtMjEgNjY1IC0yMSA2MjYgMCA2MzkgMCA2NTkgMjAgMjQgMjQgMjYgNTMgNCA3NCAtMTQgMTQgLTgzCjE2IC02MTAgMTYgLTMyNyAwIC01OTQgMyAtNTk0IDYgMCAzIDczIDE0MCAxNjMgMzA0IGwxNjIgMjk5IDUyNSAzIGM1NjMgMwo1NTcgMyA2MDEgNTQgMjAgMjQgMjU2IDUxOSAyNjQgNTU2IDQgMTUgMCA0MCAtOCA2MCAtOSAxOCAtMTcgNDEgLTE5IDUwIC0zCjE1IC03OCAxNyAtMTAxNSAyMSAtNTcwIDIgLTEwMTkgMCAtMTAyNyAtNXogbTc2OSAtMzYwIGwtMTQzIC0yNjMgLTE4NyAtMwpjLTExNCAtMSAtMTg1IDEgLTE4MyA3IDEgNSA3MCAxMjUgMTUzIDI2NSBsMTQ5IDI1NiAxNzcgMCAxNzcgMCAtMTQzIC0yNjJ6Cm0xMTk1IDI1MCBjMCAtMTggLTIzMiAtNTAxIC0yNDUgLTUxMCAtMTEgLTggLTk3NSAtMTEgLTk3NSAtMyAwIDIgNjQgMTIyIDE0MQoyNjUgbDE0MSAyNjAgNDY5IDAgYzM2OSAwIDQ2OSAtMyA0NjkgLTEyeiIvPgo8L2c+Cjwvc3ZnPgo=',
                
                // ZMIENIAJĄC TĘ WARTOŚĆ, DOPASUJESZ WYSOKOŚĆ LOGO DO TEKSTU
                height: '9.5px' 
            };
const companyData = (settings.fiscal && settings.fiscal.companyData) || {
    name: 'DOMYŚLNA NAZWA FIRMY',
    owner: 'Domyślny Właściciel',
    address: 'Domyślny Adres 123, 00-000 Miasto',
    nip: '000-000-00-00',
    bdo: '000000000',
    bgoNumber: 'EAH 000000000'
};
            
            const formatDate = (date) => new Date(date).toLocaleDateString('pl-PL', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\./g, '-');
            const formatTime = (date) => new Date(date).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
            
             

            // Ta funkcja jest teraz używana głównie dla podsumowań i stopki
            const padLine = (left, right) => {
                const leftStr = String(left);
                const rightStr = String(right);
                const spaces = RECEIPT_WIDTH - leftStr.length - rightStr.length;
                return leftStr + ' '.repeat(Math.max(0, spaces)) + rightStr;
            };

            // Nowa funkcja do formatowania wierszy produktowych
            const formatProductLine = (name, qty, price, total, vatLetter) => {
                const NAME_MAX_WIDTH = 20; 
                const QTY_PRICE_WIDTH = 12;
                let namePart = name.toUpperCase();
                if (namePart.length > NAME_MAX_WIDTH) {
                    namePart = namePart.substring(0, NAME_MAX_WIDTH - 1) + '.';
                }
                // ZMIEŃ NA TĘ WERSJĘ:
const qtyPricePart = `${qty}∗${price.toFixed(2)}`;
                const totalPart = `${total.toFixed(2)}${vatLetter}`;
                const namePadded = namePart.padEnd(NAME_MAX_WIDTH, ' ');
                const qtyPricePadded = qtyPricePart.padEnd(QTY_PRICE_WIDTH, ' ');
                const leftSide = namePadded + '  ' + qtyPricePadded;
                const spaces = RECEIPT_WIDTH - leftSide.length - totalPart.length;
                return leftSide + ' '.repeat(Math.max(0, spaces)) + totalPart;
            };
            
                        const cashierInitials = transaction.cashierName ? transaction.cashierName.slice(0, 2).toUpperCase() : 'KA';

            // --- NOWA LOGIKA: Sprawdzamy, czy to korekta ---
            const isCorrection = !!transaction.originalTxId;
            const titleText = isCorrection ? `KOREKTA DO PARAGONU` : 'PARAGON FISKALNY';
            const originalReceiptInfo = isCorrection ? `<div class="center bold">ORYGINAŁ: ${transaction.originalTxId}</div>` : '';
            // --- KONIEC NOWEJ LOGIKI ---

            // Plik: Main.txt, wewnątrz ipcMain.handle('print-receipt', ...)

      let receiptHtmlContent = `
<!DOCTYPE html><html><head><title>Paragon</title>
<style>
    body { 
        font-family: ${printerFont}; 
        font-size: 11px; line-height: 0.9; margin: 0; padding: 0; width: 78mm; color: #000; }
    .center { text-align: center; }
    .bold { font-weight: ${useBold ? 'bold' : 'normal'}; }
    pre { margin: 0; padding: 0; font-family: inherit; font-size: inherit; white-space: pre-wrap; word-break: break-all; }

</style>
</head>
<body>
    <div class="center">
        ${companyData.name}<br>
        ${companyData.owner}<br>
        ${companyData.address}<br>
        Nr. BDO: ${companyData.bdo}
    </div>
    
<pre>${padLine(`NIP: ${companyData.nip}`, '')}</pre>
<pre>${padLine(formatDate(transaction.timestamp), receiptNumberStr)}</pre>

  
 <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
    <div class="center bold" style="font-size: 1.4em; margin: 0px 0;">${titleText}</div>
    ${originalReceiptInfo}
    <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
<pre>
`;
                        const vatSummary = {};
            const vatLetters = { '23.00': 'A', '8.00': 'B', '5.00': 'C', '0.00': 'D' };
            let totalDiscountValue = 0;
            let totalSurchargeValue = 0;

            // === NOWA, PRZEBUDOWANA PĘTLA Z OBSŁUGĄ WSZYSTKICH TYPÓW POZYCJI ===
            // NOWA, POPRAWNA WERSJA (do wklejenia)

            // === NOWA PĘTLA Z DODANĄ KWOTĄ RABATU/NARZUTU ===
            transaction.items.forEach(item => {
                const p = item.product;
                const priceGrossFinal = p.Cena_Brutto_Calculated;
                const itemTotalGrossFinal = item.quantity * priceGrossFinal;

                // Sprawdzamy, czy to pozycja standardowa, czy specjalna
                if (!p.is_deposit_item && !item.is_return_item) {
                    const vatRateKey = parseFloat(p.Stawka_VAT).toFixed(2);
                    const vatLetter = vatLetters[vatRateKey] || 'E';

                    if (item.original_brutto_price != null) {
                        // --- Przypadek 1: Pozycja z modyfikacją (rabat/narzut) ---
                        const originalTotalGross = item.original_brutto_price * item.quantity;
                        
                        // a) Wyświetl pozycję w ORYGINALNEJ cenie
                        receiptHtmlContent += formatProductLine(p.Nazwa, item.quantity, item.original_brutto_price, originalTotalGross, vatLetter) + '\n';

                        // b) Oblicz kwotę modyfikacji
                        const modificationAmount = itemTotalGrossFinal - originalTotalGross;

                        // c) Przygotuj i wyświetl wcięty wiersz z informacją o modyfikacji i NOWĄ ceną
                        const modTypeString = item.modification_type === 'discount' ? 'RABAT' : 'NARZUT';
                        // KLUCZOWA ZMIANA: Dodajemy kwotę rabatu/narzutu do lewej strony
                        const modLineLeft = `  ${modTypeString} (${item.modification_value}) ${modificationAmount.toFixed(2)}`;
                        
                        const modLineRight = itemTotalGrossFinal.toFixed(2); // NOWA cena
                        receiptHtmlContent += padLine(modLineLeft, modLineRight) + '\n';

                        // === DODAJ TE LINIE, ABY SUMOWAĆ RABATY I NARZUTY ===
                        if (item.modification_type === 'discount') {
                            totalDiscountValue += Math.abs(modificationAmount); // Sumujemy wartość bezwzględną dla rabatu
                        } else if (item.modification_type === 'surcharge') {
                            totalSurchargeValue += modificationAmount; // Sumujemy wartość narzutu
                        }
                        // ====================================================
                        
                    } else {
                        // --- Przypadek 2: Pozycja bez modyfikacji (standardowe wyświetlanie) ---
                        receiptHtmlContent += formatProductLine(p.Nazwa, item.quantity, priceGrossFinal, itemTotalGrossFinal, vatLetter) + '\n';
                    }

                    // Agregacja VAT zawsze bazuje na ostatecznej cenie
                    const vatRate = parseFloat(vatRateKey);
                    const vatAmount = itemTotalGrossFinal * (vatRate / 100);

                    if (!vatSummary[vatRateKey]) {
                        vatSummary[vatRateKey] = { gross: 0, vat: 0, letter: vatLetter, rate: vatRateKey };
                    }
                    vatSummary[vatRateKey].gross += itemTotalGrossFinal;
                    vatSummary[vatRateKey].vat += vatAmount;

                } else {
                    // --- Logika dla kaucji i zwrotów (bez zmian) ---
                    let displayName = p.Nazwa.toUpperCase();
                    receiptHtmlContent += padLine(displayName, itemTotalGrossFinal.toFixed(2)) + '\n';
                }
            });

            receiptHtmlContent += `</pre>
    <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
    <div class="bold"><pre>${padLine('RAZEM', `PLN ${transaction.totalAmount.toFixed(2)}`)}</pre></div>
`;
            if (totalDiscountValue > 0.005) { // Dodaj niewielki margines dla porównania float
                receiptHtmlContent += `<pre>${padLine('W TYM RABATY', `-${totalDiscountValue.toFixed(2)}`)}</pre>`;
            }
            if (totalSurchargeValue > 0.005) { // Dodaj niewielki margines dla porównania float
                receiptHtmlContent += `<pre>${padLine('W TYM NARZUTY', `+${totalSurchargeValue.toFixed(2)}`)}</pre>`;
            }

            receiptHtmlContent += `<pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
<pre>
`;
            // NOWA, POPRAWNA WERSJA (do wklejenia)
            Object.values(vatSummary).sort((a,b) => a.letter.localeCompare(b.letter)).forEach(summary => {
                // Składamy pierwszą część wiersza: "SP.OP. C" + "10.19 PTU 5.00%"
                const leftPart = `SP.OP. ${summary.letter}`.padEnd(12, ' '); // Wyrównujemy do stałej szerokości
                const middlePart = `${summary.gross.toFixed(2)} PTU ${summary.rate}%`;
                const leftAndMiddle = leftPart + middlePart;

                // Kwota podatku będzie wyrównana do prawej
                const rightPart = summary.vat.toFixed(2);
                
                // Używamy funkcji padLine, aby idealnie wyrównać całość
                receiptHtmlContent += padLine(leftAndMiddle, rightPart) + '\n';
            });

            const totalVatAmount = Object.values(vatSummary).reduce((sum, s) => sum + s.vat, 0);
            receiptHtmlContent += padLine('SUMA PTU', totalVatAmount.toFixed(2)) + '\n';
            
         // === ZASTĄP CAŁY BLOK STOPKI TYM NOWYM ===

            // --- POCZĄTEK NOWEJ, POPRAWIONEJ STOPKI ---

            // Przygotowanie losowego stringa
            const generateRandomHash = () => {
                const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
                const nums = '0123456789';
                let hash = '';
                // 32 znaki heksadecymalne
                for (let i = 0; i < 32; i++) {
                    hash += (chars + nums).charAt(Math.floor(Math.random() * (chars.length + nums.length)));
                }
                // 2 znaki na końcu
                const endChars = chars.charAt(Math.floor(Math.random() * chars.length)) + nums.charAt(Math.floor(Math.random() * nums.length));
                return `${hash} ${endChars}`;
            };
            const randomHash = generateRandomHash();

            // === KLUCZOWA ZMIANA: Wyciągnięcie tylko imienia kasjera ===
            const cashierFirstName = transaction.cashierName ? transaction.cashierName.split(' ')[0] : 'Kasjer';
            // =========================================================

            // Generowanie reszty HTML
            receiptHtmlContent += `</pre>
    <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
    <div class="bold" style="transform: scaleY(3); margin: 6px 0;"><pre>${padLine('SUMA PLN', `${transaction.totalAmount.toFixed(2)}`)}</pre></div>
      <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
`;
            if (transaction.nip) {
                receiptHtmlContent += `

<div class="center" style="font-weight: bold; margin: 2px 0;">NIP NABYWCY:<br>${transaction.nip}</div>`;
            }

          receiptHtmlContent += `<pre>${padLine(`${primaryReceiptIdentifier} #${cashierFirstName}`, formatTime(transaction.timestamp))}</pre>`;
            // Dodanie losowego ciągu znaków nad linią Gotówka
 
            
               if (transaction.paymentDetails.paymentType === 'mix') {
                receiptHtmlContent += `\n<pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>`;
                receiptHtmlContent += `<pre>PŁATNOŚCI CZĘŚCIOWE:\n`;
                transaction.paymentDetails.methods.forEach(method => {
                    let label = '';
                    if (method.type === 'cash') label = 'Gotówka:';
                    else if (method.type === 'card') label = 'Karta:';
                    else if (method.type === 'eur') label = 'EURO:';
                    else if (method.type === 'usd') label = 'USD:';
                    receiptHtmlContent += padLine(`  ${label}`, method.amount.toFixed(2)) + '\n';
                });
                receiptHtmlContent += `</pre>`;
            } else {
                // W przypadku pojedynczych metod płatności
                let mainPaymentLabel = 'Gotówka:';
                switch (transaction.paymentDetails.paymentType) {
                    case 'cash':
                        mainPaymentLabel = 'Gotówka:';
                        break;
                    case 'card':
                        mainPaymentLabel = 'Karta:';
                        break;
                    case 'eur':
                        mainPaymentLabel = 'EURO:';
                        break;
                    case 'usd':
                        mainPaymentLabel = 'USD:';
                        break;
                    // Jeśli pojawi się inny typ płatności, zostanie użyta domyślna "Gotówka:"
                    // Możesz dodać więcej case'ów w przyszłości, jeśli będą nowe typy.
                }
                receiptHtmlContent += `<pre>${padLine(mainPaymentLabel, transaction.paymentDetails.amountReceived.toFixed(2))}</pre>`;
            }
            
            // Reszta jest wyświetlana tylko wtedy, gdy była jakaś reszta do wydania (tylko dla gotówki lub mix z gotówką)
            if (transaction.paymentDetails.changeGiven > 0.005) {
                 receiptHtmlContent += `<pre>${padLine('Reszta:', transaction.paymentDetails.changeGiven.toFixed(2))}</pre>`;
            }
            receiptHtmlContent += `<pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>`;
                                              receiptHtmlContent += `<div class="center" style="font-size: 11.5px; margin: 0;">${randomHash}</div>`;            receiptHtmlContent += `
            <div class="center" style="display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 2px;">
                <img src="${logoConfig.base64}" style="height: ${logoConfig.height}; width: auto;" alt="Logo">
                <span style="font-size: 11.5px;">${companyData.bgoNumber}</span>
            </div>
            `;

            receiptHtmlContent += `<pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
<div class="center" style="margin-top: 5px;">dziękujemy i zapraszamy ponownie</div>
`;
// ===============================================

            receiptHtmlContent += '</body></html>';

            receiptHtmlContent += '</body></html>';

// --- KONIEC NOWEJ, POPRAWIONEJ STOPKI ---


            tempFilePath = path.join(os.tmpdir(), `receipt-${Date.now()}.html`);
            fs.writeFileSync(tempFilePath, receiptHtmlContent);

            printWindow = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: true } });
            await printWindow.loadFile(tempFilePath);
            await new Promise(res => setTimeout(res, 0));

            printWindow.webContents.print({
                silent: true, 
                deviceName: printerName, 
                printBackground: true,
                margins: { marginType: 'custom', top: 0, bottom: 0, left: 0, right: 0 }
            }, (success, failureReason) => {
                if (printWindow && !printWindow.isDestroyed()) printWindow.close();
                if (tempFilePath && fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
                
                if (success) {
                    try {
                        const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
                       db.transaction(() => {
    // POPRAWKA: Używamy wartości z obiektu `counters`
    stmt.run('receiptCounter', counters.receiptCounter);
    stmt.run('fiscalReceiptCounter', counters.fiscalReceiptCounter);
})();
console.log(`[LICZNIKI] Zapisano nowe wartości w bazie: Wydruk = ${counters.receiptCounter}, Paragon Fiskalny = ${counters.fiscalReceiptCounter}`);
                    } catch (error) {
                        console.error("[LICZNIKI] Błąd podczas zapisu liczników:", error.message);
                    }
                    resolve({ success: true, newCounters: counters });
              } else {
    // POPRAWKA: Modyfikujemy obiekt `counters`
    counters.receiptCounter--; 
    if (isFiscal) counters.fiscalReceiptCounter--;
    console.warn(`[LICZNIKI] Wydruk nieudany. Przywrócono wartości: Wydruk = ${counters.receiptCounter}, Paragon Fiskalny = ${counters.fiscalReceiptCounter}`);
    resolve({ success: false, error: failureReason, newCounters: counters });
}
            });

        } catch (error) {
    // POPRAWKA: Modyfikujemy obiekt `counters`
    counters.receiptCounter--;
    if (isFiscal) counters.fiscalReceiptCounter--;
    console.error(`[LICZNIKI] Krytyczny błąd w handlerze. Przywrócono wartości: Wydruk = ${counters.receiptCounter}, Paragon Fiskalny = ${counters.fiscalReceiptCounter}`, error);
    if (printWindow && !printWindow.isDestroyed()) printWindow.close();
    if (tempFilePath && fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
    resolve({ success: false, error: error.message, newCounters: counters });
}
    });
}

// ZMIANA 7: Eksportujemy naszą funkcję, aby można było jej użyć w main.txt.
module.exports = {
    print
};