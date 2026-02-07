const path = require('path');

module.exports = {
    host: '127.0.0.1',
    port: 10443,
    locationId: '36499',
    pin: '399975',
    vendor: 'INSFT',
    // Stanowisko 31 - takie same jak Nexus!
    mpuid: '737883797084000364990031', 
    servicePassword: '202020',
    tokenDir: path.join(__dirname, 'tokens'),
    
    // Helper do ścieżki tokenu
    getTokenPath: function() {
        return path.join(this.tokenDir, `station_${this.mpuid}.json`);
    }
};
