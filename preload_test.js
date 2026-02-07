const { contextBridge } = require('electron');

console.log('[preload-test.js] Skrypt został załadowany pomyślnie!');

try {
    contextBridge.exposeInMainWorld('electronAPI', {
        testFunction: () => 'Wiadomość z preload-test.js!'
    });
    console.log('[preload-test.js] Most "electronAPI" z funkcją testową został pomyślnie utworzony.');
} catch (error) {
    console.error('[preload-test.js] KRYTYCZNY BŁĄD podczas tworzenia mostu:', error);
}