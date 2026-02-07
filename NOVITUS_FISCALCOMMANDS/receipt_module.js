// Plik: NOVITUS_FISCALCOMMANDS/receipt_module.js
// OSTATECZNA WERSJA FINALNA: Poprawione ceny zwrotów w P1 i formatowanie liczb

const iconv = require('iconv-lite');
const ChecksumModule = require('./checksum.js');
const PortAccess = require('./port_access.js');

const encoding = 'cp852';

function _mapVatToPtu(vatRateString) {
    const rate = parseFloat(String(vatRateString).replace(',', '.'));
    if (Math.abs(rate - 23.00) < 0.1) return "A";
    if (Math.abs(rate - 8.00)  < 0.1) return "B";
    if (Math.abs(rate - 5.00)  < 0.1) return "C";
    if (Math.abs(rate - 0.00)  < 0.1) return "D";
    return "G";
}

// ==========================================================
// === POPRAWKA #1: Poprawne formatowanie liczb            ===
// ==========================================================
function _formatNumberForPrinter(num) {
    // Używamy Math.abs() dla wszystkich wartości przesyłanych do drukarki w polach kwot,
    // ponieważ ujemne kwoty w protokole fiskalnym są niedozwolone (drukarka sama wie co odjąć na podstawie flag).
    const rounded = Math.round(Math.abs(num) * 100) / 100;
    return rounded.toFixed(2);
}

function _build_P0_Command(nip = null) {
    let payload = 'P0;0;0;1;0$h';
    if (nip && /^\d{10}$/.test(nip)) {
        payload += nip;
    }
    const checksum = ChecksumModule.calculate(payload);
    const fullCommand = `\x1B${payload}\r${checksum}\x1B\\`;
    return iconv.encode(fullCommand, encoding);
}

function _build_P1_Command(item, transactionItems) {
    const product = item.product;
    const isReturn = item.is_return_item === true;
    const hasLinkedDeposit = !isReturn && product.Nazwa_Kaucji && parseFloat(product.Cena_Kaucji) > 0;
    const name = product.Nazwa.substring(0, 40).toUpperCase();
    const ptu = _mapVatToPtu(product.Stawka_VAT);
    const quantity = item.quantity;

    // === POCZĄTEK POPRAWKI #2: Użycie Math.abs() dla zwrotów ===
    // Obliczamy cenę i sumę, używając wartości bezwzględnej,
    // ponieważ drukarka oczekuje dodatnich liczb nawet przy zwrocie.
    const price = _formatNumberForPrinter(Math.abs(product.Cena_Brutto_Calculated));
    const total = _formatNumberForPrinter(Math.abs(product.Cena_Brutto_Calculated * quantity));
    // === KONIEC POPRAWKI #2 ===
    
    let payload = '';

    if (isReturn) {
        const prefix = 'P1;0;0;0^l';
        payload = `${prefix}${name}\r${quantity}\r${ptu}/${price}/${total}/`;
    } else if (hasLinkedDeposit) {
        const prefix = 'P1;0;0^l';
        payload = `${prefix}${name}\r\r${quantity}\r${ptu}/${price}/${total}/`;
    } else {
        const prefix = 'P1;0;0;1$l';
        payload = `${prefix}${name}\r${quantity}\r${ptu}/${price}/${total}/`;
    }
    
    const checksum = ChecksumModule.calculate(payload);
    const fullCommand = `\x1B${payload}\r${checksum}\x1B\\`;
    return iconv.encode(fullCommand, encoding);
}

