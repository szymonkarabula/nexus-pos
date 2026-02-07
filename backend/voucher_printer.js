/**
 * Moduł do drukowania bonów rabatowych
 * Generuje ładny szablon bonu z kodem kreskowym
 */

const { BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

/**
 * Generuje HTML bonu rabatowego
 * @param {Object} voucher - Obiekt bonu
 * @param {Object} companyData - Dane firmy (opcjonalne)
 * @returns {string} HTML bonu
 */
function generateVoucherHTML(voucher, companyData = {}) {
    const amount = (voucher.amount || 0).toFixed(2).replace('.', ',');
    const createdAt = voucher.created_at ? new Date(voucher.created_at).toLocaleDateString('pl-PL') : new Date().toLocaleDateString('pl-PL');
    const expiresAt = voucher.expires_at ? new Date(voucher.expires_at).toLocaleDateString('pl-PL') : new Date().toLocaleDateString('pl-PL');
    const barcode = voucher.barcode || '0000000000000';
    
    // Generuj kod kreskowy jako SVG (uproszczony EAN-13)
    const barcodeSVG = generateBarcodeSVG(barcode);

    return `
<!DOCTYPE html>
<html lang="pl">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Bon Rabatowy</title>
    <style>
        @page {
            size: 80mm 150mm;
            margin: 0;
        }
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: 'Arial', sans-serif;
            width: 80mm;
            padding: 8mm;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: #fff;
            min-height: 150mm;
        }
        .voucher-container {
            background: #fff;
            border-radius: 12px;
            padding: 12mm;
            box-shadow: 0 8px 24px rgba(0,0,0,0.2);
            color: #333;
        }
        .voucher-header {
            text-align: center;
            margin-bottom: 8mm;
            border-bottom: 3px solid #667eea;
            padding-bottom: 6mm;
        }
        .voucher-title {
            font-size: 24px;
            font-weight: bold;
            color: #667eea;
            margin-bottom: 4mm;
            text-transform: uppercase;
            letter-spacing: 2px;
        }
        .voucher-subtitle {
            font-size: 12px;
            color: #666;
            margin-top: 2mm;
        }
        .voucher-amount {
            text-align: center;
            margin: 10mm 0;
            padding: 8mm;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-radius: 8px;
            color: #fff;
        }
        .amount-label {
            font-size: 14px;
            opacity: 0.9;
            margin-bottom: 4mm;
        }
        .amount-value {
            font-size: 48px;
            font-weight: bold;
            line-height: 1;
        }
        .amount-currency {
            font-size: 24px;
            margin-left: 4px;
        }
        .voucher-details {
            margin: 8mm 0;
            font-size: 11px;
            color: #666;
        }
        .detail-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 3mm;
            padding-bottom: 3mm;
            border-bottom: 1px dashed #ddd;
        }
        .detail-label {
            font-weight: 600;
            color: #333;
        }
        .barcode-section {
            text-align: center;
            margin: 10mm 0;
            padding: 6mm;
            background: #f8f9fa;
            border-radius: 8px;
        }
        .barcode-number {
            font-family: 'Courier New', monospace;
            font-size: 16px;
            font-weight: bold;
            letter-spacing: 2px;
            margin-top: 4mm;
            color: #333;
        }
        .voucher-footer {
            text-align: center;
            margin-top: 8mm;
            padding-top: 6mm;
            border-top: 2px dashed #ddd;
            font-size: 10px;
            color: #999;
        }
        .company-name {
            font-weight: bold;
            color: #667eea;
            margin-bottom: 2mm;
        }
        .terms {
            font-size: 9px;
            line-height: 1.4;
            margin-top: 4mm;
        }
    </style>
</head>
<body>
    <div class="voucher-container">
        <div class="voucher-header">
            <div class="voucher-title">Bon Rabatowy</div>
            <div class="voucher-subtitle">Ważny do wykorzystania</div>
        </div>
        
        <div class="voucher-amount">
            <div class="amount-label">Wartość bonu</div>
            <div class="amount-value">
                ${amount}<span class="amount-currency">zł</span>
            </div>
        </div>
        
        <div class="voucher-details">
            <div class="detail-row">
                <span class="detail-label">Kod bonu:</span>
                <span>${barcode}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Data wydania:</span>
                <span>${createdAt}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Ważny do:</span>
                <span>${expiresAt}</span>
            </div>
        </div>
        
        <div class="barcode-section">
            ${barcodeSVG}
            <div class="barcode-number">${barcode}</div>
        </div>
        
        <div class="voucher-footer">
            ${companyData.name ? `<div class="company-name">${companyData.name}</div>` : ''}
            <div class="terms">
                Bon można wykorzystać przy zakupach w sklepie.<br>
                Bon nie podlega wymianie na gotówkę.<br>
                Bon ważny do daty wskazanej powyżej.
            </div>
        </div>
    </div>
</body>
</html>
    `;
}

/**
 * Generuje uproszczony kod kreskowy jako SVG
 * @param {string} barcode - Kod kreskowy (13 cyfr)
 * @returns {string} SVG kod kreskowy
 */
function generateBarcodeSVG(barcode) {
    // Uproszczony kod kreskowy - każda cyfra to pasek
    const barWidth = 2;
    const barHeight = 40;
    let x = 0;
    let svg = `<svg width="200" height="${barHeight + 20}" xmlns="http://www.w3.org/2000/svg">`;
    
    for (let i = 0; i < barcode.length; i++) {
        const digit = parseInt(barcode[i]);
        const barHeightMultiplier = 0.5 + (digit / 10) * 0.5; // Różne wysokości dla różnych cyfr
        const height = barHeight * barHeightMultiplier;
        const y = barHeight + 10 - height;
        
        svg += `<rect x="${x}" y="${y}" width="${barWidth}" height="${height}" fill="#000"/>`;
        x += barWidth + 1;
    }
    
    svg += '</svg>';
    return svg;
}

/**
 * Drukuje bon rabatowy
 * @param {Object} voucher - Obiekt bonu
 * @param {Object} settings - Ustawienia aplikacji
 * @returns {Promise<Object>} Wynik drukowania
 */
async function printVoucher(voucher, settings) {
    return new Promise((resolve, reject) => {
        try {
            const companyData = settings.company || {};
            const html = generateVoucherHTML(voucher, companyData);
            
            // Utwórz tymczasowy plik HTML
            const voucherId = voucher.id || voucher.barcode || `voucher-${Date.now()}`;
            const tempPath = path.join(require('os').tmpdir(), `voucher-${voucherId}.html`);
            fs.writeFileSync(tempPath, html, 'utf8');
            
            // Utwórz okno do drukowania
            const printWindow = new BrowserWindow({
                show: false,
                width: 300,
                height: 600,
                webPreferences: {
                    nodeIntegration: false,
                    contextIsolation: true
                }
            });
            
            console.log('[VoucherPrinter] Ładuję plik HTML:', tempPath);
            printWindow.loadFile(tempPath);
            
            printWindow.webContents.once('did-finish-load', () => {
                // Daj chwilę na renderowanie
                setTimeout(() => {
                    printWindow.webContents.print({
                        silent: false, // Zmienione na false, aby pokazać dialog drukowania
                        printBackground: true,
                        deviceName: settings.printer?.receiptPrinter || null
                    }, (success, failureReason) => {
                        // Usuń tymczasowy plik
                        if (fs.existsSync(tempPath)) {
                            try {
                                fs.unlinkSync(tempPath);
                            } catch (e) {
                                console.warn('[VoucherPrinter] Nie można usunąć pliku tymczasowego:', e);
                            }
                        }
                        
                        // Zamknij okno
                        if (printWindow && !printWindow.isDestroyed()) {
                            printWindow.close();
                        }
                        
                        if (success) {
                            resolve({ success: true });
                        } else {
                            reject(new Error(failureReason || 'Błąd drukowania'));
                        }
                    });
                }, 500); // Czekaj 500ms na renderowanie
            });
            
            printWindow.webContents.once('did-fail-load', (event, errorCode, errorDescription) => {
                console.error('[VoucherPrinter] Błąd ładowania HTML:', errorCode, errorDescription);
                if (fs.existsSync(tempPath)) {
                    try {
                        fs.unlinkSync(tempPath);
                    } catch (e) {}
                }
                if (printWindow && !printWindow.isDestroyed()) {
                    printWindow.close();
                }
                reject(new Error(`Błąd ładowania HTML: ${errorDescription}`));
            });
            
        } catch (error) {
            reject(error);
        }
    });
}

module.exports = {
    generateVoucherHTML,
    printVoucher,
    generateBarcodeSVG
};

