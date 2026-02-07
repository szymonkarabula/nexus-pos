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
            
  const receiptNumberStr = `W${String(counters.receiptCounter).padStart(3, '0')}`;

            // ZMIANA 2: Identyfikator paragonu (F... lub W...) jest teraz generowany na podstawie typu.
            // To jest główny numer paragonu, który pojawia się w stopce.
            const primaryReceiptIdentifier = isFiscal 
                ? `F${String(counters.fiscalReceiptCounter).padStart(5, '0')}` 
                : receiptNumberStr; // Dla niefiskalnych, identyfikator jest taki sam jak numer wydruku.
            
            // Zapisujemy numer fiskalny w obiekcie transakcji tylko wtedy, gdy jest fiskalny
            if (isFiscal && transaction.paymentDetails) {
                // Zapisujemy poprawny identyfikator fiskalny
                transaction.paymentDetails.fiscalReceiptNumber = primaryReceiptIdentifier;
            }
            
            console.log(`[LICZNIKI] Generowanie paragonu: Identyfikator #${primaryReceiptIdentifier}, Wydruk #${receiptNumberStr}`);
            
         const logoConfig = {
                // WKLEJ TUTAJ SWÓJ SKOPIOWANY KOD BASE64
                base64: 'data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBzdGFuZGFsb25lPSJubyI/Pgo8IURPQ1RZUEUgc3ZnIFBVQkxJQyAiLS8vVzNDLy9EVEQgU1ZHIDIwMDEwOTA0Ly9FTiIKICJodHRwOi8vd3d3LnczLm9yZy9UUi8yMDAxL1JFQy1TVkctMjAwMTA5MDQvRFREL3N2ZzEwLmR0ZCI+CjxzdmcgdmVyc2lvbj0iMS4wIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciCiB3aWR0aD0iMTA3Ni4wMDAwMDBwdCIgaGVpZ2h0PSI1OTcuMDAwMDAwcHQiIHZpZXdCb3g9IjAgMCAxMDc2LjAwMDAwMCA1OTcuMDAwMDAwIgogcHJlc2VydmVBc3BlY3RSYXRpbz0ieE1pZFlNaWQgbWVldCI+Cgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgwLjAwMDAwMCw1OTcuMDAwMDAwKSBzY2FsZSgwLjEwMDAwMCwtMC4xMDAwMDApIgpmaWxsPSIjMDAwMDAwIiBzdHJva2U9Im5vbmUiPgo8cGF0aCBkPSJNMjYyNSA1ODIwIGMtOTEwIC00IC0xMTc1IC04IC0xMTkyIC0xNyAtMTIgLTcgLTMwIC0xMyAtNDAgLTEzIC0yMAowIC01OCAtMzcgLTgwIC03NyAtOCAtMTQgLTEzIC02MyAtMTMgLTEzMSAwIC0xMDQgMSAtMTEwIDMxIC0xNTUgMjIgLTMzIDQ1Ci01MyA4NCAtNzIgbDU0IC0yNSA5MjEgMCA5MjEgMCAtMTIgLTIyIGMtNyAtMTMgLTI5IC00MyAtNTAgLTY4IC0yMCAtMjUgLTQwCi01NSAtNDQgLTY3IC0zIC0xMyAtMTEgLTIzIC0xNiAtMjMgLTYgMCAtMTcgLTE3IC0yNSAtMzcgLTkgLTIxIC0yNiAtNDkgLTM5Ci02MyAtMzMgLTM0IC0xMzIgLTE3OCAtMTUwIC0yMTYgLTggLTE3IC0yMSAtMzQgLTI5IC0zNyAtOCAtMyAtMjYgLTI4IC00MAotNTQgLTEzIC0yNiAtMzMgLTU3IC00NSAtNjcgLTEyIC0xMSAtMjEgLTI1IC0yMSAtMzIgMCAtNyAtMTkgLTM3IC00MyAtNjYKLTI0IC0yOSAtNTYgLTc2IC03MiAtMTAzIC0xNiAtMjggLTM3IC01NiAtNDcgLTYzIC0xMCAtNyAtMTggLTIwIC0xOCAtMjkgMAotOCAtMTMgLTI3IC0yOCAtNDEgLTE2IC0xNSAtNDMgLTU1IC02MSAtODkgLTE4IC0zNCAtNDggLTc5IC02NSAtMTAwIC00NSAtNTMKLTEwNiAtMTQxIC0xMDYgLTE1MiAwIC01IC0xNCAtMjYgLTMwIC00NyAtODEgLTEwNCAtMTExIC0xNDYgLTEzNiAtMTk1IC0xNQotMzAgLTMzIC02MSAtMzkgLTY5IC02IC04IC0xOCAtMzEgLTI1IC01MCAtNyAtMTkgLTIyIC00NCAtMzIgLTU2IC0xMCAtMTEKLTE4IC0yNSAtMTggLTMxIDAgLTUgLTkgLTE4IC0yMCAtMjggLTExIC0xMCAtMjIgLTI3IC0yNiAtMzggLTMgLTExIC0yMiAtMzYKLTQxIC01NSAtMTkgLTE5IC0zOSAtNDggLTQ1IC02MyAtNSAtMTYgLTE2IC0yOSAtMjQgLTI5IC03IDAgLTI2IC0xOCAtNDAgLTQwCi0xNSAtMjIgLTMyIC00MCAtMzggLTQwIC0yNCAwIC03NyAtNjcgLTgzIC0xMDMgLTMgLTIxIC05IC0zNyAtMTQgLTM3IC01IDAKLTE2IC0xNyAtMjQgLTM3IC05IC0yMSAtMjkgLTUxIC00NCAtNjggLTE1IC0xNiAtNDUgLTU3IC02NiAtOTAgLTUxIC04MyAtODAKLTEyNiAtMTA1IC0xNTUgLTMwIC0zNSAtODcgLTExOSAtMTA0IC0xNTUgLTkgLTE2IC0zMiAtNDkgLTUzIC03MiAtMjEgLTIyCi01MSAtNjYgLTY3IC05NyAtMTYgLTMxIC0zOCAtNjMgLTQ4IC03MiAtMTAgLTEwIC0xOCAtMjIgLTE4IC0yOSAwIC02IC0xNAotMjQgLTMxIC00MSAtMTcgLTE2IC0zOSAtNDcgLTQ5IC02OSAtMTAgLTIyIC0yNyAtNDkgLTM5IC01OSAtMTEgLTExIC0yMSAtMjMKLTIxIC0yOCAwIC01IC0yMCAtMzQgLTQ0IC02NCAtMjUgLTI5IC01NSAtNzYgLTY4IC0xMDQgLTEzIC0yNyAtMjkgLTQ5IC0zNgotNTAgLTcgMCAtMTcgLTEyIC0yMiAtMjYgLTYgLTE0IC0yNSAtNDUgLTQ0IC02NyAtMTkgLTIzIC00OSAtNzAgLTY3IC0xMDUKLTE4IC0zNSAtNDEgLTY4IC01MSAtNzMgLTEwIC01IC0yNyAtMjcgLTM3IC00OCAtMTEgLTIwIC0yNyAtNDMgLTM2IC01MSAtOQotNyAtMjMgLTI5IC0zMCAtNDggLTggLTE5IC0yNiAtNDMgLTQwIC01NCAtMTQgLTExIC0yNSAtMjQgLTI1IC0yOSAwIC0xMiAtNDEKLTcyIC01NyAtODIgLTYgLTQgLTI2IC0zNyAtNDMgLTczIC0xNiAtMzUgLTM3IC02NyAtNDUgLTcxIC05IC0zIC0yOCAtMjYgLTQzCi01MSAtMTQgLTI2IC0zNSAtNTUgLTQ0IC02NCAtMTAgLTEwIC0xOCAtMjUgLTE4IC0zMyAwIC04IC0xNSAtMzIgLTMzIC01MgotMTkgLTIxIC02NSAtODUgLTEwMyAtMTQzIC02OCAtMTA1IC04NSAtMTI3IC0xNTYgLTIwMCAtMjYgLTI3IC0zOCAtNDggLTM4Ci02OCAwIC0xNiAtOSAtMzcgLTIwIC00NyAtMTkgLTE3IC0yMCAtMzEgLTIwIC0yMTIgbDAgLTE5MyAxNjUgMCBjMTYxIDAgMTY3CjEgMjE1IDI3IDI4IDE1IDU5IDQxIDcwIDU4IDEwIDE2IDMyIDQ4IDQ5IDcwIDM2IDQ4IDgxIDEyNCA4MSAxMzYgMCA1IDQgOSAxMAo5IDEwIDAgMjIgMTcgOTcgMTMxIDQ4IDcyIDEwNyAxNTYgMTQxIDE5OSAxMyAxNiAzNSA1MSA0OCA3NyAxNCAyNiAzMiA1MyA0MAo1OSA4IDcgMzkgNTAgNjkgOTUgMzAgNDYgNzEgMTA2IDkyIDEzNCA1MiA2NyAxMjMgMTc1IDEzNCAyMDMgNSAxMiAxNSAyNSAyMwoyOCAxMiA1IDUzIDY1IDExMSAxNjIgMjkgNDkgNTEgNzkgNzEgOTcgMTIgMTEgMzIgNDAgNDUgNjUgMTMgMjQgMzIgNTIgNDIgNjIKOSAxMCAxNyAyMiAxNyAyNyAwIDUgMjEgMzYgNDggNjkgMjYgMzMgNTYgNzUgNjcgOTMgMTEgMTggMjggNDUgMzcgNTkgMTAgMTQKMjQgMzcgMzIgNTEgOSAxNSAyMSAyOSAyOSAzMiA3IDMgMjUgMjggNDAgNTcgMjcgNTIgMzMgNjAgMTEwIDE2MCAyMyAzMCA0Nwo2NiA1MyA4MCA2IDE0IDI4IDQ2IDQ4IDczIDIwIDI2IDM2IDUxIDM2IDU1IDAgNSAxMyAyMCAyOCAzNSAxNiAxNSAzOSA0OCA1MQo3MyAxMyAyNSA1MiA4MyA4NyAxMzAgMzUgNDYgNzEgOTggNzkgMTE0IGwxNiAzMCA3OTkgMCBjNDQwIDAgODAwIC00IDgwMCAtOAowIC01IC05IC0xNyAtMjAgLTI3IC0xMSAtMTAgLTM2IC00NiAtNTUgLTgxIC0yMCAtMzUgLTQwIC02NiAtNDUgLTY5IC02IC00Ci0yMyAtMzQgLTM5IC02OCAtMTYgLTM0IC0zOSAtNzEgLTUwIC04MSAtMTIgLTExIC0yMSAtMjUgLTIxIC0zMiAwIC03IC0yMAotMzggLTQ1IC02OCAtMjUgLTMxIC00NSAtNTkgLTQ1IC02MiAwIC0zIC0xOSAtMzYgLTQzIC03MyAtMjQgLTM2IC00OSAtNzgKLTU3IC05MyAtNyAtMTYgLTE3IC0yOCAtMjEgLTI4IC00IDAgLTIyIC0yOSAtMzkgLTY1IC0xNyAtMzYgLTM1IC02NSAtMzkgLTY1Ci04IDAgLTY0IC04NSAtNzQgLTExMiAtNCAtMTAgLTExIC0xOCAtMTcgLTE4IC02IDAgLTIwIC0xOSAtMzEgLTQyIC0yNiAtNTYKLTQyIC04NCAtNjEgLTEwNSAtOSAtMTAgLTIzIC0zNCAtMzMgLTUzIC0yOSAtNjIgLTQwIC04MCAtNDcgLTgwIC00IDAgLTE3Ci0xNyAtMjggLTM4IC0xMSAtMjAgLTM4IC02MiAtNjAgLTkyIC0yMiAtMzAgLTQwIC02MCAtNDAgLTY2IDAgLTYgLTkgLTE5IC0yMAotMjkgLTExIC0xMCAtMjkgLTM4IC00MSAtNjIgLTEyIC0yNCAtMzEgLTU2IC00MyAtNzEgLTEyIC0xNSAtMzMgLTQ3IC00NSAtNzIKLTEzIC0yNSAtMzIgLTU0IC00MyAtNjUgLTIyIC0yMyAtMTA2IC0xNTAgLTExOSAtMTgwIC00IC0xMSAtMjYgLTQ3IC00OCAtODAKLTIzIC0zMyAtNDEgLTY1IC00MSAtNzEgMCAtNiAtNyAtMTcgLTE2IC0yNSAtMjUgLTIxIC0xNDQgLTIwMyAtMTY1IC0yNTEgLTYKLTE2IC0xNSAtMjggLTE5IC0yOCAtMTUgMCAtNzAgLTEyMiAtNzAgLTE1NCAwIC0zNSA1MyAtMTI2IDczIC0xMjYgNyAwIDI2Ci0xNCA0MiAtMzAgMTYgLTE3IDQ4IC00MiA3MSAtNTUgbDQzIC0yNSAyOTE4IDAgYzI3MzYgMSAyOTIwIDIgMjk1MyAxOCA2OCAzMwo5MiA1NiAxMTYgMTEwIDQ3IDEwNiAyNCAyNzEgLTQxIDMwNiAtMTEgNSAtMzMgMTkgLTUwIDMxIC0zMCAyMCAtMzEgMjAgLTI2ODcKMjMgbC0yNjU3IDIgMTIgMjggYzYgMTUgMzEgNTUgNTQgOTAgMjQgMzQgNDMgNjYgNDMgNzEgMCA0IDEyIDIyIDI4IDM4IDM0IDM4CjExOSAxNzEgMTQ1IDIyOCA4IDE3IDIxIDM2IDMwIDQ0IDEwIDcgMTcgMTggMTcgMjQgMCA1IDMwIDU1IDY4IDEwOSAxMTkgMTc1CjE0NSAyMTYgMTkzIDMwOCAxMyAyNSAzMiA1MSA0MiA1OCA5IDcgMTcgMTkgMTcgMjYgMCA3IDE3IDM1IDM4IDYyIDIyIDI3IDUyCjcyIDY3IDk5IDE2IDI4IDM0IDU3IDQxIDY1IDIyIDI2IDEyNCAxOTkgMTI0IDIxMCAwIDUgMTQgMjIgMzAgMzcgMTcgMTQgMzAKMzAgMzAgMzQgMCA1IDE0IDI4IDMwIDUxIDU0IDc1IDgwIDExNyA4MCAxMjcgMCA1IDExIDIyIDIzIDM4IDIzIDI3IDQxIDU3IDcwCjExOCA4IDE3IDI0IDM5IDM2IDQ5IDExIDExIDIxIDI0IDIxIDMxIDAgNyAxMSAyNCAyNSAzOSAxMyAxNCA0MyA1OSA2NiA5OSAyMwozOSA0OCA4MCA1NiA4OSA4IDkgMjIgMzIgMzEgNTAgbDE3IDMzIDIyNzQgMyBjMTkwNSAyIDIyNzcgNCAyMjkwIDE2IDEwIDggNTQKMTYgMTE1IDIwIDY3IDQgMTA0IDExIDExNiAyMSA5IDggMjUgMTUgMzYgMTUgMTEgMCAzNiA5IDU3IDIwIDIwIDExIDQzIDIwIDUxCjIwIDggMCAzMiAxNSA1NCAzMiAyMiAxOCA1NSA0NCA3MyA1OCA1NSA0MiA3OSA3MSA5MSAxMTEgNiAyMSAxOSA0NiAzMCA1NSAxMAoxMCAxOCAyNiAxOCAzNiAwIDExIDkgMzEgMjAgNDUgMTEgMTQgMjAgMzMgMjAgNDMgMCA5IDExIDI3IDI1IDQwIDE0IDEzIDI1CjMxIDI1IDQxIDAgOSA3IDIyIDE0IDI5IDggNiAyMCAyNyAyNiA0NiA2IDE5IDE2IDM0IDIxIDM0IDUgMCAxNSAxNSAyMyAzMyA3CjE4IDI2IDUzIDQyIDc4IDM4IDU4IDEwNyAxODEgMTM4IDI0NiAxNCAyOCAzMCA1NCAzNSA1OCAxMiA3IDYxIDEwNiA2MSAxMjIgMAo1IDExIDIwIDI1IDMzIDE0IDEzIDI1IDMxIDI1IDQwIDAgOSA3IDI1IDE1IDM2IDggMTAgMTUgMjcgMTUgMzcgMCAxMCAxMSAyOAoyNCA0MCAxNCAxMyAyOCAzNSAzMSA1MCA0IDE0IDEzIDMxIDIxIDM4IDggNiAxNCAxOCAxNCAyNSAwIDggMTEgMjQgMjUgMzYgMTQKMTIgMjUgMjkgMjUgMzggMCAxMCA5IDI5IDIwIDQzIDExIDE0IDIwIDMwIDIwIDM1IDAgNiAxMSAyMyAyNCAzOSAxMyAxNSAyNwozOSAzMSA1MyA0IDE0IDE4IDM5IDMxIDU2IDEzIDE3IDI0IDMzIDI0IDM2IDAgNCAxNiAzNSAzNyA3MCA1NCA5NCA5MyAxNzAgOTMKMTgyIDAgNiA5IDE3IDIwIDI0IDExIDcgMjAgMjIgMjAgMzMgMCAxMiAxMCAzNSAyMyA1MiAyMSAzMSAyMiA0MSAyMiAyMjIgbDAKMTkwIC0yOSA0MyBjLTE2IDIzIC0zNiA0MiAtNDMgNDIgLTkgMCAtMTMgMTggLTEzIDY5IDAgNjEgLTMgNzMgLTI3IDEwMiAtNTEKNjAgLTE0NCA3NyAtMjE4IDM5IC0zOSAtMjAgLTU4IC0yMCAtMTI0MCAtMTkgLTY2MCAxIC0xNjI3IDUgLTIxNTAgOSAtNTIyIDMKLTE0NTggMTAgLTIwODAgMTMgLTYyMSA0IC0xMTM2IDggLTExNDUgMTAgLTggMSAtNTQxIDAgLTExODUgLTN6IG0yODE1IC00OTcKYzAgLTYgLTUwIC04NyAtOTkgLTE2MiAtMzggLTU4IC02MiAtOTggLTcxIC0xMTggLTUgLTEzIC0xNCAtMjMgLTE5IC0yMyAtNSAwCi0yNiAtMzAgLTQ3IC02NyAtMjAgLTM4IC00MyAtNzEgLTUwIC03NSAtNyAtNSAtMjIgLTI5IC0zNSAtNTUgLTEyIC0yNyAtMzAKLTU3IC00MCAtNjggLTkgLTExIC0yNSAtMzYgLTM2IC01NiAtMjMgLTQ1IC0xMTAgLTE3NiAtMTIyIC0xODMgLTUgLTMgLTIxCi0yOSAtMzYgLTU4IC0xNSAtMjkgLTM1IC02MiAtNDQgLTczIC0xMCAtMTEgLTMwIC00NSAtNDUgLTc1IC0xNiAtMzAgLTM2IC02NAotNDUgLTc1IC0yNiAtMzEgLTYxIC04NCAtNjEgLTkxIDAgLTMgLTExIC0yMCAtMjUgLTM4IC0zNiAtNDQgLTExNSAtMTY0IC0xMjUKLTE5MCAtNCAtMTEgLTI0IC00NSAtNDQgLTczIC0yMCAtMjkgLTM2IC01NSAtMzYgLTU5IDAgLTMgLTIwIC0zMSAtNDQgLTYyCi0yNCAtMzEgLTQ2IC02NyAtNTAgLTc5IC00IC0xMSAtMTMgLTIzIC0yMCAtMjYgLTcgLTMgLTI3IC0zNSAtNDUgLTcxIC0xNwotMzUgLTM2IC02OCAtNDEgLTcxIC02IC00IC0yMCAtMjYgLTMxIC01MSBsLTIxIC00NCAtNzk3IDAgYy01MzcgMSAtNzkwIDQKLTc3OSAxMSAxMCA1IDMzIDM4IDUzIDczIDIwIDM1IDQyIDcwIDUwIDc2IDggNyAxNSAxNyAxNSAyMiAwIDEyIDQyIDcxIDU4IDgxCjYgNCAyMiAyNiAzNSA0OSAzNSA2NSA0MyA3NyA2MCA5NiAxMCAxMCAxNyAyMiAxNyAyNiAwIDQgMjEgMzMgNDYgNjMgMjUgMzEKNTQgNzQgNjUgOTUgMjEgNDIgODMgMTI2IDEwNCAxNDMgNyA1IDI1IDM0IDQwIDYzIDE1IDI5IDMxIDU0IDM2IDU3IDEwIDcgNjkKOTQgNjkgMTAyIDAgNCAxMSAxOCAyNCAzMiAxMyAxNSAzNCA0NiA0NyA3MCAxMyAyNSAzMiA1NCA0MiA2NSA1NyA2NyA4NiAxMDYKMTA3IDE0OSAxNCAyNyAzMyA1MyA0MyA1OCA5IDUgMTcgMTQgMTcgMjAgMCA1IDE5IDM2IDQyIDY3IDQ4IDY0IDc2IDEwOCA4NAoxMzUgNCA5IDEwIDE3IDE1IDE3IDggMCA4NyAxMTEgMTE5IDE2OSA4IDE0IDMzIDQ5IDU1IDc4IDIyIDI4IDUxIDcwIDY1IDkyCmwyNCA0MSA3MzggMCBjNDA2IDAgNzM4IC0zIDczOCAtN3ogbTQxMTMgMCBjNTA5IC01IDY2NyAtOSA2NjcgLTE4IDAgLTcgLTkKLTI0IC0yMCAtMzggLTExIC0xNCAtMjAgLTMyIC0yMCAtNDAgMCAtNyAtOSAtMjIgLTIwIC0zMiAtMTEgLTEwIC0yMCAtMjYgLTIwCi0zNSAwIC0xMCAtOSAtMjkgLTIwIC00MyAtMTEgLTE0IC0yMCAtMzIgLTIwIC0zOSAwIC04IC0xMSAtMjUgLTI1IC0zOCAtMTQKLTEzIC0yNSAtMzEgLTI1IC00MCAwIC0xMCAtOCAtMjggLTE4IC00MSAtMTAgLTEzIC0zNiAtNjAgLTU3IC0xMDQgLTIyIC00NAotNDUgLTgzIC01MSAtODcgLTcgLTQgLTI2IC0zNyAtNDMgLTcyIC0xNyAtMzYgLTM2IC02OCAtNDEgLTcxIC01IC0zIC0yMiAtMzIKLTM3IC02MyAtMTQgLTMxIC0zNyAtNzAgLTUwIC04NSAtMTIgLTE2IC0yMyAtMzQgLTIzIC00MSAwIC02IC0yMCAtNDMgLTQ1Ci04MCAtMjUgLTM4IC00NSAtNzcgLTQ1IC04NiAwIC05IC05IC0yNSAtMjAgLTM1IC0xMSAtMTAgLTIwIC0yMiAtMjAgLTI4IDAKLTUgLTkgLTIxIC0xOSAtMzYgLTExIC0xNSAtMjMgLTM5IC0yNiAtNTQgLTQgLTE1IC0xOCAtMzcgLTMxIC00OSAtMTMgLTEzCi0yNCAtMjkgLTI0IC0zNSAwIC0xMiAtNDcgLTEwNSAtOTYgLTE4OCAtMTMgLTIyIC0yOCAtNTIgLTM1IC02NyAtNiAtMTYgLTE1Ci0yOCAtMjAgLTI4IC01IDAgLTIyIC0yOCAtMzkgLTYyIC0xNyAtMzUgLTM3IC03MCAtNDUgLTc4IC0yMCAtMjMgLTY3IC0xMjEKLTc0IC0xNTQgLTUgLTI0IC0xNiAtMzMgLTYxIC01MCAtNTUgLTIxIC01NyAtMjEgLTIxODMgLTIzIGwtMjEyOCAtMyA0MSA1MQpjMjIgMjggNDAgNTYgNDAgNjMgMCA3IDExIDIzIDI0IDM1IDE0IDEzIDM5IDUyIDU3IDg3IDE4IDM1IDM3IDY0IDQxIDY0IDQgMAoxNiAxNyAyNiAzOCAyNCA1MCA0NCA4MyA2MSAxMDUgMTUgMTggMjIgMzAgNTUgODggMTAgMTkgMjcgNDAgMzcgNDcgMTEgNyAxOQoxOCAxOSAyNSAwIDYgMTggMzYgMzkgNjcgMjIgMzEgNTAgNzYgNjQgMTAwIDQyIDc3IDk3IDE2NCAxMDggMTcxIDEyIDcgMzAgMzYKNTQgODYgOCAxOCAyNCAzNyAzNSA0MyAxMSA2IDIwIDE2IDIwIDIzIDAgMTggMzkgODggNjQgMTE3IDEzIDE0IDI5IDQwIDM2IDU5CjcgMTggMjggNTEgNDcgNzMgMTggMjIgMzMgNDQgMzMgNDkgMCA1IDE2IDMwIDM2IDU2IDIxIDI3IDQzIDYzIDUxIDgxIDcgMTgKMjAgMzUgMjggMzggOCAzIDI2IDMxIDQwIDYyIDE0IDMxIDM2IDcwIDQ5IDg3IDEzIDE2IDI1IDM1IDI3IDQwIDEyIDI4IDUyIDg1CjYwIDg1IDUgMCAxNiAxNSAyNCAzMyA5IDE3IDIxIDQyIDI4IDU1IGwxMiAyMiAxNDA1IDAgYzc3MyAwIDE3MDUgLTMgMjA3MyAtN3oiLz4KPC9nPgo8L3N2Zz4K',
                
                // ZMIENIAJĄC TĘ WARTOŚĆ, DOPASUJESZ WYSOKOŚĆ LOGO DO TEKSTU
                height: '9.5px' 

        };