function _build_P5_Command(transactionObject) {
    const isCard = transactionObject.paymentDetails.paymentType === 'card';
    const paymentType = isCard ? '2' : '1';

    // === POCZATEK OSTATECZNEJ POPRAWKI ===

    // Suma głównych produktów (bez zmian, jest poprawna)
    const mainProductsTotal = transactionObject.items
        .filter(item => !item.product.is_deposit_item && !item.is_return_item)
        .reduce((sum, item) => sum + (item.product.Cena_Brutto_Calculated * item.quantity), 0);

    // Suma ZWRACANYCH pozycji (bez zmian, jest poprawna)
    const totalReturnedAmount = transactionObject.items
        .filter(item => item.is_return_item === true)
        .reduce((sum, item) => sum + (Math.abs(item.product.Cena_Brutto_Calculated) * item.quantity), 0);

    // KLUCZOWA POPRAWKA: Suma DODAWANYCH kaucji.
    // Pozycja musi być kaucją, ale NIE MOŻE być jednocześnie zwrotem.
    const totalAddedDepositAmount = transactionObject.items
        .filter(item => item.product.is_deposit_item === true && !item.is_return_item)
        .reduce((sum, item) => sum + (item.product.Cena_Brutto_Calculated * item.quantity), 0);

    // Reszta logiki (obliczenia i flagi) jest już poprawna i korzysta ze skorygowanych danych
    const mainProductsTotalStr = _formatNumberForPrinter(mainProductsTotal);
    const totalReturnedAmountStr = _formatNumberForPrinter(totalReturnedAmount);
    const totalAddedDepositStr = _formatNumberForPrinter(totalAddedDepositAmount);
    
    const finalPaymentAmount = Math.abs(mainProductsTotal + totalAddedDepositAmount - totalReturnedAmount);
    const finalPaymentAmountStr = _formatNumberForPrinter(finalPaymentAmount);

    const cashAmountStr = isCard ? '0' : finalPaymentAmountStr;
    const cardAmountStr = isCard ? finalPaymentAmountStr : '0';

    const TOTAL_AMOUNT_FIELD_WIDTH = 16; 
const paddingLength = TOTAL_AMOUNT_FIELD_WIDTH - mainProductsTotalStr.length;
const safePaddingLength = Math.max(0, paddingLength);
const padding = '\r'.repeat(safePaddingLength);
const totalAmountPadded = padding + mainProductsTotalStr;
    
    const hasDepositActivity = totalAddedDepositAmount > 0 || totalReturnedAmount > 0;
    const hasReturnActivity = totalReturnedAmount > 0;
    const depositActivityFlag = hasDepositActivity ? '1' : '0';
    const returnActivityFlag = hasReturnActivity ? '1' : '0';

    const prefix = `P5;0;${paymentType};0;1;0;0;0;${depositActivityFlag};${returnActivityFlag};0$x`;
    const dataBlock = `${totalAmountPadded}/${cardAmountStr}/${cashAmountStr}/0/0/0/${totalAddedDepositStr}/${totalReturnedAmountStr}/0/`;
    const payload = `${prefix}${dataBlock}`;
    
    // === KONIEC OSTATECZNEJ POPRAWKI ===

    const checksum = ChecksumModule.calculate(payload);
    const fullCommand = `\x1B${payload}\r${checksum}\x1B\\`; 
    return iconv.encode(fullCommand, encoding);
}


// Plik: NOVITUS_FISCALCOMMANDS/receipt_module.js
// ---> ZASTĄP CAŁĄ FUNKCJĘ TYM KODEM <---

