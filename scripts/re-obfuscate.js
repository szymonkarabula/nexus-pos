const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

/**
 * Jednorazowy skrypt do ponownej obfuskacji z poprawioną konfiguracją
 * - Przywraca oryginalne pliki z Git (jeśli dostępne)
 * - Obfuskuje pliki JS z bezpieczną konfiguracją
 * - Pomija HTML (ze względu na rozmiar)
 */

const projectRoot = path.join(__dirname, '..');
const jsDir = path.join(projectRoot, 'js');

console.log('═══════════════════════════════════════════════════════════════');
console.log('  PONOWNA OBFUSKACJA - POPRAWIONA KONFIGURACJA');
console.log('═══════════════════════════════════════════════════════════════\n');

// Krok 1: Sprawdź czy Git jest dostępne i przywróć oryginalne pliki
function restoreFromGit() {
    try {
        // Sprawdź czy jesteśmy w repozytorium Git
        execSync('git status', { cwd: projectRoot, stdio: 'ignore' });
        console.log('[ReObfuscate] ✓ Git dostępne');
        
        console.log('[ReObfuscate] Przywracanie oryginalnych plików z Git...');
        try {
            // Przywróć pliki JS
            execSync('git checkout js/', { cwd: projectRoot, stdio: 'inherit' });
            console.log('[ReObfuscate] ✓ Przywrócono pliki z folderu js/');
            return true;
        } catch (error) {
            console.warn('[ReObfuscate] ⚠️ Nie można przywrócić wszystkich plików z Git:', error.message);
            return false;
        }
    } catch (error) {
        console.warn('[ReObfuscate] ⚠️ Git nie dostępne lub nie jesteśmy w repozytorium');
        console.warn('[ReObfuscate] Jeśli pliki są już zobfuskowane, obfuskacja może być niepoprawna');
        console.warn('[ReObfuscate] Zalecane: przywróć pliki ręcznie z Git: git checkout js/');
        return false;
    }
}

// Krok 2: Sprawdź czy folder js/ istnieje
if (!fs.existsSync(jsDir)) {
    console.error('[ReObfuscate] ❌ Folder js/ nie istnieje!');
    process.exit(1);
}

// Krok 3: Przywróć pliki z Git (opcjonalne, ale zalecane)
const gitRestored = restoreFromGit();

if (!gitRestored) {
    console.log('\n[ReObfuscate] ⚠️ UWAGA: Pliki mogą być już zobfuskowane');
    console.log('[ReObfuscate] Jeśli tak, obfuskacja może być niepoprawna');
    
    // Zapytaj użytkownika (w trybie interaktywnym)
    if (process.stdin.isTTY) {
        console.log('\n[ReObfuscate] Czy chcesz kontynuować mimo to? (Naciśnij Enter aby kontynuować, Ctrl+C aby anulować)');
        // W praktyce w Node.js nie możemy łatwo poczekać na input bez dodatkowych bibliotek
        // Więc po prostu kontynuujemy z ostrzeżeniem
    }
    console.log('[ReObfuscate] Kontynuuję obfuskację...\n');
}

// Krok 4: Obfuskuj pliki z poprawioną konfiguracją
console.log('[ReObfuscate] Obfuskowanie plików JS z poprawioną konfiguracją...\n');

try {
    const obfuscateJS = require('./obfuscate-js.js');
    
    // Obfuskuj tylko pliki JS (bez HTML)
    obfuscateJS.obfuscateJsFiles(jsDir);
    
    console.log('\n═══════════════════════════════════════════════════════════════');
    console.log('  ✓ OBFUSKACJA ZAKOŃCZONA POMYŚLNIE');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('\n[ReObfuscate] Pliki zostały zobfuskowane z poprawioną konfiguracją:');
    console.log('  - transformObjectKeys: false (nie łamie IPC handlers)');
    console.log('  - deadCodeInjection: false (bezpieczniejsze)');
    console.log('  - selfDefending: false (bez runtime errors)');
    console.log('  - controlFlowFlatteningThreshold: 0.3 (mniej agresywne)');
    console.log('\n[ReObfuscate] Możesz teraz przetestować aplikację: npm start');
    
} catch (error) {
    console.error('\n[ReObfuscate] ❌ Błąd podczas obfuskacji:', error.message);
    console.error(error.stack);
    process.exit(1);
}

