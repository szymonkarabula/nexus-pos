/**
 * Skrypt do eksportu pełnego schematu Firestore do pliku JSON
 * Uruchom: node scripts/export-firestore-schema.js [clientId] [storeId] [terminalId] [--output schema.json]
 * Lub: node scripts/export-firestore-schema.js [clientId] --list
 */

const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

// Inicjalizacja Firebase Admin
const serviceAccountPath = path.join(__dirname, '..', 'firebase-admin-key.json');
if (!fs.existsSync(serviceAccountPath)) {
    console.error('❌ Nie znaleziono pliku firebase-admin-key.json');
    process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

const db = admin.firestore();

/**
 * Rekurencyjnie pobiera wszystkie dokumenty z kolekcji (z limitem)
 */
async function getAllDocuments(collectionRef, limit = 100) {
    const snapshot = await collectionRef.limit(limit).get();
    const documents = [];
    
    for (const doc of snapshot.docs) {
        const data = doc.data();
        // Pobierz wszystkie podkolekcje
        const subcollections = await getSubcollections(doc.ref);
        
        documents.push({
            id: doc.id,
            data: data,
            subcollections: subcollections
        });
    }
    
    return documents;
}

/**
 * Pobiera wszystkie podkolekcje dokumentu
 */
async function getSubcollections(docRef) {
    const subcollections = {};
    try {
        const collections = await docRef.listCollections();
        
        for (const subcol of collections) {
            const subcolName = subcol.id;
            const subcolDocs = await getAllDocuments(subcol, 10); // Limit 10 dla podkolekcji
            subcollections[subcolName] = {
                count: subcolDocs.length,
                sample: subcolDocs.slice(0, 3), // Tylko 3 przykładowe dokumenty
                schema: extractSchema(subcolDocs)
            };
        }
    } catch (error) {
        console.warn(`   ⚠️ Błąd podczas pobierania podkolekcji dla ${docRef.path}:`, error.message);
    }
    
    return subcollections;
}

/**
 * Ekstraktuje schemat z dokumentów (wspólne pola i typy)
 */
function extractSchema(documents) {
    if (documents.length === 0) return {};
    
    const schema = {};
    const fieldTypes = {};
    
    documents.forEach(doc => {
        Object.keys(doc.data).forEach(field => {
            if (!fieldTypes[field]) {
                fieldTypes[field] = new Set();
            }
            const value = doc.data[field];
            const type = getValueType(value);
            fieldTypes[field].add(type);
        });
    });
    
    Object.keys(fieldTypes).forEach(field => {
        schema[field] = {
            type: Array.from(fieldTypes[field]).join(' | '),
            required: documents.every(doc => doc.data.hasOwnProperty(field))
        };
    });
    
    return schema;
}

/**
 * Określa typ wartości
 */
function getValueType(value) {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    if (Array.isArray(value)) return 'array';
    if (value instanceof Date) return 'timestamp';
    if (typeof value === 'object') return 'object';
    return typeof value;
}

/**
 * Główna funkcja eksportująca schemat terminala
 */
async function exportTerminalSchema(clientId, storeId, terminalId, outputPath) {
    console.log(`\n=== Eksportowanie schematu Firestore ===`);
    console.log(`Client ID: ${clientId}`);
    console.log(`Store ID: ${storeId}`);
    console.log(`Terminal ID: ${terminalId}\n`);

    const terminalPath = `clients/${clientId}/stores/${storeId}/terminals/${terminalId}`;
    const terminalRef = db.doc(terminalPath);
    
    const schema = {
        exportDate: new Date().toISOString(),
        terminalPath: terminalPath,
        clientId: clientId,
        storeId: storeId,
        terminalId: terminalId,
        collections: {}
    };

    try {
        // 1. Główny dokument terminala
        console.log('📄 Pobieranie głównego dokumentu terminala...');
        const terminalDoc = await terminalRef.get();
        if (terminalDoc.exists) {
            schema.terminalDocument = {
                exists: true,
                fields: Object.keys(terminalDoc.data()),
                data: terminalDoc.data()
            };
        } else {
            schema.terminalDocument = { exists: false };
        }

        // 2. Lista wszystkich kolekcji
        console.log('📚 Pobieranie kolekcji...');
        const collections = await terminalRef.listCollections();
        
        for (const collection of collections) {
            const collName = collection.id;
            console.log(`   📦 Kolekcja: ${collName}`);
            
            const allDocs = await getAllDocuments(collection, 50);
            const schemaData = extractSchema(allDocs);
            
            schema.collections[collName] = {
                documentCount: allDocs.length,
                schema: schemaData,
                sampleDocuments: allDocs.slice(0, 5), // 5 przykładowych dokumentów
                subcollections: allDocs[0]?.subcollections || {}
            };
            
            console.log(`      ✓ ${allDocs.length} dokumentów, ${Object.keys(schemaData).length} pól w schemacie`);
        }

        // 3. Dane sklepu
        console.log('\n🏪 Pobieranie danych sklepu...');
        const storeRef = db.doc(`clients/${clientId}/stores/${storeId}`);
        const storeDoc = await storeRef.get();
        if (storeDoc.exists) {
            schema.store = {
                exists: true,
                fields: Object.keys(storeDoc.data()),
                data: storeDoc.data()
            };
        } else {
            schema.store = { exists: false };
        }

        // 4. Dane klienta
        console.log('👤 Pobieranie danych klienta...');
        const clientRef = db.doc(`clients/${clientId}`);
        const clientDoc = await clientRef.get();
        if (clientDoc.exists) {
            schema.client = {
                exists: true,
                fields: Object.keys(clientDoc.data()),
                data: clientDoc.data()
            };
        } else {
            schema.client = { exists: false };
        }

        // 5. Kolekcja products (jeśli istnieje na poziomie sklepu)
        console.log('🛍️  Sprawdzanie kolekcji products...');
        try {
            const productsRef = db.collection(`clients/${clientId}/stores/${storeId}/products`);
            const productsSample = await productsRef.limit(10).get();
            if (productsSample.size > 0) {
                const products = [];
                productsSample.forEach(doc => {
                    products.push({
                        id: doc.id,
                        fields: Object.keys(doc.data()),
                        sample: Object.fromEntries(
                            Object.entries(doc.data()).slice(0, 10) // Tylko pierwsze 10 pól
                        )
                    });
                });
                
                schema.products = {
                    exists: true,
                    sampleCount: products.length,
                    sampleProducts: products,
                    schema: extractSchema(products.map(p => ({ data: p.sample })))
                };
            } else {
                schema.products = { exists: false };
            }
        } catch (error) {
            schema.products = { exists: false, error: error.message };
        }

        // Zapis do pliku
        if (outputPath) {
            fs.writeFileSync(outputPath, JSON.stringify(schema, null, 2), 'utf8');
            console.log(`\n✅ Schemat zapisany do: ${outputPath}`);
        } else {
            // Wypisz na konsolę
            console.log('\n=== EKSPORTOWANY SCHEMAT ===\n');
            console.log(JSON.stringify(schema, null, 2));
        }

        return schema;

    } catch (error) {
        console.error('❌ Błąd:', error.message);
        console.error(error.stack);
        throw error;
    }
}

/**
 * Lista wszystkich terminali
 */
async function listAllTerminals(clientId) {
    console.log(`\n=== Lista wszystkich terminali dla klienta: ${clientId} ===\n`);
    
    try {
        const storesSnapshot = await db.collection(`clients/${clientId}/stores`).get();
        const terminals = [];
        
        for (const storeDoc of storesSnapshot.docs) {
            const storeId = storeDoc.id;
            const storeData = storeDoc.data();
            
            const terminalsSnapshot = await storeDoc.ref.collection('terminals').get();
            terminalsSnapshot.forEach(terminalDoc => {
                const terminalData = terminalDoc.data();
                terminals.push({
                    clientId: clientId,
                    storeId: storeId,
                    storeName: storeData.storeName || storeData.name || 'brak nazwy',
                    terminalId: terminalDoc.id,
                    terminalName: terminalData.terminalName || terminalData.name || 'brak nazwy'
                });
            });
        }
        
        console.log(JSON.stringify(terminals, null, 2));
        return terminals;
    } catch (error) {
        console.error('❌ Błąd:', error.message);
        throw error;
    }
}

async function main() {
    const args = process.argv.slice(2);
    
    if (args.length === 0) {
        console.log('Użycie:');
        console.log('  node scripts/export-firestore-schema.js [clientId] [storeId] [terminalId] [--output schema.json]');
        console.log('  node scripts/export-firestore-schema.js [clientId] --list');
        console.log('\nPrzykład:');
        console.log('  node scripts/export-firestore-schema.js QykkiXOqTnamDcI3YzHHh3P115M2 SPYRKOWKA KASAPRAWA1 --output firestore-schema.json');
        process.exit(1);
    }

    const clientId = args[0];
    let outputPath = null;
    
    // Sprawdź czy jest --output
    const outputIndex = args.indexOf('--output');
    if (outputIndex !== -1 && args[outputIndex + 1]) {
        outputPath = args[outputIndex + 1];
        args.splice(outputIndex, 2); // Usuń --output i wartość z args
    }
    
    if (args[1] === '--list') {
        await listAllTerminals(clientId);
    } else if (args.length >= 3) {
        const storeId = args[1];
        const terminalId = args[2];
        await exportTerminalSchema(clientId, storeId, terminalId, outputPath);
    } else {
        console.error('❌ Nieprawidłowe argumenty');
        process.exit(1);
    }
    
    process.exit(0);
}

main().catch(error => {
    console.error('❌ Błąd krytyczny:', error);
    process.exit(1);
});