// Funkcja pomocnicza do wykrywania trybu demo
function isDemoModeReceipt() {
    try {
        const fs = require('fs');
        const path = require('path');
        let demoModePath;
        if (process.resourcesPath) {
            // Sprawdź w ukrytej lokalizacji
            demoModePath = path.join(process.resourcesPath, 'app', 'config', 'app_config_v2.dat');
            // Dla kompatybilności sprawdź też starą lokalizację
            if (!fs.existsSync(demoModePath)) {
                demoModePath = path.join(process.resourcesPath, 'demo-mode.json');
            }
        } else {
            demoModePath = path.join(__dirname, '..', 'demo-mode.json');
        }
        if (fs.existsSync(demoModePath)) {
            const demoModeContent = fs.readFileSync(demoModePath, 'utf8');
            const demoModeJson = JSON.parse(demoModeContent);
            return demoModeJson.isDemo === true;
        }
        return false;
    } catch (error) {
        return false;
    }
}

// Funkcja zwracająca dane firmy (demo lub rzeczywiste)
function getCompanyDataForReceipt(settings, isFiscal) {
    const isDemo = isDemoModeReceipt();
    // W trybie demo dla paragonów niefiskalnych używamy rzeczywistych danych firmy (logo pozostaje takie samo)
    // ale zmieniamy tylko BGO na "XYZ 123456"
    if (isDemo && !isFiscal) {
        // Pobierz rzeczywiste dane firmy
        const realCompanyData = (settings.fiscal && settings.fiscal.companyData) || settings.companyData || {
            name: 'DOMYŚLNA NAZWA FIRMY',
            owner: 'Domyślny Właściciel',
            address: 'Domyślny Adres 123, 00-000 Miasto',
            nip: '000-000-00-00',
            bdo: '000000000',
            bgoNumber: 'EAH 000000000'
        };
        
        // Zwróć rzeczywiste dane, ale z zamienionym BGO na "XYZ 123456"
        return {
            ...realCompanyData,
            bgoNumber: "XYZ 123456"
        };
    }
    // W przeciwnym razie zwracamy rzeczywiste dane firmy
    return (settings.fiscal && settings.fiscal.companyData) || settings.companyData || {
        name: 'DOMYŚLNA NAZWA FIRMY',
        owner: 'Domyślny Właściciel',
        address: 'Domyślny Adres 123, 00-000 Miasto',
        nip: '000-000-00-00',
        bdo: '000000000',
        bgoNumber: 'EAH 000000000'
    };
}

