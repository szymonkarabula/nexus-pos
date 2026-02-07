const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');
const QRCode = require('qrcode');
const crypto = require('crypto');

let firestoreDb = null;

function _getFirestorePath(subPath = '') {
    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) {
            return null;
        }
        const config = JSON.parse(fs.readFileSync(configPath));
        if (!config.clientId || !config.storeId || !config.terminalId) {
            return null;
        }
        return `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/${subPath}`;
    } catch (error) {
        console.error('[CloudSync] Błąd odczytu konfiguracji do budowy ścieżki:', error);
        return null;
    }
}

function init() {
    try {
        // Sprawdz czy Firebase juz jest zainicjalizowany
        if (admin.apps.length > 0) {
            // Uzyj istniejącej instancji
            firestoreDb = admin.firestore();
            return;
        }
        
        const serviceAccountPath = path.join(app.getAppPath(), 'firebase-admin-key.json');
        if (fs.existsSync(serviceAccountPath)) {
            const serviceAccount = require(serviceAccountPath);
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount)
            });
            firestoreDb = admin.firestore();
            // Konfiguracja Firestore z ustawieniami (tylko przy nowej inicjalizacji)
            firestoreDb.settings({
                ignoreUndefinedProperties: true
            });
        }
    } catch (error) {
        // Cichy blad - Firebase moze byc juz zainicjalizowany w main.js
        if (admin.apps.length > 0) {
            firestoreDb = admin.firestore();
        } else {
            firestoreDb = null;
        }
    }
}

async function syncData(fullPath, data) {
    if (!firestoreDb) {
        return { success: false, error: 'Moduł chmury nie jest zainicjalizowany.' };
    }
    if (!fullPath) {
        return { success: false, error: 'Brak pełnej ścieżki do synchronizacji. Sprawdź konfigurację terminala.' };
    }
    try {
        await firestoreDb.doc(fullPath).set(data, { merge: true });
        return { success: true };
    } catch (error) {
        console.error(`[CloudSync] BŁĄD ZAPISU do Firestore dla ścieżki ${fullPath}:`, error);
        return { success: false, error: error.message };
    }
}

async function syncShiftState(shiftObject) {
    const fullPath = _getFirestorePath('shift/current');
    if (fullPath) {
        await syncData(fullPath, shiftObject);
    }
}
async function syncTransaction(transactionObject) {
    if (!transactionObject || !transactionObject.id) {
        console.warn('[CloudSync] Próba synchronizacji transakcji bez ID. Pomijam.');
        return;
    }
    const fullPath = _getFirestorePath(`transactions/${transactionObject.id}`);
    if (fullPath) {
        await syncData(fullPath, transactionObject);
    }
}

async function syncCashiersList(cashiersArray) {
    const fullPath = _getFirestorePath('cashiers/list');
    if (fullPath) {
        await syncData(fullPath, { all: cashiersArray });
    }
}

async function syncReport(reportObject) {
    if (!reportObject || !reportObject.id) {
        console.warn('[CloudSync] Próba synchronizacji raportu bez ID. Pomijam.');
        return;
    }
    const fullPath = _getFirestorePath(`reports/${reportObject.id}`);
    if (fullPath) {
        console.log(`[CloudSync] Synchronizuję raport [ID: ${reportObject.id}] do ścieżki: ${fullPath}`);
        await syncData(fullPath, reportObject);
    }
}

// === POCZĄTEK POPRAWIONEGO BLOKU ===

// Plik: CloudSync.txt

// Zastąp te trzy funkcje poniższymi wersjami

// Plik: CloudSync.txt

// === POCZĄTEK ZAKTUALIZOWANEGO BLOKU Z OBSŁUGĄ SESJI ===

async function syncVoidedReceipt(receiptItems, receiptTotal, cashierName, cartSessionId) {
    const path = _getFirestorePath(`shift/current/events/void_receipt_${Date.now()}`);
    if (!path) return;

    const eventData = {
        type: 'receiptVoided',
        timestamp: new Date().toISOString(),
        cashierName: cashierName,
        totalValue: receiptTotal,
        sessionId: cartSessionId, // <-- NOWY PARAMETR
        context: receiptItems.map(item => ({
            product: { Nazwa: item.product.Nazwa, Cena_Brutto_Calculated: item.product.Cena_Brutto_Calculated },
            quantity: item.quantity
        }))
    };
    await syncData(path, eventData);
}

async function syncVoidedItem(item, cashierName, cartSessionId) {
    const path = _getFirestorePath(`shift/current/events/void_item_${Date.now()}`);
    if (!path) return;

    const eventData = {
        type: 'itemVoided',
        timestamp: new Date().toISOString(),
        cashierName: cashierName,
        sessionId: cartSessionId, // <-- NOWY PARAMETR
        context: {
            name: item.product.Nazwa,
            quantity: item.quantity,
            price: item.product.Cena_Brutto_Calculated
        }
    };
    await syncData(path, eventData);
}

async function syncClearedCart(cartItems, cartTotal, cashierName, cartSessionId) {
    const path = _getFirestorePath(`shift/current/events/clear_cart_${Date.now()}`);
    if (!path) return;

    const eventData = {
        type: 'cartCleared',
        timestamp: new Date().toISOString(),
        cashierName: cashierName,
        totalValue: cartTotal,
        sessionId: cartSessionId, // <-- NOWY PARAMETR
        context: cartItems.map(item => ({
            product: { Nazwa: item.product.Nazwa, Cena_Brutto_Calculated: item.product.Cena_Brutto_Calculated },
            quantity: item.quantity
        }))
    };
    await syncData(path, eventData);
}
// === KONIEC ZAKTUALIZOWANEGO BLOKU ===
async function syncFiscalSettings(fiscalSettingsObject) {
    if (!fiscalSettingsObject) return;
    const fullPath = _getFirestorePath('settings/fiscal');
    if (fullPath) {
        // WAŻNE: Upewnij się, że zapisujemy tylko ustawienia fiskalne, nie cały obiekt settings/all
        // Jeśli fiscalSettingsObject zawiera zagnieżdżone obiekty z settings/all, wyciągnij tylko ustawienia fiskalne
        let fiscalDataToSave = { ...fiscalSettingsObject };
        
        // Usuń pole 'fiscal' jeśli przypadkiem jest zagnieżdżone (to byłoby duplikacją)
        if (fiscalDataToSave.fiscal) {
            console.warn('[CloudSync] ⚠️ Wykryto zagnieżdżone pole "fiscal" w syncFiscalSettings - usuwam duplikację');
            delete fiscalDataToSave.fiscal;
        }
        
        // Lista dozwolonych pól ustawień fiskalnych:
        const allowedFiscalFields = [
            'enabled', 'autoConnectEnabled', 'driver', 'fiscalPrinter', 'deviceInstanceId',
            'fiscalMethods', 'nipForcesFiscal', 'printConfirmations', 'appearance', 'companyData',
            'connectionStatus' // Status połączenia dla portalu chmurowego
        ];
        
        // Filtruj tylko dozwolone pola (zachowaj zagnieżdżone obiekty jak fiscalMethods, printConfirmations)
        fiscalDataToSave = Object.keys(fiscalDataToSave).reduce((acc, key) => {
            // Jeśli pole jest dozwolone lub jest zagnieżdżonym obiektem
            if (allowedFiscalFields.includes(key) || (typeof fiscalDataToSave[key] === 'object' && fiscalDataToSave[key] !== null && !Array.isArray(fiscalDataToSave[key]))) {
                acc[key] = fiscalDataToSave[key];
            }
            return acc;
        }, {});
        
        console.log('[CloudSync] Zapisuję ustawienia fiskalne do Firestore (przefiltrowane):', Object.keys(fiscalDataToSave));
        await syncData(fullPath, fiscalDataToSave);
    }
}

/**
 * Synchronizuj ustawienia Europlatformy do Firestore
 */
