/**
 * REWRITTEN VOUCHER MODULE
 * Nowy, czystszy sposób budowania i drukowania bonów ESC/POS
 */

const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');
const iconv = require('iconv-lite');

/**
 * Definicje szablonów (uproszczone)
 */
const VOUCHER_TEMPLATES = {
    custom: { name: 'Personalizowany', category: 'modern' },
    biedronka: { name: 'Biedronka Classic', category: 'basic' },
    minimal: { name: 'Minimalistyczny', category: 'basic' },
    elegant: { name: 'Elegancki', category: 'basic' },
    receipt: { name: 'Paragonowy', category: 'basic' }
};

/**
 * Klasa pomocnicza do budowania bufora ESC/POS
 */
class EscposBuilder {
    constructor(width = 48) {
        this.buffer = [];
        this.width = width;
        this.init();
    }

    init() {
        this.buffer.push(Buffer.from([0x1B, 0x40])); // Reset
        this.buffer.push(Buffer.from([0x1B, 0x74, 0x12])); // CP852
        this.buffer.push(Buffer.from([0x1B, 0x33, 0x1E])); // Standardowa interlinia (ok 30 kropek)
    }

    encode(text) {
        // Usuwamy polskie znaki diakrytyczne dla lepszej kompatybilności z CP852 jeśli iconv zawiedzie, 
        // ale tutaj używamy iconv-lite więc powinno być OK.
        return iconv.encode(text, 'cp852');
    }

    write(text) {
        this.buffer.push(this.encode(text));
        return this;
    }

    line(text = '') {
        if (text === '') {
            this.buffer.push(Buffer.from([0x0A]));
        } else {
            this.write(text + '\n');
        }
        return this;
    }

    center(text) {
        this.buffer.push(Buffer.from([0x1B, 0x61, 0x01]));
        if (text) this.write(text + '\n');
        this.buffer.push(Buffer.from([0x1B, 0x61, 0x00]));
        return this;
    }

    bold(on = true) {
        this.buffer.push(Buffer.from([0x1B, 0x45, on ? 1 : 0]));
        return this;
    }

    size(h = 0, w = 0) {
        this.buffer.push(Buffer.from([0x1D, 0x21, (h << 4) | w]));
        return this;
    }

    separator(char = '-') {
        this.line(char.repeat(this.width));
        return this;
    }

    // Nowa metoda do rysowania ozdobnej linii
    fancySeparator(char = '=') {
        this.line(char.repeat(this.width));
        return this;
    }

    // Metoda do rysowania linii bocznych z tekstem w środku
    boxLine(text) {
        const availableWidth = this.width - 4; // | space text space |
        const words = text.split(' ');
        let lines = [];
        let current = '';

        words.forEach(w => {
            if ((current + w).length > availableWidth) {
                lines.push(current.trim());
                current = w + ' ';
            } else {
                current += w + ' ';
            }
        });
        if (current) lines.push(current.trim());

        lines.forEach(l => {
            const padding = ' '.repeat(Math.max(0, Math.floor((availableWidth - l.length) / 2)));
            const extraSpace = (availableWidth - l.length) % 2 === 0 ? '' : ' ';
            this.write(`| ${padding}${l}${padding}${extraSpace} |\n`);
        });
        return this;
    }

    // Metoda do rysowania pustej linii w ramce
    boxEmpty() {
        this.write(`| ${' '.repeat(this.width - 4)} |\n`);
        return this;
    }

    barcode(code) {
        this.buffer.push(Buffer.from([0x1B, 0x61, 0x01])); // Center
        this.buffer.push(Buffer.from([0x1D, 0x68, 0x50])); // Height 80
        this.buffer.push(Buffer.from([0x1D, 0x77, 0x03])); // Width 3
        this.buffer.push(Buffer.from([0x1D, 0x48, 0x00])); // HRI position: none
        this.buffer.push(Buffer.from([0x1D, 0x6B, 0x49, code.length])); // Code 128
        this.buffer.push(Buffer.from(code, 'ascii'));
        this.buffer.push(Buffer.from([0x0A]));
        this.buffer.push(Buffer.from([0x1B, 0x61, 0x00])); // Left
        return this;
    }

    cut() {
        this.buffer.push(Buffer.from([0x1B, 0x64, 0x03])); // Feed 3
        this.buffer.push(Buffer.from([0x1D, 0x56, 0x42, 0x00])); // Partial cut
        return this;
    }

    getBuffer() {
        return Buffer.concat(this.buffer);
    }
}

/**
 * Główna funkcja budująca bon
 */
