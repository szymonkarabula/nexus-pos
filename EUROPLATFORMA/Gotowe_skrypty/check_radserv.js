const https = require('https');
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// Prosty test czy RadServ działa
https.get('https://127.0.0.1:10443/menu', (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
        console.log('RadServ Status:', res.statusCode);
        console.log('Response (first 500 chars):', data.substring(0, 500));
    });
}).on('error', (e) => {
    console.error('RadServ nie odpowiada:', e.message);
});