async function syncEuroplatformSettings(europlatformSettingsObject) {
    if (!europlatformSettingsObject) return;
    const fullPath = _getFirestorePath('settings/europlatform');
    if (fullPath) {
        let europlatformDataToSave = { ...europlatformSettingsObject };
        
        // Lista dozwolonych pól ustawień Europlatformy:
        const allowedEuroplatformFields = [
            'mcuid', 'mpuid', 'printerId', 'locationId', 'posNum', 'pin',
            'vendorCode', 'environment', 'lastSyncTime', 'token', 'cryptoKey',
            'isConnected', 'isRegistered', 'radsrvVersion',
            'retailerName', 'retailerAddress', 'retailerCity'
        ];
        
        // Filtruj tylko dozwolone pola
        europlatformDataToSave = Object.keys(europlatformDataToSave).reduce((acc, key) => {
            if (allowedEuroplatformFields.includes(key)) {
                acc[key] = europlatformDataToSave[key];
            }
            return acc;
        }, {});
        
        // Dodaj timestamp ostatniej aktualizacji
        europlatformDataToSave.lastUpdated = new Date().toISOString();
        
        console.log('[CloudSync] Zapisuję ustawienia Europlatformy do Firestore:', Object.keys(europlatformDataToSave));
        await syncData(fullPath, europlatformDataToSave);
    }
}

async function syncAllSettings(settingsObject) {
    if (!settingsObject) return;
    const fullPath = _getFirestorePath('settings/all');
    if (fullPath) {
        console.log('[CloudSync] Synchronizuję wszystkie ustawienia do Firestore...');
        await syncData(fullPath, settingsObject);
        console.log('[CloudSync] ✅ Wszystkie ustawienia zsynchronizowane do Firestore');
    }
}

// NAPRAWA: Zmienna do przechowywania funkcji unsubscribe dla listenera ustawień
let settingsListenerUnsubscribe = null;

function listenForSettingsChanges(mainWindow, db, updateLoadedSettingsCallback) {
    if (!firestoreDb || !mainWindow) return;
    
    // KLUCZOWA NAPRAWA: Zatrzymaj poprzedni listener przed utworzeniem nowego
    if (settingsListenerUnsubscribe) {
        console.log('[CloudSync] Zatrzymuję poprzedni listener ustawień przed utworzeniem nowego');
        settingsListenerUnsubscribe();
        settingsListenerUnsubscribe = null;
    }
    
    const allSettingsPath = _getFirestorePath('settings/all');
    if (!allSettingsPath) return;
    const listenStart = Date.now();
    console.log(`[CloudSync] Uruchamiam nasłuch na zmiany wszystkich ustawień w czasie rzeczywistym dla ścieżki: ${allSettingsPath}`);
    settingsListenerUnsubscribe = firestoreDb.doc(allSettingsPath).onSnapshot(docSnapshot => {
        if (docSnapshot.exists) {
            const allSettings = docSnapshot.data();
            console.log('[CloudSync] 🔄 Otrzymano aktualizację ustawień z Firestore');
            
            // Aktualizuj lokalną bazę danych i loadedSettings
            if (db && updateLoadedSettingsCallback) {
                try {
                    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
                        .run('settings', JSON.stringify(allSettings));
                    console.log('[CloudSync] ✅ Zaktualizowano lokalne ustawienia z Firestore');
                    
                    // Aktualizuj loadedSettings w main.js
                    updateLoadedSettingsCallback(allSettings);
                    
                    // Powiadom frontend o aktualizacji ustawień
                    mainWindow.webContents.send('firestore-settings-updated', allSettings);
                } catch (error) {
                    console.error('[CloudSync] ❌ Błąd podczas aktualizacji lokalnych ustawień:', error);
                }
            } else {
                // Jeśli baza nie jest dostępna, tylko powiadom frontend
                mainWindow.webContents.send('firestore-settings-updated', allSettings);
            }
        }
    }, err => {
        console.error('[CloudSync] Błąd krytyczny nasłuchu na zmiany ustawień:', err);
    });
    const listenDuration = Date.now() - listenStart;
    console.log(`[STARTUP TIMER] ⏱️ cloudSync.listenForSettingsChanges: ${listenDuration}ms`);
    
    // NAPRAWA: Zwróć funkcję unsubscribe aby można było zatrzymać listener z zewnątrz
    // Zwracamy funkcję która wyczyści globalną zmienną
    return () => {
        if (settingsListenerUnsubscribe) {
            settingsListenerUnsubscribe();
            settingsListenerUnsubscribe = null;
        }
    };
    
    // Nasłuchuj na żądania skanowania portów COM z portalu chmurowego
    // Używamy 'info/data' zamiast 'info' aby mieć parzystą liczbę segmentów (8 zamiast 7)
    const terminalInfoPath = _getFirestorePath('info/data');
    if (terminalInfoPath) {
        console.log(`[CloudSync] Uruchamiam nasłuchiwanie na żądania skanowania portów: ${terminalInfoPath}`);
        firestoreDb.doc(terminalInfoPath).onSnapshot(async (docSnapshot) => {
            if (docSnapshot.exists) {
                const terminalInfo = docSnapshot.data();
                
                // Obsługa żądania skanowania portów
                if (terminalInfo.scanPortsRequested) {
                    console.log('[CloudSync] 🔄 Otrzymano żądanie skanowania portów COM z portalu chmurowego');
                    
                    // Wywołaj skanowanie portów przez IPC
                    mainWindow.webContents.send('scan-ports-requested');
                    
                    // Wyczyść flagę po przetworzeniu
                    try {
                        await firestoreDb.doc(terminalInfoPath).update({
                            scanPortsRequested: false,
                            scanPortsCompleted: new Date().toISOString()
                        });
                        console.log('[CloudSync] ✅ Wyczyszczono flagę scanPortsRequested');
                    } catch (error) {
                        console.error('[CloudSync] ❌ Błąd czyszczenia flagi scanPortsRequested:', error);
                    }
                }
                
                // Obsługa żądania sprawdzenia statusu połączenia
                if (terminalInfo.checkStatusRequested) {
                    console.log('[CloudSync] 🔄 Otrzymano żądanie sprawdzenia statusu połączenia z portalu chmurowego');
                    
                    // Wywołaj sprawdzenie statusu przez IPC
                    mainWindow.webContents.send('check-fiscal-status-requested');
                    
                    // Wyczyść flagę po przetworzeniu
                    try {
                        await firestoreDb.doc(terminalInfoPath).update({
                            checkStatusRequested: false,
                            checkStatusCompleted: new Date().toISOString()
                        });
                        console.log('[CloudSync] ✅ Wyczyszczono flagę checkStatusRequested');
                    } catch (error) {
                        console.error('[CloudSync] ❌ Błąd czyszczenia flagi checkStatusRequested:', error);
                    }
                }
                
                // Obsługa żądania aktualizacji aplikacji
                if (terminalInfo.updateRequested) {
                    console.log('[CloudSync] 🔄 Otrzymano żądanie aktualizacji aplikacji z portalu chmurowego');
                    
                    // Wywołaj sprawdzenie aktualizacji przez IPC
                    mainWindow.webContents.send('check-update-requested');
                    
                    // Wyczyść flagę po przetworzeniu
                    try {
                        await firestoreDb.doc(terminalInfoPath).update({
                            updateRequested: false,
                            updateRequestedAt: new Date().toISOString()
                        });
                        console.log('[CloudSync] ✅ Wyczyszczono flagę updateRequested');
                    } catch (error) {
                        console.error('[CloudSync] ❌ Błąd czyszczenia flagi updateRequested:', error);
                    }
                }
            }
        }, err => {
            console.error('[CloudSync] Błąd nasłuchiwania na żądania z portalu:', err);
        });
    }
}

async function syncFullShiftHistory(reportsArray) {
    if (!Array.isArray(reportsArray)) return;
    const fullPath = _getFirestorePath('shift/history');
    if (fullPath) {
        console.log(`[CloudSync] Synchronizuję pełną historię ${reportsArray.length} zmian...`);
        await syncData(fullPath, { all: reportsArray });
    }
}

// === FUNKCJA POMOCNICZA DO MAPOWANIA PRODUKTU Z FIRESTORE DO LOKALNEJ BAZY ===
function roundToTwoDecimals(num) {
    if (typeof num !== 'number' || isNaN(num)) {
        return 0;
    }
    return Math.round(num * 100) / 100;
}

