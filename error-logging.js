/**
 * Moduł logowania błędów do lokalnego bufora i Firestore
 * Przechwytuje wszystkie błędy, modale z błędami i powiadomienia z błędami
 */

const path = require('path');
const fs = require('fs');
const { app } = require('electron');
const Database = require('better-sqlite3');
const admin = require('firebase-admin');
// cloudSync nie jest już potrzebny tutaj - Firebase jest inicjalizowany w main.js

let errorBufferDb = null;
let firestoreDb = null;
let isInitialized = false;
let errorBufferPath = null;

/**
 * Aktualizuje referencję do Firestore (wywoływane po inicjalizacji Firebase w main.js)
 */
function setFirestore(firestoreInstance) {
    firestoreDb = firestoreInstance;
    if (firestoreDb) {
        console.log('[ErrorLogging] ✅ Firestore został ustawiony - synchronizacja z chmurą aktywna');
        // Rozpocznij synchronizację z Firestore w tle
        scheduleSyncWithFirestore();
    }
}

/**
 * Inicjalizuje moduł logowania błędów
 */
function init() {
    if (isInitialized) {
        return;
    }

    try {
        // Inicjalizuj lokalną bazę danych dla bufora błędów
        const userDataPath = app.getPath('userData');
        const errorLogsDir = path.join(userDataPath, 'error-logs');
        
        if (!fs.existsSync(errorLogsDir)) {
            fs.mkdirSync(errorLogsDir, { recursive: true });
        }

        errorBufferPath = path.join(errorLogsDir, 'error-buffer.db');
        errorBufferDb = new Database(errorBufferPath);

        // Utwórz tabelę błędów jeśli nie istnieje
        errorBufferDb.exec(`
            CREATE TABLE IF NOT EXISTS errors (
                id TEXT PRIMARY KEY,
                timestamp TEXT NOT NULL,
                type TEXT NOT NULL,
                source TEXT NOT NULL,
                title TEXT,
                message TEXT NOT NULL,
                stack TEXT,
                context TEXT,
                userActions TEXT,
                appState TEXT,
                firestoreSynced INTEGER DEFAULT 0,
                firestorePath TEXT,
                createdAt TEXT DEFAULT (datetime('now'))
            );

            CREATE INDEX IF NOT EXISTS idx_timestamp ON errors(timestamp);
            CREATE INDEX IF NOT EXISTS idx_type ON errors(type);
            CREATE INDEX IF NOT EXISTS idx_synced ON errors(firestoreSynced);
        `);

        console.log('[ErrorLogging] ✅ Lokalny bufor błędów zainicjalizowany:', errorBufferPath);

        // Sprawdź czy Firestore jest dostępny (NIE inicjalizuj Firebase tutaj - to robi main.js)
        // Poczekamy aż Firebase zostanie zainicjalizowany w main.js
        if (admin.apps.length > 0) {
            firestoreDb = admin.firestore();
            console.log('[ErrorLogging] ✅ Firestore jest dostępny');
        } else {
            console.warn('[ErrorLogging] ⚠️ Firestore nie jest zainicjalizowany - błędy będą tylko w lokalnym buforze');
            // Firestore zostanie zainicjalizowany później w main.js - nie próbuj inicjalizować tutaj
        }

        // NIE wywołuj cloudSync.init() tutaj - Firebase nie jest jeszcze zainicjalizowany
        // cloudSync.init() jest wywoływane w main.js PO inicjalizacji Firebase

        isInitialized = true;

        // NIE wywołuj scheduleSyncWithFirestore() tutaj - Firestore może nie być jeszcze zainicjalizowany
        // scheduleSyncWithFirestore() zostanie wywołane w setFirestore() po inicjalizacji Firebase w main.js
    } catch (error) {
        console.error('[ErrorLogging] ❌ Błąd inicjalizacji modułu logowania błędów:', error);
        isInitialized = false;
    }
}

/**
 * Pobiera konfigurację POS aby zbudować ścieżkę Firestore
 */
function getPosConfig() {
    return new Promise((resolve, reject) => {
        try {
            const configPath = path.join(app.getPath('userData'), 'pos-config.json');
            if (!fs.existsSync(configPath)) {
                reject(new Error('Brak pliku konfiguracyjnego'));
                return;
            }
            const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
            resolve(config);
        } catch (error) {
            reject(error);
        }
    });
}

/**
 * Zapisuje błąd do lokalnego bufora
 * @param {string} type - Typ błędu: 'error', 'modal-error', 'notification-error', 'unhandled-exception', 'unhandled-rejection'
 * @param {string} source - Źródło błędu: 'window-error', 'dialog', 'notification', 'process', etc.
 * @param {string} message - Treść błędu
 * @param {string} title - Tytuł (opcjonalny)
 * @param {string} stack - Stack trace (opcjonalny)
 * @param {object} context - Kontekst użytkownika (opcjonalny)
 */
