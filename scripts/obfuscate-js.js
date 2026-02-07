const JavaScriptObfuscator = require('javascript-obfuscator');
const fs = require('fs');
const path = require('path');

// Konfiguracja obfuskacji - bezpieczna obfuskacja (zachowuje działanie aplikacji)
const obfuscationOptions = {
    compact: true,                    // Kompaktowy kod (jedna linia)
    controlFlowFlattening: true,      // Spłaszczenie przepływu kontroli
    controlFlowFlatteningThreshold: 0.3,  // Zmniejszone z 0.75 (mniej agresywne)
    deadCodeInjection: false,         // WYŁĄCZONE - może łamać kod
    debugProtection: false,           // Wyłączone (może powodować problemy w Electron)
    debugProtectionInterval: 0,
    disableConsoleOutput: false,      // Nie blokuj console (może być potrzebne)
    identifierNamesGenerator: 'hexadecimal',  // Nazwy zmiennych w hex (a, b, c, 0x1234, etc.)
    log: false,
    numbersToExpressions: false,      // WYŁĄCZONE - może powodować problemy
    renameGlobals: false,            // Nie zmieniaj nazw globalnych (ważne dla Electron API)
    selfDefending: false,             // WYŁĄCZONE - może powodować runtime errors
    simplify: true,                   // Uproszczenie kodu
    splitStrings: true,               // Podział stringów
    splitStringsChunkLength: 10,
    stringArray: true,                // Tablica stringów
    stringArrayCallsTransform: true,
    stringArrayEncoding: ['base64'],  // Kodowanie stringów w base64
    stringArrayIndexShift: true,
    stringArrayRotate: true,
    stringArrayShuffle: true,
    stringArrayWrappersCount: 2,
    stringArrayWrappersChainedCalls: true,
    stringArrayWrappersParametersMaxCount: 4,
    stringArrayWrappersType: 'function',
    stringArrayThreshold: 0.75,
    transformObjectKeys: false,       // WYŁĄCZONE - łamie IPC handlers, DOM API, event handlers
    unicodeEscapeSequence: false      // Wyłączone (może powodować problemy)
};

// UWAGA: transformObjectKeys: false jest KLUCZOWE - włączenie tej opcji
// zmienia nazwy właściwości obiektów, co łamie:
// - Nazwy handlerów IPC (np. 'db-get-products', 'db-save-cashier')
// - Wywołania DOM API (np. document.getElementById, element.addEventListener)
// - Obsługę eventów (addEventListener, removeEventListener)
// - Właściwości obiektu window (window.electronAPI, window.addEventListener)

/**
 * Obfuskuje kod JavaScript
 */
function obfuscateCode(code) {
    try {
        const obfuscationResult = JavaScriptObfuscator.obfuscate(code, obfuscationOptions);
        return obfuscationResult.getObfuscatedCode();
    } catch (error) {
        console.error('[ObfuscateJS] Błąd podczas obfuskacji:', error.message);
        return code; // Zwróć oryginalny kod w przypadku błędu
    }
}

/**
 * Obfuskuje wszystkie pliki JS w folderze
 */
function obfuscateJsFiles(jsDir) {
    if (!fs.existsSync(jsDir)) {
        console.log('[ObfuscateJS] Folder js/ nie istnieje, pomijam...');
        return;
    }

    const files = fs.readdirSync(jsDir);
    let obfuscatedCount = 0;

    files.forEach(file => {
        if (file.endsWith('.js') && !file.endsWith('.min.js')) {
            const filePath = path.join(jsDir, file);
            try {
                console.log(`[ObfuscateJS] Obfuskowanie ${file}...`);
                const originalCode = fs.readFileSync(filePath, 'utf8');
                const obfuscatedCode = obfuscateCode(originalCode);
                fs.writeFileSync(filePath, obfuscatedCode, 'utf8');
                obfuscatedCount++;
            } catch (error) {
                console.error(`[ObfuscateJS] Błąd podczas obfuskacji ${file}:`, error.message);
            }
        }
    });

    console.log(`[ObfuscateJS] ✓ Zobfuskowano ${obfuscatedCount} plików JS`);
}

/**
 * Obfuskuje inline skrypty w pliku HTML
 */
function obfuscateHtmlScripts(htmlPath) {
    if (!fs.existsSync(htmlPath)) {
        console.log('[ObfuscateJS] Plik HTML nie istnieje, pomijam...');
        return;
    }

    console.log('[ObfuscateJS] Obfuskowanie inline skryptów w HTML...');
    let htmlContent = fs.readFileSync(htmlPath, 'utf8');
    
    // Regex do znajdowania tagów <script> z kodem inline (nie src)
    // Format: <script>...kod...</script> lub <script attributes>...kod...</script>
    // Pomija tagi z atrybutem src (zewnętrzne pliki JS)
    const scriptRegex = /<script(?![^>]*\ssrc\s*=\s*['"][^'"]+['"])([^>]*?)>([\s\S]*?)<\/script>/gi;
    
    let matchCount = 0;
    
    // Użyj replace z funkcją callback dla bezpieczniejszego przetwarzania
    const result = htmlContent.replace(scriptRegex, (match, attributes, scriptContent) => {
        // Sprawdź czy to nie jest pusty skrypt
        const trimmedContent = scriptContent.trim();
        if (trimmedContent.length === 0) {
            // Zachowaj pusty skrypt bez zmian
            return match;
        }
        
        try {
            // Obfuskuj kod JavaScript
            const obfuscatedCode = obfuscateCode(scriptContent);
            matchCount++;
            // Zachowaj atrybuty (jeśli istnieją) lub użyj pustego stringa
            const attrStr = attributes ? attributes.trim() : '';
            return `<script${attrStr ? ' ' + attrStr : ''}>${obfuscatedCode}</script>`;
        } catch (error) {
            console.error(`[ObfuscateJS] Błąd podczas obfuskacji skryptu inline:`, error.message);
            // W przypadku błędu, zachowaj oryginalny skrypt
            return match;
        }
    });
    
    // Zapisz zobfuskowany HTML
    fs.writeFileSync(htmlPath, result, 'utf8');
    console.log(`[ObfuscateJS] ✓ Zobfuskowano ${matchCount} inline skryptów w HTML`);
}

/**
 * Główna funkcja obfuskacji
 */
function main() {
    const projectRoot = path.join(__dirname, '..');
    const jsDir = path.join(projectRoot, 'js');
    const htmlFile = path.join(projectRoot, 'Nexus-Pos.html');

    console.log('[ObfuscateJS] Rozpoczynam obfuskację JavaScript...');
    
    // Obfuskuj pliki JS w folderze js/
    obfuscateJsFiles(jsDir);
    
    // Obfuskuj inline skrypty w HTML
    obfuscateHtmlScripts(htmlFile);
    
    console.log('[ObfuscateJS] ✓ Obfuskacja zakończona');
}

// Uruchom jeśli wywołano bezpośrednio
if (require.main === module) {
    main();
}

module.exports = { obfuscateCode, obfuscateJsFiles, obfuscateHtmlScripts };

