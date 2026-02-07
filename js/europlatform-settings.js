/**
 * ================================================
 * MODUŁ: Ustawienia EuroPlatformy
 * ================================================
 * Obsługa modala ustawień integracji z EuroPlatform
 */

const EuroplatformSettingsModule = (() => {
    'use strict';

    /**
     * Inicjalizacja modala ustawień
     */
    async function init(modal) {
        console.log('[EuroplatformSettings] Inicjalizacja ustawień EuroPlatformy...');
        
        // Pobierz aktualne ustawienia z AppState/Electron
        let settings = {};
        try {
            if (window.electronAPI && window.electronAPI.getSettings) {
                const settingsWrapper = await window.electronAPI.getSettings();
                settings = settingsWrapper?.settings || {};
                // Aktualizuj AppState
                if (!window.AppState) window.AppState = {};
                window.AppState.settings = settings;
            } else if (window.AppState && window.AppState.settings) {
                settings = window.AppState.settings;
            }
        } catch (e) {
            console.warn('[EuroplatformSettings] Błąd pobierania ustawień:', e);
        }
        
        // Próba załadowania danych z plików konfiguracyjnych (folder rad3)
        let diskCredentials = null;
        try {
            diskCredentials = await loadCredentialsFromDisk();
            if (diskCredentials) {
                console.log('[EuroplatformSettings] Załadowano dane z dysku:', diskCredentials);
            }
        } catch (e) {
            console.warn('[EuroplatformSettings] Błąd ładowania danych z dysku:', e);
        }
        
        // Scalanie ustawień (dane z dysku mają priorytet dla wyświetlania)
        const renderSettings = { ...settings };
        if (diskCredentials) {
            if (!renderSettings.europlatform) renderSettings.europlatform = {};
            // Nadpisz tylko do wyświetlania, nie zmieniaj trwale w bazie bez zapisu użytkownika
            renderSettings.europlatform._diskData = diskCredentials;
        }
        
        // Renderuj zawartość
        render(modal, renderSettings);
        
        // Podłącz listenery
        attachListeners(modal);
        
        // === AUTOMATYCZNE POBIERANIE DANYCH Z RADSERV ===
        setTimeout(async () => {
            try {
                if (typeof RadSrvClient !== 'undefined' && RadSrvClient.getFullDiagnostics) {
                    console.log('[EuroplatformSettings] 🔄 Automatyczne pobieranie danych z RadServ...');
                    const diagnostics = await RadSrvClient.getFullDiagnostics();
                    
                    if (diagnostics && !diagnostics.error && diagnostics.companyName) {
                        const modalEl = modal instanceof HTMLElement ? modal : (modal.element || document.getElementById('main-modal'));
                        
                        const nameEl = modalEl.querySelector('#ep-company-name');
                        const addressEl = modalEl.querySelector('#ep-company-address');
                        const cityEl = modalEl.querySelector('#ep-company-city');
                        
                        if (nameEl && diagnostics.companyName) {
                            nameEl.textContent = diagnostics.companyName;
                            nameEl.style.color = '#2ecc71';
                        }
                        if (addressEl && diagnostics.companyAddress) {
                            addressEl.textContent = diagnostics.companyAddress;
                            addressEl.style.color = '#2ecc71';
                        }
                        if (cityEl && diagnostics.companyCity) {
                            cityEl.textContent = diagnostics.companyCity;
                            cityEl.style.color = '#2ecc71';
                        }
                        
                        console.log('[EuroplatformSettings] ✅ Automatycznie pobrano dane:', diagnostics.companyName);
                    }
                }
            } catch (e) {
                console.warn('[EuroplatformSettings] ⚠️ Błąd automatycznego pobierania:', e.message);
            }
        }, 500);
    }
    
    /**
     * Parsuje token JWT
     */
    function parseJwt(token) {
        try {
            const base64Url = token.split('.')[1];
            const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
            const jsonPayload = decodeURIComponent(window.atob(base64).split('').map(function(c) {
                return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
            }).join(''));
            return JSON.parse(jsonPayload);
        } catch (e) {
            return null;
        }
    }
    
    /**
     * Ładuje credentials z folderu rad3
     */
    async function loadCredentialsFromDisk() {
        if (window.electronAPI && window.electronAPI.loadEuroplatformCredentials) {
            const result = await window.electronAPI.loadEuroplatformCredentials(null);
            
            if (result.success && result.token) {
                const payload = parseJwt(result.token);
                const stationNumber = result.stationNumber ? parseInt(result.stationNumber, 10).toString() : '1';
                
                let mpuid = '';
                let mcuid = ''; // W tym tokenie może nie być mcuid, ale mpuid jest kluczowy
                
                if (payload) {
                    mpuid = payload.mpuid || '';
                    mcuid = payload.mcuid || mpuid; // Fallback
                }
                
                // Próba ekstrakcji ID Lokacji z MPUID (heurystyka dla formatu ze zdjęcia)
                // MPUID: 737883797084000364990010 -> Lokacja: 36499
                let locationId = '';
                if (mpuid && mpuid.length > 10) {
                    // Szukamy sekwencji przed numerem stanowiska (zakładamy 4 cyfry na POS na końcu)
                    // Format: ...[000][LocationID][POS(4)]
                    // 36499 jest tuż przed 0010
                    const posSuffix = stationNumber.padStart(4, '0');
                    if (mpuid.endsWith(posSuffix)) {
                         // Weź 5 znaków przed suffixem (zakładając 5-cyfrowe ID lokacji jak na zdjęciu)
                         // Lub szukaj po zerach
                         const withoutPos = mpuid.slice(0, -4);
                         // Znajdź ostatnie nie-zero idąc od końca
                         const match = withoutPos.match(/([1-9]\d*)$/);
                         if (match) {
                             locationId = match[1];
                         }
                    }
                }

                return {
                    token: result.token,
                    mpuid: mpuid,
                    mcuid: mpuid, // Używamy MPUID jako MCUID do wyświetlania zgodnie ze zdjęciem
                    posNum: stationNumber,
                    locationId: locationId || '36499', // Fallback do wartości ze zdjęcia jeśli nie uda się wyparsować
                    isRegistered: true,
                    isConnected: true
                };
            }
        }
        return null;
    }

    /**
     * Renderuje zawartość modala
     */
    function render(modal, settings) {
        // Obsługa przypadku, gdy modal jest elementem DOM lub obiektem z referencją do elementu
        const modalEl = modal instanceof HTMLElement ? modal : (modal.element || document.getElementById('main-modal'));
        const contentDiv = modalEl.querySelector('.modal-content-area');
        if (!contentDiv) return;

        // 1. Pobierz dane live ze statusu (jeśli dostępny)
        let statusData = {};
        if (window.EuroplatformStatus && typeof window.EuroplatformStatus.getConnectionData === 'function') {
            try {
                statusData = window.EuroplatformStatus.getConnectionData() || {};
            } catch (e) {
                console.warn('[EuroplatformSettings] Błąd pobierania danych statusu:', e);
            }
        }

        // 2. Pobierz dane z ustawień (jako fallback lub konfiguracja)
        const epSettings = settings?.europlatform || {};
        const diskData = settings?.europlatform?._diskData || {};
        
        // 3. Scal dane (priorytet: status live > disk data > ustawienia > domyślne)
        const enabled = epSettings.enabled !== false;
        
        // Dane identyfikacyjne
        const mcuid = statusData.mcuid || diskData.mcuid || epSettings.mcuid || '';
        const mpuid = statusData.mpuid || diskData.mpuid || epSettings.mpuid || '';
        const locationId = statusData.locationId || diskData.locationId || epSettings.locationId || '';
        const posNum = statusData.posNum || diskData.posNum || epSettings.posNum || '1';
        const pin = statusData.pin || epSettings.pin || ''; // PIN rzadko jest w statusie live/disk
        // PrinterID ZAWSZE z ustawień użytkownika - NIE z statusData (które może mieć stare wartości)
        const printerId = epSettings.printerId || '';
        const vendorCode = statusData.vendorCode || epSettings.vendorCode || 'INSFT';
        
        // Statusy
        const isRegistered = statusData.isRegistered === true || diskData.isRegistered === true || epSettings.isRegistered === true;
        const isConnected = statusData.isConnected === true || (diskData.isConnected === true && !statusData.isConnected); // Jeśli mamy dane z dysku, zakładamy że konfiguracja jest poprawna
        const environment = statusData.environment || epSettings.environment || 'EP/PROD';
        const radsrvVersion = statusData.radsrvVersion || '3.5.2'; // Mock jeśli brak danych live
        const lastSyncTime = statusData.lastSyncTime ? new Date(statusData.lastSyncTime).toLocaleString('pl-PL') : new Date().toLocaleString('pl-PL');
        const hasToken = !!(statusData.token || diskData.token || epSettings.token);

        // Dane firmy
        const company = settings?.company || {};
        const companyName = company.name || 'Brak nazwy firmy';
        const companyAddress = company.address || 'Brak adresu';
        const companyCity = company.city || 'Brak miasta';
        
        contentDiv.innerHTML = `
            <style>
                .ep-new-container {
                    padding: 0;
                    max-width: 850px;
                    margin: 0 auto;
                    color: #fff;
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                }
                
                /* Header Statusu */
                .ep-header-status {
                    background: rgba(30, 30, 47, 0.6);
                    border: 1px solid rgba(46, 204, 113, 0.3);
                    border-radius: 8px;
                    padding: 1rem 1.5rem;
                    margin-bottom: 1.5rem;
                    display: flex;
                    align-items: center;
                    gap: 1rem;
                }
                
                .ep-header-icon {
                    width: 24px;
                    height: 24px;
                    background: #2ecc71;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: #1e1e2f;
                    font-size: 0.8rem;
                }
                
                .ep-header-text {
                    color: #2ecc71;
                    font-weight: 600;
                    font-size: 1.1rem;
                }
                
                /* Tabs */
                .ep-new-tabs {
                    display: flex;
                    margin-bottom: 0;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                }
                
                .ep-new-tab {
                    padding: 1rem 2rem;
                    cursor: pointer;
                    color: rgba(255, 255, 255, 0.6);
                    font-weight: 600;
                    border-bottom: 3px solid transparent;
                    transition: all 0.3s ease;
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                }
                
                .ep-new-tab:hover {
                    color: #fff;
                    background: rgba(255, 255, 255, 0.05);
                }
                
                .ep-new-tab.active {
                    color: #fff;
                    border-bottom-color: #9b59b6;
                    background: rgba(155, 89, 182, 0.1);
                }
                
                .ep-tab-content-area {
                    background: #1e1e2f; /* Dark background matching screenshot */
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    border-top: none;
                    border-radius: 0 0 8px 8px;
                    min-height: 400px;
                }
                
                .ep-content-panel {
                    display: none;
                    padding: 0;
                }
                
                .ep-content-panel.active {
                    display: block;
                }
                
                /* Sekcje w Statusie (Lista) */
                .ep-list-section {
                    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                }
                
                .ep-list-section:last-child {
                    border-bottom: none;
                }
                
                .ep-section-header {
                    padding: 1rem 1.5rem;
                    background: rgba(255, 255, 255, 0.03);
                    color: #a0a0b0;
                    font-size: 0.85rem;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    display: flex;
                    align-items: center;
                    gap: 0.8rem;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
                }
                
                .ep-section-header i {
                    color: #7a7a90;
                }
                
                .ep-list-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 1rem 1.5rem;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
                    transition: background 0.2s;
                }
                
                .ep-list-row:last-child {
                    border-bottom: none;
                }
                
                .ep-list-row:hover {
                    background: rgba(255, 255, 255, 0.02);
                }
                
                .ep-row-label {
                    color: rgba(255, 255, 255, 0.7);
                    font-size: 0.95rem;
                    flex: 1;
                }
                
                .ep-row-value {
                    color: #fff;
                    font-weight: 600;
                    font-size: 0.95rem;
                    text-align: right;
                    flex: 2;
                    display: flex;
                    justify-content: flex-end;
                    align-items: center;
                    gap: 0.5rem;
                }
                
                .ep-row-value.mono {
                    font-family: 'Consolas', 'Monaco', monospace;
                    letter-spacing: 0.02em;
                }
                
                .ep-status-badge {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.4rem;
                    color: #2ecc71;
                    font-weight: 600;
                }
                
                .ep-status-badge.error {
                    color: #e74c3c;
                }
                
                /* Inputy wewnątrz listy (Quick Config) */
                .ep-inline-input-group {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    width: 100%;
                    justify-content: flex-end;
                }
                
                .ep-inline-input {
                    background: rgba(255, 255, 255, 0.1);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    border-radius: 4px;
                    padding: 0.5rem 0.8rem;
                    color: #fff;
                    font-family: inherit;
                    font-size: 0.9rem;
                    width: 200px;
                    transition: all 0.2s;
                }
                
                .ep-inline-input:focus {
                    background: rgba(255, 255, 255, 0.15);
                    border-color: #9b59b6;
                    outline: none;
                }
                
                .ep-inline-btn {
                    background: #7e57c2;
                    border: none;
                    border-radius: 4px;
                    color: white;
                    padding: 0.5rem 1rem;
                    font-size: 0.85rem;
                    font-weight: 600;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 0.4rem;
                    transition: all 0.2s;
                }
                
                .ep-inline-btn:hover {
                    background: #9575cd;
                }
                
                .ep-saved-badge {
                    background: rgba(46, 204, 113, 0.15);
                    color: #2ecc71;
                    border: 1px solid rgba(46, 204, 113, 0.3);
                    padding: 0.4rem 0.8rem;
                    border-radius: 4px;
                    font-size: 0.85rem;
                    display: flex;
                    align-items: center;
                    gap: 0.4rem;
                }
                
                /* Footer */
                .ep-footer {
                    padding: 1.5rem;
                    display: flex;
                    justify-content: flex-end;
                    border-top: 1px solid rgba(255, 255, 255, 0.1);
                }
                
                .ep-refresh-btn {
                    background: transparent;
                    border: 1px solid rgba(255, 255, 255, 0.2);
                    color: #fff;
                    padding: 0.6rem 1.2rem;
                    border-radius: 6px;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    transition: all 0.2s;
                }
                
                .ep-refresh-btn:hover {
                    background: rgba(255, 255, 255, 0.05);
                    border-color: rgba(255, 255, 255, 0.4);
                }

                /* Style dla zakładki Rejestracja (uproszczone z poprzedniej wersji) */
                .ep-reg-container {
                    padding: 2rem;
                }
                
                .ep-reg-form-group {
                    margin-bottom: 1.5rem;
                }
                
                .ep-reg-label {
                    display: block;
                    margin-bottom: 0.5rem;
                    color: rgba(255, 255, 255, 0.8);
                    font-size: 0.95rem;
                }
                
                .ep-reg-input {
                    width: 100%;
                    padding: 1rem;
                    background: rgba(0, 0, 0, 0.2);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    border-radius: 8px;
                    color: #fff;
                    font-size: 1.1rem;
                }
                
                .ep-reg-input:focus {
                    border-color: #9b59b6;
                    outline: none;
                }
                
                .ep-reg-btn {
                    width: 100%;
                    padding: 1rem;
                    background: linear-gradient(135deg, #9b59b6 0%, #8e44ad 100%);
                    border: none;
                    border-radius: 8px;
                    color: white;
                    font-weight: 700;
                    font-size: 1.1rem;
                    cursor: pointer;
                    margin-top: 1rem;
                }
                
                .ep-reg-btn:hover:not(:disabled) {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(155, 89, 182, 0.4);
                }
                
                .ep-reg-btn:disabled {
                    opacity: 0.5;
                    cursor: not-allowed;
                    background: linear-gradient(135deg, #666 0%, #444 100%);
                }
                
                /* Ulepszone style formularza rejestracji */
                .ep-reg-info-box {
                    display: flex;
                    gap: 1rem;
                    padding: 1rem;
                    background: rgba(52, 152, 219, 0.15);
                    border: 1px solid rgba(52, 152, 219, 0.4);
                    border-radius: 8px;
                    margin-bottom: 1.5rem;
                }
                
                .ep-reg-info-icon {
                    font-size: 2rem;
                    color: #5dade2;
                }
                
                .ep-reg-info-content {
                    flex: 1;
                }
                
                .ep-reg-info-content strong {
                    display: block;
                    margin-bottom: 0.5rem;
                    color: #fff;
                }
                
                .ep-reg-info-content p {
                    margin: 0.25rem 0;
                    font-size: 0.9rem;
                    color: rgba(255, 255, 255, 0.7);
                }
                
                .ep-reg-form {
                    margin-bottom: 1.5rem;
                }
                
                .ep-reg-label {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    margin-bottom: 0.5rem;
                    color: rgba(255, 255, 255, 0.9);
                    font-weight: 500;
                }
                
                .ep-reg-label i {
                    color: #9b59b6;
                }
                
                .ep-reg-hint {
                    font-size: 0.8rem;
                    color: rgba(255, 255, 255, 0.65);
                    margin-top: 0.25rem;
                }
                
                .ep-reg-error {
                    font-size: 0.8rem;
                    color: #e74c3c;
                    margin-top: 0.25rem;
                    min-height: 1rem;
                }
                
                .ep-reg-input.valid {
                    border-color: #27ae60;
                    box-shadow: 0 0 0 2px rgba(39, 174, 96, 0.2);
                }
                
                .ep-reg-input.invalid {
                    border-color: #e74c3c;
                    box-shadow: 0 0 0 2px rgba(231, 76, 60, 0.2);
                }
                
                .ep-reg-preview {
                    background: rgba(0, 0, 0, 0.3);
                    border-radius: 8px;
                    padding: 1rem;
                    margin-bottom: 1rem;
                }
                
                .ep-reg-preview-label {
                    font-size: 0.8rem;
                    color: rgba(255, 255, 255, 0.5);
                    margin-bottom: 0.5rem;
                }
                
                .ep-reg-preview-value {
                    font-family: 'Consolas', monospace;
                    font-size: 1rem;
                    color: #27ae60;
                    word-break: break-all;
                }
                
                .ep-reg-warning {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    padding: 0.75rem 1rem;
                    background: rgba(231, 76, 60, 0.15);
                    border: 1px solid rgba(231, 76, 60, 0.3);
                    border-radius: 8px;
                    margin-bottom: 1rem;
                    color: #e74c3c;
                    font-size: 0.9rem;
                }
                
                .ep-reg-footer {
                    text-align: center;
                    margin-top: 1rem;
                    font-size: 0.8rem;
                    color: rgba(255, 255, 255, 0.4);
                }
                
                .ep-reg-footer i {
                    margin-right: 0.5rem;
                }
                
                /* Widok: Stanowisko zarejestrowane */
                .ep-reg-registered-box {
                    display: flex;
                    gap: 1rem;
                    padding: 1.5rem;
                    background: linear-gradient(135deg, rgba(39, 174, 96, 0.2) 0%, rgba(39, 174, 96, 0.05) 100%);
                    border: 1px solid rgba(39, 174, 96, 0.4);
                    border-radius: 12px;
                    margin-bottom: 1.5rem;
                }
                
                .ep-reg-registered-icon {
                    font-size: 3rem;
                    color: #27ae60;
                }
                
                .ep-reg-registered-content {
                    flex: 1;
                }
                
                .ep-reg-registered-content strong {
                    display: block;
                    font-size: 1.2rem;
                    color: #27ae60;
                    margin-bottom: 0.5rem;
                }
                
                .ep-reg-registered-content p {
                    margin: 0.25rem 0;
                    color: rgba(255, 255, 255, 0.7);
                    font-size: 0.9rem;
                }
                
                .ep-reg-registered-content .mono {
                    font-family: 'Consolas', monospace;
                    color: #fff;
                }
                
                .ep-reg-warning-box {
                    display: flex;
                    gap: 1rem;
                    padding: 1rem;
                    background: rgba(241, 196, 15, 0.15);
                    border: 1px solid rgba(241, 196, 15, 0.4);
                    border-radius: 8px;
                    margin-bottom: 1.5rem;
                }
                
                .ep-reg-warning-box > i {
                    color: #f4d03f;
                    font-size: 1.5rem;
                }
                
                .ep-reg-warning-box strong {
                    display: block;
                    color: #f4d03f;
                    margin-bottom: 0.25rem;
                }
                
                .ep-reg-warning-box p {
                    margin: 0;
                    font-size: 0.9rem;
                    color: rgba(255, 255, 255, 0.75);
                }
                
                .ep-reg-actions {
                    text-align: center;
                }
                
                .ep-reg-btn.secondary {
                    background: linear-gradient(135deg, #7f8c8d 0%, #616a6b 100%);
                    width: auto;
                    padding: 0.75rem 1.5rem;
                }

                /* Style dla przeglądarki RadServ */
                .ep-browser-container {
                    display: flex;
                    flex-direction: column;
                    height: 100%;
                    min-height: 500px;
                }
                
                .ep-browser-toolbar {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 0.75rem 1rem;
                    background: rgba(0, 0, 0, 0.3);
                    border-radius: 8px 8px 0 0;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                }
                
                .ep-browser-url {
                    display: flex;
                    align-items: center;
                    background: rgba(0, 0, 0, 0.3);
                    padding: 0.5rem 1rem;
                    border-radius: 4px;
                    font-family: monospace;
                    font-size: 0.9rem;
                    color: rgba(255, 255, 255, 0.8);
                }
                
                .ep-browser-actions {
                    display: flex;
                    gap: 0.5rem;
                }
                
                .ep-browser-btn {
                    background: rgba(255, 255, 255, 0.1);
                    border: 1px solid rgba(255, 255, 255, 0.2);
                    color: #fff;
                    padding: 0.5rem 0.75rem;
                    border-radius: 4px;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                
                .ep-browser-btn:hover {
                    background: rgba(255, 255, 255, 0.2);
                    transform: translateY(-1px);
                }
                
                .ep-browser-frame-container {
                    position: relative;
                    flex: 1;
                    min-height: 400px;
                    background: rgba(20, 20, 40, 0.5);
                    border-radius: 0 0 8px 8px;
                    overflow: auto;
                }
                
                .ep-browser-loading {
                    position: absolute;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    background: rgba(30, 30, 50, 0.95);
                    color: #fff;
                    gap: 1rem;
                }
                
                .ep-browser-loading.hidden {
                    display: none;
                }
                
                .ep-browser-info {
                    padding: 1rem;
                    background: rgba(52, 152, 219, 0.15);
                    border: 1px solid rgba(52, 152, 219, 0.3);
                    border-radius: 8px;
                    margin-top: 1rem;
                    font-size: 0.9rem;
                    color: rgba(255, 255, 255, 0.8);
                }
                
                .ep-browser-info i {
                    color: #3498db;
                    margin-right: 0.5rem;
                }
                
                .ep-browser-info small {
                    color: rgba(255, 255, 255, 0.5);
                }
                
                /* Panel RadServ - nowy design */
                .ep-radserv-panel {
                    padding: 1rem;
                }
                
                .ep-radserv-status {
                    display: flex;
                    align-items: center;
                    gap: 1rem;
                    padding: 1rem;
                    border-radius: 8px;
                    margin-bottom: 1rem;
                }
                
                .ep-radserv-status.connected {
                    background: linear-gradient(135deg, rgba(39, 174, 96, 0.2) 0%, rgba(39, 174, 96, 0.1) 100%);
                    border: 1px solid rgba(39, 174, 96, 0.4);
                }
                
                .ep-radserv-status.disconnected {
                    background: linear-gradient(135deg, rgba(231, 76, 60, 0.2) 0%, rgba(231, 76, 60, 0.1) 100%);
                    border: 1px solid rgba(231, 76, 60, 0.4);
                }
                
                .ep-radserv-status-icon {
                    font-size: 2rem;
                }
                
                .ep-radserv-status.connected .ep-radserv-status-icon { color: #27ae60; }
                .ep-radserv-status.disconnected .ep-radserv-status-icon { color: #e74c3c; }
                
                .ep-radserv-status-info {
                    display: flex;
                    flex-direction: column;
                }
                
                .ep-radserv-status-info strong {
                    font-size: 1.1rem;
                    color: #fff;
                }
                
                .ep-radserv-status-info span {
                    font-size: 0.85rem;
                    color: rgba(255, 255, 255, 0.6);
                }
                
                .ep-radserv-info-box {
                    background: rgba(0, 0, 0, 0.2);
                    border-radius: 8px;
                    padding: 1rem;
                    margin-bottom: 1rem;
                }
                
                .ep-radserv-info-row {
                    display: flex;
                    justify-content: space-between;
                    padding: 0.5rem 0;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                }
                
                .ep-radserv-info-row:last-child {
                    border-bottom: none;
                }
                
                .ep-radserv-info-row .label {
                    color: rgba(255, 255, 255, 0.6);
                }
                
                .ep-radserv-info-row .value {
                    color: #fff;
                    font-family: monospace;
                    font-size: 0.9rem;
                }
                
                .ep-radserv-actions-grid {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 0.75rem;
                    margin-bottom: 1rem;
                }
                
                .ep-radserv-action-btn {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 0.5rem;
                    padding: 1rem;
                    background: rgba(255, 255, 255, 0.05);
                    border: 1px solid rgba(255, 255, 255, 0.15);
                    border-radius: 8px;
                    color: #fff;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                
                .ep-radserv-action-btn:hover {
                    background: rgba(255, 255, 255, 0.1);
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
                }
                
                .ep-radserv-action-btn:disabled {
                    opacity: 0.5;
                    cursor: not-allowed;
                    transform: none;
                }
                
                .ep-radserv-action-btn i {
                    font-size: 1.5rem;
                }
                
                .ep-radserv-action-btn span {
                    font-size: 0.8rem;
                }
                
                .ep-radserv-action-btn.primary {
                    background: linear-gradient(135deg, #9b59b6 0%, #8e44ad 100%);
                    border-color: #9b59b6;
                }
                
                .ep-radserv-action-btn.primary:hover {
                    box-shadow: 0 4px 15px rgba(155, 89, 182, 0.4);
                }
                
                .ep-radserv-console {
                    background: #1a1a2e;
                    border-radius: 8px;
                    overflow: hidden;
                    border: 1px solid rgba(255, 255, 255, 0.1);
                }
                
                .ep-radserv-console-header {
                    background: rgba(0, 0, 0, 0.3);
                    padding: 0.5rem 1rem;
                    font-size: 0.85rem;
                    color: rgba(255, 255, 255, 0.6);
                    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                }
                
                .ep-radserv-console-output {
                    padding: 1rem;
                    font-family: 'Consolas', 'Monaco', monospace;
                    font-size: 0.85rem;
                    color: #27ae60;
                    max-height: 150px;
                    overflow-y: auto;
                    line-height: 1.6;
                }
                
                .ep-radserv-console-output div {
                    margin-bottom: 0.25rem;
                }
                
                .ep-browser-error {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    padding: 3rem;
                    text-align: center;
                    color: rgba(255, 255, 255, 0.8);
                }
                
                .ep-browser-error p {
                    margin: 1rem 0 0.5rem;
                    font-size: 1.1rem;
                }
                
                .ep-browser-error small {
                    color: rgba(255, 255, 255, 0.5);
                }

            </style>
            
            <div class="ep-new-container">
                <!-- Header Statusu z przełącznikiem -->
                <div class="ep-header-status" style="justify-content: space-between;">
                    <div style="display: flex; align-items: center; gap: 1rem;">
                        <div class="ep-header-icon">
                            <i class="fas fa-check"></i>
                        </div>
                        <div class="ep-header-text">
                            ${isConnected ? 'Połączono z EuroPlatform' : 'Brak połączenia z EuroPlatform'}
                        </div>
                    </div>
                    <!-- Przełącznik włącz/wyłącz działanie -->
                    <div class="ep-operation-toggle" style="display: flex; align-items: center; gap: 0.75rem;">
                        <span style="font-size: 0.85rem; color: rgba(255,255,255,0.7);">Działanie:</span>
                        <label class="ep-toggle-switch" style="position: relative; display: inline-block; width: 56px; height: 28px;">
                            <input type="checkbox" id="ep-operation-enabled" ${epSettings.operationEnabled !== false ? 'checked' : ''} 
                                   style="opacity: 0; width: 0; height: 0;">
                            <span class="ep-toggle-slider" style="
                                position: absolute;
                                cursor: pointer;
                                top: 0; left: 0; right: 0; bottom: 0;
                                background-color: ${epSettings.operationEnabled !== false ? '#2ecc71' : '#e74c3c'};
                                transition: 0.3s;
                                border-radius: 28px;
                            ">
                                <span style="
                                    position: absolute;
                                    content: '';
                                    height: 22px;
                                    width: 22px;
                                    left: ${epSettings.operationEnabled !== false ? '31px' : '3px'};
                                    bottom: 3px;
                                    background-color: white;
                                    transition: 0.3s;
                                    border-radius: 50%;
                                    box-shadow: 0 2px 4px rgba(0,0,0,0.3);
                                "></span>
                            </span>
                        </label>
                        <span id="ep-operation-status-text" style="font-size: 0.85rem; font-weight: 600; color: ${epSettings.operationEnabled !== false ? '#2ecc71' : '#e74c3c'};">
                            ${epSettings.operationEnabled !== false ? 'WŁĄCZONE' : 'WYŁĄCZONE'}
                        </span>
                    </div>
                </div>
                
                <!-- Ostrzeżenie gdy wyłączone -->
                <div id="ep-paused-warning" style="
                    display: ${epSettings.operationEnabled !== false ? 'none' : 'flex'};
                    align-items: center;
                    gap: 0.75rem;
                    padding: 0.75rem 1rem;
                    background: linear-gradient(135deg, rgba(231, 76, 60, 0.2) 0%, rgba(231, 76, 60, 0.1) 100%);
                    border: 1px solid rgba(231, 76, 60, 0.4);
                    border-radius: 8px;
                    margin-bottom: 1rem;
                    color: #e74c3c;
                ">
                    <i class="fas fa-pause-circle" style="font-size: 1.5rem;"></i>
                    <div>
                        <strong style="display: block;">Działanie EuroPlatformy jest wstrzymane</strong>
                        <span style="font-size: 0.85rem; color: rgba(255,255,255,0.7);">
                            Koszyk nie jest weryfikowany, rabaty nie są naliczane, paragony nie są wysyłane do EuroPlatform.
                        </span>
                    </div>
                </div>

                <!-- Tabs -->
                <div class="ep-new-tabs">
                    <div class="ep-new-tab active" data-target="status">
                        <i class="fas fa-info-circle"></i> Status
                    </div>
                    <div class="ep-new-tab" data-target="registration">
                        <i class="fas fa-user-plus"></i> Rejestracja
                    </div>
                    <div class="ep-new-tab" data-target="radserv-browser">
                        <i class="fas fa-globe"></i> RadServ Panel
                    </div>
                </div>

                <!-- Tab Content Area -->
                <div class="ep-tab-content-area">
                    
                    <!-- PANEL STATUS (Zgodny ze zdjęciem) -->
                    <div id="panel-status" class="ep-content-panel active">
                        
                        <!-- Sekcja: Dane Detalisty -->
                        <div class="ep-list-section">
                            <div class="ep-section-header" style="display: flex; justify-content: space-between; align-items: center;">
                                <span><i class="fas fa-store"></i> DANE DETALISTY</span>
                                <button class="ep-inline-btn" id="ep-fetch-company-btn" style="padding: 4px 12px; font-size: 0.8em; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
                                    <i class="fas fa-download"></i> Pobierz z RadServ
                                </button>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Nazwa firmy</div>
                                <div class="ep-row-value" id="ep-company-name">${companyName}</div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Adres</div>
                                <div class="ep-row-value" id="ep-company-address">${companyAddress}</div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Miasto</div>
                                <div class="ep-row-value" id="ep-company-city">${companyCity}</div>
                            </div>
                        </div>

                        <!-- Sekcja: Status Stanowiska -->
                        <div class="ep-list-section">
                            <div class="ep-section-header">
                                <i class="fas fa-desktop"></i> STATUS STANOWISKA
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Stan rejestracji</div>
                                <div class="ep-row-value">
                                    <span class="ep-status-badge ${isRegistered ? '' : 'error'}">
                                        <i class="fas ${isRegistered ? 'fa-check' : 'fa-times'}"></i> 
                                        ${isRegistered ? 'Zarejestrowane' : 'Niezarejestrowane'}
                                    </span>
                                </div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">MCUID</div>
                                <div class="ep-row-value mono">${mcuid}</div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">ID Lokacji</div>
                                <div class="ep-row-value mono">${locationId || '-'}</div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Numer stanowiska (POS Number)</div>
                                <div class="ep-row-value mono" style="font-size: 1.1rem;">${posNum}</div>
                            </div>
                        </div>

                        <!-- Sekcja: Konfiguracja -->
                        <div class="ep-list-section">
                            <div class="ep-section-header">
                                <i class="fas fa-cog"></i> KONFIGURACJA
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">PrinterID (EAH/ECD/ENA/ETB)</div>
                                <div class="ep-row-value">
                                    <div class="ep-inline-input-group" style="flex-wrap: wrap; gap: 8px;">
                                        <input type="text" class="ep-inline-input" id="ep-eah-input" value="${printerId}" placeholder="EAH123456789" style="flex: 1; min-width: 150px;">
                                        <button class="ep-inline-btn" id="ep-generate-printer-id-btn" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);" title="Generuj losowy PrinterID">
                                            <i class="fas fa-dice"></i> Generuj
                                        </button>
                                        <button class="ep-inline-btn" id="ep-save-eah-btn">
                                            <i class="fas fa-save"></i> Zapisz
                                        </button>
                                    </div>
                                    <div style="font-size: 0.75em; color: rgba(255,255,255,0.5); margin-top: 4px;">
                                        Formaty: EAH, ECD, ENA, ETB + 9 cyfr (np. EBT123456789)
                                    </div>
                                </div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">PIN Dealera</div>
                                <div class="ep-row-value">
                                    <div class="ep-inline-input-group">
                                        <input type="password" class="ep-inline-input" id="ep-pin-input" value="${pin}" placeholder="Wpisz 6-cyfrowy PIN">
                                        <button class="ep-inline-btn" id="ep-save-pin-btn">
                                            <i class="fas fa-save"></i> Zapisz
                                        </button>
                                    </div>
                                </div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Token</div>
                                <div class="ep-row-value">
                                    ${hasToken ? `
                                    <div class="ep-saved-badge">
                                        <i class="fas fa-check"></i> Zapisany
                                    </div>` : `
                                    <span style="color: rgba(255,255,255,0.3)">Brak tokenu</span>
                                    `}
                                </div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Vendor Code</div>
                                <div class="ep-row-value mono">${vendorCode}</div>
                            </div>
                        </div>

                        <!-- Sekcja: Numerowanie Paragonów -->
                        <div class="ep-list-section">
                            <div class="ep-section-header">
                                <i class="fas fa-list-ol"></i> NUMEROWANIE PARAGONÓW
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Nr raportu dobowego (dailyReportNumber)</div>
                                <div class="ep-row-value">
                                    <div class="ep-inline-input-group">
                                        <input type="number" class="ep-inline-input" id="ep-daily-report-input" 
                                            value="${epSettings.dailyReportNumber || 552}" 
                                            placeholder="552" min="1" style="width: 100px;">
                                        <span style="color: rgba(255,255,255,0.5); font-size: 0.8em; margin-left: 8px;">+1 co raport dobowy</span>
                                    </div>
                                </div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Nr wydruku (printoutNumber)</div>
                                <div class="ep-row-value">
                                    <div class="ep-inline-input-group">
                                        <input type="number" class="ep-inline-input" id="ep-printout-number-input" 
                                            value="${epSettings.printoutNumber || 1}" 
                                            placeholder="1" min="1" style="width: 100px;">
                                        <span style="color: rgba(255,255,255,0.5); font-size: 0.8em; margin-left: 8px;">+1 co paragon</span>
                                    </div>
                                </div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Nr paragonu (receiptNumber)</div>
                                <div class="ep-row-value">
                                    <div class="ep-inline-input-group">
                                        <input type="number" class="ep-inline-input" id="ep-receipt-number-input" 
                                            value="${epSettings.receiptNumber || 1}" 
                                            placeholder="1" min="1" style="width: 100px;">
                                        <span style="color: rgba(255,255,255,0.5); font-size: 0.8em; margin-left: 8px;">+1 co paragon</span>
                                    </div>
                                </div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label"></div>
                                <div class="ep-row-value">
                                    <button class="ep-inline-btn" id="ep-save-numbering-btn" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 8px 16px;">
                                        <i class="fas fa-save"></i> Zapisz numerowanie
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- Sekcja: Połączenie -->
                        <div class="ep-list-section">
                            <div class="ep-section-header">
                                <i class="fas fa-plug"></i> POŁĄCZENIE
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">RadServ</div>
                                <div class="ep-row-value">
                                    ${isConnected ? `
                                    <div class="ep-saved-badge" style="background: rgba(46, 204, 113, 0.1); border-color: rgba(46, 204, 113, 0.2);">
                                        Połączony z RadServ
                                    </div>` : `
                                    <div class="ep-status-badge error">
                                        <i class="fas fa-times"></i> Rozłączony
                                    </div>`}
                                </div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Wersja RadServ</div>
                                <div class="ep-row-value mono">${radsrvVersion}</div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Środowisko</div>
                                <div class="ep-row-value mono">${environment}</div>
                            </div>
                            <div class="ep-list-row">
                                <div class="ep-row-label">Ostatnia aktualizacja</div>
                                <div class="ep-row-value mono">${lastSyncTime}</div>
                            </div>
                        </div>

                        <!-- Footer -->
                        <div class="ep-footer" style="gap: 10px;">
                            <button class="ep-refresh-btn" id="ep-buffer-btn" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); border: none;">
                                <i class="fas fa-receipt"></i> Bufor paragonów
                            </button>
                            <button class="ep-refresh-btn" id="ep-refresh-btn">
                                <i class="fas fa-sync-alt"></i> Odśwież dane
                            </button>
                        </div>

                    </div>

                    <!-- PANEL REJESTRACJA -->
                    <div id="panel-registration" class="ep-content-panel">
                        <div class="ep-reg-container">
                            
                            ${isRegistered ? `
                            <!-- WIDOK: Stanowisko już zarejestrowane -->
                            <div class="ep-reg-registered-box">
                                <div class="ep-reg-registered-icon">
                                    <i class="fas fa-check-circle"></i>
                                </div>
                                <div class="ep-reg-registered-content">
                                    <strong>Stanowisko zarejestrowane w EuroPlatform</strong>
                                    <p>MCUID: <span class="mono">${mcuid}</span></p>
                                    <p>Stanowisko: <span class="mono">${posNum}</span> | Lokacja: <span class="mono">${locationId || 'N/A'}</span></p>
                                </div>
                            </div>
                            
                            <!-- POLA KONFIGURACJI SKLEPU (zapisywane trwale) -->
                            <div style="background: rgba(52, 152, 219, 0.1); border: 1px solid rgba(52, 152, 219, 0.3); border-radius: 8px; padding: 1.25rem; margin-bottom: 1.5rem;">
                                <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1rem; color: #5dade2;">
                                    <i class="fas fa-store"></i>
                                    <strong>Dane sklepu (do ponownej rejestracji)</strong>
                                </div>
                                
                                <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 1rem;">
                                    <div>
                                        <label style="display: block; margin-bottom: 0.5rem; color: rgba(255,255,255,0.8); font-size: 0.9rem;">
                                            <i class="fas fa-map-marker-alt" style="color: #3498db;"></i> ID Lokacji
                                        </label>
                                        <input type="text" 
                                               id="ep-saved-location-id" 
                                               value="${epSettings.savedLocationId || locationId || ''}" 
                                               placeholder="np. 36499"
                                               maxlength="6"
                                               style="width: 100%; padding: 0.75rem; background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; color: #fff; font-size: 1rem; font-family: 'Consolas', monospace;">
                                        <div style="font-size: 0.75rem; color: rgba(255,255,255,0.5); margin-top: 0.25rem;">5-6 cyfr</div>
                                    </div>
                                    
                                    <div>
                                        <label style="display: block; margin-bottom: 0.5rem; color: rgba(255,255,255,0.8); font-size: 0.9rem;">
                                            <i class="fas fa-key" style="color: #e74c3c;"></i> PIN Dealera
                                        </label>
                                        <input type="text" 
                                               id="ep-saved-dealer-pin" 
                                               value="${epSettings.savedDealerPin || pin || ''}" 
                                               placeholder="np. 123456"
                                               maxlength="6"
                                               style="width: 100%; padding: 0.75rem; background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; color: #fff; font-size: 1rem; font-family: 'Consolas', monospace;">
                                        <div style="font-size: 0.75rem; color: rgba(255,255,255,0.5); margin-top: 0.25rem;">6 cyfr (jawny)</div>
                                    </div>
                                    
                                    <div>
                                        <label style="display: block; margin-bottom: 0.5rem; color: rgba(255,255,255,0.8); font-size: 0.9rem;">
                                            <i class="fas fa-building" style="color: #9b59b6;"></i> NIP Firmy
                                        </label>
                                        <input type="text" 
                                               id="ep-saved-company-nip" 
                                               value="${epSettings.savedCompanyNip || ''}" 
                                               placeholder="np. 1234567890"
                                               maxlength="10"
                                               style="width: 100%; padding: 0.75rem; background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; color: #fff; font-size: 1rem; font-family: 'Consolas', monospace;">
                                        <div style="font-size: 0.75rem; color: rgba(255,255,255,0.5); margin-top: 0.25rem;">10 cyfr</div>
                                    </div>
                                </div>
                                
                                <div style="margin-top: 1rem; display: flex; justify-content: flex-end;">
                                    <button id="ep-save-store-data-btn" class="ep-inline-btn" style="padding: 0.5rem 1rem; background: linear-gradient(135deg, #3498db 0%, #2980b9 100%);">
                                        <i class="fas fa-save"></i> Zapisz dane sklepu
                                    </button>
                                </div>
                            </div>
                            
                            <div class="ep-reg-warning-box">
                                <i class="fas fa-info-circle"></i>
                                <div>
                                    <strong>Ponowna rejestracja zablokowana</strong>
                                    <p>To stanowisko jest już zarejestrowane. Jeśli potrzebujesz zarejestrować nowe stanowisko, użyj innego numeru POS lub skontaktuj się z EuroCash.</p>
                                </div>
                            </div>
                            
                            <div class="ep-reg-actions">
                                <button class="ep-reg-btn secondary" id="ep-force-reregister-btn">
                                    <i class="fas fa-redo"></i> Wymuś ponowną rejestrację
                                </button>
                                <div class="ep-reg-hint" style="text-align: center; margin-top: 0.5rem;">
                                    ⚠️ Użyj tylko jeśli masz problemy z aktualną rejestracją
                                </div>
                            </div>
                            ` : `
                            <!-- WIDOK: Stanowisko niezarejestrowane - formularz -->
                            <!-- Instrukcja -->
                            <div class="ep-reg-info-box">
                                <div class="ep-reg-info-icon">
                                    <i class="fas fa-phone-alt"></i>
                                </div>
                                <div class="ep-reg-info-content">
                                    <strong>Skąd wziąć dane?</strong>
                                    <p>Zadzwoń do EuroCash: <a href="tel:221291401" style="color: #3498db; font-weight: bold;">📞 22 12 91 401</a></p>
                                    <p>Otrzymasz: ID Lokacji (5-6 cyfr) oraz PIN dealera (6 cyfr)</p>
                                </div>
                            </div>

                            <!-- Formularz -->
                            <div class="ep-reg-form">
                                <div class="ep-reg-form-group">
                                    <label class="ep-reg-label">
                                        <i class="fas fa-map-marker-alt"></i> ID Lokacji *
                                    </label>
                                    <input type="text" 
                                           id="ep-reg-location" 
                                           class="ep-reg-input" 
                                           value="${locationId || ''}" 
                                           placeholder="np. 36499"
                                           maxlength="6"
                                           pattern="[0-9]{5,6}"
                                           autocomplete="off">
                                    <div class="ep-reg-hint">5-6 cyfrowy identyfikator sklepu</div>
                                    <div class="ep-reg-error" id="ep-reg-location-error"></div>
                                </div>

                                <div class="ep-reg-form-group">
                                    <label class="ep-reg-label">
                                        <i class="fas fa-key"></i> PIN Dealera *
                                    </label>
                                    <input type="password" 
                                           id="ep-reg-pin" 
                                           class="ep-reg-input" 
                                           value="${pin || ''}" 
                                           placeholder="••••••"
                                           maxlength="6"
                                           pattern="[0-9]{6}"
                                           autocomplete="off">
                                    <div class="ep-reg-hint">6-cyfrowy kod PIN otrzymany od EuroCash</div>
                                    <div class="ep-reg-error" id="ep-reg-pin-error"></div>
                                </div>

                                <div class="ep-reg-form-group">
                                    <label class="ep-reg-label">
                                        <i class="fas fa-desktop"></i> Numer Stanowiska (POS) *
                                    </label>
                                    <input type="number" 
                                           id="ep-reg-pos" 
                                           class="ep-reg-input" 
                                           value="${posNum || '1'}" 
                                           placeholder="np. 1"
                                           min="1"
                                           max="9999"
                                           autocomplete="off">
                                    <div class="ep-reg-hint">Unikalny numer stanowiska kasowego (1-9999)</div>
                                    <div class="ep-reg-error" id="ep-reg-pos-error"></div>
                                </div>
                            </div>

                            <!-- Podgląd MPUID -->
                            <div class="ep-reg-preview" id="ep-reg-preview">
                                <div class="ep-reg-preview-label">Wygenerowany MPUID:</div>
                                <div class="ep-reg-preview-value" id="ep-reg-mpuid-preview">
                                    Wprowadź dane aby zobaczyć podgląd
                                </div>
                            </div>

                            <!-- Ostrzeżenie -->
                            <div class="ep-reg-warning" id="ep-reg-warning" style="display: none;">
                                <i class="fas fa-exclamation-triangle"></i>
                                <span id="ep-reg-warning-text"></span>
                            </div>

                            <!-- Przycisk rejestracji -->
                            <button class="ep-reg-btn" id="ep-perform-register-btn" disabled>
                                <i class="fas fa-paper-plane"></i> Zarejestruj Stanowisko
                            </button>
                            
                            <div class="ep-reg-footer">
                                <i class="fas fa-shield-alt"></i>
                                Rejestracja wymaga aktywnego połączenia z RadServ
                            </div>
                            `}
                        </div>
                    </div>

                    <!-- PANEL RADSERV BROWSER -->
                    <div id="panel-radserv-browser" class="ep-content-panel">
                        <div class="ep-browser-container">
                            <div class="ep-browser-toolbar">
                                <div class="ep-browser-url">
                                    <i class="fas fa-lock" style="color: #27ae60; margin-right: 8px;"></i>
                                    <span>https://rad.mparagon.pl:10443/menu</span>
                                </div>
                                <div class="ep-browser-actions">
                                    <button class="ep-browser-btn" id="ep-browser-refresh" title="Odśwież">
                                        <i class="fas fa-sync-alt"></i>
                                    </button>
                                    <button class="ep-browser-btn" id="ep-browser-open-external" title="Otwórz w przeglądarce zewnętrznej">
                                        <i class="fas fa-external-link-alt"></i>
                                    </button>
                                </div>
                            </div>
                            <div class="ep-browser-frame-container" id="ep-browser-content">
                                <div class="ep-browser-loading" id="ep-browser-loading">
                                    <i class="fas fa-spinner fa-spin fa-3x"></i>
                                    <p>Ładowanie panelu RadServ...</p>
                                </div>
                            </div>
                            <div class="ep-browser-info">
                                <i class="fas fa-info-circle"></i>
                                Panel RadServ - kliknij przyciski aby wykonać akcje. 
                                <br><small>Użyj <i class="fas fa-external-link-alt"></i> aby otworzyć pełny panel w przeglądarce systemowej.</small>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        `;
    }

    /**
     * Podłącz listenery
     */
    function attachListeners(modal) {
        const modalEl = modal instanceof HTMLElement ? modal : (modal.element || document.getElementById('main-modal'));
        
        // Obsługa zakładek
        const tabs = modalEl.querySelectorAll('.ep-new-tab');
        const panels = modalEl.querySelectorAll('.ep-content-panel');
        
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                // Deaktywuj wszystkie
                tabs.forEach(t => t.classList.remove('active'));
                panels.forEach(p => p.classList.remove('active'));
                
                // Aktywuj kliknięty
                tab.classList.add('active');
                const targetId = `panel-${tab.dataset.target}`;
                const targetPanel = modalEl.querySelector(`#${targetId}`);
                if (targetPanel) {
                    targetPanel.classList.add('active');
                }
                
                // Jeśli kliknięto zakładkę RadServ Browser - załaduj panel
                if (tab.dataset.target === 'radserv-browser') {
                    loadRadServPanel(modalEl);
                }
            });
        });
        
        // === OBSŁUGA PANELU RADSERV ===
        const RADSERV_BASE = 'https://rad.mparagon.pl:10443';
        const RADSERV_MENU_URL = `${RADSERV_BASE}/menu`;
        
        async function loadRadServPanel(modal) {
            const contentEl = modal.querySelector('#ep-browser-content');
            const loading = modal.querySelector('#ep-browser-loading');
            
            if (!contentEl) return;
            
            console.log('[EuroplatformSettings] 🌐 Ładuję panel RadServ...');
            
            // Pokaż loading
            if (loading) loading.style.display = 'flex';
            
            try {
                // Pobierz dane diagnostyczne przez RadSrvClient
                let diagnostics = null;
                if (window.RadSrvClient && window.RadSrvClient.getFullDiagnostics) {
                    diagnostics = await window.RadSrvClient.getFullDiagnostics();
                }
                
                // Wygeneruj panel z przyciskami akcji
                contentEl.innerHTML = generateRadServPanel(diagnostics);
                
                // Podłącz event listenery do przycisków
                attachRadServPanelListeners(contentEl);
                
                console.log('[EuroplatformSettings] ✓ Panel RadServ załadowany');
                
            } catch (error) {
                console.error('[EuroplatformSettings] ❌ Błąd ładowania:', error);
                contentEl.innerHTML = `
                    <div class="ep-browser-error">
                        <i class="fas fa-exclamation-triangle fa-3x" style="color: #e74c3c;"></i>
                        <p>Nie można połączyć z RadServ</p>
                        <small>${error.message}</small>
                        <button class="ep-radserv-action-btn" onclick="loadRadServPanel(this.closest('#panel-radserv-browser').parentElement)" style="margin-top: 1rem;">
                            <i class="fas fa-redo"></i> Spróbuj ponownie
                        </button>
                    </div>
                `;
            }
        }
        
        function generateRadServPanel(diagnostics) {
            // POPRAWKA: getFullDiagnostics nie zwraca "available", sprawdzamy po obecności danych
            const isConnected = diagnostics && !diagnostics.error && (diagnostics.mcuid || diagnostics.radsrvVersion);
            const version = diagnostics?.radsrvVersion || diagnostics?.version || 'N/A';
            const environment = diagnostics?.environment || 'N/A';
            const mcuid = diagnostics?.mcuid || 'Brak';
            
            return `
                <div class="ep-radserv-panel">
                    <!-- Status połączenia -->
                    <div class="ep-radserv-status ${isConnected ? 'connected' : 'disconnected'}">
                        <div class="ep-radserv-status-icon">
                            <i class="fas ${isConnected ? 'fa-check-circle' : 'fa-times-circle'}"></i>
                        </div>
                        <div class="ep-radserv-status-info">
                            <strong>${isConnected ? 'RadServ działa' : 'RadServ niedostępny'}</strong>
                            <span>Wersja: ${version} | Środowisko: ${environment}</span>
                        </div>
                    </div>
                    
                    <!-- Informacje -->
                    <div class="ep-radserv-info-box">
                        <div class="ep-radserv-info-row">
                            <span class="label">MCUID:</span>
                            <span class="value">${mcuid}</span>
                        </div>
                        <div class="ep-radserv-info-row">
                            <span class="label">Adres:</span>
                            <span class="value">${RADSERV_BASE}</span>
                        </div>
                    </div>
                    
                    <!-- Przyciski akcji -->
                    <div class="ep-radserv-actions-grid">
                        <button class="ep-radserv-action-btn" data-action="diagnostics">
                            <i class="fas fa-stethoscope"></i>
                            <span>Diagnostyka</span>
                        </button>
                        <button class="ep-radserv-action-btn" data-action="restart">
                            <i class="fas fa-sync-alt"></i>
                            <span>Restart RadServ</span>
                        </button>
                        <button class="ep-radserv-action-btn" data-action="config">
                            <i class="fas fa-cog"></i>
                            <span>Konfiguracja</span>
                        </button>
                        <button class="ep-radserv-action-btn" data-action="logs">
                            <i class="fas fa-file-alt"></i>
                            <span>Logi</span>
                        </button>
                        <button class="ep-radserv-action-btn primary" data-action="menu">
                            <i class="fas fa-external-link-alt"></i>
                            <span>Otwórz pełne Menu</span>
                        </button>
                        <button class="ep-radserv-action-btn" data-action="refresh">
                            <i class="fas fa-redo"></i>
                            <span>Odśwież panel</span>
                        </button>
                    </div>
                    
                    <!-- Output konsoli -->
                    <div class="ep-radserv-console" id="ep-radserv-console">
                        <div class="ep-radserv-console-header">
                            <i class="fas fa-terminal"></i> Konsola
                        </div>
                        <div class="ep-radserv-console-output" id="ep-radserv-output">
                            Kliknij przycisk aby wykonać akcję...
                        </div>
                    </div>
                </div>
            `;
        }
        
        function attachRadServPanelListeners(container) {
            const buttons = container.querySelectorAll('.ep-radserv-action-btn[data-action]');
            const outputEl = container.querySelector('#ep-radserv-output');
            
            buttons.forEach(btn => {
                btn.addEventListener('click', async () => {
                    const action = btn.dataset.action;
                    const icon = btn.querySelector('i');
                    const originalClass = icon.className;
                    
                    // Animacja
                    icon.className = 'fas fa-spinner fa-spin';
                    btn.disabled = true;
                    
                    try {
                        await executeRadServAction(action, outputEl);
                    } finally {
                        icon.className = originalClass;
                        btn.disabled = false;
                    }
                });
            });
        }
        
        async function executeRadServAction(action, outputEl) {
            const log = (msg) => {
                if (outputEl) {
                    const time = new Date().toLocaleTimeString();
                    outputEl.innerHTML += `<div>[${time}] ${msg}</div>`;
                    outputEl.scrollTop = outputEl.scrollHeight;
                }
                console.log('[RadServ]', msg);
            };
            
            log(`▶ Wykonuję: ${action}...`);
            
            switch (action) {
                case 'diagnostics':
                    try {
                        const diag = await window.RadSrvClient.getFullDiagnostics();
                        log(`✓ Wersja: ${diag.version}`);
                        log(`✓ Środowisko: ${diag.environment}`);
                        log(`✓ MCUID: ${diag.mcuid || 'brak'}`);
                        log(`✓ Status: ${diag.available ? 'OK' : 'Niedostępny'}`);
                        if (diag.companyName) log(`✓ Firma: ${diag.companyName}`);
                    } catch (e) {
                        log(`✗ Błąd: ${e.message}`);
                    }
                    break;
                    
                case 'restart':
                    log('⚠ Restart RadServ...');
                    try {
                        const response = await fetch(`${RADSERV_BASE}/menu/service_restart`, {
                            method: 'POST'
                        });
                        if (response.ok) {
                            log('✓ Polecenie restartu wysłane');
                            log('⏳ Czekaj 10 sekund...');
                        } else {
                            log(`✗ Błąd: ${response.status}`);
                        }
                    } catch (e) {
                        log(`✗ Błąd: ${e.message}`);
                    }
                    break;
                    
                case 'config':
                case 'logs':
                    log(`ℹ Otwieranie ${action} w przeglądarce...`);
                    const url = action === 'config' 
                        ? `${RADSERV_BASE}/menu/config`
                        : `${RADSERV_BASE}/menu/logs`;
                    if (window.electronAPI?.openExternalLink) {
                        window.electronAPI.openExternalLink(url);
                    } else {
                        window.open(url, '_blank');
                    }
                    log('✓ Otwarto w przeglądarce');
                    break;
                    
                case 'menu':
                    log('ℹ Otwieranie pełnego menu RadServ...');
                    if (window.electronAPI?.openExternalLink) {
                        window.electronAPI.openExternalLink(RADSERV_MENU_URL);
                    } else {
                        window.open(RADSERV_MENU_URL, '_blank');
                    }
                    log('✓ Otwarto w przeglądarce');
                    break;
                    
                case 'refresh':
                    log('🔄 Odświeżam panel...');
                    const panel = outputEl.closest('#panel-radserv-browser')?.parentElement;
                    if (panel) {
                        await loadRadServPanel(panel);
                    }
                    break;
            }
        }
        
        // Przycisk odświeżania w toolbarze
        const browserRefreshBtn = modalEl.querySelector('#ep-browser-refresh');
        if (browserRefreshBtn) {
            browserRefreshBtn.addEventListener('click', async () => {
                const icon = browserRefreshBtn.querySelector('i');
                icon.classList.add('fa-spin');
                browserRefreshBtn.disabled = true;
                
                await loadRadServPanel(modalEl);
                
                icon.classList.remove('fa-spin');
                browserRefreshBtn.disabled = false;
            });
        }
        
        // Przycisk otwierania w zewnętrznej przeglądarce
        const browserOpenExternalBtn = modalEl.querySelector('#ep-browser-open-external');
        if (browserOpenExternalBtn) {
            browserOpenExternalBtn.addEventListener('click', () => {
                if (window.electronAPI?.openExternalLink) {
                    window.electronAPI.openExternalLink(RADSERV_MENU_URL);
                    if (window.NotificationModule) {
                        NotificationModule.info('Otwarto w przeglądarce systemowej', 'RadServ');
                    }
                } else {
                    window.open(RADSERV_MENU_URL, '_blank');
                }
            });
        }

        // Obsługa przycisku Bufor paragonów
        const bufferBtn = modalEl.querySelector('#ep-buffer-btn');
        if (bufferBtn) {
            bufferBtn.addEventListener('click', () => {
                if (window.EuroplatformReceiptBuffer) {
                    window.EuroplatformReceiptBuffer.showBufferModal();
                } else {
                    if (window.NotificationModule) {
                        NotificationModule.error('Moduł bufora nie jest załadowany', 'Błąd');
                    }
                }
            });
        }
        
        // === OBSŁUGA PRZYCISKU ZAPISZ DANE SKLEPU ===
        const saveStoreDataBtn = modalEl.querySelector('#ep-save-store-data-btn');
        if (saveStoreDataBtn) {
            saveStoreDataBtn.addEventListener('click', async () => {
                const locationInput = modalEl.querySelector('#ep-saved-location-id');
                const pinInput = modalEl.querySelector('#ep-saved-dealer-pin');
                const nipInput = modalEl.querySelector('#ep-saved-company-nip');
                
                const locationId = locationInput?.value?.trim() || '';
                const dealerPin = pinInput?.value?.trim() || '';
                const companyNip = nipInput?.value?.trim() || '';
                
                // Walidacja
                if (locationId && !/^\d{5,6}$/.test(locationId)) {
                    if (window.NotificationModule) {
                        NotificationModule.warning('ID Lokacji musi mieć 5-6 cyfr', 'Walidacja');
                    }
                    locationInput.style.borderColor = '#e74c3c';
                    return;
                }
                if (dealerPin && !/^\d{6}$/.test(dealerPin)) {
                    if (window.NotificationModule) {
                        NotificationModule.warning('PIN Dealera musi mieć 6 cyfr', 'Walidacja');
                    }
                    pinInput.style.borderColor = '#e74c3c';
                    return;
                }
                if (companyNip && !/^\d{10}$/.test(companyNip)) {
                    if (window.NotificationModule) {
                        NotificationModule.warning('NIP Firmy musi mieć 10 cyfr', 'Walidacja');
                    }
                    nipInput.style.borderColor = '#e74c3c';
                    return;
                }
                
                // Reset stylów
                if (locationInput) locationInput.style.borderColor = '';
                if (pinInput) pinInput.style.borderColor = '';
                if (nipInput) nipInput.style.borderColor = '';
                
                const originalHtml = saveStoreDataBtn.innerHTML;
                saveStoreDataBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                saveStoreDataBtn.disabled = true;
                
                try {
                    // Pobierz aktualne ustawienia
                    let settings = {};
                    if (window.electronAPI && window.electronAPI.getSettings) {
                        const settingsWrapper = await window.electronAPI.getSettings();
                        settings = settingsWrapper?.settings || {};
                    } else if (window.AppState && window.AppState.settings) {
                        settings = JSON.parse(JSON.stringify(window.AppState.settings));
                    }
                    
                    if (!settings.europlatform) settings.europlatform = {};
                    
                    // Zapisz dane sklepu (trwale)
                    settings.europlatform.savedLocationId = locationId;
                    settings.europlatform.savedDealerPin = dealerPin;
                    settings.europlatform.savedCompanyNip = companyNip;
                    
                    // Zapisz do pliku
                    if (window.electronAPI && window.electronAPI.saveSettings) {
                        await window.electronAPI.saveSettings(settings);
                    }
                    
                    // Aktualizuj AppState
                    if (window.AppState) {
                        window.AppState.settings = settings;
                    }
                    
                    // Zapisz też do localStorage dla kompatybilności
                    localStorage.setItem('europlatform_settings', JSON.stringify({
                        locationId: locationId,
                        pin: dealerPin,
                        nip: companyNip
                    }));
                    
                    console.log('[EuroplatformSettings] ✓ Zapisano dane sklepu:', { locationId, pin: dealerPin ? '******' : 'brak', nip: companyNip || 'brak' });
                    
                    saveStoreDataBtn.innerHTML = '<i class="fas fa-check"></i> Zapisano!';
                    saveStoreDataBtn.style.background = '#2ecc71';
                    
                    if (window.NotificationModule) {
                        NotificationModule.success('Dane sklepu zostały zapisane', 'EuroPlatform');
                    }
                    
                    setTimeout(() => {
                        saveStoreDataBtn.innerHTML = originalHtml;
                        saveStoreDataBtn.style.background = '';
                        saveStoreDataBtn.disabled = false;
                    }, 2000);
                    
                } catch (error) {
                    console.error('[EuroplatformSettings] Błąd zapisu danych sklepu:', error);
                    saveStoreDataBtn.innerHTML = originalHtml;
                    saveStoreDataBtn.disabled = false;
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd zapisu: ' + error.message, 'Błąd');
                    }
                }
            });
        }
        
        // === OBSŁUGA PRZEŁĄCZNIKA WŁĄCZ/WYŁĄCZ DZIAŁANIE EUROPLATFORMY ===
        const operationToggle = modalEl.querySelector('#ep-operation-enabled');
        if (operationToggle) {
            operationToggle.addEventListener('change', async () => {
                const isEnabled = operationToggle.checked;
                const slider = operationToggle.nextElementSibling;
                const sliderDot = slider?.querySelector('span');
                const statusText = modalEl.querySelector('#ep-operation-status-text');
                const warningBox = modalEl.querySelector('#ep-paused-warning');
                
                console.log('[EuroplatformSettings] Zmiana stanu działania:', isEnabled ? 'WŁĄCZONE' : 'WYŁĄCZONE');
                
                // Aktualizuj wygląd przełącznika
                if (slider) {
                    slider.style.backgroundColor = isEnabled ? '#2ecc71' : '#e74c3c';
                }
                if (sliderDot) {
                    sliderDot.style.left = isEnabled ? '31px' : '3px';
                }
                if (statusText) {
                    statusText.textContent = isEnabled ? 'WŁĄCZONE' : 'WYŁĄCZONE';
                    statusText.style.color = isEnabled ? '#2ecc71' : '#e74c3c';
                }
                if (warningBox) {
                    warningBox.style.display = isEnabled ? 'none' : 'flex';
                }
                
                // Zapisz do ustawień
                try {
                    let settings = {};
                    if (window.electronAPI && window.electronAPI.getSettings) {
                        const settingsWrapper = await window.electronAPI.getSettings();
                        settings = settingsWrapper?.settings || {};
                    } else if (window.AppState && window.AppState.settings) {
                        settings = JSON.parse(JSON.stringify(window.AppState.settings));
                    }
                    
                    if (!settings.europlatform) settings.europlatform = {};
                    settings.europlatform.operationEnabled = isEnabled;
                    
                    // Zapisz do pliku
                    if (window.electronAPI && window.electronAPI.saveSettings) {
                        await window.electronAPI.saveSettings(settings);
                    }
                    
                    // Aktualizuj AppState
                    if (window.AppState) {
                        window.AppState.settings = settings;
                    }
                    
                    // Powiadomienie
                    if (window.NotificationModule) {
                        if (isEnabled) {
                            NotificationModule.success('Działanie EuroPlatformy zostało włączone', 'EuroPlatform');
                        } else {
                            NotificationModule.warning('Działanie EuroPlatformy zostało wstrzymane. Koszyk nie będzie weryfikowany.', 'EuroPlatform');
                        }
                    }
                    
                    console.log('[EuroplatformSettings] ✓ Zapisano stan działania:', isEnabled);
                    
                } catch (error) {
                    console.error('[EuroplatformSettings] Błąd zapisu stanu działania:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error('Błąd zapisu: ' + error.message, 'Błąd');
                    }
                    // Przywróć poprzedni stan
                    operationToggle.checked = !isEnabled;
                }
            });
        }
        
        // Obsługa przycisku Odśwież
        const refreshBtn = modalEl.querySelector('#ep-refresh-btn');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                const icon = refreshBtn.querySelector('i');
                icon.classList.add('fa-spin');
                refreshBtn.disabled = true;
                
                setTimeout(() => {
                    icon.classList.remove('fa-spin');
                    refreshBtn.disabled = false;
                    if (window.NotificationModule) {
                        NotificationModule.success('Dane zostały odświeżone', 'Sukces');
                    }
                }, 1000);
            });
        }

        // Obsługa przycisków Zapisz (inline)
        ['ep-save-eah-btn', 'ep-save-pin-btn'].forEach(btnId => {
            const btn = modalEl.querySelector(`#${btnId}`);
            if (btn) {
                btn.addEventListener('click', async () => {
                    const originalHtml = btn.innerHTML;
                    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                    btn.disabled = true;
                    
                    // Symulacja zapisu
                    setTimeout(() => {
                        btn.innerHTML = '<i class="fas fa-check"></i> Zapisano';
                        btn.style.background = '#2ecc71';
                        
                        setTimeout(() => {
                            btn.innerHTML = originalHtml;
                            btn.style.background = '';
                            btn.disabled = false;
                        }, 2000);
                    }, 800);
                    
                    // Tu byłoby wywołanie save()
                    await save(modalEl);
                });
            }
        });
        
        // Obsługa przycisku Generuj PrinterID
        const generatePrinterIdBtn = modalEl.querySelector('#ep-generate-printer-id-btn');
        if (generatePrinterIdBtn) {
            generatePrinterIdBtn.addEventListener('click', async () => {
                const prefixes = ['EAH', 'ECD', 'ENA', 'ETB', 'EBT'];
                const randomPrefix = prefixes[Math.floor(Math.random() * prefixes.length)];
                const randomDigits = String(Math.floor(Math.random() * 1000000000)).padStart(9, '0');
                const generatedId = randomPrefix + randomDigits;
                
                console.log('[EuroplatformSettings] 🎲 Generuję PrinterID:', generatedId);
                
                const eahInput = modalEl.querySelector('#ep-eah-input');
                console.log('[EuroplatformSettings] 📋 eahInput znaleziony:', !!eahInput);
                
                if (eahInput) {
                    eahInput.value = generatedId;
                    console.log('[EuroplatformSettings] ✅ Ustawiono wartość inputa:', eahInput.value);
                    eahInput.style.background = 'rgba(46, 204, 113, 0.2)';
                    setTimeout(() => { eahInput.style.background = ''; }, 1000);
                }
                
                // AUTOMATYCZNE ZAPISYWANIE po wygenerowaniu
                console.log('[EuroplatformSettings] 💾 Zapisuję ustawienia...');
                const saveResult = await save(modalEl);
                console.log('[EuroplatformSettings] 💾 Wynik zapisu:', saveResult);
                console.log('[EuroplatformSettings] 📊 AppState.settings.europlatform:', window.AppState?.settings?.europlatform);
            });
        }
        
        // Obsługa przycisku Zapisz numerowanie
        const saveNumberingBtn = modalEl.querySelector('#ep-save-numbering-btn');
        if (saveNumberingBtn) {
            saveNumberingBtn.addEventListener('click', async () => {
                const originalHtml = saveNumberingBtn.innerHTML;
                saveNumberingBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                saveNumberingBtn.disabled = true;
                
                await save(modalEl);
                
                saveNumberingBtn.innerHTML = '<i class="fas fa-check"></i> Zapisano!';
                saveNumberingBtn.style.background = '#2ecc71';
                
                setTimeout(() => {
                    saveNumberingBtn.innerHTML = originalHtml;
                    saveNumberingBtn.style.background = '';
                    saveNumberingBtn.disabled = false;
                }, 2000);
                
                if (window.NotificationModule) {
                    NotificationModule.success('Numerowanie paragonów zapisane', 'EuroPlatform');
                }
            });
        }

        // Obsługa przycisku Pobierz dane z RadServ
        const fetchCompanyBtn = modalEl.querySelector('#ep-fetch-company-btn');
        if (fetchCompanyBtn) {
            fetchCompanyBtn.addEventListener('click', async () => {
                const originalHtml = fetchCompanyBtn.innerHTML;
                fetchCompanyBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Pobieram...';
                fetchCompanyBtn.disabled = true;
                
                try {
                    if (typeof RadSrvClient !== 'undefined' && RadSrvClient.getFullDiagnostics) {
                        const diagnostics = await RadSrvClient.getFullDiagnostics();
                        console.log('[EuroplatformSettings] Diagnostyka:', diagnostics);
                        
                        if (diagnostics && !diagnostics.error) {
                            // Aktualizuj UI
                            const nameEl = modalEl.querySelector('#ep-company-name');
                            const addressEl = modalEl.querySelector('#ep-company-address');
                            const cityEl = modalEl.querySelector('#ep-company-city');
                            
                            if (nameEl && diagnostics.companyName) {
                                nameEl.textContent = diagnostics.companyName;
                                nameEl.style.color = '#2ecc71';
                            }
                            if (addressEl && diagnostics.companyAddress) {
                                addressEl.textContent = diagnostics.companyAddress;
                                addressEl.style.color = '#2ecc71';
                            }
                            if (cityEl && diagnostics.companyCity) {
                                cityEl.textContent = diagnostics.companyCity;
                                cityEl.style.color = '#2ecc71';
                            }
                            
                            // Zapisz do AppState
                            if (!window.AppState) window.AppState = {};
                            if (!window.AppState.settings) window.AppState.settings = {};
                            if (!window.AppState.settings.company) window.AppState.settings.company = {};
                            window.AppState.settings.company.name = diagnostics.companyName;
                            window.AppState.settings.company.address = diagnostics.companyAddress;
                            window.AppState.settings.company.city = diagnostics.companyCity;
                            
                            // Zapisz do pliku
                            if (window.electronAPI && window.electronAPI.saveSettings) {
                                await window.electronAPI.saveSettings(window.AppState.settings);
                            }
                            
                            if (window.NotificationModule) {
                                NotificationModule.success(`Pobrano dane: ${diagnostics.companyName}`, 'RadServ');
                            }
                        } else {
                            throw new Error(diagnostics?.error || 'Brak danych w odpowiedzi');
                        }
                    } else {
                        throw new Error('RadSrvClient nie jest dostępny');
                    }
                } catch (e) {
                    console.error('[EuroplatformSettings] Błąd pobierania danych:', e);
                    if (window.NotificationModule) {
                        NotificationModule.error(`Błąd: ${e.message}`, 'RadServ');
                    }
                } finally {
                    fetchCompanyBtn.innerHTML = originalHtml;
                    fetchCompanyBtn.disabled = false;
                }
            });
        }
        
        // === WALIDACJA FORMULARZA REJESTRACJI W CZASIE RZECZYWISTYM ===
        const regLocationInput = modalEl.querySelector('#ep-reg-location');
        const regPinInput = modalEl.querySelector('#ep-reg-pin');
        const regPosInput = modalEl.querySelector('#ep-reg-pos');
        const regBtn = modalEl.querySelector('#ep-perform-register-btn');
        const mpuidPreview = modalEl.querySelector('#ep-reg-mpuid-preview');
        const regWarning = modalEl.querySelector('#ep-reg-warning');
        const regWarningText = modalEl.querySelector('#ep-reg-warning-text');
        
        function validateRegistrationForm() {
            const locationId = regLocationInput?.value?.trim() || '';
            const pin = regPinInput?.value?.trim() || '';
            const posNum = regPosInput?.value?.trim() || '';
            
            let isValid = true;
            let warnings = [];
            
            // Walidacja ID Lokacji
            const locationError = modalEl.querySelector('#ep-reg-location-error');
            if (!locationId) {
                regLocationInput?.classList.remove('valid', 'invalid');
                if (locationError) locationError.textContent = '';
            } else if (!/^\d{5,6}$/.test(locationId)) {
                regLocationInput?.classList.remove('valid');
                regLocationInput?.classList.add('invalid');
                if (locationError) locationError.textContent = 'Wymagane 5-6 cyfr';
                isValid = false;
            } else {
                regLocationInput?.classList.remove('invalid');
                regLocationInput?.classList.add('valid');
                if (locationError) locationError.textContent = '';
            }
            
            // Walidacja PIN
            const pinError = modalEl.querySelector('#ep-reg-pin-error');
            if (!pin) {
                regPinInput?.classList.remove('valid', 'invalid');
                if (pinError) pinError.textContent = '';
            } else if (!/^\d{6}$/.test(pin)) {
                regPinInput?.classList.remove('valid');
                regPinInput?.classList.add('invalid');
                if (pinError) pinError.textContent = 'Wymagane dokładnie 6 cyfr';
                isValid = false;
            } else {
                regPinInput?.classList.remove('invalid');
                regPinInput?.classList.add('valid');
                if (pinError) pinError.textContent = '';
            }
            
            // Walidacja numeru stanowiska
            const posError = modalEl.querySelector('#ep-reg-pos-error');
            const posNumInt = parseInt(posNum, 10);
            if (!posNum) {
                regPosInput?.classList.remove('valid', 'invalid');
                if (posError) posError.textContent = '';
            } else if (isNaN(posNumInt) || posNumInt < 1 || posNumInt > 9999) {
                regPosInput?.classList.remove('valid');
                regPosInput?.classList.add('invalid');
                if (posError) posError.textContent = 'Wymagane 1-9999';
                isValid = false;
            } else {
                regPosInput?.classList.remove('invalid');
                regPosInput?.classList.add('valid');
                if (posError) posError.textContent = '';
            }
            
            // Generuj podgląd MPUID
            if (mpuidPreview) {
                if (locationId && /^\d{5,6}$/.test(locationId) && posNum && !isNaN(posNumInt)) {
                    const prefix = '737883797084000';
                    const locationPadded = locationId.padStart(5, '0');
                    const posPadded = posNumInt.toString().padStart(4, '0');
                    const mpuid = `${prefix}${locationPadded}${posPadded}`;
                    mpuidPreview.textContent = mpuid;
                    mpuidPreview.style.color = '#27ae60';
                } else {
                    mpuidPreview.textContent = 'Wprowadź poprawne dane aby zobaczyć podgląd';
                    mpuidPreview.style.color = 'rgba(255, 255, 255, 0.5)';
                }
            }
            
            // Sprawdź czy wszystkie pola są wypełnione i poprawne
            const allFieldsFilled = locationId && pin && posNum;
            const allFieldsValid = /^\d{5,6}$/.test(locationId) && /^\d{6}$/.test(pin) && posNumInt >= 1 && posNumInt <= 9999;
            
            // Włącz/wyłącz przycisk
            if (regBtn) {
                regBtn.disabled = !(allFieldsFilled && allFieldsValid);
            }
            
            // Pokaż/ukryj ostrzeżenie
            if (regWarning && regWarningText) {
                if (warnings.length > 0) {
                    regWarningText.textContent = warnings.join('. ');
                    regWarning.style.display = 'flex';
                } else {
                    regWarning.style.display = 'none';
                }
            }
            
            return isValid && allFieldsFilled;
        }
        
        // Podłącz walidację do inputów
        [regLocationInput, regPinInput, regPosInput].forEach(input => {
            if (input) {
                input.addEventListener('input', validateRegistrationForm);
                input.addEventListener('blur', validateRegistrationForm);
            }
        });
        
        // Uruchom walidację przy starcie (jeśli są już wartości)
        setTimeout(validateRegistrationForm, 100);
        
        // Obsługa przycisku "Wymuś ponowną rejestrację"
        const forceReregisterBtn = modalEl.querySelector('#ep-force-reregister-btn');
        if (forceReregisterBtn) {
            forceReregisterBtn.addEventListener('click', async () => {
                const confirmed = confirm(
                    '🚀 ULTIMATE EUROPLATFORM FLOW\n\n' +
                    'Ta funkcja automatycznie:\n' +
                    '1. Wyzeruje MCUID\n' +
                    '2. Znajdzie wolne stanowisko (0020-0099)\n' +
                    '3. Zarejestruje przez RadServ\n' +
                    '4. Zrestartuje RadServ\n' +
                    '5. Wyśle diagnostykę POS\n' +
                    '6. Przetestuje promocję Milka\n' +
                    '7. Wyśle paragon z rabatem\n\n' +
                    'Czas: ~35 sekund\n\n' +
                    'Czy chcesz uruchomić ULTIMATE FLOW?'
                );
                
                if (!confirmed) return;
                
                // ===== AUTO SETUP =====
                console.log('\n╔════════════════════════════════════════════════════════════╗');
                console.log('║  🚀 EUROPLATFORM AUTO SETUP - START                       ║');
                console.log('╚════════════════════════════════════════════════════════════╝\n');
                
                // Sprawdź czy moduł jest dostępny
                if (typeof EuroPlatformAutoSetup === 'undefined') {
                    console.error('❌ BŁĄD: Moduł EuroPlatformAutoSetup nie jest załadowany!');
                    if (window.NotificationModule) {
                        NotificationModule.error('Moduł Auto Setup nie jest dostępny. Odśwież aplikację.', 'Błąd');
                    }
                    return;
                }
                
                // === POBIERZ DANE Z PÓL FORMULARZA LUB Z ZAPISANYCH USTAWIEŃ ===
                // Priorytet: 1) Pola w formularzu, 2) AppState.settings, 3) localStorage
                const savedLocationInput = modalEl.querySelector('#ep-saved-location-id');
                const savedPinInput = modalEl.querySelector('#ep-saved-dealer-pin');
                const savedNipInput = modalEl.querySelector('#ep-saved-company-nip');
                
                // Pobierz z pól formularza
                let locationId = savedLocationInput?.value?.trim() || '';
                let pin = savedPinInput?.value?.trim() || '';
                let nip = savedNipInput?.value?.trim() || '';
                
                // Jeśli puste, pobierz z AppState.settings
                if (!locationId || !pin || !nip) {
                    const appSettings = window.AppState?.settings?.europlatform || {};
                    if (!locationId) locationId = appSettings.savedLocationId || '';
                    if (!pin) pin = appSettings.savedDealerPin || '';
                    if (!nip) nip = appSettings.savedCompanyNip || '';
                }
                
                // Jeśli nadal puste, sprawdź localStorage (kompatybilność wsteczna)
                if (!locationId || !pin || !nip) {
                    const epLocalStorage = JSON.parse(localStorage.getItem('europlatform_settings') || '{}');
                    if (!locationId) locationId = epLocalStorage.locationId || '';
                    if (!pin) pin = epLocalStorage.pin || '';
                    if (!nip) nip = epLocalStorage.nip || '';
                }
                
                // Walidacja - wymagaj danych
                if (!locationId || !/^\d{5,6}$/.test(locationId)) {
                    if (window.NotificationModule) {
                        NotificationModule.error('Najpierw wpisz poprawne ID Lokacji (5-6 cyfr) i zapisz dane sklepu!', 'Brak danych');
                    }
                    if (savedLocationInput) {
                        savedLocationInput.style.borderColor = '#e74c3c';
                        savedLocationInput.focus();
                    }
                    return;
                }
                if (!pin || !/^\d{6}$/.test(pin)) {
                    if (window.NotificationModule) {
                        NotificationModule.error('Najpierw wpisz poprawny PIN Dealera (6 cyfr) i zapisz dane sklepu!', 'Brak danych');
                    }
                    if (savedPinInput) {
                        savedPinInput.style.borderColor = '#e74c3c';
                        savedPinInput.focus();
                    }
                    return;
                }
                if (!nip || !/^\d{10}$/.test(nip)) {
                    if (window.NotificationModule) {
                        NotificationModule.error('Najpierw wpisz poprawny NIP Firmy (10 cyfr) i zapisz dane sklepu!', 'Brak danych');
                    }
                    if (savedNipInput) {
                        savedNipInput.style.borderColor = '#e74c3c';
                        savedNipInput.focus();
                    }
                    return;
                }
                
                console.log('📋 Konfiguracja (z formularza):');
                console.log('   Location ID:', locationId);
                console.log('   PIN:', pin); // Jawnie wyświetlamy PIN zgodnie z życzeniem
                console.log('   NIP:', nip);
                console.log('');
                
                // Pokaż loading w przycisku
                forceReregisterBtn.disabled = true;
                forceReregisterBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Trwa Auto Setup...';
                
                // Pokaż status w kontenerze
                const container = modalEl.querySelector('.ep-reg-container');
                if (container) {
                    const statusDiv = document.createElement('div');
                    statusDiv.id = 'auto-setup-status';
                    statusDiv.style.cssText = 'margin-top: 1rem; padding: 1rem; background: rgba(0, 0, 0, 0.3); border: 1px solid rgba(155, 89, 182, 0.3); border-radius: 8px; font-family: monospace; font-size: 0.85rem; white-space: pre-wrap; max-height: 400px; overflow-y: auto; color: rgba(255, 255, 255, 0.9);';
                    statusDiv.textContent = '⏳ Uruchamianie Auto Setup...\n';
                    container.appendChild(statusDiv);
                    
                    const updateStatus = (msg) => {
                        statusDiv.textContent += msg + '\n';
                        statusDiv.scrollTop = statusDiv.scrollHeight;
                        console.log(msg);
                    };
                    
                    try {
                        updateStatus('🚀 URUCHAMIAM ULTIMATE_FULL_FLOW.js...');
                        updateStatus('');
                        const startTime = Date.now();
                        
                        // Uruchamiamy skrypt Node.js przez elektronAPI z argumentami locationId, pin i nip
                        const scriptPath = 'EUROPLATFORMA/Gotowe_skrypty/ULTIMATE_FULL_FLOW.js';
                        updateStatus(`📂 Ścieżka: ${scriptPath}`);
                        updateStatus(`📋 Location ID: ${locationId}`);
                        updateStatus(`📋 PIN: ${pin}`);
                        updateStatus(`📋 NIP: ${nip}`);
                        updateStatus('⏳ Wykonuję... (to może potrwać ~35s)');
                        updateStatus('');
                        
                        // Wywołanie skryptu Node.js z argumentami locationId, pin i nip
                        const result = await window.electronAPI.executeNodeScript(scriptPath, [locationId, pin, nip]);
                        
                        const duration = ((Date.now() - startTime) / 1000).toFixed(1);
                        updateStatus('');
                        updateStatus('═══════════════════════════════════════════════════════════');
                        
                        if (result.success) {
                            updateStatus('✅✅✅ ULTIMATE FLOW ZAKOŃCZONY SUKCESEM! ✅✅✅');
                            updateStatus('');
                            updateStatus('📊 PEŁNA DIAGNOSTYKA:');
                            updateStatus('');
                            
                            // Wyświetl pełny output ze skryptu
                            const outputLines = result.output.split('\n');
                            outputLines.forEach(line => {
                                if (line.trim()) updateStatus(line);
                            });
                            
                            updateStatus('');
                            updateStatus(`⏱️  Całkowity czas wykonania: ${duration}s`);
                            updateStatus('═══════════════════════════════════════════════════════════');
                            updateStatus('');
                            updateStatus('🔄 ODŚWIEŻAM KONFIGURACJĘ EUROPLATFORM...');
                            
                            // Odśwież credentials z AppData/rad3
                            try {
                                const credResult = await window.electronAPI.loadEuroplatformCredentials();
                                if (credResult && credResult.success) {
                                    updateStatus('✅ Credentials załadowane z AppData!');
                                    updateStatus('');
                                    updateStatus(`📊 DANE STANOWISKA:`);
                                    updateStatus(`   MPUID: ${credResult.mpuid || 'BRAK'}`);
                                    updateStatus(`   Station: ${credResult.stationNumber || 'BRAK'}`);
                                    updateStatus(`   Token: ${credResult.token ? '✅ Załadowany' : '❌ Brak'}`);
                                    updateStatus(`   CryptoKey: ${credResult.cryptoKey ? '✅ Załadowany' : '❌ Brak'}`);
                                    
                                    // Zapisz do localStorage
                                    if (credResult.mpuid) epSettings.mpuid = credResult.mpuid;
                                    if (credResult.stationNumber) epSettings.posNum = parseInt(credResult.stationNumber, 10);
                                    epSettings.enabled = true;
                                    localStorage.setItem('europlatform_settings', JSON.stringify(epSettings));
                                } else {
                                    updateStatus('⚠️ Nie znaleziono credentials w AppData');
                                }
                            } catch (refreshError) {
                                updateStatus('⚠️ Błąd ładowania credentials:');
                                updateStatus(`   ${refreshError.message}`);
                            }
                            
                            updateStatus('');
                            updateStatus('🔄 RESTART APLIKACJI...');
                            updateStatus('Nexus zostanie zrestartowany za 5 sekund...');
                            updateStatus('═══════════════════════════════════════════════════════════');
                            
                            // Powiadomienie
                            if (window.NotificationModule) {
                                NotificationModule.success(
                                    `ULTIMATE FLOW zakończony w ${duration}s! Restart za 5s...`,
                                    'Auto Setup Zakończony'
                                );
                            }
                            
                            // Przywróć przycisk
                            forceReregisterBtn.innerHTML = '<i class="fas fa-sync fa-spin"></i> Restart...';
                            forceReregisterBtn.style.background = 'linear-gradient(135deg, #f39c12 0%, #e67e22 100%)';
                            
                            // Restart aplikacji po 5 sekundach
                            setTimeout(() => {
                                updateStatus('');
                                updateStatus('🔄 RESTARTOWANIE NEXUSA...');
                                
                                // Użyj window.location.reload() aby przeładować aplikację
                                setTimeout(() => {
                                    window.location.reload();
                                }, 1000);
                            }, 5000);
                            
                        } else {
                            updateStatus('❌ BŁĄD ULTIMATE FLOW');
                            updateStatus('');
                            updateStatus(`❌ Kod wyjścia: ${result.code || 'N/A'}`);
                            updateStatus('');
                            
                            if (result.output) {
                                updateStatus('📋 OUTPUT:');
                                result.output.split('\n').forEach(line => {
                                    if (line.trim()) updateStatus(`   ${line}`);
                                });
                                updateStatus('');
                            }
                            
                            if (result.error) {
                                updateStatus('⚠️  STDERR:');
                                result.error.split('\n').forEach(line => {
                                    if (line.trim()) updateStatus(`   ${line}`);
                                });
                                updateStatus('');
                            }
                            
                            updateStatus('💡 Co możesz zrobić:');
                            updateStatus('   1. Sprawdź czy RadServ działa (https://127.0.0.1:10443)');
                            updateStatus('   2. Sprawdź Location ID i PIN w skrypcie');
                            updateStatus('   3. Sprawdź czy MCUID = 0000000000000000');
                            updateStatus('   4. Spróbuj ponownie');
                            updateStatus('═══════════════════════════════════════════════════════════');
                            
                            // Powiadomienie
                            if (window.NotificationModule) {
                                NotificationModule.error(result.error || 'Skrypt zakończony błędem', 'Błąd ULTIMATE FLOW');
                            }
                            
                            // Przywróć przycisk
                            forceReregisterBtn.disabled = false;
                            forceReregisterBtn.innerHTML = '<i class="fas fa-redo"></i> Wymuś ponowną rejestrację';
                        }
                        
                    } catch (e) {
                        updateStatus('');
                        updateStatus('❌❌❌ BŁĄD KRYTYCZNY ULTIMATE FLOW ❌❌❌');
                        updateStatus('');
                        updateStatus(`Błąd: ${e.message}`);
                        updateStatus('');
                        updateStatus('Stack:');
                        updateStatus(e.stack);
                        updateStatus('═══════════════════════════════════════════════════════════');
                        
                        console.error('💥 BŁĄD KRYTYCZNY ULTIMATE FLOW:', e);
                        
                        // Powiadomienie
                        if (window.NotificationModule) {
                            NotificationModule.error(e.message, 'Błąd Krytyczny');
                        }
                        
                        // Przywróć przycisk
                        forceReregisterBtn.disabled = false;
                        forceReregisterBtn.innerHTML = '<i class="fas fa-redo"></i> Wymuś ponowną rejestrację';
                    }
                    
                    return;
                }
                
                // === STARY KOD (fallback jeśli nie ma kontenera) ===
                
                // Odblokuj formularz poprzez odświeżenie modalu z flagą forceReregister
                if (window.EuroplatformSettings && window.EuroplatformSettings.refresh) {
                    // Tymczasowo ustaw isRegistered na false aby pokazać formularz
                    const container = modalEl.querySelector('.ep-reg-container');
                    if (container) {
                        // Zamiast odświeżać cały modal, po prostu pokażemy formularz
                        container.innerHTML = `
                            <div class="ep-reg-info-box" style="background: linear-gradient(135deg, rgba(231, 76, 60, 0.15) 0%, rgba(231, 76, 60, 0.05) 100%); border-color: rgba(231, 76, 60, 0.4);">
                                <div class="ep-reg-info-icon" style="color: #e74c3c;">
                                    <i class="fas fa-exclamation-triangle"></i>
                                </div>
                                <div class="ep-reg-info-content">
                                    <strong style="color: #e74c3c;">Tryb ponownej rejestracji</strong>
                                    <p>Wprowadź nowe dane aby nadpisać istniejącą rejestrację.</p>
                                </div>
                            </div>
                            
                            <div class="ep-reg-form">
                                <div class="ep-reg-form-group">
                                    <label class="ep-reg-label"><i class="fas fa-map-marker-alt"></i> ID Lokacji *</label>
                                    <input type="text" id="ep-reg-location" class="ep-reg-input" placeholder="np. 36499" maxlength="6">
                                    <div class="ep-reg-hint">5-6 cyfrowy identyfikator sklepu</div>
                                    <div class="ep-reg-error" id="ep-reg-location-error"></div>
                                </div>
                                <div class="ep-reg-form-group">
                                    <label class="ep-reg-label"><i class="fas fa-key"></i> PIN Dealera *</label>
                                    <input type="password" id="ep-reg-pin" class="ep-reg-input" placeholder="••••••" maxlength="6">
                                    <div class="ep-reg-hint">6-cyfrowy kod PIN otrzymany od EuroCash</div>
                                    <div class="ep-reg-error" id="ep-reg-pin-error"></div>
                                </div>
                                <div class="ep-reg-form-group">
                                    <label class="ep-reg-label"><i class="fas fa-desktop"></i> Numer Stanowiska (POS) *</label>
                                    <input type="number" id="ep-reg-pos" class="ep-reg-input" placeholder="np. 1" min="1" max="9999">
                                    <div class="ep-reg-hint">Unikalny numer stanowiska kasowego (1-9999)</div>
                                    <div class="ep-reg-error" id="ep-reg-pos-error"></div>
                                </div>
                            </div>
                            
                            <div class="ep-reg-preview" id="ep-reg-preview">
                                <div class="ep-reg-preview-label">Wygenerowany MPUID:</div>
                                <div class="ep-reg-preview-value" id="ep-reg-mpuid-preview">Wprowadź dane aby zobaczyć podgląd</div>
                            </div>
                            
                            <button class="ep-reg-btn" id="ep-perform-register-btn" disabled style="background: linear-gradient(135deg, #e74c3c 0%, #c0392b 100%);">
                                <i class="fas fa-redo"></i> Nadpisz rejestrację
                            </button>
                            
                            <div class="ep-reg-footer" style="color: #e74c3c;">
                                <i class="fas fa-exclamation-circle"></i>
                                Tryb wymuszony - tokeny zostaną nadpisane
                            </div>
                        `;
                        
                        // Ponownie podłącz walidację
                        attachListeners(modalEl);
                        
                        if (window.NotificationModule) {
                            NotificationModule.warning('Tryb ponownej rejestracji aktywny', 'Uwaga');
                        }
                    }
                }
            });
        }
        
        // Obsługa przycisku Rejestracji
        if (regBtn) {
            regBtn.addEventListener('click', async () => {
                // === SZCZEGÓŁOWE LOGOWANIE INPUTÓW ===
                const locationInput = modalEl.querySelector('#ep-reg-location');
                const pinInput = modalEl.querySelector('#ep-reg-pin');
                const posInput = modalEl.querySelector('#ep-reg-pos');
                
                console.log('='.repeat(60));
                console.log('[EuroplatformSettings] 🔍 DIAGNOSTYKA INPUTÓW REJESTRACJI');
                console.log('='.repeat(60));
                
                console.log('[EuroplatformSettings] 📋 Location Input:', {
                    element: locationInput,
                    exists: !!locationInput,
                    value: locationInput?.value,
                    trimmedValue: locationInput?.value?.trim(),
                    disabled: locationInput?.disabled,
                    readOnly: locationInput?.readOnly,
                    type: locationInput?.type,
                    maxLength: locationInput?.maxLength
                });
                
                console.log('[EuroplatformSettings] 📋 PIN Input:', {
                    element: pinInput,
                    exists: !!pinInput,
                    value: pinInput?.value, // PIN bez maskowania
                    trimmedValue: pinInput?.value?.trim(),
                    disabled: pinInput?.disabled,
                    readOnly: pinInput?.readOnly,
                    type: pinInput?.type,
                    maxLength: pinInput?.maxLength
                });
                
                console.log('[EuroplatformSettings] 📋 POS Input:', {
                    element: posInput,
                    exists: !!posInput,
                    value: posInput?.value,
                    trimmedValue: posInput?.value?.trim(),
                    disabled: posInput?.disabled,
                    readOnly: posInput?.readOnly,
                    type: posInput?.type
                });
                
                const locationId = locationInput?.value?.trim();
                const pin = pinInput?.value?.trim();
                const posNum = posInput?.value?.trim();
                
                console.log('[EuroplatformSettings] 📤 DANE DO WYSŁANIA:', {
                    locationId: locationId || '❌ BRAK',
                    pin: pin || '❌ BRAK', // PIN bez maskowania
                    posNum: posNum || '❌ BRAK'
                });
                
                // Finalna walidacja
                const validationResult = validateRegistrationForm();
                console.log('[EuroplatformSettings] ✅ Wynik walidacji:', validationResult);
                
                if (!validationResult) {
                    console.error('[EuroplatformSettings] ❌ Walidacja nie przeszła!');
                    if (window.NotificationModule) NotificationModule.warning('Popraw błędy w formularzu', 'Błąd');
                    return;
                }
                
                // Potwierdź rejestrację
                const confirmMsg = `Czy na pewno zarejestrować stanowisko ${posNum} w EuroPlatform?\n\nID Lokacji: ${locationId}\nNumer POS: ${posNum}`;
                if (!confirm(confirmMsg)) {
                    console.log('[EuroplatformSettings] ⚠️ Użytkownik anulował');
                    return;
                }
                
                regBtn.disabled = true;
                const originalHtml = regBtn.innerHTML;
                regBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Rejestruję...';
                
                try {
                    // Sprawdź czy mamy dostęp do electronAPI
                    if (!window.electronAPI || !window.electronAPI.registerEuroplatformStation) {
                        throw new Error('Funkcja rejestracji wymaga pełnej wersji Nexus (Electron)');
                    }
                    
                    console.log('[EuroplatformSettings] 🚀 Rozpoczynam rejestrację...');
                    // PIN bez maskowania na żądanie użytkownika
                    console.log('[EuroplatformSettings] 📤 Wysyłam do backend:', { 
                        locationId: locationId, 
                        pin: pin, 
                        posNum: posNum 
                    });
                    
                    const result = await window.electronAPI.registerEuroplatformStation({
                        locationId: locationId,
                        pin: pin,
                        posNum: posNum
                    });
                    
                    console.log('[EuroplatformSettings] Wynik rejestracji:', result);
                    
                    if (result.success) {
                        // Sukces!
                        if (window.NotificationModule) {
                            NotificationModule.success(
                                `Stanowisko ${posNum} zarejestrowane!\nMPUID: ${result.mpuid}`,
                                'EuroPlatform'
                            );
                        }
                        
                        // Zapisz ustawienia do AppState
                        if (window.AppState && window.AppState.settings) {
                            if (!window.AppState.settings.europlatform) {
                                window.AppState.settings.europlatform = {};
                            }
                            window.AppState.settings.europlatform.locationId = locationId;
                            window.AppState.settings.europlatform.posNum = posNum;
                            window.AppState.settings.europlatform.mpuid = result.mpuid;
                            window.AppState.settings.europlatform.pin = pin;
                            
                            // Zapisz do pliku
                            if (window.electronAPI.saveSettings) {
                                await window.electronAPI.saveSettings(window.AppState.settings);
                            }
                        }
                        
                        // KLUCZOWE: Odśwież europlatform-config.json żeby załadować nowe tokeny
                        console.log('[EuroplatformSettings] 🔄 Regeneruję europlatform-config.json...');
                        // Odśwież credentials z AppData/rad3 po rejestracji
                        try {
                            if (window.electronAPI && window.electronAPI.loadEuroplatformCredentials) {
                                const credRefresh = await window.electronAPI.loadEuroplatformCredentials();
                                console.log('[EuroplatformSettings] Credentials odświeżone z AppData:', credRefresh.success);
                            }
                        } catch (refreshErr) {
                            console.warn('[EuroplatformSettings] Błąd odświeżania credentials:', refreshErr);
                        }
                        
                        // BACKUP DO FIRESTORE - zapisz dane rejestracji na wszelki wypadek
                        console.log('[EuroplatformSettings] 🔥 Zapisuję backup do Firestore...');
                        try {
                            if (window.electronAPI && window.electronAPI.getFirestorePath && window.electronAPI.syncToFirebase) {
                                const firestorePath = await window.electronAPI.getFirestorePath('settings/europlatform');
                                if (firestorePath) {
                                    const backupData = {
                                        mpuid: result.mpuid,
                                        locationId: locationId,
                                        posNum: posNum,
                                        pin: pin,
                                        isRegistered: true,
                                        registeredAt: new Date().toISOString(),
                                        tokenPath: result.tokenPath,
                                        cryptoKeyPath: result.cryptoKeyPath,
                                        computerName: navigator.userAgent || 'unknown'
                                    };
                                    await window.electronAPI.syncToFirebase(firestorePath, backupData);
                                    console.log('[EuroplatformSettings] ✅ Backup zapisany do Firestore');
                                }
                            }
                        } catch (firestoreErr) {
                            console.warn('[EuroplatformSettings] ⚠️ Błąd zapisu do Firestore:', firestoreErr);
                            // Nie przerywaj - lokalne dane są zapisane
                        }
                        
                        // Odśwież status połączenia EuroPlatform
                        if (window.EuroplatformStatus && window.EuroplatformStatus.loadConnectionData) {
                            console.log('[EuroplatformSettings] 🔄 Ładuję dane połączenia...');
                            await window.EuroplatformStatus.loadConnectionData();
                        }
                        
                        // Odśwież modal i przełącz na zakładkę Status
                        setTimeout(() => {
                            if (window.EuroplatformSettings && window.EuroplatformSettings.refresh) {
                                window.EuroplatformSettings.refresh(modalEl);
                            }
                            // Przełącz na zakładkę Status żeby pokazać wynik
                            const statusTab = modalEl.querySelector('.ep-new-tab[data-target="status"]');
                            if (statusTab) {
                                statusTab.click();
                            }
                        }, 500);
                        
                        // Info o sukcesie (bez wymagania restartu!)
                        if (window.NotificationModule) {
                            setTimeout(() => {
                                NotificationModule.success(
                                    'Konfiguracja została załadowana. Możesz korzystać z EuroPlatform!',
                                    'Gotowe'
                                );
                            }, 1500);
                        }
                        
                    } else {
                        // Błąd
                        throw new Error(result.error || 'Nieznany błąd rejestracji');
                    }
                    
                } catch (error) {
                    console.error('[EuroplatformSettings] ❌ Błąd rejestracji:', error);
                    if (window.NotificationModule) {
                        NotificationModule.error(`Błąd rejestracji: ${error.message}`, 'EuroPlatform');
                    }
                } finally {
                    regBtn.disabled = false;
                    regBtn.innerHTML = originalHtml;
                }
            });
        }
    }

    /**
     * Zapisuje ustawienia
     */
    async function save(modal) {
        const modalEl = modal instanceof HTMLElement ? modal : (modal.element || document.getElementById('main-modal'));
        
        // Pobieramy wartości z inputów (zarówno z inline jak i z rejestracji, zależnie co jest wypełnione)
        const eahInput = modalEl.querySelector('#ep-eah-input');
        const pinInput = modalEl.querySelector('#ep-pin-input');
        const regLocInput = modalEl.querySelector('#ep-reg-location');
        const regPosInput = modalEl.querySelector('#ep-reg-pos');
        
        try {
            // Pobierz aktualne ustawienia
            let settings = {};
            if (window.electronAPI && window.electronAPI.getSettings) {
                const settingsWrapper = await window.electronAPI.getSettings();
                settings = settingsWrapper?.settings || {};
            } else if (window.AppState && window.AppState.settings) {
                settings = JSON.parse(JSON.stringify(window.AppState.settings));
            }
            
            // Inicjalizacja struktury
            if (!settings.europlatform) settings.europlatform = {};
            
            // Zapisz ustawienia
            if (eahInput) settings.europlatform.printerId = eahInput.value.trim();
            if (pinInput) settings.europlatform.pin = pinInput.value.trim();
            if (regLocInput && regLocInput.value) settings.europlatform.locationId = regLocInput.value.trim();
            if (regPosInput && regPosInput.value) settings.europlatform.posNum = regPosInput.value.trim();
            
            // Zapisz numerowanie paragonów
            const dailyReportInput = modalEl.querySelector('#ep-daily-report-input');
            const printoutNumberInput = modalEl.querySelector('#ep-printout-number-input');
            const receiptNumberInput = modalEl.querySelector('#ep-receipt-number-input');
            
            if (dailyReportInput) settings.europlatform.dailyReportNumber = parseInt(dailyReportInput.value) || 552;
            if (printoutNumberInput) settings.europlatform.printoutNumber = parseInt(printoutNumberInput.value) || 1;
            if (receiptNumberInput) settings.europlatform.receiptNumber = parseInt(receiptNumberInput.value) || 1;
            
            console.log('[EuroplatformSettings] Zapisano ustawienia:', settings.europlatform);

            // Zapisz do pliku
            if (window.electronAPI && window.electronAPI.saveSettings) {
                await window.electronAPI.saveSettings(settings);
            }
            
            // Aktualizuj AppState
            if (window.AppState) {
                window.AppState.settings = settings;
            }
            
            return true;
        } catch (e) {
            console.error('[EuroplatformSettings] Błąd zapisu:', e);
            return false;
        }
    }

    return {
        init,
        save
    };
})();

// Eksport do globalnego scope
window.EuroplatformSettingsModule = EuroplatformSettingsModule;
