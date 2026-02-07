const https = require('https');
const agent = new https.Agent({ rejectUnauthorized: false });

console.log('=== Sprawdzanie tokenów i rejestracji w RadServ ===\n');

// 1. Sprawdź menu główne
https.get({
    hostname: 'rad.mparagon.pl',
    port: 10443,
    path: '/menu',
    agent
}, res => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', () => {
        console.log('1. Menu główne - dostępne opcje:');
        const links = data.match(/href="([^"]+)"/g);
        if (links) {
            links.forEach(l => console.log('   ' + l));
        }
        
        // 2. Sprawdź diagnostykę
        checkDiagnostics();
    });
}).on('error', e => console.error('Błąd:', e.message));

function checkDiagnostics() {
    https.get({
        hostname: 'rad.mparagon.pl',
        port: 10443,
        path: '/menu/diagnostics',
        agent
    }, res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
            console.log('\n2. Diagnostyka - kluczowe informacje:');
            
            // MCUID
            const mcuid = data.match(/676773\d+/);
            console.log('   MCUID:', mcuid ? mcuid[0] : 'nie znaleziono');
            
            // Sprawdź sekcję o rejestracji
            const regSection = data.indexOf('registration');
            if (regSection > -1) {
                console.log('   Znaleziono sekcję rejestracji');
            }
            
            // Token
            const tokenMatch = data.match(/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/);
            if (tokenMatch) {
                console.log('   TOKEN ZNALEZIONY:', tokenMatch[0].substring(0, 50) + '...');
            } else {
                console.log('   Token: nie wyświetlany w diagnostyce');
            }
            
            // 3. Spróbuj endpoint registration
            testRegistration();
        });
    }).on('error', e => console.error('Błąd:', e.message));
}

function testRegistration() {
    console.log('\n3. Test endpointu /v2/auth/registration:');
    
    const body = JSON.stringify({
        location_id: '36499',
        pos_num: '3'
    });
    
    const req = https.request({
        hostname: 'rad.mparagon.pl',
        port: 10443,
        path: '/v2/auth/registration',
        method: 'POST',
        agent,
        headers: { 
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body)
        }
    }, res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
            console.log('   Status:', res.statusCode);
            if (data) {
                try {
                    const json = JSON.parse(data);
                    console.log('   Response:', JSON.stringify(json, null, 2));
                    if (json.token) {
                        console.log('\n   ✅ TOKEN OTRZYMANY!');
                    }
                } catch (e) {
                    console.log('   Response:', data.substring(0, 200));
                }
            }
            
            // 4. Test pobrania tokena przez get_token
            testGetToken();
        });
    });
    
    req.on('error', e => console.error('   Błąd:', e.message));
    req.write(body);
    req.end();
}

function testGetToken() {
    console.log('\n4. Test endpointów do pobrania tokena:');
    
    const endpoints = [
        '/v2/auth/get_token',
        '/v2/mp/token',
        '/api/token',
        '/menu/get_token'
    ];
    
    let idx = 0;
    
    function next() {
        if (idx >= endpoints.length) {
            console.log('\n=== Koniec testów ===');
            return;
        }
        
        const ep = endpoints[idx++];
        
        https.get({
            hostname: 'rad.mparagon.pl',
            port: 10443,
            path: ep,
            agent
        }, res => {
            process.stdout.write(`   ${ep} -> ${res.statusCode}`);
            let data = '';
            res.on('data', c => data += c);
            res.on('end', () => {
                if (res.statusCode === 200 && data.includes('eyJ')) {
                    console.log(' ✅ TOKEN!');
                } else {
                    console.log('');
                }
                next();
            });
        }).on('error', () => {
            console.log(`   ${ep} -> error`);
            next();
        });
    }
    
    next();
}