function mapProductFromFirestore(docId, productData) {
    // Mapowanie tylko niezbędnych pól z Firestore do formatu lokalnej bazy
    const productName = productData.nazwa || 'Brak nazwy';
    const cloudPrice = parseFloat(productData.cenaDet) || 0;
    const cloudVAT = parseFloat(productData.stawkaVat_Procent) || 0;
    const cenaKaucji = parseFloat(productData.cenaKaucji) || 0;
    
    // Mapowanie jednostki: jMId "1" = "szt", inne wartości mogą być zmapowane
    let jednostka = 'szt';
    if (productData.jMId) {
        // Można rozszerzyć mapowanie jednostek jeśli potrzeba
        const jmMap = { '1': 'szt', '2': 'kg', '3': 'l', '4': 'm' };
        jednostka = jmMap[productData.jMId] || 'szt';
    }
    
    // Mapowanie Kod_PLU: zawsze ustawiamy null przy imporcie z chmury, aby uniknąć błędnych wartości (np. PKWiU)
    const kodPLU = null;
    
    // Nazwa kaucji: jeśli cenaKaucji > 0, użyj pola nazwaKaucji z Firestore, a jeśli brak, użyj skrótu produktu lub nazwy
    const nazwaKaucji = cenaKaucji > 0 ? (productData.nazwaKaucji || productData.skrot || productData.nazwa || 'Kaucja') : null;
    
    return {
        Id_Towaru: productData.towId || docId, // Użyj towId z Firestore lub docId jako fallback
        Kod_EAN: productData.kod || null,
        Kod_PLU: kodPLU,
        Nazwa: productName,
        Cena_Detaliczna: cloudPrice,
        Stawka_VAT: cloudVAT,
        Cena_Brutto_Calculated: roundToTwoDecimals(cloudPrice * (1 + cloudVAT / 100)),
        Asortyment: productData.asortyment || null,
        Nazwa_Kaucji: nazwaKaucji,
        Cena_Kaucji: cenaKaucji,
        Jednostka: jednostka,
        Cena_Netto_Zakupu: parseFloat(productData.cenaEw) || 0,
        Marza: parseFloat(productData.marza) || 0,
        Skrot: productData.skrot || null,
        aktualnyStanMagazynowy: parseFloat(productData.aktualnyStanMagazynowy) || 0,
        typTowaru: parseInt(productData.typTowaru) || 0,
        zmiana: productData.zmiana || null,
        zmianaTylkoCen: null // Nie używamy tego pola z Firestore
    };
}

// === FUNKCJA POMOCNICZA DO SPRAWDZANIA I DODAWANIA BRAKUJĄCYCH KOLUMN ===
function ensureProductColumnsExist(db) {
    const requiredColumns = [
        { name: 'Id_Towaru', type: 'TEXT' },
        { name: 'Kod_EAN', type: 'TEXT' },
        { name: 'Kod_PLU', type: 'TEXT' },
        { name: 'Nazwa', type: 'TEXT NOT NULL' },
        { name: 'Cena_Detaliczna', type: 'REAL NOT NULL' },
        { name: 'Cena_Brutto_Calculated', type: 'REAL' },
        { name: 'Stawka_VAT', type: 'TEXT NOT NULL' },
        { name: 'Asortyment', type: 'TEXT' },
        { name: 'Nazwa_Kaucji', type: 'TEXT' },
        { name: 'Cena_Kaucji', type: 'REAL' },
        { name: 'Jednostka', type: 'TEXT DEFAULT \'szt\'' },
        { name: 'Cena_Netto_Zakupu', type: 'REAL DEFAULT 0' },
        { name: 'Marza', type: 'REAL DEFAULT 0' },
        { name: 'Skrot', type: 'TEXT' },
        { name: 'aktualnyStanMagazynowy', type: 'INTEGER DEFAULT 0' },
        { name: 'zmiana', type: 'TEXT' },
        { name: 'zmianaTylkoCen', type: 'TEXT' },
        { name: 'typTowaru', type: 'INTEGER DEFAULT 0' },
        { name: 'source', type: 'TEXT' },
        { name: 'updatedAt', type: 'TEXT' }
    ];
    
    try {
        const existingColumns = db.prepare('PRAGMA table_info(products)').all();
        const existingColumnNames = new Set(existingColumns.map(col => col.name));
        
        let addedCount = 0;
        for (const col of requiredColumns) {
            if (!existingColumnNames.has(col.name)) {
                try {
                    db.exec(`ALTER TABLE products ADD COLUMN ${col.name} ${col.type}`);
                    console.log(`[CloudSync DB AutoFix] ✅ Dodano brakującą kolumnę: ${col.name}`);
                    addedCount++;
                } catch (e) {
                    if (!e.message.includes("duplicate column name")) {
                        console.error(`[CloudSync DB AutoFix] ❌ Błąd dodawania kolumny ${col.name}:`, e.message);
                    }
                }
            }
        }
        
        if (addedCount > 0) {
            console.log(`[CloudSync DB AutoFix] ✅ Dodano ${addedCount} brakujących kolumn do tabeli products`);
        }
        
        return true;
    } catch (error) {
        console.error('[CloudSync DB AutoFix] ❌ Błąd sprawdzania kolumn:', error);
        return false;
    }
}

