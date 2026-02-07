/**
 * Moduł do bezpośredniej komunikacji z Edge API EuroPlatform
 * Omija RadServ dla testów
 */

const https = require('https');
const crypto = require('crypto');

const CONFIG = {
    testHost: 'edge-api-test.europlatform.pl',
    prodHost: 'edge-api.europlatform.pl',
    port: 443,
    userAgent: 'PcmPlatform'
};

/**
 * Szyfruje dane algorytmem AES/CBC/PKCS7
 */
function encryptData(plaintext, key) {
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

/**
 * Wysyła żądanie do Edge API
 */
async function edgeApiRequest(path, data, token, key = null, isTest = true) {
    const hostname = isTest ? CONFIG.testHost : CONFIG.prodHost;
    
    let body = JSON.stringify(data);
    let contentType = 'application/json';

    if (key) {
        body = encryptData(body, key);
        contentType = 'application/text';
    }

    const options = {
        hostname: hostname,
        port: CONFIG.port,
        path: path,
        method: 'POST',
        headers: {
            'Content-Type': contentType,
            'Authorization': `Bearer ${token}`,
            'User-Agent': CONFIG.userAgent
        },
        rejectUnauthorized: false
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let responseData = '';
            res.on('data', (chunk) => responseData += chunk);
            res.on('end', () => {
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    try {
                        resolve(JSON.parse(responseData));
                    } catch (e) {
                        resolve(responseData);
                    }
                } else {
                    reject(new Error(`Edge API error: ${res.statusCode} - ${responseData}`));
                }
            });
        });

        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

module.exports = {
    edgeApiRequest,
    encryptData
};