function logError(type, source, message, title = null, stack = null, context = null) {
    if (!isInitialized) {
        init();
        if (!isInitialized) {
            console.error('[ErrorLogging] Nie można zainicjalizować modułu - błąd nie zostanie zapisany');
            return;
        }
    }

    try {
        const errorId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const timestamp = new Date().toISOString();

        // Przygotuj dane błędu
        const errorData = {
            id: errorId,
            timestamp: timestamp,
            type: type,
            source: source,
            title: title || null,
            message: message || 'Brak wiadomości',
            stack: stack || null,
            context: context ? JSON.stringify(context) : null,
            userActions: context && context.recentActions ? JSON.stringify(context.recentActions) : null,
            appState: context && context.appState ? JSON.stringify(context.appState) : null,
            firestoreSynced: 0,
            firestorePath: null
        };

        // Zapisz do lokalnej bazy danych
        const stmt = errorBufferDb.prepare(`
            INSERT INTO errors (
                id, timestamp, type, source, title, message, stack, 
                context, userActions, appState, firestoreSynced
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        stmt.run(
            errorData.id,
            errorData.timestamp,
            errorData.type,
            errorData.source,
            errorData.title,
            errorData.message,
            errorData.stack,
            errorData.context,
            errorData.userActions,
            errorData.appState,
            0
        );

        console.log(`[ErrorLogging] ✅ Błąd zapisany do lokalnego bufora: ${errorId} (${type}/${source})`);

        // Próba natychmiastowej synchronizacji z Firestore (asynchronicznie)
        syncErrorToFirestore(errorData).catch(error => {
            console.error('[ErrorLogging] ❌ Błąd synchronizacji z Firestore:', error);
        });

        return errorId;
    } catch (error) {
        console.error('[ErrorLogging] ❌ Błąd zapisu do lokalnego bufora:', error);
        return null;
    }
}

/**
 * Synchronizuje błąd z Firestore
 */
async function syncErrorToFirestore(errorData) {
    if (!firestoreDb) {
        return;
    }

    try {
        const config = await getPosConfig();
        if (!config || !config.clientId || !config.storeId || !config.terminalId) {
            console.warn('[ErrorLogging] ⚠️ Brak pełnej konfiguracji - pomijam synchronizację z Firestore');
            return;
        }

        const firestorePath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/errors/${errorData.id}`;

        // Przygotuj dane do Firestore
        const firestoreData = {
            id: errorData.id,
            timestamp: errorData.timestamp,
            type: errorData.type,
            source: errorData.source,
            title: errorData.title,
            message: errorData.message,
            stack: errorData.stack,
            context: errorData.context ? JSON.parse(errorData.context) : null,
            userActions: errorData.userActions ? JSON.parse(errorData.userActions) : null,
            appState: errorData.appState ? JSON.parse(errorData.appState) : null,
            synced: true,
            syncedAt: admin.firestore.FieldValue.serverTimestamp(),
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        };

        // Zapisz do Firestore
        await firestoreDb.doc(firestorePath).set(firestoreData);

        // Oznacz jako zsynchronizowany w lokalnej bazie
        if (errorBufferDb) {
            const updateStmt = errorBufferDb.prepare(`
                UPDATE errors 
                SET firestoreSynced = 1, firestorePath = ? 
                WHERE id = ?
            `);
            updateStmt.run(firestorePath, errorData.id);
        }

        console.log(`[ErrorLogging] ✅ Błąd zsynchronizowany z Firestore: ${errorData.id}`);
    } catch (error) {
        console.error('[ErrorLogging] ❌ Błąd synchronizacji z Firestore:', error);
        throw error;
    }
}

/**
 * Synchronizuje wszystkie niezsynchronizowane błędy z Firestore
 */
async function syncAllUnsyncedErrors() {
    if (!firestoreDb || !errorBufferDb) {
        return;
    }

    try {
        const unsyncedErrors = errorBufferDb.prepare(`
            SELECT * FROM errors 
            WHERE firestoreSynced = 0 
            ORDER BY timestamp ASC
            LIMIT 50
        `).all();

        if (unsyncedErrors.length === 0) {
            return;
        }

        console.log(`[ErrorLogging] 🔄 Synchronizuję ${unsyncedErrors.length} niezsynchronizowanych błędów...`);

        for (const error of unsyncedErrors) {
            try {
                await syncErrorToFirestore(error);
                // Małe opóźnienie aby nie przeciążyć Firestore
                await new Promise(resolve => setTimeout(resolve, 100));
            } catch (error) {
                console.error(`[ErrorLogging] ❌ Błąd synchronizacji błędu ${error.id}:`, error);
            }
        }

        console.log('[ErrorLogging] ✅ Synchronizacja niezsynchronizowanych błędów zakończona');
    } catch (error) {
        console.error('[ErrorLogging] ❌ Błąd podczas synchronizacji wszystkich błędów:', error);
    }
}

/**
 * Planuje okresową synchronizację z Firestore
 */
function scheduleSyncWithFirestore() {
    // Synchronizuj natychmiast po inicjalizacji
    setTimeout(() => {
        syncAllUnsyncedErrors().catch(error => {
            console.error('[ErrorLogging] ❌ Błąd natychmiastowej synchronizacji:', error);
        });
    }, 5000); // 5 sekund po starcie

    // Synchronizuj co 5 minut
    setInterval(() => {
        syncAllUnsyncedErrors().catch(error => {
            console.error('[ErrorLogging] ❌ Błąd okresowej synchronizacji:', error);
        });
    }, 5 * 60 * 1000);
}

/**
 * Pobiera wszystkie błędy z lokalnego bufora
 */
function getAllErrors(limit = 100) {
    if (!errorBufferDb) {
        return [];
    }

    try {
        return errorBufferDb.prepare(`
            SELECT * FROM errors 
            ORDER BY timestamp DESC 
            LIMIT ?
        `).all(limit);
    } catch (error) {
        console.error('[ErrorLogging] ❌ Błąd pobierania błędów z bufora:', error);
        return [];
    }
}

/**
 * Usuwa błąd z lokalnego bufora (i Firestore jeśli zsynchronizowany)
 */
async function deleteError(errorId) {
    if (!errorBufferDb) {
        return false;
    }

    try {
        // Pobierz informacje o błędzie
        const error = errorBufferDb.prepare('SELECT firestorePath FROM errors WHERE id = ?').get(errorId);
        
        if (!error) {
            return false;
        }

        // Usuń z lokalnego bufora
        errorBufferDb.prepare('DELETE FROM errors WHERE id = ?').run(errorId);

        // Usuń z Firestore jeśli był zsynchronizowany
        if (error.firestorePath && firestoreDb) {
            try {
                await firestoreDb.doc(error.firestorePath).delete();
                console.log(`[ErrorLogging] ✅ Błąd usunięty z Firestore: ${errorId}`);
            } catch (firestoreError) {
                console.error(`[ErrorLogging] ⚠️ Nie udało się usunąć błędu z Firestore: ${firestoreError.message}`);
            }
        }

        console.log(`[ErrorLogging] ✅ Błąd usunięty z lokalnego bufora: ${errorId}`);
        return true;
    } catch (error) {
        console.error('[ErrorLogging] ❌ Błąd usuwania błędu:', error);
        return false;
    }
}

/**
 * Usuwa wszystkie błędy z lokalnego bufora
 */
function clearAllErrors() {
    if (!errorBufferDb) {
        return false;
    }

    try {
        errorBufferDb.prepare('DELETE FROM errors').run();
        console.log('[ErrorLogging] ✅ Wszystkie błędy usunięte z lokalnego bufora');
        return true;
    } catch (error) {
        console.error('[ErrorLogging] ❌ Błąd usuwania wszystkich błędów:', error);
        return false;
    }
}

/**
 * Pobiera statystyki błędów
 */
function getErrorStats() {
    if (!errorBufferDb) {
        return null;
    }

    try {
        const total = errorBufferDb.prepare('SELECT COUNT(*) as count FROM errors').get();
        const synced = errorBufferDb.prepare('SELECT COUNT(*) as count FROM errors WHERE firestoreSynced = 1').get();
        const unsynced = errorBufferDb.prepare('SELECT COUNT(*) as count FROM errors WHERE firestoreSynced = 0').get();
        const byType = errorBufferDb.prepare(`
            SELECT type, COUNT(*) as count 
            FROM errors 
            GROUP BY type
        `).all();

        return {
            total: total.count,
            synced: synced.count,
            unsynced: unsynced.count,
            byType: byType.reduce((acc, row) => {
                acc[row.type] = row.count;
                return acc;
            }, {})
        };
    } catch (error) {
        console.error('[ErrorLogging] ❌ Błąd pobierania statystyk:', error);
        return null;
    }
}

module.exports = {
    init,
    setFirestore,
    logError,
    getAllErrors,
    deleteError,
    clearAllErrors,
    getErrorStats,
    syncAllUnsyncedErrors
};