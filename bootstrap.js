const { app } = require('electron');

// Przekierowanie uruchamiania
if (process.argv.includes('--agent')) {
    console.log('[Bootstrap] Uruchamianie trybu AGENT (Node.js)');
    // Nowy agent Node.js (bez Electron)
    try {
        require('./nexus-agent.js');
    } catch (e) {
        console.error('[Bootstrap] Błąd krytyczny podczas ładowania nexus-agent.js:', e.message);
        // Jeśli nie można załadować agenta, nie pozwól procesowi wisieć bez celu
        process.exit(1);
    }
} else {
    console.log('[Bootstrap] Uruchamianie trybu POS (Main)');
    require('./main.js');
}
