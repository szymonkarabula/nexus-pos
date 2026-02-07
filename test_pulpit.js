// Mock DOM elements and global objects
global.document = {
    getElementById: (id) => ({
        style: {},
        querySelector: (selector) => ({ style: {} }),
        querySelectorAll: (selector) => [],
        innerHTML: ''
    }),
    querySelectorAll: (selector) => []
};

global.AppState = {
    shift: {
        isOpen: true,
        cashierName: 'Test Kasjer',
        startTime: new Date().toISOString(),
        transactionsCount: 5,
        totalSalesValue: 150.00,
        cashSalesTotal: 100.00,
        cardSalesTotal: 50.00,
        eurSalesTotal: 0,
        usdSalesTotal: 0,
        cashMovements: []
    }
};

global.ShiftManagementModule = {
    calculateTillStatus: () => ({
        openingBalance: 100,
        currentCashInTill: 140
    })
};

// Load the new module
const fs = require('fs');
const path = require('path');
let jsContent = fs.readFileSync(path.join(__dirname, 'js/modern-shift-dashboard.js'), 'utf8');

// Remove the IIFE wrapper for testing or just use the global variable it creates
// Since eval(jsContent) in global scope should define ModernShiftDashboard
eval(jsContent);

// If it's still not defined, it might be because of how eval works in Node.js
if (typeof ModernShiftDashboard === 'undefined') {
    // Try to extract it manually
    const match = jsContent.match(/const ModernShiftDashboard = \(\(\) => \{([\s\S]*?)\}\)\(\);/);
    if (match) {
        global.ModernShiftDashboard = eval(`(() => {${match[1]}})()`);
    }
}

console.log("Testing ModernShiftDashboard...");
try {
    ModernShiftDashboard.init();
    console.log("Test passed: ModernShiftDashboard initialized and updated view.");
} catch (e) {
    console.error("Test failed:", e);
    process.exit(1);
}