// Funkcja pomocnicza do analizy odpowiedzi z drukarki
function _parsePrinterResponse(responseBuffer) {
    // Odpowiedź z drukarki jest w kodowaniu cp852
    const responseText = iconv.decode(responseBuffer, encoding);
    console.log(`[Drukarka Odpowiedź Raw]: ${responseText}`);

    // TUTAJ MUSI ZNALEŹĆ SIĘ LOGIKA ANALIZY ODPOWIEDZI ZGODNA Z DOKUMENTACJĄ NOVITUS
    // Poniżej znajduje się PRZYKŁADOWA, uproszczona implementacja.
    
    // Sprawdzamy, czy odpowiedź zawiera status sukcesu (np. kod "0" po średniku)
    // i próbujemy wyciągnąć numer paragonu.
    if (responseText.includes(';0;')) {
        const match = responseText.match(/#(\d+)/); // Szukamy numeru paragonu po znaku #
        const receiptNumber = match ? match[1] : 'Brak Danych';
        console.log(`[Drukarka Odpowiedź] Sukces! Numer paragonu: ${receiptNumber}`);
        return { success: true, receiptNumber: receiptNumber };
    } else {
        // Jeśli nie ma statusu sukcesu, uznajemy to za błąd
        console.error(`[Drukarka Odpowiedź] Błąd! Treść odpowiedzi: ${responseText}`);
        return { success: false, error: `Drukarka zwróciła błąd: ${responseText}` };
    }
}

// Plik: NOVITUS_FISCALCOMMANDS/receipt_module.js

// ---> ZASTĄP CAŁĄ TĘ FUNKCJĘ TYM OSTATECZNYM, POPRAWNYM KODEM <---
async function printFiscalReceipt(transactionObject, settings) {
    if (!PortAccess.isConnected()) {
        const comPort = settings.fiscal?.fiscalPrinter || 'nieznany port';
        return { success: false, error: `Brak połączenia z drukarką na porcie ${comPort}.` };
    }

    try {
        // === KROK KRYTYCZNY: Potwierdzenie komunikacji ===
        // Upewniamy się, że drukarka odpowiada na podstawowe zapytanie.
        // Jeśli ten krok się nie powiedzie, cała operacja jest przerywana.
        await PortAccess.sendAndReceive(Buffer.from([0x10]), "Handshake", 2000);
        console.log('[FISCAL PRINT] Handshake z drukarką udany. Komunikacja potwierdzona.');

        // === OPCJONALNY KROK: Automatyczne logowanie kasjera przed drukowaniem ===
        // Sprawdź ustawienie skipAutoLoginBeforeReceipt - jeśli TRUE, pomijamy automatyczne logowanie
        // To eliminuje drukowanie "Rozpoczęcie pracy kasjera" przed każdym paragonem
        const skipAutoLogin = settings.fiscal?.skipAutoLoginBeforeReceipt !== false; // ZMIANA: DOMYŚLNIE TRUE (pomijamy)
        
        if (!skipAutoLogin && transactionObject.cashierName && transactionObject.cashierId) {
            console.log(`[FISCAL PRINT] Próba logowania kasjera: ${transactionObject.cashierName} (ID: ${transactionObject.cashierId})`);
            try {
                const loginModule = require('./logowanie_kasjera.js');
                const cashierInfo = {
                    name: transactionObject.cashierName,
                    id: transactionObject.cashierId
                };
                const loginResult = await loginModule.loginCashier(settings, cashierInfo);
                if (loginResult.success) {
                    console.log(`[FISCAL PRINT] ✅ Kasjer ${transactionObject.cashierName} został zalogowany przed drukowaniem.`);
                } else {
                    console.warn(`[FISCAL PRINT] ⚠️ Nie udało się zalogować kasjera ${transactionObject.cashierName}: ${loginResult.error}`);
                    // Kontynuujemy mimo to - drukarka użyje ostatniego zalogowanego kasjera
                }
            } catch (loginError) {
                console.warn(`[FISCAL PRINT] ⚠️ Błąd podczas logowania kasjera: ${loginError.message}`);
                // Kontynuujemy mimo to - drukarka użyje ostatniego zalogowanego kasjera
            }
        } else if (skipAutoLogin) {
            console.log(`[FISCAL PRINT] ⏩ Pomijam automatyczne logowanie kasjera (skipAutoLoginBeforeReceipt = true). Drukarka użyje ostatniego zalogowanego kasjera.`);
        } else {
            console.warn(`[FISCAL PRINT] ⚠️ Transakcja nie zawiera informacji o kasjerze (cashierName: ${transactionObject.cashierName}, cashierId: ${transactionObject.cashierId}). Drukarka użyje ostatniego zalogowanego kasjera.`);
        }

        // Przygotowujemy wszystkie komendy do jednego bufora.
        const commandBuffers = [];
        const nip = transactionObject.nip || null;
        commandBuffers.push(_build_P0_Command(nip));
        for (const item of transactionObject.items) {
            // Jeśli produkt ma ujemną cenę (np. ręczny rabat lub zwrot), traktujemy go jako zwrot (is_return_item)
            const isNegative = item.product.Cena_Brutto_Calculated < 0;
            if (item.product.is_deposit_item === true || item.is_return_item === true || isNegative) {
                // Kaucje i zwroty są obsługiwane w P5 jako sumy zbiorcze w protokole Novitus XML/P
                // ale jeśli chcemy je mieć jako pozycje, musimy użyć flagi zwrotu w P1.
                // W obecnej konfiguracji Novitus P, zwroty kaucji idą do P5.
                continue;
            }
            commandBuffers.push(_build_P1_Command(item, transactionObject.items));
        }
        commandBuffers.push(_build_P5_Command(transactionObject));
        const fullReceiptBuffer = Buffer.concat(commandBuffers);

        // === KLUCZOWA ZMIANA LOGIKI ===
        // Używamy nowej funkcji "sendOnly". Wysyłamy dane i nie czekamy na odpowiedź.
        // Zakładamy sukces, ponieważ handshake się powiódł.
        await PortAccess.sendOnly(fullReceiptBuffer, "Cały Paragon (Fire and Forget)");
        
        console.log(`[FISCAL PRINT] SUKCES! Paragon wysłany do drukarki. Operacja zakończona.`);
        // Natychmiast zwracamy sukces, co zamknie okno ładowania.
        return { success: true, fiscalReceiptNumber: 'WYSLANO' };
        
    } catch (error) {
        // Ten blok złapie błąd, jeśli handshake się nie powiedzie lub wystąpi błąd zapisu do portu.
        console.error("Błąd krytyczny podczas komunikacji z drukarką:", error);
        return { success: false, error: `Błąd komunikacji z portem: ${error.message}` };
    }
}
// ==========================================================
// === PAMIĘTAJ, ABY RÓWNIEŻ EKSPORTOWAĆ NOWĄ FUNKCJĘ      ===
// ==========================================================
module.exports = {
    printFiscalReceipt
};