// companyData będzie pobrany później w kodzie, po sprawdzeniu isFiscal (zobacz linia ~164)
            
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

// Pobierz dane firmy (demo lub rzeczywiste) - tutaj już mamy dostęp do isFiscal
const companyData = getCompanyDataForReceipt(settings, isFiscal);

let receiptHtmlContent = `<!DOCTYPE html><html><head><title>Paragon</title><style>body { font-family: ${printerFont}; font-size: 11px; line-height: 0.9; margin: 0; padding: 0; width: 78mm; color: #000; } .center { text-align: center; } .bold { font-weight: ${useBold ? 'bold' : 'normal'}; } pre { margin: 0; padding: 0; font-family: inherit; font-size: inherit; white-space: pre-wrap; word-break: break-all; } .flex-line { display: flex; justify-content: space-between; align-items: baseline; } .summary-font { font-family: 'Segoe UI', 'Roboto', Arial, sans-serif; }</style></head><body>
    <div class="center">
        ${companyData.name}<br>
        ${companyData.owner ? companyData.owner + '<br>' : ''}${companyData.address}<br>
        ${companyData.bdo ? companyData.bdo : ''}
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
                    // --- OSTATECZNA, GWARANTOWANA POPRAWKA OBLICZANIA VAT ---
                    // 1. Obliczamy wartość NETTO dla całej pozycji (ilość * cena netto jednostkowa)
                    const totalItemNet = item.quantity * item.product.Cena_Detaliczna;
                    // 2. Obliczamy kwotę VAT od PRAWIDŁOWEJ podstawy (netto)
                    const vatAmount = totalItemNet * (vatRate / 100);
                    // --- KONIEC POPRAWKI ---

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
    <div class="bold" style="transform: scaleY(1.66); font-weight: bold; margin: 2px 0;"><pre>${padLine('RAZEM', `PLN ${transaction.totalAmount.toFixed(2)}`)}</pre></div>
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
           const generateRandomHash = () => ([...Array(38)].map(() => '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 36)]).join(''));
            const randomHash = generateRandomHash();

            // === KLUCZOWA ZMIANA: Wyciągnięcie tylko imienia kasjera ===
            const cashierFirstName = transaction.cashierName ? transaction.cashierName.split(' ')[0] : 'Kasjer';
            // =========================================================

            // Generowanie reszty HTML
            receiptHtmlContent += `</pre>
    <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
       
