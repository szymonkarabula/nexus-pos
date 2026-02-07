// === MODUŁ SYNCHRONIZACJI PRZEZ QR CODE ===

class QRSyncModule {
    constructor() {
        this.currentToken = null;
        this.qrCodeDataUrl = null;
        this.expiresAt = null;
        this.isListening = false;
        this.statusCheckInterval = null;
    }

    // Inicjalizacja modułu
    async init() {
        console.log('[QR Sync] Inicjalizacja modułu synchronizacji QR');
        
        // Nasłuchuj na potwierdzenie synchronizacji
        if (window.electronAPI && window.electronAPI.onQRSyncConfirmed) {
            window.electronAPI.onQRSyncConfirmed((syncData) => {
                this.handleSyncConfirmed(syncData);
            });
        }
    }

    // Generuj token synchronizacji i kod QR
    async generateQR() {
        try {
            if (!window.electronAPI || !window.electronAPI.generateQRSyncToken) {
                throw new Error('API synchronizacji QR nie jest dostępne');
            }

            // Pokaż loading
            this.showLoading();

            // Generuj token
            const result = await window.electronAPI.generateQRSyncToken();
            
            if (result.success) {
                this.currentToken = result.token;
                this.qrCodeDataUrl = result.qrCode;
                this.expiresAt = result.expiresAt;
                this.syncUrl = result.syncUrl; // Zapisz URL do wyświetlenia jako tekst
                
                // Wyświetl QR
                this.displayQR();
                
                // Uruchom nasłuchiwanie
                await this.startListening();
                
                // Rozpocznij sprawdzanie statusu
                this.startStatusCheck();
            } else {
                this.showError(result.error || 'Nie udało się wygenerować kodu QR');
            }
        } catch (error) {
            console.error('[QR Sync] Błąd generowania QR:', error);
            this.showError(error.message);
        }
    }

    // Wyświetl kod QR
    displayQR() {
        const container = document.getElementById('qr-sync-container');
        if (!container) return;

        container.innerHTML = `
            <div class="qr-sync-header">
                <h2>📱 Skanuj QR</h2>
                <p>Zeskanuj telefonem z portalu Nexus</p>
            </div>
            <div class="qr-code-display">
                <img src="${this.qrCodeDataUrl}" alt="QR Code" id="qr-code-image">
            </div>
            <div class="qr-code-text" style="background: #f7fafc; border-radius: 6px; padding: 10px; margin-bottom: 15px; font-family: monospace; font-size: 11px; word-break: break-all; text-align: center; color: #4a5568; border: 1px solid #e2e8f0;">
                <strong style="display: block; margin-bottom: 5px; font-size: 12px; color: #2d3748;">Kod QR (jeśli skanowanie nie działa):</strong>
                <span id="qr-code-text-content" style="display: block; padding: 5px; background: white; border-radius: 4px; font-size: 10px; line-height: 1.4; word-break: break-all;">${this.syncUrl || ''}</span>
            </div>
            <div class="qr-sync-info">
                <p><strong>Jak to działa:</strong></p>
                <p>1. Otwórz portal Nexus na telefonie</p>
                <p>2. Kliknij "Dodaj lokalizację" i wpisz nazwę</p>
                <p>3. W lokalizacji kliknij "Dodaj terminal"</p>
                <p>4. Zeskanuj ten kod QR</p>
            </div>
            <div class="qr-sync-status pending" id="qr-sync-status">
                ⏳ Oczekiwanie na skanowanie...
            </div>
            <div class="qr-sync-expires" id="qr-expires-info"></div>
            <div class="qr-sync-actions">
                <button class="qr-sync-btn qr-sync-btn-secondary" onclick="qrSyncModule.cancelSync()">
                    Anuluj
                </button>
                <button class="qr-sync-btn qr-sync-btn-primary" onclick="qrSyncModule.generateQR()">
                    Odśwież
                </button>
            </div>
        `;

        // Aktualizuj informację o wygaśnięciu
        this.updateExpiresInfo();
    }

    // Uruchom nasłuchiwanie na synchronizację
    async startListening() {
        if (this.isListening) return;

        try {
            if (!window.electronAPI || !window.electronAPI.startQRSyncListening) {
                throw new Error('API nasłuchiwania nie jest dostępne');
            }

            const result = await window.electronAPI.startQRSyncListening();
            if (result.success) {
                this.isListening = true;
                console.log('[QR Sync] Nasłuchiwanie aktywne');
            }
        } catch (error) {
            console.error('[QR Sync] Błąd uruchamiania nasłuchiwania:', error);
        }
    }

