/**
 * Skrypt do sprawdzania struktury danych w Firestore dla terminala
 * Uruchom: node scripts/check-firestore-structure.js [clientId] [storeId] [terminalId]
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

async function checkTerminalStructure(clientId, storeId, terminalId) {
    console.log(`\n=== Sprawdzanie struktury terminala ===`);
    console.log(`Client ID: ${clientId}`);
    console.log(`Store ID: ${storeId}`);
    console.log(`Terminal ID: ${terminalId}\n`);

    const terminalPath = `clients/${clientId}/stores/${storeId}/terminals/${terminalId}`;
    const terminalRef = db.doc(terminalPath);

    try {
        // 1. Główny dokument terminala
        console.log('1. Główny dokument terminala:');
        const terminalDoc = await terminalRef.get();
        if (terminalDoc.exists) {
            const data = terminalDoc.data();
            console.log('   ✓ Istnieje');
            console.log('   Pola:', Object.keys(data).join(', '));
            console.log('   Dane:', JSON.stringify(data, null, 2));
        } else {
            console.log('   ✗ Nie istnieje');
        }

        // 2. Kolekcja shift
        console.log('\n2. Kolekcja shift:');
        const shiftRef = terminalRef.collection('shift');
        const shiftDocs = await shiftRef.get();
        console.log(`   Liczba dokumentów: ${shiftDocs.size}`);
        shiftDocs.forEach(doc => {
            console.log(`   - ${doc.id}:`, JSON.stringify(doc.data(), null, 2));
        });

        // 3. Kolekcja transactions
        console.log('\n3. Kolekcja transactions:');
        const transactionsRef = terminalRef.collection('transactions');
        const transactionsSnapshot = await transactionsRef.limit(5).get();
        console.log(`   Próbka (5 z wielu): ${transactionsSnapshot.size}`);
        transactionsSnapshot.forEach(doc => {
            const data = doc.data();
            console.log(`   - ${doc.id}:`, {
                timestamp: data.timestamp,
                totalAmount: data.totalAmount,
                items: data.items?.length || 0
            });
        });
        const allTransactions = await transactionsRef.get();
        console.log(`   Łączna liczba transakcji: ${allTransactions.size}`);

        // 4. Kolekcja reports
        console.log('\n4. Kolekcja reports:');
        const reportsRef = terminalRef.collection('reports');
        const reportsSnapshot = await reportsRef.get();
        console.log(`   Liczba raportów: ${reportsSnapshot.size}`);
        reportsSnapshot.forEach(doc => {
            const data = doc.data();
            console.log(`   - ${doc.id}:`, {
                type: data.type,
                timestamp: data.timestamp
            });
        });

        // 5. Kolekcja settings
        console.log('\n5. Kolekcja settings:');
        const settingsRef = terminalRef.collection('settings');
        const settingsSnapshot = await settingsRef.get();
        console.log(`   Liczba dokumentów: ${settingsSnapshot.size}`);
        settingsSnapshot.forEach(doc => {
            console.log(`   - ${doc.id}:`, JSON.stringify(doc.data(), null, 2));
        });

        // 6. Inne kolekcje
        console.log('\n6. Sprawdzanie innych kolekcje:');
        const collections = ['print_jobs', 'remote_commands', 'tasks', 'cashier_shifts'];
        for (const collName of collections) {
            const collRef = terminalRef.collection(collName);
            const collSnapshot = await collRef.limit(1).get();
            if (collSnapshot.size > 0) {
                const allColl = await collRef.get();
                console.log(`   ✓ ${collName}: ${allColl.size} dokumentów`);
            }
        }

        // 7. Dane sklepu
        console.log('\n7. Dane sklepu:');
        const storeRef = db.doc(`clients/${clientId}/stores/${storeId}`);
        const storeDoc = await storeRef.get();
        if (storeDoc.exists) {
            console.log('   ✓ Istnieje');
            console.log('   Pola:', Object.keys(storeDoc.data()).join(', '));
        } else {
            console.log('   ✗ Nie istnieje');
        }

        // 8. Dane klienta
        console.log('\n8. Dane klienta:');
        const clientRef = db.doc(`clients/${clientId}`);
        const clientDoc = await clientRef.get();
        if (clientDoc.exists) {
            console.log('   ✓ Istnieje');
            console.log('   Pola:', Object.keys(clientDoc.data()).join(', '));
        } else {
            console.log('   ✗ Nie istnieje');
        }

    } catch (error) {
        console.error('❌ Błąd:', error.message);
        console.error(error.stack);
    }
}

async function listAllTerminals(clientId) {
    console.log(`\n=== Lista wszystkich terminali dla klienta: ${clientId} ===\n`);
    
    try {
        const storesSnapshot = await db.collection(`clients/${clientId}/stores`).get();
        
        for (const storeDoc of storesSnapshot.docs) {
            const storeId = storeDoc.id;
            const storeData = storeDoc.data();
            console.log(`\nSklep: ${storeId} (${storeData.storeName || storeData.name || 'brak nazwy'})`);
            
            const terminalsSnapshot = await storeDoc.ref.collection('terminals').get();
            terminalsSnapshot.forEach(terminalDoc => {
                const terminalData = terminalDoc.data();
                console.log(`  - ${terminalDoc.id}: ${terminalData.terminalName || terminalData.name || 'brak nazwy'}`);
            });
        }
    } catch (error) {
        console.error('❌ Błąd:', error.message);
    }
}

async function main() {
    const args = process.argv.slice(2);
    
    if (args.length === 0) {
        console.log('Użycie:');
        console.log('  node scripts/check-firestore-structure.js [clientId] [storeId] [terminalId]');
        console.log('  node scripts/check-firestore-structure.js [clientId] --list');
        console.log('\nPrzykład:');
        console.log('  node scripts/check-firestore-structure.js QykkiXOqTnamDcI3YzHHh3P115M2 SPYRKOWKA KASAPRAWA1');
        process.exit(1);
    }

    const clientId = args[0];
    
    if (args[1] === '--list') {
        await listAllTerminals(clientId);
    } else if (args.length === 3) {
        const storeId = args[1];
        const terminalId = args[2];
        await checkTerminalStructure(clientId, storeId, terminalId);
    } else {
        console.error('❌ Nieprawidłowe argumenty');
        process.exit(1);
    }
    
    process.exit(0);
}

main();



