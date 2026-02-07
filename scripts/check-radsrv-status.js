/**
 * Sprawdzenie pełnego statusu RadServ (bez tokena)
 */

const https = require('https');

async function getStatus() {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/mp/status',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    resolve(JSON.parse(data));
                } else {
                    reject(new Error(`HTTP ${res.statusCode}`));
                }
            });
        });
        req.on('error', reject);
        req.write('{}');
        req.end();
    });
}

async function getDiagnostics() {
    return new Promise((resolve, reject) => {
        https.get('https://127.0.0.1:10443/menu/diagnostics', { rejectUnauthorized: false }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                // Parse HTML
                const mcuidMatch = data.match(/<h2>MCUID<\/h2>\s*<p>([^<]+)/);
                const retailerMatch = data.match(/<h2>Dane detalisty<\/h2>\s*<p><b>([^<]+)<\/b>/);
                const addressMatch = data.match(/<p><b>[^<]+<\/b><\/p>\s*<p>([^<]+)<br/);
                const envMatch = data.match(/Środowisko:\s*([^<]+)/);
                const versionMatch = data.match(/Wersja RAD:\s*([^<]+)/);
                const promosMatch = data.match(/Liczba promocji \(Standardowe\):\s*(\d+)/);
                
                resolve({
                    mcuid: mcuidMatch ? mcuidMatch[1].trim() : null,
                    retailer: retailerMatch ? retailerMatch[1].trim() : null,
                    address: addressMatch ? addressMatch[1].trim() : null,
                    environment: envMatch ? envMatch[1].trim() : null,
                    version: versionMatch ? versionMatch[1].trim() : null,
                    promotions: promosMatch ? parseInt(promosMatch[1]) : 0
                });
            });
        }).on('error', reject);
    });
}

async function main() {
    console.log('🔍 SPRAWDZANIE STATUSU RADSRV (LOKALNY)');
    console.log('========================================\n');
    
    try {
        // Status API
        console.log('📊 Status API:');
        const status = await getStatus();
        console.log('   Wersja:', status.version);
        console.log('   Uptime:', status.uptime);
        console.log('   Ostatnia komunikacja z Edge API:', status.last_edge_communication || 'brak');
        console.log('   Ostatnia komunikacja z POS:', status.last_pos_communication || 'brak');
        console.log('   Promocje:', status.number_of_promotions || 0);
        console.log('   Oczekujące paragony:', status.number_of_pending_receipts || 0);
        
        // Diagnostyka HTML
        console.log('\n📋 Diagnostyka:');
        const diag = await getDiagnostics();
        console.log('   MCUID:', diag.mcuid || 'BRAK (niezarejestrowany)');
        console.log('   Sklep:', diag.retailer || 'BRAK');
        console.log('   Adres:', diag.address || 'BRAK');
        console.log('   Środowisko:', diag.environment || 'BRAK');
        console.log('   Wersja RAD:', diag.version || 'BRAK');
        console.log('   Promocje:', diag.promotions);
        
        // Analiza
        console.log('\n📍 ANALIZA:');
        if (diag.mcuid && !diag.mcuid.includes('000000000000')) {
            console.log('   ✅ RadServ jest ZAREJESTROWANY');
            const posNum = diag.mcuid.slice(-4);
            const locationId = diag.mcuid.slice(-8, -4);
            console.log('   📍 Stanowisko:', parseInt(posNum));
            console.log('   📍 Location ID:', locationId);
            
            // Sprawdź czy Edge API działa
            if (status.last_edge_communication) {
                console.log('   ✅ Komunikacja z Edge API DZIAŁA');
            } else {
                console.log('   ⚠️ Brak komunikacji z Edge API');
            }
            
            console.log('\n❓ PROBLEM:');
            console.log('   RadServ jest zarejestrowany i komunikuje się z Edge API,');
            console.log('   ale nie mamy tokena do lokalnej komunikacji POS → RadServ.');
            console.log('');
            console.log('💡 ROZWIĄZANIE:');
            console.log('   Musisz ponownie zarejestrować przez MENU RadServ:');
            console.log('   https://127.0.0.1:10443/menu/register');
            console.log('   To utworzy nowy token lokalny.');
        } else {
            console.log('   ❌ RadServ NIE jest zarejestrowany');
            console.log('');
            console.log('💡 ROZWIĄZANIE:');
            console.log('   Zarejestruj przez MENU RadServ:');
            console.log('   https://127.0.0.1:10443/menu/register');
        }
        
    } catch (error) {
        console.error('❌ Błąd:', error.message);
    }
}

main();
