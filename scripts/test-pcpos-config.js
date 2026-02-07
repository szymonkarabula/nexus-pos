const https = require('https');
const fs = require('fs');
const path = require('path');

// Załaduj token z pliku
const tokenPath = 'C:\\rad\\rad3_token_backup.txt';
let token = '';
try {
    token = fs.readFileSync(tokenPath, 'utf8').trim();
    console.log('✅ Wczytano token z PC POS');
} catch (e) {
    console.error('❌ Nie można wczytać tokena:', e.message);
    process.exit(1);
}

// Funkcja do testowania połączenia
function testRadServStatus() {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/mp/status',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            rejectUnauthorized: false // Ignoruj błędy certyfikatów SSL (self-signed)
        };

        console.log('\n🔍 Wysyłanie requestu do RadServ...');
        console.log(`   URL: https://${options.hostname}:${options.port}${options.path}`);
        console.log(`   Token: ${token.substring(0, 50)}...`);

        const req = https.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                console.log(`\n📊 Status odpowiedzi: ${res.statusCode} ${res.statusMessage}`);
                
                if (res.statusCode === 200) {
                    try {
                        const json = JSON.parse(data);
                        console.log('\n✅ RadServ odpowiada z tokenem PC POS!');
                        console.log('\n📊 Szczegóły:');
                        console.log(`   Wersja: ${json.version || 'N/A'}`);
                        console.log(`   Uptime: ${json.uptime || 'N/A'}`);
                        console.log(`   Środowisko: ${json.environment || 'N/A'}`);
                        console.log(`   Ostatnia komunikacja z Edge API: ${json.last_edge_communication || 'N/A'}`);
                        console.log(`   Ostatnia komunikacja z POS: ${json.last_pos_communication || 'N/A'}`);
                        console.log(`   Liczba promocji: ${json.number_of_promotions || 0}`);
                        console.log(`   Oczekujące paragony: ${json.number_of_pending_receipts || 0}`);
                        resolve(json);
                    } catch (e) {
                        console.log('⚠️ Odpowiedź nie jest JSON:', data);
                        resolve(data);
                    }
                } else {
                    console.log(`\n❌ Błąd HTTP ${res.statusCode}`);
                    console.log('Odpowiedź:', data);
                    reject(new Error(`HTTP ${res.statusCode}: ${data}`));
                }
            });
        });

        req.on('error', (e) => {
            console.error(`\n❌ Błąd połączenia: ${e.message}`);
            reject(e);
        });

        req.write('{}');
        req.end();
    });
}

// Główna funkcja
async function main() {
    console.log('🔍 Testowanie konfiguracji PC POS w RadServ...\n');
    
    try {
        await testRadServStatus();
        console.log('\n✅ Test zakończony pomyślnie!');
        console.log('\n📋 Następne kroki:');
        console.log('   1. RadServ używa teraz konfiguracji z PC POS');
        console.log('   2. Nexus POS może teraz używać tego samego tokena');
        console.log('   3. Wszystkie requesty będą rozpoznawane jako z PC POS');
    } catch (error) {
        console.error('\n❌ Test zakończony błędem:', error.message);
        process.exit(1);
    }
}

main();