function buildVoucherBuffer(voucher, settings = {}) {
    const width = settings.printWidth || 48;
    const builder = new EscposBuilder(width);
    
    const config = voucher.config || {};
    const design = settings.discountVouchers?.design || {};
    const companyData = settings.company || settings.companyData || {};
    
    const amount = (voucher.amount || 0).toFixed(2);
    const currency = 'PLN';
    
    // 1. NAGŁÓWEK (Poza ramką dla lepszej czytelności)
    builder.center('================================================');
    const headerText = config.headerText || design.headerText || 'BON RABATOWY';
    builder.bold().size(1, 1).center(headerText.toUpperCase()).size(0, 0).bold(false);
    
    const companyName = config.companyName || companyData.name || companyData.Nazwa || '';
    if (companyName) {
        builder.center(companyName);
    }
    builder.center('------------------------------------------------');

    // 2. KWOTA - DUŻA I WYRAŹNA
    builder.line();
    builder.center('WARTOSC KUPONU');
    builder.bold().size(2, 2).center(`${amount} ${currency}`).size(0, 0).bold(false);
    builder.line();

    // 3. TREŚĆ I DATY
    const bodyText = config.bodyText || design.bodyText || 'DO WYKORZYSTANIA PRZY KOLEJNYCH ZAKUPACH';
    builder.center(bodyText);
    builder.line();

    const created = voucher.created_at ? new Date(voucher.created_at).toLocaleDateString('pl-PL') : '---';
    const expDate = voucher.expires_at ? new Date(voucher.expires_at).toLocaleDateString('pl-PL') : '---';
    
    builder.bold();
    builder.center(`Wazny od: ${created}`);
    builder.center(`Termin uplywa: ${expDate}`);
    builder.bold(false);
    
    builder.line();

    // 4. KOD KRESKOWY (Kluczowy element - musi być widoczny)
    if (voucher.barcode) {
        builder.barcode(voucher.barcode);
        // Numer kodu kreskowego - duży i pogrubiony
        builder.bold().size(1, 0).center(voucher.barcode).size(0, 0).bold(false);
    }

    builder.center('================================================');
    builder.line();

    // 5. REGULAMIN (Lepiej sformatowany)
    builder.bold().center('REGULAMIN KORZYSTANIA Z BONU').bold(false);
    builder.center('-'.repeat(width / 2));
    
    const footerText = config.footerText || '';
    const legalTexts = footerText ? footerText.split('\n') : [
        '- Bon uprawnia do jednorazowej znizki przy zakupach.',
        '- Bon nie podlega wymianie na gotowke ani wydawaniu reszty.',
        '- Promocje nie lacza sie. Wylaczenia: wyroby tytoniowe, alkohol, prasa.',
        '- Lista sklepow dostepna w siedzibie firmy oraz na stronie www.',
        '- Organizator zastrzega prawo do odmowy realizacji bonu w przypadku jego uszkodzenia.'
    ];

    legalTexts.forEach(text => {
        if (!text.trim()) return;
        // Ręczne zawijanie z wcięciem dla punktów
        const words = text.trim().split(' ');
        let current = '';
        words.forEach(w => {
            if ((current + w).length > width - 2) {
                builder.write(current.trim() + '\n');
                current = '  ' + w + ' '; // Wcięcie dla kontynuacji linii
            } else {
                current += w + ' ';
            }
        });
        if (current) builder.write(current.trim() + '\n');
    });

    builder.line();
    builder.bold().center('DZIEKUJEMY ZA ZAKUPY!').bold(false);
    builder.line();

    builder.cut();
    return builder.getBuffer();
}

/**
 * Funkcja drukowania (przepisana na czysto)
 */
async function printVoucherEscpos(voucher, settings) {
    const printerName = settings.printer?.receiptPrinter || settings.selectedPrinter;
    if (!printerName) return { success: false, error: 'Brak wybranej drukarki' };

    try {
        const buffer = buildVoucherBuffer(voucher, settings);
    const pythonScript = path.join(__dirname, 'paragon_niefiskalny.py');
    
    const printData = {
        printerName: printerName,
            escposData: buffer.toString('base64'),
            type: 'voucher'
        };

        const tempPath = path.join(require('os').tmpdir(), `vch_${Date.now()}.json`);
        fs.writeFileSync(tempPath, JSON.stringify(printData));

        return new Promise((resolve) => {
            const py = spawn('python', [pythonScript, tempPath], { windowsHide: true });
            let out = '', err = '';

            py.stdout.on('data', d => out += d.toString());
            py.stderr.on('data', d => err += d.toString());

            py.on('close', (code) => {
                try { fs.unlinkSync(tempPath); } catch(e) {}
                
                if (code !== 0) {
                    return resolve({ success: false, error: `Python Exit ${code}: ${err}` });
                }

                const jsonMatch = out.match(/\{.*\}/s);
                if (jsonMatch) {
                    try {
                        return resolve(JSON.parse(jsonMatch[0]));
                    } catch(e) {
                        return resolve({ success: false, error: 'Błąd parsowania odpowiedzi Pythona' });
                    }
                }
                resolve({ success: true, message: 'Wysłano do drukarki' });
            });
        });

    } catch (e) {
        return { success: false, error: `Błąd krytyczny: ${e.message}` };
    }
}

module.exports = {
    printVoucherEscpos,
    VOUCHER_TEMPLATES
};