// === FUNKCJA POMOCNICZA DO ZAPISU PRODUKTU DO LOKALNEJ BAZY (Z AUTO-FIX) ===
function upsertProductToLocalDB(db, item) {
    // Przed zapisem upewnij się, że wszystkie kolumny istnieją
    ensureProductColumnsExist(db);
    
    try {
        const existing = db.prepare('SELECT id FROM products WHERE Id_Towaru = ?').get(item.Id_Towaru);
        
        if (existing) {
            // UPDATE
            db.prepare(`
                UPDATE products SET 
                    Kod_EAN = ?, Kod_PLU = ?, Nazwa = ?, Cena_Detaliczna = ?,
                    Cena_Brutto_Calculated = ?, Stawka_VAT = ?, Asortyment = ?,
                    Nazwa_Kaucji = ?, Cena_Kaucji = ?, Jednostka = ?,
                    Cena_Netto_Zakupu = ?, Marza = ?, Skrot = ?, aktualnyStanMagazynowy = ?,
                    zmiana = ?, zmianaTylkoCen = ?, typTowaru = ?
                WHERE Id_Towaru = ?
            `).run(
                item.Kod_EAN, item.Kod_PLU, item.Nazwa, item.Cena_Detaliczna,
                item.Cena_Brutto_Calculated, item.Stawka_VAT, item.Asortyment,
                item.Nazwa_Kaucji, item.Cena_Kaucji, item.Jednostka,
                item.Cena_Netto_Zakupu, item.Marza, item.Skrot, item.aktualnyStanMagazynowy,
                item.zmiana, item.zmianaTylkoCen, item.typTowaru,
                item.Id_Towaru
            );
            return 'updated';
        } else {
            // INSERT
            db.prepare(`
                INSERT INTO products (
                    Id_Towaru, Kod_EAN, Kod_PLU, Nazwa, Cena_Detaliczna, 
                    Cena_Brutto_Calculated, Stawka_VAT, Asortyment, 
                    Nazwa_Kaucji, Cena_Kaucji, Jednostka, 
                    Cena_Netto_Zakupu, Marza, Skrot, aktualnyStanMagazynowy,
                    zmiana, zmianaTylkoCen, typTowaru
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
                item.Id_Towaru, item.Kod_EAN, item.Kod_PLU, item.Nazwa, item.Cena_Detaliczna,
                item.Cena_Brutto_Calculated, item.Stawka_VAT, item.Asortyment,
                item.Nazwa_Kaucji, item.Cena_Kaucji, item.Jednostka,
                item.Cena_Netto_Zakupu, item.Marza, item.Skrot, item.aktualnyStanMagazynowy,
                item.zmiana, item.zmianaTylkoCen, item.typTowaru
            );
            return 'inserted';
        }
    } catch (error) {
        // Obsługa błędu UNIQUE constraint (duplikat Kod_PLU lub Kod_EAN)
        if (error.message && error.message.includes('UNIQUE constraint failed')) {
            let existingByPLU = null;
            let existingByEAN = null;
            
            // Sprawdź czy produkt z tym Kod_PLU już istnieje
            if (item.Kod_PLU) {
                existingByPLU = db.prepare('SELECT id, Id_Towaru FROM products WHERE Kod_PLU = ?').get(item.Kod_PLU);
            }
            
            // Sprawdź czy produkt z tym Kod_EAN już istnieje
            if (item.Kod_EAN) {
                existingByEAN = db.prepare('SELECT id, Id_Towaru FROM products WHERE Kod_EAN = ?').get(item.Kod_EAN);
            }
            
            // Jeśli znaleziono duplikat, zaktualizuj istniejący produkt
            if (existingByPLU || existingByEAN) {
                const existingId = (existingByPLU || existingByEAN).Id_Towaru;
                console.warn(`[CloudSync DB AutoFix] ⚠️ Wykryto duplikat (Kod_PLU: ${item.Kod_PLU}, Kod_EAN: ${item.Kod_EAN}). Aktualizuję istniejący produkt (Id_Towaru: ${existingId})...`);
                
                // Zaktualizuj istniejący produkt
                db.prepare(`
                    UPDATE products SET 
                        Id_Towaru = ?, Kod_EAN = ?, Kod_PLU = ?, Nazwa = ?, Cena_Detaliczna = ?,
                        Cena_Brutto_Calculated = ?, Stawka_VAT = ?, Asortyment = ?,
                        Nazwa_Kaucji = ?, Cena_Kaucji = ?, Jednostka = ?,
                        Cena_Netto_Zakupu = ?, Marza = ?, Skrot = ?, aktualnyStanMagazynowy = ?,
                        zmiana = ?, zmianaTylkoCen = ?, typTowaru = ?
                    WHERE Id_Towaru = ?
                `).run(
                    item.Id_Towaru, item.Kod_EAN, item.Kod_PLU, item.Nazwa, item.Cena_Detaliczna,
                    item.Cena_Brutto_Calculated, item.Stawka_VAT, item.Asortyment,
                    item.Nazwa_Kaucji, item.Cena_Kaucji, item.Jednostka,
                    item.Cena_Netto_Zakupu, item.Marza, item.Skrot, item.aktualnyStanMagazynowy,
                    item.zmiana, item.zmianaTylkoCen, item.typTowaru,
                    existingId
                );
                console.log(`[CloudSync DB AutoFix] ✅ Zaktualizowano produkt z duplikatem (Id_Towaru: ${existingId} -> ${item.Id_Towaru})`);
                return 'updated';
            }
        }
        
        // Jeśli błąd dotyczy brakującej kolumny, spróbuj dodać ją i ponów próbę
        if (error.message && error.message.includes('no such column')) {
            const columnMatch = error.message.match(/no such column: (\w+)/i);
            if (columnMatch) {
                const missingColumn = columnMatch[1];
                console.warn(`[CloudSync DB AutoFix] ⚠️ Wykryto brakującą kolumnę podczas zapisu: ${missingColumn}. Próbuję dodać...`);
                
                // Określ typ kolumny na podstawie nazwy
                const columnTypes = {
                    'Id_Towaru': 'TEXT',
                    'Kod_EAN': 'TEXT',
                    'Kod_PLU': 'TEXT',
                    'Nazwa': 'TEXT',
                    'Cena_Detaliczna': 'REAL',
                    'Cena_Brutto_Calculated': 'REAL',
                    'Stawka_VAT': 'TEXT',
                    'Asortyment': 'TEXT',
                    'Nazwa_Kaucji': 'TEXT',
                    'Cena_Kaucji': 'REAL',
                    'Jednostka': 'TEXT DEFAULT \'szt\'',
                    'Cena_Netto_Zakupu': 'REAL DEFAULT 0',
                    'Marza': 'REAL DEFAULT 0',
                    'Skrot': 'TEXT',
                    'aktualnyStanMagazynowy': 'INTEGER DEFAULT 0',
                    'zmiana': 'TEXT',
                    'zmianaTylkoCen': 'TEXT',
                    'source': 'TEXT',
                    'updatedAt': 'TEXT'
                };
                
                const columnType = columnTypes[missingColumn] || 'TEXT';
                
                try {
                    db.exec(`ALTER TABLE products ADD COLUMN ${missingColumn} ${columnType}`);
                    console.log(`[CloudSync DB AutoFix] ✅ Dodano kolumnę ${missingColumn}. Ponawiam zapis...`);
                    
                    // Ponów próbę zapisu
                    return upsertProductToLocalDB(db, item);
                } catch (addError) {
                    console.error(`[CloudSync DB AutoFix] ❌ Nie udało się dodać kolumny ${missingColumn}:`, addError.message);
                    throw error; // Rzuć oryginalny błąd
                }
            }
        }
        
        console.error(`[CloudSync] Błąd zapisu produktu ${item.Id_Towaru} do lokalnej bazy:`, error);
        throw error;
    }
}

// === NASŁUCHIWANIE NA ZMIANY PRODUKTÓW ZSYNCHRONIZOWANYCH DO SQL ===
function listenForSyncedProducts(db, mainWindow) {
    if (!firestoreDb || !db) {
        console.warn('[CloudSync] Nie można uruchomić nasłuchiwania produktów - brak Firestore lub bazy danych');
        return null;
    }
    
    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) {
            console.warn('[CloudSync] Brak pliku konfiguracyjnego - pomijam nasłuchiwanie produktów');
            return null;
        }
        
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (!config.clientId || !config.storeId) {
            console.warn('[CloudSync] Brak clientId lub storeId - pomijam nasłuchiwanie produktów');
            return null;
        }
        
        const productsPath = `clients/${config.clientId}/stores/${config.storeId}/products`;
        console.log(`[CloudSync] 🎧 Uruchamiam nasłuchiwanie na produkty zsynchronizowane do SQL: ${productsPath}`);
        
        // Nasłuchuj na zmiany w kolekcji produktów
        // Używamy query z filtrem syncedToSQL === true, ale musimy nasłuchiwać na wszystkie zmiany
        // i filtrować tylko te z syncedToSQL === true
        const unsubscribe = firestoreDb.collection(productsPath).onSnapshot(
            (snapshot) => {
                snapshot.docChanges().forEach(async (change) => {
                    // Nasłuchujemy tylko na zmiany typu MODIFIED (produkt został zaktualizowany)
                    if (change.type !== 'modified') {
                        return;
                    }
                    
                    const productData = change.doc.data();
                    const productId = change.doc.id;
                    
                    // Sprawdź czy produkt ma flagę syncedToSQL === true
                    if (productData.syncedToSQL === true) {
                        try {
                            console.log(`[CloudSync] ✅ Wykryto produkt zsynchronizowany do SQL: ${productId} (${productData.nazwa || 'Brak nazwy'})`);
                            
                            // Zmapuj produkt z Firestore do formatu lokalnej bazy
                            const mappedProduct = mapProductFromFirestore(productId, productData);
                            
                            // Zapisz produkt do lokalnej bazy
                            const result = upsertProductToLocalDB(db, mappedProduct);
                            
                            console.log(`[CloudSync] ✅ Produkt ${productId} został ${result === 'inserted' ? 'dodany' : 'zaktualizowany'} w lokalnej bazie`);
                            
                            // Powiadom frontend o aktualizacji produktów
                            if (mainWindow && !mainWindow.isDestroyed()) {
                                mainWindow.webContents.send('products-updated-from-cloud');
                                console.log('[CloudSync] 📢 Wysłano sygnał do frontendu: products-updated-from-cloud');
                            }
                        } catch (error) {
                            console.error(`[CloudSync] ❌ Błąd podczas synchronizacji produktu ${productId}:`, error);
                        }
                    }
                });
            },
            (error) => {
                console.error('[CloudSync] ❌ Błąd nasłuchiwania na produkty zsynchronizowane do SQL:', error);
            }
        );
        
        console.log('[CloudSync] ✅ Nasłuchiwanie na produkty zsynchronizowane do SQL jest aktywne');
        return unsubscribe;
    } catch (error) {
        console.error('[CloudSync] ❌ Błąd podczas uruchamiania nasłuchiwania produktów:', error);
        return null;
    }
}

/**
 * Synchronizuje towary z Firestore, biorąc pod uwagę tylko różnice.
 * NAJPIERW sprawdza czy są towary w SQLite. Jeśli tak, frontend może je od razu załadować.
 * Potem pobiera towary z Firestore i aktualizuje tylko te, które się zmieniły.
 */
async function syncProductsDifferential(db, mainWindow) {
    if (!firestoreDb || !db) {
        console.warn('[CloudSync] Brak Firestore lub DB - przerywam synchronizację różnicową');
        return { success: false, error: 'Brak połączenia' };
    }

    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) return { success: false, error: 'Brak configu' };
        
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (!config.clientId || !config.storeId) return { success: false, error: 'Brak ID klienta/sklepu' };

        console.log('[CloudSync] 🔄 Rozpoczynam synchronizację różnicową towarów...');

        // 1. Sprawdź czy mamy towary w SQLite
        const localCount = db.prepare('SELECT COUNT(*) as count FROM products').get().count;
        console.log(`[CloudSync] 📦 Towary w SQLite: ${localCount}`);

        // Jeśli są towary, frontend już je pewnie ładuje przez IPC 'db-get-products'
        // ale możemy wysłać sygnał, że dane lokalne są gotowe
        if (localCount > 0 && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('products-local-loaded', { count: localCount });
        }

        // 2. Pobierz towary z Firestore (tylko te oznaczone do synchronizacji SQL)
        const productsPath = `clients/${config.clientId}/stores/${config.storeId}/products`;
        const snapshot = await firestoreDb.collection(productsPath)
            .where('syncedToSQL', '==', true)
            .get();

        console.log(`[CloudSync] ☁️ Towary w Firestore (syncedToSQL): ${snapshot.size}`);

        let updatedCount = 0;
        let insertedCount = 0;

        // 3. Porównaj i aktualizuj tylko różnice
        for (const doc of snapshot.docs) {
            const cloudProduct = doc.data();
            const productId = doc.id;
            
            // Pobierz wersję lokalną (jeśli istnieje)
            const localProduct = db.prepare('SELECT updatedAt, Cena_Detaliczna, Nazwa FROM products WHERE Id_Towaru = ?').get(productId);

            let needsUpdate = false;
            if (!localProduct) {
                needsUpdate = true;
                insertedCount++;
            } else {
                // Proste porównanie daty aktualizacji lub ceny/nazwy
                const cloudUpdatedAt = cloudProduct.updatedAt || cloudProduct.lastUpdated || '';
                if (cloudUpdatedAt !== localProduct.updatedAt || 
                    parseFloat(cloudProduct.cenaDet) !== localProduct.Cena_Detaliczna ||
                    cloudProduct.nazwa !== localProduct.Nazwa) {
                    needsUpdate = true;
                    updatedCount++;
                }
            }

            if (needsUpdate) {
                const mapped = mapProductFromFirestore(productId, cloudProduct);
                // Dodajemy updatedAt do zmapowanego obiektu
                mapped.updatedAt = cloudProduct.updatedAt || cloudProduct.lastUpdated || new Date().toISOString();
                upsertProductToLocalDB(db, mapped);
            }
        }

        console.log(`[CloudSync] ✅ Synchronizacja zakończona. Dodano: ${insertedCount}, Zaktualizowano: ${updatedCount}`);
        
        if ((insertedCount > 0 || updatedCount > 0) && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('products-updated-from-cloud');
        }

        return { success: true, inserted: insertedCount, updated: updatedCount };

    } catch (error) {
        console.error('[CloudSync] ❌ Błąd synchronizacji różnicowej:', error);
        return { success: false, error: error.message };
    }
}

// Funkcja do synchronizacji statusu systemu (CPU, RAM, uptime, itp.)
const os = require('os');
const { exec } = require('child_process');

// Cache dla obliczania CPU usage
let previousCpuInfo = null;

async function syncSystemStatus(additionalData = {}) {
    const fullPath = _getFirestorePath('info/data');
    if (!fullPath || !firestoreDb) return;
    
    try {
        // Pobierz dane systemowe
        const cpus = os.cpus();
        const totalMem = os.totalmem();
        const freeMem = os.freemem();
        const usedMem = totalMem - freeMem;
        const memUsagePercent = Math.round((usedMem / totalMem) * 100);
        
        // Oblicz użycie CPU (dokładniejsza metoda)
        let cpuUsage = calculateCpuUsage(cpus);
        
        // Uptime aplikacji (w sekundach od startu)
        const uptimeSeconds = process.uptime();
        const uptimeFormatted = formatUptime(uptimeSeconds);
        
        // Uptime systemu
        const systemUptimeSeconds = os.uptime();
        const systemUptimeFormatted = formatUptime(systemUptimeSeconds);
        
        // Użycie pamięci przez proces Nexus
        const processMemory = process.memoryUsage();
        const processMemoryMB = Math.round(processMemory.heapUsed / (1024 * 1024));
        
        // Pobierz dane sieci
        const networkInfo = getNetworkInfo();
        
        const statusData = {
            nexus: {
                isRunning: true,
                version: app.getVersion(),
                uptime: uptimeFormatted,
                uptimeSeconds: Math.floor(uptimeSeconds),
                pid: process.pid,
                memoryUsage: processMemory.heapUsed,
                memoryUsageMB: processMemoryMB,
                lastUpdate: new Date().toISOString()
            },
            system: {
                cpuUsage: cpuUsage,
                ramUsage: memUsagePercent,
                totalRam: Math.round(totalMem / (1024 * 1024 * 1024) * 10) / 10, // GB
                freeRam: Math.round(freeMem / (1024 * 1024 * 1024) * 10) / 10, // GB
                usedRam: Math.round(usedMem / (1024 * 1024 * 1024) * 10) / 10, // GB
                platform: os.platform(),
                hostname: os.hostname(),
                uptime: systemUptimeFormatted,
                uptimeSeconds: Math.floor(systemUptimeSeconds),
                cpuModel: cpus.length > 0 ? cpus[0].model : 'N/A',
                cpuCores: cpus.length,
                lastUpdate: new Date().toISOString()
            },
            network: {
                isConnected: true,
                internetConnected: true,
                ...networkInfo,
                lastUpdate: new Date().toISOString(),
                ...additionalData.network
            },
            lastStatusUpdate: new Date().toISOString()
        };
        
        await firestoreDb.doc(fullPath).set(statusData, { merge: true });
        console.log('[CloudSync] ✅ Status systemu zsynchronizowany');
        return { success: true };
    } catch (error) {
        console.error('[CloudSync] ❌ Błąd synchronizacji statusu systemu:', error);
        return { success: false, error: error.message };
    }
}

// Dokładniejsze obliczanie użycia CPU
function calculateCpuUsage(cpus) {
    let totalIdle = 0;
    let totalTick = 0;
    
    cpus.forEach(cpu => {
        for (const type in cpu.times) {
            totalTick += cpu.times[type];
        }
        totalIdle += cpu.times.idle;
    });
    
    const currentCpuInfo = { idle: totalIdle, total: totalTick };
    
    if (previousCpuInfo) {
        const idleDiff = currentCpuInfo.idle - previousCpuInfo.idle;
        const totalDiff = currentCpuInfo.total - previousCpuInfo.total;
        const cpuUsage = totalDiff > 0 ? Math.round(100 - (idleDiff / totalDiff * 100)) : 0;
        previousCpuInfo = currentCpuInfo;
        return Math.max(0, Math.min(100, cpuUsage));
    }
    
    previousCpuInfo = currentCpuInfo;
    return 0;
}

// Pobierz informacje o sieci
function getNetworkInfo() {
    const nets = os.networkInterfaces();
    let wifiStatus = 'N/A';
    let wifiName = 'N/A';
    let ipAddress = 'N/A';
    let macAddress = 'N/A';
    
    for (const name of Object.keys(nets)) {
        for (const net of nets[name]) {
            if (net.family === 'IPv4' && !net.internal) {
                ipAddress = net.address;
                macAddress = net.mac || 'N/A';
                // Sprawdź czy to WiFi (typowe nazwy interfejsów WiFi)
                if (name.toLowerCase().includes('wi-fi') || 
                    name.toLowerCase().includes('wifi') || 
                    name.toLowerCase().includes('wlan') ||
                    name.toLowerCase().includes('wireless')) {
                    wifiStatus = 'Połączony';
                    wifiName = name;
                }
                break;
            }
        }
    }
    
    // Jeśli nie znaleziono WiFi, ale jest jakiś interfejs sieciowy
    if (wifiStatus === 'N/A' && ipAddress !== 'N/A') {
        wifiStatus = 'Ethernet';
    }
    
    return {
        wifiStatus: wifiStatus,
        wifiName: wifiName,
        ipAddress: ipAddress,
        macAddress: macAddress
    };
}

function formatUptime(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    
    if (days > 0) {
        return `${days}d ${hours}h ${minutes}m`;
    } else if (hours > 0) {
        return `${hours}h ${minutes}m`;
    } else {
        return `${minutes}m`;
    }
}

// === SYNCHRONIZACJA SZYBKICH TOWARÓW (QUICK PRODUCTS) ===
async function syncQuickProducts(quickProductsObject) {
    if (!quickProductsObject) return { success: false, error: 'Brak danych quickProducts' };
    
    const fullPath = _getFirestorePath('settings/quickProducts');
    if (!fullPath) {
        return { success: false, error: 'Brak ścieżki do synchronizacji' };
    }
    
    try {
        console.log('[CloudSync] Synchronizuję kafelki szybkich towarów do Firestore...');
        await firestoreDb.doc(fullPath).set({
            tiles: quickProductsObject,
            lastUpdated: new Date().toISOString(),
            source: 'nexus-pos'
        }, { merge: true });
        console.log('[CloudSync] ✅ Kafelki szybkich towarów zsynchronizowane');
        return { success: true };
    } catch (error) {
        console.error('[CloudSync] ❌ Błąd synchronizacji kafelków:', error);
        return { success: false, error: error.message };
    }
}

// === NASŁUCHIWANIE ZMIAN SZYBKICH TOWARÓW Z PORTALU ===
function listenForQuickProductsChanges(mainWindow) {
    if (!firestoreDb || !mainWindow) {
        console.warn('[CloudSync] Nie można uruchomić nasłuchiwania quickProducts - brak Firestore lub mainWindow');
        return null;
    }
    
    const quickProductsPath = _getFirestorePath('settings/quickProducts');
    if (!quickProductsPath) {
        console.warn('[CloudSync] Brak ścieżki quickProducts - pomijam nasłuchiwanie');
        return null;
    }
    
    console.log(`[CloudSync] 🎧 Uruchamiam nasłuchiwanie na zmiany kafelków szybkich towarów: ${quickProductsPath}`);
    
    const unsubscribe = firestoreDb.doc(quickProductsPath).onSnapshot(
        (docSnapshot) => {
            if (docSnapshot.exists) {
                const data = docSnapshot.data();
                
                // Sprawdź czy zmiana pochodzi z portalu (nie z Nexusa)
                if (data.source === 'portal') {
                    console.log('[CloudSync] 🔄 Otrzymano aktualizację kafelków z portalu');
                    
                    // Wyślij do frontendu
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('quick-products-updated-from-cloud', data.tiles);
                        console.log('[CloudSync] 📢 Wysłano sygnał do frontendu: quick-products-updated-from-cloud');
                    }
                }
            }
        },
        (error) => {
            console.error('[CloudSync] ❌ Błąd nasłuchiwania na zmiany quickProducts:', error);
        }
    );
    
    console.log('[CloudSync] ✅ Nasłuchiwanie na zmiany quickProducts jest aktywne');
    return unsubscribe;
}

// === SYNCHRONIZACJA PRZEZ QR CODE ===
// Generuje token synchronizacji i kod QR do skanowania przez telefon
async function generateQRSyncToken() {
    if (!firestoreDb) {
        return { success: false, error: 'Moduł chmury nie jest zainicjalizowany.' };
    }
    
    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) {
            return { success: false, error: 'Brak konfiguracji terminala.' };
        }
        
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (!config.clientId || !config.storeId || !config.terminalId) {
            return { success: false, error: 'Brak pełnej konfiguracji terminala.' };
        }
        
        // Generuj unikalny token synchronizacji
        const syncToken = crypto.randomBytes(32).toString('hex');
        const expiresAt = Date.now() + (5 * 60 * 1000); // Token ważny przez 5 minut
        
        // Zapisz token w Firestore
        const syncPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/sync/qr_token`;
        await firestoreDb.doc(syncPath).set({
            token: syncToken,
            expiresAt: expiresAt,
            createdAt: Date.now(),
            status: 'pending',
            terminalId: config.terminalId,
            storeId: config.storeId,
            clientId: config.clientId
        });
        
        // Generuj URL synchronizacji (do skanowania przez telefon)
        const syncUrl = JSON.stringify({
            type: 'nexus-sync',
            token: syncToken,
            terminalId: config.terminalId,
            storeId: config.storeId,
            clientId: config.clientId,
            timestamp: Date.now()
        });
        
        // Generuj kod QR jako data URL (base64) - mniejszy rozmiar
        const qrDataUrl = await QRCode.toDataURL(syncUrl, {
            errorCorrectionLevel: 'M',
            type: 'image/png',
            width: 250,
            margin: 1
        });
        
        console.log('[CloudSync] ✅ Wygenerowano token synchronizacji QR');
        
        return {
            success: true,
            token: syncToken,
            qrCode: qrDataUrl,
            expiresAt: expiresAt,
            syncUrl: syncUrl
        };
    } catch (error) {
        console.error('[CloudSync] ❌ Błąd generowania tokenu QR:', error);
        return { success: false, error: error.message };
    }
}

// Nasłuchuj na synchronizację z portalu (gdy użytkownik zeskanuje QR)
function listenForQRSync(mainWindow, callback) {
    if (!firestoreDb || !mainWindow) {
        console.warn('[CloudSync] Nie można uruchomić nasłuchiwania QR sync - brak Firestore lub mainWindow');
        return null;
    }
    
    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) {
            console.warn('[CloudSync] Brak pliku konfiguracyjnego - pomijam nasłuchiwanie QR sync');
            return null;
        }
        
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (!config.clientId || !config.storeId || !config.terminalId) {
            console.warn('[CloudSync] Brak clientId, storeId lub terminalId - pomijam nasłuchiwanie QR sync');
            return null;
        }
        
        const syncPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/sync/qr_token`;
        console.log(`[CloudSync] 🎧 Uruchamiam nasłuchiwanie na synchronizację QR: ${syncPath}`);
        
        const unsubscribe = firestoreDb.doc(syncPath).onSnapshot(
            (docSnapshot) => {
                if (docSnapshot.exists) {
                    const syncData = docSnapshot.data();
                    
                    // Sprawdź czy synchronizacja została potwierdzona z portalu
                    if (syncData.status === 'confirmed' && syncData.confirmedAt) {
                        console.log('[CloudSync] ✅ Otrzymano potwierdzenie synchronizacji z portalu');
                        
                        // Wykonaj synchronizację
                        if (callback) {
                            callback(syncData);
                        }
                        
                        // Powiadom frontend
                        if (mainWindow && !mainWindow.isDestroyed()) {
                            mainWindow.webContents.send('qr-sync-confirmed', syncData);
                        }
                        
                        // Wyczyść token po synchronizacji (opcjonalnie)
                        setTimeout(async () => {
                            try {
                                await firestoreDb.doc(syncPath).update({
                                    status: 'completed',
                                    completedAt: Date.now()
                                });
                            } catch (error) {
                                console.error('[CloudSync] Błąd czyszczenia tokenu:', error);
                            }
                        }, 1000);
                    }
                }
            },
            (error) => {
                console.error('[CloudSync] ❌ Błąd nasłuchiwania na synchronizację QR:', error);
            }
        );
        
        console.log('[CloudSync] ✅ Nasłuchiwanie na synchronizację QR jest aktywne');
        return unsubscribe;
    } catch (error) {
        console.error('[CloudSync] ❌ Błąd podczas uruchamiania nasłuchiwania QR sync:', error);
        return null;
    }
}

// Wykonaj synchronizację danych (wywoływane po potwierdzeniu z portalu)
async function performQRSync(syncData) {
    if (!firestoreDb) {
        return { success: false, error: 'Moduł chmury nie jest zainicjalizowany.' };
    }
    
    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) {
            return { success: false, error: 'Brak konfiguracji terminala.' };
        }
        
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (!config.clientId || !config.storeId || !config.terminalId) {
            return { success: false, error: 'Brak pełnej konfiguracji terminala.' };
        }
        
        console.log('[CloudSync] 🔄 Rozpoczynam synchronizację przez QR...');
        
        // Wykonaj pełną synchronizację statusu systemu
        await syncSystemStatus();
        
        // Możesz dodać tutaj inne operacje synchronizacji
        // np. synchronizację produktów, ustawień, itp.
        
        console.log('[CloudSync] ✅ Synchronizacja przez QR zakończona pomyślnie');
        
        return { success: true, message: 'Synchronizacja zakończona pomyślnie' };
    } catch (error) {
        console.error('[CloudSync] ❌ Błąd synchronizacji przez QR:', error);
        return { success: false, error: error.message };
    }
}

// === MODUŁ GAZETEK REKLAMOWYCH (PROMOTIONAL FLYERS) ===
// Pobieranie plików PDF z Firebase Storage i synchronizacja z Firestore

const https = require('https');
const http = require('http');

// Folder lokalny dla gazetek
function getFlyersFolderPath() {
    const appDataPath = app.getPath('userData');
    return path.join(appDataPath, 'gazetki');
}

// Upewnij się że folder gazetek istnieje
function ensureFlyersFolderExists() {
    const flyersPath = getFlyersFolderPath();
    if (!fs.existsSync(flyersPath)) {
        fs.mkdirSync(flyersPath, { recursive: true });
        console.log('[CloudSync Flyers] 📁 Utworzono folder gazetek:', flyersPath);
    }
    return flyersPath;
}

// Pobierz plik PDF z URL do lokalnego folderu
async function downloadFlyerPdf(flyer, retryCount = 0, maxRetries = 5) {
    return new Promise(async (resolve, reject) => {
        if (!flyer.pdfUrl) {
            console.warn(`[CloudSync Flyers] ⚠️ Gazetka "${flyer.name}" nie ma pdfUrl - pomijam pobieranie`);
            resolve({ success: false, reason: 'no_url' });
            return;
        }
        
        const flyersPath = ensureFlyersFolderExists();
        const localFileName = `${flyer.id}_${flyer.fileName || 'gazetka.pdf'}`.replace(/[^a-zA-Z0-9._-]/g, '_');
        const localFilePath = path.join(flyersPath, localFileName);
        
        console.log(`[CloudSync Flyers] 🔍 Sprawdzam plik lokalny: ${localFilePath}`);
        
        // Sprawdź czy plik już istnieje
        if (fs.existsSync(localFilePath)) {
            const stats = fs.statSync(localFilePath);
            // Jeśli plik istnieje i ma rozmiar > 0, uznaj za pobrany
            if (stats.size > 0) {
                console.log(`[CloudSync Flyers] ✅ Gazetka "${flyer.name}" już istnieje lokalnie (rozmiar: ${stats.size} bajtów)`);
                resolve({ success: true, localPath: localFilePath, alreadyExists: true });
                return;
            } else {
                console.log(`[CloudSync Flyers] ⚠️ Plik lokalny istnieje ale jest pusty, pobieram ponownie.`);
            }
        }
        
        console.log(`[CloudSync Flyers] 📥 Pobieram gazetkę "${flyer.name}" z URL...`);
        console.log(`[CloudSync Flyers] URL: ${flyer.pdfUrl.substring(0, 100)}...`);
        
        try {
            const protocol = flyer.pdfUrl.startsWith('https') ? https : http;
            
            const request = protocol.get(flyer.pdfUrl, (response) => {
                // Obsługa przekierowania
                if (response.statusCode === 301 || response.statusCode === 302) {
                    const redirectUrl = response.headers.location;
                    console.log(`[CloudSync Flyers] ↪️ Przekierowanie do: ${redirectUrl.substring(0, 80)}...`);
                    downloadFlyerPdf({ ...flyer, pdfUrl: redirectUrl }, retryCount, maxRetries)
                        .then(resolve)
                        .catch(reject);
                    return;
                }
                
                // Sprawdź czy plik jest gotowy (status 200)
                if (response.statusCode !== 200) {
                    console.warn(`[CloudSync Flyers] ⚠️ Błąd HTTP ${response.statusCode} dla "${flyer.name}"`);
                    
                    // Retry jeśli nie przekroczono limitu
                    if (retryCount < maxRetries) {
                        const delay = Math.pow(2, retryCount) * 1000; // Exponential backoff: 1s, 2s, 4s, 8s, 16s
                        console.log(`[CloudSync Flyers] ⏳ Retry ${retryCount + 1}/${maxRetries} za ${delay/1000}s...`);
                        setTimeout(() => {
                            downloadFlyerPdf(flyer, retryCount + 1, maxRetries)
                                .then(resolve)
                                .catch(reject);
                        }, delay);
                    } else {
                        resolve({ success: false, reason: `http_error_${response.statusCode}`, retries: retryCount });
                    }
                    return;
                }
                
                // Zapisz plik do lokalnego folderu
                const fileStream = fs.createWriteStream(localFilePath);
                response.pipe(fileStream);
                
                fileStream.on('finish', () => {
                    fileStream.close();
                    const stats = fs.statSync(localFilePath);
                    console.log(`[CloudSync Flyers] ✅ Pobrano gazetkę "${flyer.name}" (${Math.round(stats.size / 1024)}KB): ${localFilePath}`);
                    resolve({ success: true, localPath: localFilePath, size: stats.size });
                });
                
                fileStream.on('error', (err) => {
                    fs.unlinkSync(localFilePath); // Usuń niekompletny plik
                    console.error(`[CloudSync Flyers] ❌ Błąd zapisu pliku:`, err);
                    reject(err);
                });
            });
            
            request.on('error', (err) => {
                console.error(`[CloudSync Flyers] ❌ Błąd pobierania:`, err);
                
                // Retry przy błędach sieciowych
                if (retryCount < maxRetries) {
                    const delay = Math.pow(2, retryCount) * 1000;
                    console.log(`[CloudSync Flyers] ⏳ Retry po błędzie sieci ${retryCount + 1}/${maxRetries} za ${delay/1000}s...`);
                    setTimeout(() => {
                        downloadFlyerPdf(flyer, retryCount + 1, maxRetries)
                            .then(resolve)
                            .catch(reject);
                    }, delay);
                } else {
                    reject(err);
                }
            });
            
            // Timeout dla żądania
            request.setTimeout(30000, () => {
                request.abort();
                console.warn(`[CloudSync Flyers] ⏱️ Timeout pobierania "${flyer.name}"`);
                
                if (retryCount < maxRetries) {
                    const delay = Math.pow(2, retryCount) * 1000;
                    console.log(`[CloudSync Flyers] ⏳ Retry po timeout ${retryCount + 1}/${maxRetries} za ${delay/1000}s...`);
                    setTimeout(() => {
                        downloadFlyerPdf(flyer, retryCount + 1, maxRetries)
                            .then(resolve)
                            .catch(reject);
                    }, delay);
                } else {
                    reject(new Error('Download timeout'));
                }
            });
        } catch (error) {
            console.error(`[CloudSync Flyers] ❌ Błąd podczas pobierania:`, error);
            reject(error);
        }
    });
}

// Usuń lokalne pliki gazetek które zostały usunięte z chmury
function cleanupLocalFlyers(cloudFlyers) {
    const flyersPath = getFlyersFolderPath();
    if (!fs.existsSync(flyersPath)) return;
    
    const cloudIds = new Set((cloudFlyers || []).map(f => f.id));
    const localFiles = fs.readdirSync(flyersPath);
    
    for (const file of localFiles) {
        // Wyciągnij ID z nazwy pliku (format: {id}_{nazwa}.pdf)
        const fileId = file.split('_')[0];
        
        if (!cloudIds.has(fileId)) {
            const filePath = path.join(flyersPath, file);
            try {
                fs.unlinkSync(filePath);
                console.log(`[CloudSync Flyers] 🗑️ Usunięto lokalną gazetkę (nie ma w chmurze): ${file}`);
            } catch (err) {
                console.error(`[CloudSync Flyers] ❌ Błąd usuwania pliku ${file}:`, err);
            }
        }
    }
}

// Usuń wygasłe gazetki lokalnie
function cleanupExpiredFlyers(flyers) {
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const flyersPath = getFlyersFolderPath();
    
    for (const flyer of (flyers || [])) {
        if (flyer.autoDeleteAfterExpiry) {
            const endDate = new Date(flyer.endDate);
            endDate.setHours(23, 59, 59, 999);
            
            if (today > endDate) {
                // Gazetka wygasła - usuń lokalnie
                const localFileName = `${flyer.id}_${flyer.fileName || 'gazetka.pdf'}`.replace(/[^a-zA-Z0-9._-]/g, '_');
                const localFilePath = path.join(flyersPath, localFileName);
                
                if (fs.existsSync(localFilePath)) {
                    try {
                        fs.unlinkSync(localFilePath);
                        console.log(`[CloudSync Flyers] 🗑️ Usunięto wygasłą gazetkę lokalnie: ${flyer.name}`);
                    } catch (err) {
                        console.error(`[CloudSync Flyers] ❌ Błąd usuwania wygasłej gazetki:`, err);
                    }
                }
            }
        }
    }
}

// Pobierz ścieżkę lokalną dla gazetki (jeśli już pobrana)
function getLocalFlyerPath(flyer) {
    if (!flyer || !flyer.id) return null;
    
    const flyersPath = getFlyersFolderPath();
    const localFileName = `${flyer.id}_${flyer.fileName || 'gazetka.pdf'}`.replace(/[^a-zA-Z0-9._-]/g, '_');
    const localFilePath = path.join(flyersPath, localFileName);
    
    if (fs.existsSync(localFilePath)) {
        return localFilePath;
    }
    return null;
}

// Nasłuchuj na zmiany gazetek w Firestore
let flyersListenerUnsubscribe = null;

function listenForPromotionalFlyers(mainWindow, db, updateSettingsCallback) {
    if (!firestoreDb || !mainWindow) {
        console.warn('[CloudSync Flyers] Nie można uruchomić nasłuchiwania gazetek - brak Firestore lub mainWindow');
        return null;
    }
    
    // Zatrzymaj poprzedni listener jeśli istnieje
    if (flyersListenerUnsubscribe) {
        console.log('[CloudSync Flyers] Zatrzymuję poprzedni listener gazetek');
        flyersListenerUnsubscribe();
        flyersListenerUnsubscribe = null;
    }
    
    const allSettingsPath = _getFirestorePath('settings/all');
    if (!allSettingsPath) {
        console.warn('[CloudSync Flyers] Brak ścieżki ustawień - pomijam nasłuchiwanie gazetek');
        return null;
    }
    
    console.log(`[CloudSync Flyers] 🎧 Uruchamiam nasłuchiwanie na gazetki reklamowe: ${allSettingsPath}`);
    
    // Zmienna do śledzenia czy to pierwsze załadowanie
    let isFirstLoad = true;
    
    flyersListenerUnsubscribe = firestoreDb.doc(allSettingsPath).onSnapshot(
        async (docSnapshot) => {
            if (!docSnapshot.exists) return;
            
            const allSettings = docSnapshot.data();
            const flyersData = allSettings.promotionalFlyers;
            
            if (!flyersData) {
                console.log('[CloudSync Flyers] ℹ️ Brak danych promotionalFlyers w settings/all');
                return;
            }
            
            const flyers = flyersData.flyers || [];
            console.log(`[CloudSync Flyers] 📰 Otrzymano aktualizację gazetek: ${flyers.length} gazetek`);
            
            // Wyczyść lokalne pliki które zostały usunięte z chmury
            cleanupLocalFlyers(flyers);
            
            // Wyczyść wygasłe gazetki lokalnie
            cleanupExpiredFlyers(flyers);
            
            // Pobierz nowe gazetki z URL
            let downloadedCount = 0;
            let failedCount = 0;
            
            for (const flyer of flyers) {
                // Sprawdź czy gazetka jest aktywna i ma URL
                if (!flyer.enabled) {
                    console.log(`[CloudSync Flyers] ⏭️ Gazetka "${flyer.name}" jest wyłączona - pomijam pobieranie`);
                    continue;
                }
                
                if (!flyer.pdfUrl) {
                    console.log(`[CloudSync Flyers] ⚠️ Gazetka "${flyer.name}" nie ma pdfUrl`);
                    continue;
                }
                
                try {
                    console.log(`[CloudSync Flyers] 🔄 Sprawdzam/Pobieram: "${flyer.name}"`);
                    const result = await downloadFlyerPdf(flyer);
                    if (result.success && !result.alreadyExists) {
                        downloadedCount++;
                    }
                } catch (err) {
                    console.error(`[CloudSync Flyers] ❌ Błąd pobierania gazetki "${flyer.name}":`, err);
                    failedCount++;
                }
            }
            
            if (downloadedCount > 0 || failedCount > 0) {
                console.log(`[CloudSync Flyers] 📊 Podsumowanie: pobrano ${downloadedCount}, błędy ${failedCount}`);
            }
            
            // Aktualizuj lokalne ustawienia z informacją o ścieżkach lokalnych
            const flyersWithLocalPaths = flyers.map(flyer => ({
                ...flyer,
                localPath: getLocalFlyerPath(flyer)
            }));
            
            // Powiadom frontend o aktualizacji gazetek
            if (mainWindow && !mainWindow.isDestroyed()) {
                const flyersUpdateData = {
                    flyers: flyersWithLocalPaths,
                    enabled: flyersData.enabled,
                    screensaverDelay: flyersData.screensaverDelay,
                    pageDuration: flyersData.pageDuration,
                    downloadedCount,
                    failedCount,
                    isFirstLoad
                };
                
                mainWindow.webContents.send('promotional-flyers-updated', flyersUpdateData);
                console.log('[CloudSync Flyers] 📢 Wysłano sygnał do frontendu: promotional-flyers-updated');
                
                // Wyślij również do ekranu klienta (jeśli istnieje)
                const { BrowserWindow } = require('electron');
                const allWindows = BrowserWindow.getAllWindows();
                const customerDisplayWindow = allWindows.find(w => 
                    w.webContents.getURL().includes('customer_display')
                );
                
                if (customerDisplayWindow && !customerDisplayWindow.isDestroyed()) {
                    customerDisplayWindow.webContents.send('refresh-flyers', flyersUpdateData);
                    console.log('[CloudSync Flyers] 📢 Wysłano sygnał do ekranu klienta: refresh-flyers');
                }
            }
            
            isFirstLoad = false;
        },
        (error) => {
            console.error('[CloudSync Flyers] ❌ Błąd nasłuchiwania na gazetki:', error);
        }
    );
    
    console.log('[CloudSync Flyers] ✅ Nasłuchiwanie na gazetki reklamowe jest aktywne');
    
    return () => {
        if (flyersListenerUnsubscribe) {
            flyersListenerUnsubscribe();
            flyersListenerUnsubscribe = null;
        }
    };
}

// Pobierz wszystkie lokalne gazetki (ścieżki plików)
function getLocalFlyers() {
    const flyersPath = getFlyersFolderPath();
    if (!fs.existsSync(flyersPath)) return [];
    
    const files = fs.readdirSync(flyersPath);
    return files.map(file => ({
        fileName: file,
        fullPath: path.join(flyersPath, file),
        id: file.split('_')[0]
    }));
}

// Otwórz folder gazetek w eksploratorze
function openFlyersFolder() {
    const flyersPath = ensureFlyersFolderExists();
    const { shell } = require('electron');
    shell.openPath(flyersPath);
}

module.exports = {
    init,
    syncData,
    syncShiftState,
    syncCashiersList,
    syncTransaction,
    syncFiscalSettings,
    syncEuroplatformSettings,
    syncAllSettings,
    syncReport,
    syncProductsDifferential,
    listenForSettingsChanges,
    syncFullShiftHistory,
    syncVoidedReceipt,
    syncVoidedItem,
    syncClearedCart,
    listenForSyncedProducts,
    mapProductFromFirestore,
    syncSystemStatus,
    syncQuickProducts,
    listenForQuickProductsChanges,
    generateQRSyncToken,
    listenForQRSync,
    performQRSync,
    // Gazetki reklamowe (Promotional Flyers)
    listenForPromotionalFlyers,
    downloadFlyerPdf,
    getLocalFlyerPath,
    getLocalFlyers,
    getFlyersFolderPath,
    openFlyersFolder,
    cleanupExpiredFlyers,
    cleanupLocalFlyers
};