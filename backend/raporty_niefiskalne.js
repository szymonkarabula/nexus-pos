const { BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const raportyEscposRunner = require('./raporty_escpos_runner');

// ZMIANA 2: Tworzymy i eksportujemy funkcję z nowymi argumentami.
async function print(reportObject, db, currentReceiptCounter) {

    return new Promise(async (resolve) => {
        const { type, settings } = reportObject;
        
        // Sprawdź czy włączone są wydruki wysokiej jakości (ESC/POS C++)
        const printerMethod = settings.printer?.method || settings.method || 'js';
        const useHighQuality = printerMethod === 'python'; // 'python' oznacza ESC/POS wysokiej jakości
        
        console.log(`[raporty_niefiskalne] Metoda drukowania: ${printerMethod}, Wysoka jakość: ${useHighQuality}`);
        
        if (useHighQuality) {
            console.log('[raporty_niefiskalne] Używam wydruku wysokiej jakości (C++ ESC/POS)');
            try {
                const result = await raportyEscposRunner.print(reportObject, db, { receiptCounter: currentReceiptCounter });
                return resolve(result);
            } catch (error) {
                console.error('[raporty_niefiskalne] Błąd wydruku C++, próbuję fallback:', error.message);
                // Fallback do standardowej metody
            }
        }
        
        // Standardowa metoda drukowania (graficzna)
        console.log('[raporty_niefiskalne] Używam standardowej metody drukowania (graficzna)');
        
        // ...
        receiptCounter++;
        const printNumberStr = `W${String(receiptCounter).padStart(3, '0')}`;
        console.log(`[LICZNIKI] Generowanie wydruku raportu: #${printNumberStr}`);

        const printerName = settings.selectedPrinter;
        const printerFont = settings.printerFont || "'Consolas', 'Menlo', 'Courier New', monospace"; // Pobieramy czcionkę
     const RECEIPT_WIDTH = settings.printWidth || 44;
        const useBold = settings.useBoldText !== false;

        if (!printerName) {
            receiptCounter--; // Cofnij inkrementację w razie błędu
            return resolve({ success: false, error: 'Nie wybrano drukarki.' });
        }
        if (!type) {
            receiptCounter--; // Cofnij inkrementację w razie błędu
            return resolve({ success: false, error: 'Nieznany typ raportu.' });
        }

const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0,00 zł" : parseFloat(val).toFixed(2).replace('.', ',') + ' zł');

        // --- FUNKCJE POMOCNICZE ---
        const padLine = (left, right) => {
            const leftStr = String(left);
            const rightStr = String(right);
            const spaces = RECEIPT_WIDTH - leftStr.length - rightStr.length;
            return leftStr + ' '.repeat(Math.max(0, spaces)) + rightStr;
        };
        const formatDate = (date) => new Date(date).toLocaleDateString('pl-PL', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\./g, '-');
        const formatTime = (date) => new Date(date).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
                // Plik: Main.txt, wewnątrz ipcMain.handle('print-report', ...)

    // ---> ZASTĄP ISTNIEJĄCĄ FUNKCJĘ 'formatPriceZ' TĄ WERSJĄ <---
    // Plik: Main.txt, wewnątrz ipcMain.handle('print-report', ...)

    // ---> ZASTĄP ISTNIEJĄCĄ FUNKCJĘ 'formatPriceZ' TĄ WERSJĄ <---
    const formatPriceZ = (val) => {
    // Ta wersja najpierw konwertuje na liczbę, potem zaokrągla, a na końcu formatuje.
    // To kluczowe dla uniknięcia błędów precyzji zmiennoprzecinkowej.
    const num = parseFloat(val);
    if (isNaN(num)) {
        return "0.00";
    }
    return num.toFixed(2);
};
        // --- DANE FIRMY I STOPKI ---
const companyData = (settings.fiscal && settings.fiscal.companyData) || {
    name: 'DOMYŚLNA NAZWA FIRMY',
    owner: 'Domyślny Właściciel',
    address: 'Domyślny Adres 123, 00-000 Miasto',
    nip: '000-000-00-00',
    bdo: '000000000',
    bgoNumber: 'EAH 000000000'
};
        const logoConfig = {
                // WKLEJ TUTAJ SWÓJ SKOPIOWANY KOD BASE64
                base64: 'data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBzdGFuZGFsb25lPSJubyI/Pgo8IURPQ1RZUEUgc3ZnIFBVQkxJQyAiLS8vVzNDLy9EVEQgU1ZHIDIwMDEwOTA0Ly9FTiIKICJodHRwOi8vd3d3LnczLm9yZy9UUi8yMDAxL1JFQy1TVkctMjAwMTA5MDQvRFREL3N2ZzEwLmR0ZCI+CjxzdmcgdmVyc2lvbj0iMS4wIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciCiB3aWR0aD0iMjM5LjAwMDAwMHB0IiBoZWlnaHQ9IjE0OC4wMDAwMDBwdCIgdmlld0JveD0iMCAwIDIzOS4wMDAwMDAgMTQ4LjAwMDAwMCIKIHByZXNlcnZlQXNwZWN0UmF0aW89InhNaWRZTWlkIG1lZXQiPgoKPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMC4wMDAwMDAsMTQ4LjAwMDAwMCkgc2NhbGUoMC4xMDAwMDAsLTAuMTAwMDAwKSIKZmlsbD0iIzAwMDAwMCIgc3Ryb2tlPSJub25lIj4KPHBhdGggZD0iTTMxNiAxNDU4IGMtMTkgLTExIC0yMSAtNjkgLTQgLTg2IDkgLTkgNzMgLTEyIDIyNSAtMTIgMTE3IDAgMjEzIC0yCjIxMyAtNSAwIC0zIC01MyAtOTYgLTExOSAtMjA4IC02NSAtMTExIC0xMzAgLTIyNSAtMTQ0IC0yNTMgLTE0IC0yOCAtMzcgLTY1Ci01MSAtODIgLTE1IC0xNiAtMjYgLTMzIC0yNiAtMzYgMCAtNiAtMzM0IC01ODAgLTM5MiAtNjc0IC05IC0xNSAtMTcgLTM0IC0xNwotNDMgLTEgLTIzIDMxIC00OSA2MCAtNDkgMjEgMCA0OSA0MiAyMjIgMzM5IDExMCAxODcgMjA0IDM0NyAyMTAgMzU2IDEwIDEzCjM4IDE1IDE5OCAxMyBsMTg1IC0zIC0xNzcgLTMyNSBjLTk4IC0xNzkgLTE3OCAtMzMwIC0xNzggLTMzNyAtMSAtNiAxMSAtMjEKMjUgLTMyIDI2IC0yMSAzNCAtMjEgNjY1IC0yMSA2MjYgMCA2MzkgMCA2NTkgMjAgMjQgMjQgMjYgNTMgNCA3NCAtMTQgMTQgLTgzCjE2IC02MTAgMTYgLTMyNyAwIC01OTQgMyAtNTk0IDYgMCAzIDczIDE0MCAxNjMgMzA0IGwxNjIgMjk5IDUyNSAzIGM1NjMgMwo1NTcgMyA2MDEgNTQgMjAgMjQgMjU2IDUxOSAyNjQgNTU2IDQgMTUgMCA0MCAtOCA2MCAtOSAxOCAtMTcgNDEgLTE5IDUwIC0zCjE1IC03OCAxNyAtMTAxNSAyMSAtNTcwIDIgLTEwMTkgMCAtMTAyNyAtNXogbTc2OSAtMzYwIGwtMTQzIC0yNjMgLTE4NyAtMwpjLTExNCAtMSAtMTg1IDEgLTE4MyA3IDEgNSA3MCAxMjUgMTUzIDI2NSBsMTQ5IDI1NiAxNzcgMCAxNzcgMCAtMTQzIC0yNjJ6Cm0xMTk1IDI1MCBjMCAtMTggLTIzMiAtNTAxIC0yNDUgLTUxMCAtMTEgLTggLTk3NSAtMTEgLTk3NSAtMyAwIDIgNjQgMTIyIDE0MQoyNjUgbDE0MSAyNjAgNDY5IDAgYzM2OSAwIDQ2OSAtMyA0NjkgLTEyeiIvPgo8L2c+Cjwvc3ZnPgo=',
                
                // ZMIENIAJĄC TĘ WARTOŚĆ, DOPASUJESZ WYSOKOŚĆ LOGO DO TEKSTU
                height: '9.5px' 

        };

        const now = new Date();
        let reportTitle = '';
        let headerBottomLeftText = '';
        let reportSpecificFooterHTML = '';
        
        let reportBodyHtml = '';

      // Plik: Main.txt

// ZNAJDŹ TEN BLOK: ipcMain.handle('print-report', ...)
// WEWNĄTRZ NIEGO ZNAJDŹ: if (type === 'X') { ... }
// I ZASTĄP CAŁĄ JEGO ZAWARTOŚĆ PONIŻSZYM KODEM:

if (type === 'X') {
    const { shift, till } = reportObject;
    if (!shift || !till) return resolve({ success: false, error: 'Brak danych dla Raportu Zmiany.' });

    reportTitle = 'RAPORT ZMIANY KASJERA';
    headerBottomLeftText = `#${(shift.cashierName || 'Kasjer').split(' ')[0]}`;

    const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0,00 zł" : parseFloat(val).toFixed(2).replace('.', ',') + ' zł');


    // --- POCZĄTEK KOMPLETNEJ SEKCJI RAPORTU ---
    let content = "";
    content += padLine("Kasjer:", shift.cashierName || 'N/A') + '\n';
    content += padLine("Początek zmiany:", shift.startTime ? new Date(shift.startTime).toLocaleString('pl-PL') : 'N/A') + '\n';
    content += padLine("Koniec zmiany:", shift.isOpen ? 'Zmiana otwarta' : (shift.endTime ? new Date(shift.endTime).toLocaleString('pl-PL') : 'N/A')) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += ' '.repeat(Math.floor((44 - "PODSUMOWANIE FINANSOWE".length) / 2)) + "<b>PODSUMOWANIE FINANSOWE</b>" + '\n';
                content += '-'.repeat(44) + '\n';
                content += padLine("Saldo początkowe:", formatPrice(shift.openingBalance || 0)) + '\n';
                content += padLine("Wpłaty:", `+ ${formatPrice(till.totalCashIn || 0)}`) + '\n';
                content += padLine("Wypłaty:", `- ${formatPrice(till.totalCashOut || 0)}`) + '\n';
                  content += padLine("Sprzedaż łącznie:", formatPrice(shift.totalSalesValue || 0)) + '\n';
    content += padLine("  (w tym) Gotówka:", formatPrice(shift.cashSalesTotal || 0)) + '\n';
    content += padLine("  (w tym) Karta/Inne:", formatPrice(shift.cardSalesTotal || 0)) + '\n'; // Używamy bezpośrednio cardSalesTotal
    if ((shift.eurSalesTotal || 0) > 0 || (shift.usdSalesTotal || 0) > 0) {
        content += ' '.repeat(Math.floor((44 - "GOTÓWKA W WALUTACH".length) / 2)) + "<b>GOTÓWKA W WALUTACH</b>" + '\n';
        if ((shift.eurSalesTotal || 0) > 0) content += padLine("  Suma EUR:", `${(shift.eurSalesTotal || 0).toFixed(2)} €`) + '\n';
        if ((shift.usdSalesTotal || 0) > 0) content += padLine("  Suma USD:", `${(shift.usdSalesTotal || 0).toFixed(2)} $`) + '\n';
    }
                content += '-'.repeat(44) + '\n';
                content += padLine("GOTÓWKA W KASIE:", formatPrice(till.currentCashInTill || 0)) + '\n';
                content += '-'.repeat(44) + '\n';
                content += ' '.repeat(Math.floor((44 - "STATYSTYKI ZMIANY".length) / 2)) + "<b>STATYSTYKI ZMIANY</b>" + '\n';
                content += '-'.repeat(44) + '\n';
                content += padLine("Liczba paragonów:", shift.transactionsCount || 0) + '\n';
                content += padLine("Otwarć szuflad:", shift.drawerOpenings || 0) + '\n';
                content += padLine("Anulowane paragony:", `${shift.voidedReceipts?.count || 0} (${formatPrice(shift.voidedReceipts?.totalValue || 0)})`) + '\n';
                content += padLine("Stornowane pozycje:", `${shift.voidedItems?.count || 0} (${formatPrice(shift.voidedItems?.totalValue || 0)})`) + '\n';
content += padLine("Wyczyszczone koszyki:", `${shift.clearedCarts?.count || 0} (${formatPrice(shift.clearedCarts?.totalValue || 0)})`) + '\n';
                content += '-'.repeat(44) + '\n';
                content += ' '.repeat(Math.floor((44 - "OPAKOWANIA ZWROTNE".length) / 2)) + "<b>OPAKOWANIA ZWROTNE</b>" + '\n';
                content += '-'.repeat(44) + '\n';
                content += padLine("Wydane:", shift.deposits?.sold || 0) + '\n';
                content += padLine("Zwrócone:", shift.deposits?.returned || 0) + '\n';
                content += padLine("Bilans:", (shift.deposits?.sold || 0) - (shift.deposits?.returned || 0)) + '\n';
                content += '-'.repeat(44) + '\n';
                content += ' '.repeat(Math.floor((44 - "MODYFIKACJE".length) / 2)) + "<b>MODYFIKACJE</b>" + '\n';
                content += '-'.repeat(44) + '\n';
                content += padLine("Rabaty na pozycjach:", `- ${formatPrice(shift.discounts.items || 0)}`) + '\n';
                content += padLine("Rabaty na paragonach:", `- ${formatPrice(shift.discounts.cart || 0)}`) + '\n';
                content += padLine("Narzuty na pozycjach:", `+ ${formatPrice(shift.surcharges.items || 0)}`) + '\n';
                content += padLine("Narzuty na paragonach:", `+ ${formatPrice(shift.surcharges.cart || 0)}`) + '\n';

    
    reportBodyHtml = `<pre>${content}</pre>`;
    // --- KONIEC KOMPLETNEJ SEKCJI RAPORTU ---


        } // Plik: Main.txt

// ... wewnątrz ipcMain.handle('print-report', ...)
// ZNAJDŹ if (type === 'X') { ... } I WKLEJ PONIŻSZY KOD ZARAZ PO NIM

// W pliku: Main.txt
// Wewnątrz ipcMain.handle('print-report', ...)
// ZNAJDŹ if (type === 'X_CLEARING') { ... } I ZASTĄP CAŁY JEGO KOD PONIŻSZYM:

else if (type === 'X_CLEARING') {
    const { shift, till, cashCount } = reportObject;
    if (!shift || !till || !cashCount) return resolve({ success: false, error: 'Brak danych dla Raportu Zamknięcia Zmiany.' });

    reportTitle = 'RAPORT ZAMKNIĘCIA ZMIANY';
    // Zabezpieczony dostęp do imienia kasjera
    headerBottomLeftText = `#${(shift.cashierName || 'Kasjer').split(' ')[0]}`;

    const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0,00 zł" : parseFloat(val).toFixed(2).replace('.', ',') + ' zł');
    // Zabezpieczony dostęp do wartości sprzedaży


    let content = "";
    content += padLine("Kasjer:", shift.cashierName || 'N/A') + '\n';
    // Zabezpieczony dostęp do startTime i endTime
    content += padLine("Początek zmiany:", shift.startTime ? new Date(shift.startTime).toLocaleString('pl-PL') : 'N/A') + '\n';
    content += padLine("Koniec zmiany:", shift.endTime ? new Date(shift.endTime).toLocaleString('pl-PL') : 'N/A') + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "             PODSUMOWANIE FINANSOWE\n"; // Hardcoded centering
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Saldo początkowe:", formatPrice(shift.openingBalance || 0)) + '\n';
     content += padLine("Wpłaty:", `+ ${formatPrice(till.totalCashIn || 0)}`) + '\n';
    // Zabezpieczony dostęp do cashMovements i ich właściwości
    shift.cashMovements?.filter(m => m.type === 'in' && m.note !== 'Saldo początkowe').forEach(movement => {
        const note = movement.note?.length > 20 ? movement.note.substring(0, 19) + '.' : (movement.note || '');
        content += padLine(`    - ${note}`, `+ ${formatPrice(movement.amount || 0)}`) + '\n';
    });
    content += padLine("Wypłaty:", `- ${formatPrice(till.totalCashOut || 0)}`) + '\n';
    // Zabezpieczony dostęp do cashMovements i ich właściwości
    shift.cashMovements?.filter(m => m.type === 'out').forEach(movement => {
        const note = movement.note?.length > 20 ? movement.note.substring(0, 19) + '.' : (movement.note || '');
        content += padLine(`    - ${note}`, `- ${formatPrice(movement.amount || 0)}`) + '\n';
    });

   content += padLine("Sprzedaż łącznie:", formatPrice(shift.totalSalesValue || 0)) + '\n';
                content += padLine("  (w tym) Gotówka:", formatPrice(shift.cashSalesTotal || 0)) + '\n';
                 content += padLine("  (w tym) Karta/Inne:", formatPrice(shift.cardSalesTotal || 0)) + '\n';
                if (shift.eurSalesTotal > 0 || shift.usdSalesTotal > 0) {
                    content += ' '.repeat(Math.floor((44 - "GOTÓWKA W WALUTACH".length) / 2)) + "<b>GOTÓWKA W WALUTACH</b>" + '\n';
                    if (shift.eurSalesTotal > 0) content += padLine("  Suma EUR:", `${shift.eurSalesTotal.toFixed(2)} €`) + '\n';
                    if (shift.usdSalesTotal > 0) content += padLine("  Suma USD:", `${shift.usdSalesTotal.toFixed(2)} $`) + '\n';
                }

    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("GOTÓWKA W KASIE:", formatPrice(till.currentCashInTill || 0)) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "             ROZLICZENIE GOTÓWKI\n"; // Hardcoded centering
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Gotówka w systemie:", formatPrice(cashCount.calculated || 0)) + '\n';
    content += padLine("Gotówka wprowadzona:", formatPrice(cashCount.entered || 0)) + '\n';
    
    let differenceLabel;
    if (Math.abs(cashCount.difference || 0) < 0.01) { differenceLabel = "Różnica (Zgodność):"; }
    else if ((cashCount.difference || 0) > 0) { differenceLabel = "Różnica (Superata):"; }
    else { differenceLabel = "Różnica (Manko):"; }
    content += padLine(differenceLabel, formatPrice(cashCount.difference || 0)) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "             STATYSTYKI ZMIANY\n"; // Hardcoded centering
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Liczba paragonów:", shift.transactionsCount || 0) + '\n';
    content += padLine("Otwarć szuflad:", shift.drawerOpenings || 0) + '\n';
    // Zabezpieczony dostęp do voidedReceipts i voidedItems
    content += padLine("Anulowane paragony:", `${(shift.voidedReceipts?.count || 0)} (${formatPrice(shift.voidedReceipts?.totalValue || 0)})`) + '\n';
    content += padLine("Stornowane pozycje:", `${(shift.voidedItems?.count || 0)} (${formatPrice(shift.voidedItems?.totalValue || 0)})`) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "             OPAKOWANIA ZWROTNE\n"; // Hardcoded centering
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    // Zabezpieczony dostęp do deposits
    content += padLine("Wydane:", shift.deposits?.sold || 0) + '\n';
    content += padLine("Zwrócone:", shift.deposits?.returned || 0) + '\n';
    content += padLine("Bilans:", (shift.deposits?.sold || 0) - (shift.deposits?.returned || 0)) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "             MODYFIKACJE\n"; // Hardcoded centering
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    // Zabezpieczony dostęp do discounts i surcharges
    content += padLine("Rabaty na pozycjach:", `- ${formatPrice(shift.discounts?.items || 0)}`) + '\n';
    content += padLine("Rabaty na paragonach:", `- ${formatPrice(shift.discounts?.cart || 0)}`) + '\n';
    content += padLine("Narzuty na pozycjach:", `+ ${formatPrice(shift.surcharges?.items || 0)}`) + '\n';
    content += padLine("Narzuty na paragonach:", `+ ${formatPrice(shift.surcharges?.cart || 0)}`) + '\n';

    reportBodyHtml = `<pre>${content}</pre>`;




   } else if (type === 'Z') {
            const { data } = reportObject;
            if (!data) return resolve({ success: false, error: 'Brak danych dla Raportu Dobowego.' });
            
            const daily = data.daily || {}; 
            const cumulative = data.cumulative || {};
            reportTitle = type === 'Z' ? 'RAPORT FISKALNY DOBOWY' : 'RAPORT DOBOWY (NIEFISKALNY)';
            headerBottomLeftText = data.cashierName || 'Brak kasjera';
            
            const dailyGrossSum = (daily.grossA || 0) + (daily.grossB || 0) + (daily.grossC || 0) + (daily.grossD || 0);

            let content = "";
    content += padLine("PTU A", "23.00%") + '\n';
    content += padLine("PTU B", "8.00%") + '\n';
    content += padLine("PTU C", "5.00%") + '\n';
    content += padLine("PTU D", "0.00%") + '\n';
    content += padLine("PTU E", "SP.ZW") + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine(formatDate(now), `Nr raportu: ${String(data.reportNumber).padStart(4, '0')}`) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("SP.OP.A", `${formatPriceZ(daily.grossA)}`) + '\n';
    content += padLine("SP.OP.B", `${formatPriceZ(daily.grossB)}`) + '\n';
    content += padLine("SP.OP.C", `${formatPriceZ(daily.grossC)}`) + '\n';
    content += padLine("SP.OP.D", `${formatPriceZ(daily.grossD)}`) + '\n';
    content += padLine("Kwota PTU A", formatPriceZ(daily.vatA)) + '\n';
    content += padLine("Kwota PTU B", formatPriceZ(daily.vatB)) + '\n';
    content += padLine("Kwota PTU C", formatPriceZ(daily.vatC)) + '\n';
    content += padLine("SUMA PTU", formatPriceZ(daily.vatSum)) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Należność:", `PLN ${formatPriceZ(dailyGrossSum)}`) + '\n';
    content += padLine("Ilość paragonów:", daily.transactionsCount || 0) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Stornowane pozycje:", `${daily.voidedItems?.count || 0} (${formatPrice(daily.voidedItems?.totalValue || 0)})`) + '\n';
    content += padLine("Anulowane paragony:", `${daily.voidedReceipts?.count || 0} (${formatPrice(daily.voidedReceipts?.totalValue || 0)})`) + '\n';
    content += padLine("Wyczyszczone koszyki:", `${daily.clearedCarts?.count || 0} (${formatPrice(daily.clearedCarts?.totalValue || 0)})`) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += ' '.repeat(Math.floor((RECEIPT_WIDTH - "NARASTAJĄCO".length) / 2)) + "NARASTAJĄCO" + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Kwota PTU A", formatPriceZ(cumulative.vatA)) + '\n';
    content += padLine("Kwota PTU B", formatPriceZ(cumulative.vatB)) + '\n';
    content += padLine("Kwota PTU C", formatPriceZ(cumulative.vatC)) + '\n';
    content += padLine("SUMA PTU", formatPriceZ(cumulative.vatSum)) + '\n';
    content += padLine("Należność:", `PLN ${formatPriceZ(cumulative.totalSales)}`) + '\n';
   content += padLine("Stornowane pozycje:", `${cumulative.voidedItems?.count || 0} (${formatPrice(cumulative.voidedItems?.totalValue || 0)})`) + '\n';
    content += padLine("Anulowane paragony:", `${cumulative.voidedReceipts?.count || 0} (${formatPrice(cumulative.voidedReceipts?.totalValue || 0)})`) + '\n';
 content += padLine("Wyczyszczone koszyki:", `${cumulative.clearedCarts?.count || 0} (${formatPrice(cumulative.clearedCarts?.totalValue || 0)})`) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "Wykonano zmian w bazie towarów:\n";
    content += padLine("Ilość pozycji:", "0") + '\n';
    
    reportBodyHtml = `<pre>${content}</pre>`;

    const generateRandomHash = () => [...Array(32)].map(() => '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 36)]).join('') + ' ' + 'A' + Math.floor(Math.random() * 10);
    const cashierFirstName = (data.cashierName || 'Kasjer').split(' ')[0];
    
    reportSpecificFooterHTML = `
        <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
        <pre>${padLine(`#${cashierFirstName}`, formatTime(now))}</pre>
        <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
        <div class="center" style="font-size: 11.5px; margin: 0;">${generateRandomHash()}</div>
        <div class="center" style="display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 2px;">
            <img src="${logoConfig.base64}" style="height: ${logoConfig.height}; width: auto;" alt="Logo">
            <span style="font-size: 11.5px;">${companyData.bgoNumber}</span>
        </div>
    `;




} else if (type === 'OPENING_SHIFT') {
    const { shiftInfo } = reportObject;
    if (!shiftInfo) return resolve({ success: false, error: 'Brak danych dla wydruku otwarcia zmiany.' });

    // Ustawiamy ogólny tytuł, ponieważ cała treść będzie w reportBodyHtml
    reportTitle = 'NIEFISKALNY';
    headerBottomLeftText = shiftInfo.cashierName || 'Kasjer';

    const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0.00" : parseFloat(val).toFixed(2));

    // Generujemy treść wydruku dokładnie według Twoich wytycznych
    let content = "";
    content += ' '.repeat(Math.floor((RECEIPT_WIDTH - "OTWARCIE ZMIANY KASJERA".length) / 2)) + "<b>OTWARCIE ZMIANY KASJERA</b>" + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Data i godzina:", `${formatDate(shiftInfo.startTime)} ${formatTime(shiftInfo.startTime)}`) + '\n';
    content += padLine("Kasjer:", shiftInfo.cashierName || 'N/A') + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n\n';
content += ' '.repeat(Math.floor((RECEIPT_WIDTH - "Wpłata salda początkowego:".length) / 2)) + "Wpłata salda początkowego:" + '\n';
    content += `<div style="text-align:center; font-size: 2.2em; font-weight: bold; margin: 8px 0;">PLN ${formatPrice(shiftInfo.openingBalance)}</div>\n\n`;
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += " ".repeat(Math.floor((RECEIPT_WIDTH - "MIŁEGO DNIA!".length) / 2)) + "MIŁEGO DNIA!" + '\n';
    
    reportBodyHtml = `<pre>${content}</pre>`;

    // Stopka dla tego typu raportu może być pusta
    reportSpecificFooterHTML = ``;      // Plik: Main.txt

// ... wewnątrz ipcMain.handle('print-report', ...)
// ZNAJDŹ if (type === 'X') { ... } I WKLEJ PONIŻSZY KOD ZARAZ PO NIM
// Plik: Main.txt
// Wewnątrz ipcMain.handle('print-report', ...)
// ZNAJDŹ if (type === 'OPENING_SHIFT') { ... } I WKLEJ PONIŻSZY KOD ZARAZ PO NIM

} else if (type === 'CASH_IN' || type === 'CASH_OUT') {
    const { operationData } = reportObject;
    if (!operationData) return resolve({ success: false, error: 'Brak danych dla operacji gotówkowej.' });

    const isCashIn = type === 'CASH_IN';
    const titleText = isCashIn ? "POTWIERDZENIE WPŁATY" : "POTWIERDZENIE WYPŁATY";
    const amountLabel = isCashIn ? "Kwota wpłaty:" : "Kwota wypłaty:";
    const defaultNote = isCashIn ? 'Wpłata ręczna' : 'Wypłata ręczna';
    
    reportTitle = 'DOKUMENT NIEFISKALNY';
    headerBottomLeftText = operationData.cashierName || 'Kasjer';

    const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0.00" : parseFloat(val).toFixed(2));
    
    let content = "";
    content += ' '.repeat(Math.floor((RECEIPT_WIDTH - titleText.length) / 2)) + `<b>${titleText}</b>` + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Data i godzina:", `${formatDate(operationData.timestamp)} ${formatTime(operationData.timestamp)}`) + '\n';
    content += padLine("Kasjer:", operationData.cashierName || 'N/A') + '\n';
    
    // Dodaj opis tylko wtedy, gdy nie jest to domyślny, pusty opis
    if (operationData.note && operationData.note !== defaultNote) {
         content += padLine("Tytuł:", operationData.note) + '\n';
    }

    content += '-'.repeat(RECEIPT_WIDTH) + '\n\n';
    content += ' '.repeat(Math.floor((RECEIPT_WIDTH - amountLabel.length) / 2)) + amountLabel + '\n';
    content += `<div style="text-align:center; font-size: 2.2em; font-weight: bold; margin: 8px 0;">PLN ${formatPrice(operationData.amount)}</div>\n\n`;
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    
    reportBodyHtml = `<pre>${content}</pre>`;
    reportSpecificFooterHTML = ``;
} else if (type === 'X_CLEARING') {
    const { shift, till, cashCount } = reportObject;
    if (!shift || !till || !cashCount) return resolve({ success: false, error: 'Brak danych dla Raportu Zamknięcia Zmiany.' });

    reportTitle = 'RAPORT ZAMKNIĘCIA ZMIANY';
    headerBottomLeftText = `#${(shift.cashierName || 'Kasjer').split(' ')[0]}`;

    const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0,00 zł" : parseFloat(val).toFixed(2).replace('.', ',') + ' zł');
    const cardSales = (shift.totalSalesValue || 0) - (shift.cashSalesTotal || 0);

    let content = "";
    content += padLine("Kasjer:", shift.cashierName || 'N/A') + '\n';
    content += padLine("Początek zmiany:", shift.startTime ? new Date(shift.startTime).toLocaleString('pl-PL') : 'N/A') + '\n';
    content += padLine("Koniec zmiany:", shift.endTime ? new Date(shift.endTime).toLocaleString('pl-PL') : 'N/A') + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "             PODSUMOWANIE FINANSOWE\n";
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Saldo początkowe:", formatPrice(shift.openingBalance || 0)) + '\n';
content += padLine("Wpłaty:", `+ ${formatPrice(till.totalCashIn || 0)}`) + '\n';
    // Zabezpieczony dostęp do cashMovements i ich właściwości
    shift.cashMovements?.filter(m => m.type === 'in' && m.note !== 'Saldo początkowe').forEach(movement => {
        const note = movement.note?.length > 20 ? movement.note.substring(0, 19) + '.' : (movement.note || '');
        content += padLine(`    - ${note}`, `+ ${formatPrice(movement.amount || 0)}`) + '\n';
    });
    content += padLine("Wypłaty:", `- ${formatPrice(till.totalCashOut || 0)}`) + '\n';
    // Zabezpieczony dostęp do cashMovements i ich właściwości
    shift.cashMovements?.filter(m => m.type === 'out').forEach(movement => {
        const note = movement.note?.length > 20 ? movement.note.substring(0, 19) + '.' : (movement.note || '');
        content += padLine(`    - ${note}`, `- ${formatPrice(movement.amount || 0)}`) + '\n';
    });
   content += padLine("Sprzedaż łącznie:", formatPrice(shift.totalSalesValue || 0)) + '\n';
                content += padLine("  (w tym) Gotówka:", formatPrice(shift.cashSalesTotal || 0)) + '\n';
                 content += padLine("  (w tym) Karta/Inne:", formatPrice(shift.cardSalesTotal || 0)) + '\n';
                if (shift.eurSalesTotal > 0 || shift.usdSalesTotal > 0) {
                    content += ' '.repeat(Math.floor((44 - "GOTÓWKA W WALUTACH".length) / 2)) + "<b>GOTÓWKA W WALUTACH</b>" + '\n';
                    if (shift.eurSalesTotal > 0) content += padLine("  Suma EUR:", `${shift.eurSalesTotal.toFixed(2)} €`) + '\n';
                    if (shift.usdSalesTotal > 0) content += padLine("  Suma USD:", `${shift.usdSalesTotal.toFixed(2)} $`) + '\n';
                }

    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("GOTÓWKA W KASIE:", formatPrice(till.currentCashInTill || 0)) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "             STATYSTYKI ZMIANY\n";
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Liczba paragonów:", shift.transactionsCount || 0) + '\n';
    content += padLine("Otwarć szuflad:", shift.drawerOpenings || 0) + '\n';
    content += padLine("Anulowane paragony:", `${shift.voidedReceipts.count || 0} (${formatPrice(shift.voidedReceipts.totalValue || 0)})`) + '\n';
    content += padLine("Stornowane pozycje:", `${shift.voidedItems.count || 0} (${formatPrice(shift.voidedItems.totalValue || 0)})`) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "             OPAKOWANIA ZWROTNE\n";
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Wydane:", shift.deposits.sold || 0) + '\n';
    content += padLine("Zwrócone:", shift.deposits.returned || 0) + '\n';
    content += padLine("Bilans:", (shift.deposits.sold || 0) - (shift.deposits.returned || 0)) + '\n';
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "             MODYFIKACJE\n";
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Rabaty na pozycjach:", `- ${formatPrice(shift.discounts.items || 0)}`) + '\n';
    content += padLine("Rabaty na paragonach:", `- ${formatPrice(shift.discounts.cart || 0)}`) + '\n';
    content += padLine("Narzuty na pozycjach:", `+ ${formatPrice(shift.surcharges.items || 0)}`) + '\n';
    content += padLine("Narzuty na paragonach:", `+ ${formatPrice(shift.surcharges.cart || 0)}`) + '\n';

    // --- SEKCJA ROZLICZENIA GOTÓWKI (ZAKTUALIZOWANA) ---
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += "             ROZLICZENIE GOTÓWKI\n";
    content += '-'.repeat(RECEIPT_WIDTH) + '\n';
    content += padLine("Gotówka w systemie:", formatPrice(cashCount.calculated)) + '\n';
    content += padLine("Gotówka wprowadzona:", formatPrice(cashCount.entered)) + '\n';
    
    
    let differenceLabel;
    if (Math.abs(cashCount.difference) < 0.01) {
        differenceLabel = "Różnica (Zgodność):";
    } else if (cashCount.difference > 0) {
        differenceLabel = "Różnica (Superata):";
    } else {
        differenceLabel = "Różnica (Manko):";
    }
    content += padLine(differenceLabel, formatPrice(cashCount.difference)) + '\n';
    
    reportBodyHtml = `<pre>${content}</pre>`;

 } else {
            return resolve({ success: false, error: 'Nieznany lub nieobsługiwany typ raportu.' });
        }
        
        // --- FINALNY SKŁAD HTML NA WZÓR PARAGONU ---
        // Plik: Main.txt, wewnątrz ipcMain.handle('print-report', ...)

         const htmlToPrint = `
            <!DOCTYPE html><html><head><title>Raport</title>
            <style>
                body { font-family: ${printerFont}; font-size: 11px; line-height: 0.9; margin: 0; padding: 0; width: 78mm; color: #000; }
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
                <pre>${padLine(`NIP: ${companyData.nip}`, printNumberStr)}</pre>
                <pre>${padLine(formatDate(now), headerBottomLeftText)}</pre>
                <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
                <div class="center bold" style="font-size: 1.4em; margin: 0px 0;">${reportTitle}</div>
                <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
                ${reportBodyHtml}
                ${reportSpecificFooterHTML}
            </body></html>`;

        // --- PROCES DRUKOWANIA ---
        let jobWindow, tempFilePath;
        try {
            tempFilePath = path.join(os.tmpdir(), `report-${Date.now()}.html`);
            fs.writeFileSync(tempFilePath, htmlToPrint);

            jobWindow = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: true } });
            await jobWindow.loadFile(tempFilePath);
            await new Promise(res => setTimeout(res, 300));

            jobWindow.webContents.print({
                silent: true, 
                deviceName: printerName, 
                printBackground: true,
                margins: { marginType: 'custom', top: 0, bottom: 0, left: 0, right: 0 }
            }, (success, failureReason) => {
                if (jobWindow && !jobWindow.isDestroyed()) jobWindow.close();
                if (tempFilePath && fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
                
                if (success) {
                    try {
                        // Zapisujemy nowy stan licznika wydruków po udanym wydruku
                        // POPRAWKA: Używamy zaktualizowanej zmiennej lokalnej
db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('receiptCounter', updatedReceiptCounter);
                        console.log(`[LICZNIKI] Zapisano nowy stan licznika wydruków: ${receiptCounter}`);
                    } catch (dbError) {
                        console.error("[LICZNIKI] Błąd zapisu licznika wydruków do bazy:", dbError.message);
                    }
                    resolve({ success: true });
                } else {
                    receiptCounter--; // Cofnij inkrementację w razie błędu wydruku
                    console.warn(`[LICZNIKI] Wydruk raportu nieudany. Przywrócono licznik do: ${receiptCounter}`);
                    resolve({ success: false, error: failureReason });
                }
            });
        } catch (error) {
            receiptCounter--; // Cofnij inkrementację w razie krytycznego błędu
            if (jobWindow && !jobWindow.isDestroyed()) jobWindow.close();
            if (tempFilePath && fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
            console.error("Błąd krytyczny podczas drukowania raportu:", error);
            resolve({ success: false, error: error.message });
        }
    });
}

// ZMIANA 7: Eksportujemy funkcję.
module.exports = {
    print
};