<div class="bold summary-font" style="transform: scaleY(3); margin: 6px 0; font-weight: bold;">
    <div class="flex-line" style="padding-right: 1ch;">
        <span>SUMA PLN</span>
        <span style="margin-left: auto;">${transaction.totalAmount.toFixed(2)}</span>
    </div>
</div>
  
      <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
`;
            if (transaction.nip) {
                receiptHtmlContent += `

<div class="center" style="font-weight: bold; margin: 2px 0;">NIP NABYWCY:<br>${transaction.nip}</div>`;
            }

          // === OSTATECZNA POPRAWKA FORMATOWANIA NUMERU W STOPCE ===
            let footerIdentifier;
            if (isFiscal) {
                footerIdentifier = `${primaryReceiptIdentifier} / ${receiptNumberStr}`;
            } else {
                // 1. Pobieramy numer paragonu niefiskalnego.
                const nonFiscalNum = transaction.nonFiscalReceiptNumber || 0;
                // 2. Formatujemy go do pożądanego wyglądu: 'F' + 4 cyfry uzupełnione zerami.
                footerIdentifier = `F${String(nonFiscalNum).padStart(4, '0')}`;
            }
            
            receiptHtmlContent += `<pre>${padLine(`${footerIdentifier} #${cashierFirstName}`, formatTime(transaction.timestamp))}</pre>`;
            // === KONIEC OSTATECZNEJ POPRAWKI ===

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
                                              receiptHtmlContent += `<div class="center" style="font-size: 11.5px; margin: 4px 0; transform: scaleY(1.2);">${randomHash}</div>`;            receiptHtmlContent += `
            <div class="center" style="display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 2px;">
                <img src="${logoConfig.base64}" style="height: ${logoConfig.height}; width: auto;" alt="Logo">
                <span style="font-size: 11.5px; display: inline-block; transform: scaleY(1.2);">${companyData.bgoNumber}</span>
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
    // POPRAWKA: Upewnij się, że liczniki są zapisywane jako liczby (nie stringi)
    // Konwertuj na liczby przed zapisem, aby uniknąć problemów z parsowaniem przy ładowaniu
    const receiptCounterNum = typeof counters.receiptCounter === 'number' ? counters.receiptCounter : parseInt(counters.receiptCounter, 10) || 0;
    const fiscalReceiptCounterNum = typeof counters.fiscalReceiptCounter === 'number' ? counters.fiscalReceiptCounter : parseInt(counters.fiscalReceiptCounter, 10) || 0;
    
    stmt.run('receiptCounter', receiptCounterNum);
    stmt.run('fiscalReceiptCounter', fiscalReceiptCounterNum);
})();
console.log(`[LICZNIKI] Zapisano nowe wartości w bazie: Wydruk = ${counters.receiptCounter}, Paragon Fiskalny = ${counters.fiscalReceiptCounter}`);
                    } catch (error) {
                        console.error("[LICZNIKI] Błąd podczas zapisu liczników:", error.message);
                    }
                    
                    // === OTWIERANIE SZUFŁADY PO WYDRUKU PARAGONU NIEFISKALNEGO ===
                    // UWAGA: Otwieranie szuflady jest teraz obsługiwane w main.js PRZED wydrukiem
                    // Ten kod został usunięty, aby uniknąć podwójnego otwierania
                    // === KONIEC OTWIERANIA SZUFŁADY ===
                    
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