    // Obsłuż potwierdzenie synchronizacji
    handleSyncConfirmed(syncData) {
        console.log('[QR Sync] Otrzymano potwierdzenie synchronizacji:', syncData);
        
        const statusEl = document.getElementById('qr-sync-status');
        if (statusEl) {
            statusEl.className = 'qr-sync-status confirmed';
            statusEl.textContent = '✅ Synchronizacja zakończona pomyślnie!';
        }

        // Zatrzymaj sprawdzanie statusu
        this.stopStatusCheck();

        // Zamknij po 3 sekundach
        setTimeout(() => {
            this.closeSync();
        }, 3000);
    }

    // Rozpocznij sprawdzanie statusu tokenu
    startStatusCheck() {
        if (this.statusCheckInterval) {
            clearInterval(this.statusCheckInterval);
        }

        this.statusCheckInterval = setInterval(() => {
            this.updateExpiresInfo();
            
            // Sprawdź czy token wygasł
            if (this.expiresAt && Date.now() > this.expiresAt) {
                this.showError('Token wygasł. Wygeneruj nowy kod QR.');
                this.stopStatusCheck();
            }
        }, 1000);
    }

    // Zatrzymaj sprawdzanie statusu
    stopStatusCheck() {
        if (this.statusCheckInterval) {
            clearInterval(this.statusCheckInterval);
            this.statusCheckInterval = null;
        }
    }

    // Aktualizuj informację o wygaśnięciu
    updateExpiresInfo() {
        if (!this.expiresAt) return;

        const expiresEl = document.getElementById('qr-expires-info');
        if (!expiresEl) return;

        const remaining = Math.max(0, this.expiresAt - Date.now());
        const minutes = Math.floor(remaining / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);

        if (remaining > 0) {
            expiresEl.textContent = `Token ważny przez: ${minutes}:${seconds.toString().padStart(2, '0')}`;
        } else {
            expiresEl.textContent = 'Token wygasł';
        }
    }

    // Pokaż loading
    showLoading() {
        const container = document.getElementById('qr-sync-container');
        if (!container) return;

        container.innerHTML = `
            <div class="qr-sync-loading"></div>
            <p style="text-align: center; margin-top: 20px; color: #718096;">
                Generowanie kodu QR...
            </p>
        `;
    }

    // Pokaż błąd
    showError(message) {
        const container = document.getElementById('qr-sync-container');
        if (!container) return;

        const statusEl = document.getElementById('qr-sync-status');
        if (statusEl) {
            statusEl.className = 'qr-sync-status error';
            statusEl.textContent = `❌ ${message}`;
        } else {
            container.innerHTML = `
                <div class="qr-sync-status error">
                    ❌ ${message}
                </div>
                <div class="qr-sync-actions">
                    <button class="qr-sync-btn qr-sync-btn-primary" onclick="qrSyncModule.generateQR()">
                        Spróbuj ponownie
                    </button>
                </div>
            `;
        }
    }

    // Anuluj synchronizację
    cancelSync() {
        this.stopStatusCheck();
        this.isListening = false;
        this.currentToken = null;
        this.qrCodeDataUrl = null;
        this.expiresAt = null;
        
        const container = document.getElementById('qr-sync-container');
        if (container) {
            container.innerHTML = '';
        }
    }

    // Zamknij synchronizację
    closeSync() {
        this.cancelSync();
        closeQRSyncModal();
    }
}

// Funkcje pomocnicze do otwierania/zamykania modala
function openQRSyncModal() {
    const overlay = document.getElementById('qr-sync-modal-overlay');
    const modal = document.getElementById('qr-sync-modal');
    if (overlay && modal) {
        overlay.classList.add('active');
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
        // Generuj QR po otwarciu modala
        if (typeof qrSyncModule !== 'undefined') {
            qrSyncModule.generateQR();
        }
    }
}

function closeQRSyncModal() {
    const overlay = document.getElementById('qr-sync-modal-overlay');
    const modal = document.getElementById('qr-sync-modal');
    if (overlay && modal) {
        overlay.classList.remove('active');
        modal.classList.remove('active');
        document.body.style.overflow = '';
        if (typeof qrSyncModule !== 'undefined') {
            qrSyncModule.closeModal();
        }
    }
}

// Inicjalizuj moduł globalnie
const qrSyncModule = new QRSyncModule();

// Inicjalizacja po załadowaniu strony
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        qrSyncModule.init();
    });
} else {
    qrSyncModule.init();
}
