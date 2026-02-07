/**
 * Skrypt do obfuskacji tylko pliku Nexus-Pos.html
 * Uruchom: node obfuscate-html-only.js
 */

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
    identifierNamesGenerator: 'hexadecimal',  // Nazwy zmiennych w hex
    log: false,
    numbersToExpressions: false,      // WYŁĄCZONE - może powodować problemy
    renameGlobals: false,            // Nie zmieniaj nazw globalnych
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
    unicodeEscapeSequence: false      // Wyłączone
};

/**
 * Obfuskuje kod JavaScript
 */
function obfuscateCode(code) {
    try {
        const obfuscationResult = JavaScriptObfuscator.obfuscate(code, obfuscationOptions);
        return obfuscationResult.getObfuscatedCode();
    } catch (error) {
        console.error('[ObfuscateHTML] Błąd podczas obfuskacji:', error.message);
        throw error;
    }
}

/**
 * Obfuskuje inline skrypty w pliku HTML
 */
function obfuscateHtmlScripts(htmlPath) {
    if (!fs.existsSync(htmlPath)) {
        console.error(`[ObfuscateHTML] Plik nie istnieje: ${htmlPath}`);
        process.exit(1);
    }

    console.log(`[ObfuscateHTML] Odczytywanie pliku: ${htmlPath}`);
    
    // Sprawdź rozmiar pliku
    const stats = fs.statSync(htmlPath);
    const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
    console.log(`[ObfuscateHTML] Rozmiar pliku: ${fileSizeMB} MB`);
    
    // Utwórz backup przed obfuskacją
    const backupPath = htmlPath + '.backup';
    if (!fs.existsSync(backupPath)) {
        console.log(`[ObfuscateHTML] Tworzenie kopii zapasowej: ${backupPath}`);
        fs.copyFileSync(htmlPath, backupPath);
    } else {
        console.log(`[ObfuscateHTML] Kopia zapasowa już istnieje: ${backupPath}`);
    }

    console.log('[ObfuscateHTML] Obfuskowanie inline skryptów w HTML...');
    let htmlContent = fs.readFileSync(htmlPath, 'utf8');
    
    // Regex do znajdowania tagów <script> z kodem inline (nie src)
    // Format: <script>...kod...</script> lub <script attributes>...kod...</script>
    // Pomija tagi z atrybutem src (zewnętrzne pliki JS)
    const scriptRegex = /<script(?![^>]*\ssrc\s*=\s*['"][^'"]+['"])([^>]*?)>([\s\S]*?)<\/script>/gi;
    
    let matchCount = 0;
    let totalScriptSize = 0;
    
    // Zbierz wszystkie skrypty inline
    const scripts = [];
    let match;
    while ((match = scriptRegex.exec(htmlContent)) !== null) {
        const [fullMatch, attributes, scriptContent] = match;
        const trimmedContent = scriptContent.trim();
        
        if (trimmedContent.length > 0) {
            scripts.push({
                fullMatch,
                attributes: attributes ? attributes.trim() : '',
                content: scriptContent,
                index: match.index
            });
            totalScriptSize += trimmedContent.length;
        }
    }
    
    console.log(`[ObfuscateHTML] Znaleziono ${scripts.length} inline skryptów (łącznie ~${(totalScriptSize / 1024).toFixed(2)} KB)`);
    
    // Obfuskuj skrypty od końca, aby nie zmieniać indeksów
    for (let i = scripts.length - 1; i >= 0; i--) {
        const script = scripts[i];
        const current = scripts.length - i;
        const scriptSizeKB = (script.content.trim().length / 1024).toFixed(2);
        
        try {
            console.log(`[ObfuscateHTML] Rozpoczynam obfuskację skryptu ${current}/${scripts.length} (rozmiar: ${scriptSizeKB} KB)...`);
            process.stdout.write(`PROGRESS:${current}:${scripts.length}:START\n`);
            
            const startTime = Date.now();
            const obfuscatedCode = obfuscateCode(script.content);
            const obfuscationTime = Date.now() - startTime;
            
            const obfuscatedSizeKB = (obfuscatedCode.length / 1024).toFixed(2);
            console.log(`[ObfuscateHTML] Skrypt ${current}/${scripts.length} zobfuskowany (${obfuscationTime}ms, ${scriptSizeKB} KB -> ${obfuscatedSizeKB} KB)`);
            
            console.log(`[ObfuscateHTML] Wstawianie zobfuskowanego kodu z powrotem do HTML...`);
            const attrStr = script.attributes ? ' ' + script.attributes : '';
            const replacement = `<script${attrStr}>${obfuscatedCode}</script>`;
            htmlContent = htmlContent.substring(0, script.index) + replacement + htmlContent.substring(script.index + script.fullMatch.length);
            
            process.stdout.write(`PROGRESS:${current}:${scripts.length}:DONE\n`);
            matchCount++;
            
            console.log(`[ObfuscateHTML] [OK] Skrypt ${current}/${scripts.length} zakonczony`);
        } catch (error) {
            console.error(`[ObfuscateHTML] [BLAD] Blad podczas obfuskacji skryptu ${current}/${scripts.length}:`, error.message);
            console.error(`[ObfuscateHTML] Pomijam ten skrypt i kontynuuję...`);
            process.stdout.write(`PROGRESS:${current}:${scripts.length}:ERROR\n`);
        }
    }
    
    // Zapisz zobfuskowany HTML
    console.log('[ObfuscateHTML] Zapisywanie zobfuskowanego pliku na dysk...');
    const writeStartTime = Date.now();
    fs.writeFileSync(htmlPath, htmlContent, 'utf8');
    const writeTime = Date.now() - writeStartTime;
    console.log(`[ObfuscateHTML] Plik zapisany (${writeTime}ms)`);
    
    // Sprawdź nowy rozmiar
    const newStats = fs.statSync(htmlPath);
    const newFileSizeMB = (newStats.size / (1024 * 1024)).toFixed(2);
    console.log(`[ObfuscateHTML] Nowy rozmiar pliku: ${newFileSizeMB} MB`);
    console.log(`[ObfuscateHTML] [OK] Zobfuskowano ${matchCount} inline skryptow w HTML`);
    
    if (parseFloat(newFileSizeMB) > parseFloat(fileSizeMB) * 2) {
        console.warn(`[ObfuscateHTML] [UWAGA] Rozmiar pliku wzrosl znacznie (${fileSizeMB} MB -> ${newFileSizeMB} MB)`);
        console.warn(`[ObfuscateHTML] Możesz przywrócić kopię zapasową: copy "${backupPath}" "${htmlPath}"`);
    }
}

// Główna funkcja
const htmlFile = path.join(__dirname, 'Nexus-Pos.html');

if (!fs.existsSync(htmlFile)) {
    console.error(`[ObfuscateHTML] Plik nie istnieje: ${htmlFile}`);
    process.exit(1);
}

try {
    obfuscateHtmlScripts(htmlFile);
    console.log('[ObfuscateHTML] [OK] Obfuskacja zakonczona pomyslnie');
    console.log(`[ObfuscateHTML] Kopia zapasowa: ${htmlFile}.backup`);
} catch (error) {
    console.error('[ObfuscateHTML] ❌ Błąd podczas obfuskacji:', error.message);
    
    // Przywróć backup jeśli wystąpił błąd
    const backupPath = htmlFile + '.backup';
    if (fs.existsSync(backupPath)) {
        console.log(`[ObfuscateHTML] Przywracanie kopii zapasowej...`);
        fs.copyFileSync(backupPath, htmlFile);
        console.log(`[ObfuscateHTML] ✓ Przywrócono oryginalny plik z kopii zapasowej`);
    }
    
    process.exit(1);
}

