const register = require('./1_register');
const confirm = require('./2_confirm');
const restart = require('./3_restart_radserv');
const calculate = require('./4_calculate_cart');
const sendReceipt = require('./5_finalize_receipt');

/**
 * MASTER SCRIPT: Uruchamia pełny cykl transakcyjny
 */

async function runFullFlow() {
    console.log('🚀 START PEŁNEGO CYKLU TRANSKACYJNEGO\n');
    
    // 1. Rejestracja
    if (!await register()) return;
    
    // 2. Potwierdzenie
    if (!await confirm()) return;
    
    // 3. Restart RadServ
    if (!await restart()) return;
    
    // 4. Obliczenie koszyka
    if (!await calculate()) return;
    
    // 5. Wysłanie paragonu
    if (!await sendReceipt()) return;
    
    console.log('\n🎉 CYKL ZAKOŃCZONY SUKCESEM!');
}

runFullFlow();
