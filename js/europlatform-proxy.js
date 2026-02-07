/**
 * EuroPlatform Proxy Client
 * 
 * Wysyła paragony do EuroPlatform przez RadServ na zdalnym serwerze PC POS.
 * RadServ obsługuje szyfrowanie - Nexus wysyła czysty JSON.
 * 
 * Architektura:
 *   Nexus (JSON) → RadServ (AES-256) → EuroPlatform
 */

const https = require('https');

class EuroPlatformProxy {
    constructor(config = {}) {
        // Konfiguracja połączenia z RadServ
        this.radservHost = config.radservHost || '192.168.1.100';
        this.radservPort = config.radservPort || 10443;
        this.radservUrl = `https://${this.radservHost}:${this.radservPort}`;
        
        // Dane identyfikacyjne (z rejestracji RadServ)
        this.mpuid = config.mpuid || '737883797084000364990001';
        this.printerId = config.printerId || 'EBT2101695501';
        
        // Licznik żądań (inkrementowany przy każdym paragonie)
        this.onlineRequestId = config.onlineRequestId || 1;
        
        // Agent HTTPS ignorujący self-signed cert
        this.httpsAgent = new https.Agent({
            rejectUnauthorized: false
        });
    }

    /**
     * Wysyła żądanie HTTP do RadServ
     */
    async request(endpoint, data) {
        return new Promise((resolve, reject) => {
            const url = new URL(endpoint, this.radservUrl);
            const postData = JSON.stringify(data);
            
            const options = {
                hostname: url.hostname,
                port: url.port,
                path: url.pathname,
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(postData)
                },
                rejectUnauthorized: false,
                timeout: 30000
            };
            
            const req = https.request(options, (res) => {
                let body = '';
                res.on('data', chunk => body += chunk);
                res.on('end', () => {
                    try {
                        const result = JSON.parse(body);
                        resolve({ status: res.statusCode, data: result });
                    } catch {
                        resolve({ status: res.statusCode, data: body });
                    }
                });
            });
            
            req.on('error', reject);
            req.on('timeout', () => {
                req.destroy();
                reject(new Error('Request timeout'));
            });
            
            req.write(postData);
            req.end();
        });
    }

    /**
     * Formatuje datę i czas w formacie RadServ
     */
    getTimestamp() {
        const now = new Date();
        const date = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
        const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
        return { date, time };
    }

    /**
     * Buduje strukturę paragonu dla RadServ
     * 
     * @param {Object} receipt - Dane paragonu
     * @param {number} receipt.receiptNumber - Numer paragonu
     * @param {number} receipt.dailyReportNumber - Numer raportu dobowego
     * @param {number} receipt.printoutNumber - Numer wydruku fiskalnego
     * @param {Array} receipt.items - Pozycje paragonu
     * @param {number} receipt.totalValue - Suma paragonu
     * @param {number} receipt.cashPaid - Zapłacono gotówką
     */
    buildReceipt(receipt) {
        const ts = this.getTimestamp();
        const totalPositions = String(receipt.items.length);
        
        // Nagłówek paragonu
        const receiptHeader = {
            receiptNumber: String(receipt.receiptNumber),
            dailyReportNumber: String(receipt.dailyReportNumber || 0),
            printerId: receipt.printerId || this.printerId,
            printoutNumber: String(receipt.printoutNumber || 0),
            timestampDate: ts.date,
            timestampTime: ts.time,
            totalPositions: totalPositions,
            value: receipt.totalValue.toFixed(2),
            cash: (receipt.cashPaid || receipt.totalValue).toFixed(2),
            currency: 'PLN',
            fiscalization: receipt.fiscalization !== false ? 'true' : 'false',
            cardNumber: receipt.cardNumber || ''
        };
        
        // Pozycje paragonu
        const receiptDetails = receipt.items.map((item, index) => ({
            position: String(index + 1),
            prodCode: String(item.code || index + 1),
            prodBarcode: String(item.barcode || item.code || index + 1),
            prodName: item.name,
            quantity: (item.quantity || 1).toFixed(3),
            price: item.price.toFixed(2),
            value: ((item.quantity || 1) * item.price).toFixed(2),
            discount: (item.discount || 0).toFixed(2),
            vat: item.vat || 'C',
            currency: 'PLN',
            group: String(item.group || 16),
            receiptNumber: String(receipt.receiptNumber),
            totalPositions: totalPositions,
            timestampDate: ts.date,
            timestampTime: ts.time,
            isReturn: item.isReturn || false,
            isCancelled: item.isCancelled || false,
            isPackage: item.isPackage || false
        }));
        
        return {
            terminalUniqueNumber: this.mpuid,
            radId: this.mpuid,
            receipt: [receiptHeader],
            receiptDetails: receiptDetails
        };
    }

    /**
     * Krok 1: Oblicza promocje przed wydrukiem
     */
    async calculatePromotions(receiptData) {
        console.log('[EuroPlatform] Obliczanie promocji...');
        
        try {
            const result = await this.request('/v2/pos/online/promo/calculate2', receiptData);
            
            if (result.status === 200) {
                console.log('[EuroPlatform] Promocje obliczone OK');
                return { success: true, data: result.data };
            } else {
                console.error(`[EuroPlatform] Błąd calculate: ${result.status}`);
                return { success: false, error: `HTTP ${result.status}`, data: result.data };
            }
        } catch (error) {
            console.error('[EuroPlatform] Błąd połączenia:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Krok 2: Potwierdza paragon po wydruku
     */
    async confirmReceipt(receiptData) {
        // Zwiększ licznik
        this.onlineRequestId++;
        receiptData.onlineRequestId = this.onlineRequestId;
        
        console.log(`[EuroPlatform] Potwierdzanie paragonu (ID: ${this.onlineRequestId})...`);
        
        try {
            const result = await this.request('/v2/pos/online/promo/confirm', receiptData);
            
            if (result.status === 200 && result.data?.isAccepted === true) {
                console.log('[EuroPlatform] Paragon zaakceptowany!');
                return { success: true, data: result.data };
            } else {
                console.error('[EuroPlatform] Paragon odrzucony:', result.data);
                return { success: false, error: 'Receipt rejected', data: result.data };
            }
        } catch (error) {
            console.error('[EuroPlatform] Błąd połączenia:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Wysyła paragon do EuroPlatform
     * 
     * @param {Object} receipt - Dane paragonu
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async sendReceipt(receipt) {
        console.log('═══════════════════════════════════════════════════════════');
        console.log('[EuroPlatform] Wysyłanie paragonu do EuroPlatform...');
        console.log(`[EuroPlatform] RadServ: ${this.radservUrl}`);
        console.log('═══════════════════════════════════════════════════════════');
        
        // Buduj strukturę paragonu
        const receiptData = this.buildReceipt(receipt);
        
        // Krok 1: Oblicz promocje
        const calcResult = await this.calculatePromotions(receiptData);
        if (!calcResult.success) {
            return { 
                success: false, 
                message: `Błąd calculate: ${calcResult.error}`,
                error: calcResult.error
            };
        }
        
        // Krok 2: Potwierdź paragon
        const confirmResult = await this.confirmReceipt(receiptData);
        if (!confirmResult.success) {
            return { 
                success: false, 
                message: `Błąd confirm: ${confirmResult.error}`,
                error: confirmResult.error
            };
        }
        
        console.log('═══════════════════════════════════════════════════════════');
        console.log('[EuroPlatform] ✅ Paragon wysłany pomyślnie!');
        console.log('═══════════════════════════════════════════════════════════');
        
        return { 
            success: true, 
            message: 'Paragon wysłany do EuroPlatform',
            onlineRequestId: this.onlineRequestId
        };
    }

    /**
     * Sprawdza połączenie z RadServ
     */
    async checkConnection() {
        console.log(`[EuroPlatform] Sprawdzanie połączenia z RadServ: ${this.radservUrl}`);
        
        try {
            const result = await this.request('/v2/mp/status', {});
            
            if (result.status === 200) {
                console.log('[EuroPlatform] ✅ Połączenie OK');
                console.log(`[EuroPlatform] RadServ version: ${result.data.embedded_scripts_version || 'unknown'}`);
                return { success: true, data: result.data };
            } else {
                console.error(`[EuroPlatform] ❌ Błąd: HTTP ${result.status}`);
                return { success: false, error: `HTTP ${result.status}` };
            }
        } catch (error) {
            console.error(`[EuroPlatform] ❌ Brak połączenia: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    /**
     * Aktualizuje konfigurację
     */
    updateConfig(config) {
        if (config.radservHost) {
            this.radservHost = config.radservHost;
            this.radservUrl = `https://${this.radservHost}:${this.radservPort}`;
        }
        if (config.radservPort) {
            this.radservPort = config.radservPort;
            this.radservUrl = `https://${this.radservHost}:${this.radservPort}`;
        }
        if (config.mpuid) this.mpuid = config.mpuid;
        if (config.printerId) this.printerId = config.printerId;
        if (config.onlineRequestId) this.onlineRequestId = config.onlineRequestId;
    }
}

// Singleton instance
let proxyInstance = null;

function getProxy(config) {
    if (!proxyInstance) {
        proxyInstance = new EuroPlatformProxy(config);
    }
    return proxyInstance;
}

module.exports = {
    EuroPlatformProxy,
    getProxy
};
