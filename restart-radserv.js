const https = require('https');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443
};

function request(endpoint) {
    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: endpoint,
        method: 'GET',
        headers: {
            'User-Agent': 'PcmPlatform'
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        req.end();
    });
}

async function runRestart() {
    console.log('🚀 Restartuję RadServ...');
    try {
        // Najpierw logowanie (może być wymagane)
        // Ale spróbujmy bez logowania, czasem działa
        const res = await request('/menu/service/restart');
        console.log(`Status: ${res.status}`);
        console.log(`Body: ${res.body}`);
        
        if (res.status === 200) {
            console.log('✅ Wysłano komendę restartu.');
        } else {
            console.log('⚠️ Nie udało się zrestartować (może wymagane logowanie?).');
        }
    } catch (e) {
        console.error('❌ Błąd:', e.message);
    }
}

runRestart();
