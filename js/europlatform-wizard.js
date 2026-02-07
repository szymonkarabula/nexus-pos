/**
 * ================================================
 * MODUŁ: EuroPlatform Wizard - Intuicyjny kreator
 * ================================================
 * Prosty, krok po kroku kreator połączenia z EuroPlatform
 * Dla użytkowników którzy nie znają systemu
 */

const EuroplatformWizard = (() => {
    'use strict';

    // Stan wizarda
    let currentStep = 1;
    let wizardData = {
        environment: 'EP/TEST',
        locationId: '',
        posNum: 1,
        pin: '',
        isConnected: false,
        isRegistered: false
    };

    /**
     * Generuje HTML wizarda
     */
    function generateWizardHTML() {
        return `
<div class="ep-wizard" id="ep-wizard">
    <!-- Nagłówek z krokami -->
    <div class="ep-wizard-header">
        <div class="ep-step-indicator">
            <div class="ep-step ${currentStep >= 1 ? 'active' : ''}" data-step="1">
                <span class="ep-step-number">1</span>
                <span class="ep-step-label">Sprawdź połączenie</span>
            </div>
            <div class="ep-step-line ${currentStep >= 2 ? 'active' : ''}"></div>
            <div class="ep-step ${currentStep >= 2 ? 'active' : ''}" data-step="2">
                <span class="ep-step-number">2</span>
                <span class="ep-step-label">Wybierz środowisko</span>
            </div>
            <div class="ep-step-line ${currentStep >= 3 ? 'active' : ''}"></div>
            <div class="ep-step ${currentStep >= 3 ? 'active' : ''}" data-step="3">
                <span class="ep-step-number">3</span>
                <span class="ep-step-label">Zarejestruj sklep</span>
            </div>
            <div class="ep-step-line ${currentStep >= 4 ? 'active' : ''}"></div>
            <div class="ep-step ${currentStep >= 4 ? 'active' : ''}" data-step="4">
                <span class="ep-step-number">4</span>
                <span class="ep-step-label">Gotowe!</span>
            </div>
        </div>
    </div>

    <!-- Treść kroku -->
    <div class="ep-wizard-content">
        ${generateStepContent()}
    </div>

    <!-- Przyciski nawigacji -->
    <div class="ep-wizard-footer">
        <button class="ep-btn ep-btn-secondary" id="ep-prev-btn" ${currentStep <= 1 ? 'disabled' : ''}>
            <i class="fas fa-arrow-left"></i> Wstecz
        </button>
        <div class="ep-wizard-status" id="ep-status"></div>
        <button class="ep-btn ep-btn-primary" id="ep-next-btn">
            ${currentStep >= 4 ? 'Zakończ' : 'Dalej'} <i class="fas fa-arrow-right"></i>
        </button>
    </div>
</div>
        `;
    }

    /**
     * Generuje treść dla aktualnego kroku
     */
    function generateStepContent() {
        switch (currentStep) {
            case 1:
                return generateStep1();
            case 2:
                return generateStep2();
            case 3:
                return generateStep3();
            case 4:
                return generateStep4();
            default:
                return '';
        }
    }

    /**
     * KROK 1: Sprawdzenie połączenia z RadServ
     */
    function generateStep1() {
        return `
<div class="ep-step-content">
    <div class="ep-step-icon">
        <i class="fas fa-plug"></i>
    </div>
    <h2>Sprawdzamy połączenie z RadServ</h2>
    <p class="ep-step-description">
        RadServ to lokalna usługa która komunikuje się z EuroPlatform.
        Musi być zainstalowana i uruchomiona na tym komputerze.
    </p>

    <div class="ep-status-card" id="ep-connection-status">
        <div class="ep-status-icon">
            <i class="fas fa-spinner fa-spin"></i>
        </div>
        <div class="ep-status-text">
            <strong>Sprawdzanie...</strong>
            <span>Łączę z RadServ na localhost:10443</span>
        </div>
    </div>

    <div class="ep-checklist" id="ep-checklist">
        <div class="ep-check-item" id="check-service">
            <i class="fas fa-circle"></i>
            <span>Usługa RadServ</span>
            <span class="ep-check-status">Sprawdzam...</span>
        </div>
        <div class="ep-check-item" id="check-hosts">
            <i class="fas fa-circle"></i>
            <span>Plik hosts</span>
            <span class="ep-check-status">Sprawdzam...</span>
        </div>
        <div class="ep-check-item" id="check-connection">
            <i class="fas fa-circle"></i>
            <span>Połączenie z RadServ</span>
            <span class="ep-check-status">Sprawdzam...</span>
        </div>
    </div>

    <div class="ep-help-box">
        <i class="fas fa-info-circle"></i>
        <div>
            <strong>Nie masz RadServ?</strong>
            <p>Skontaktuj się z EuroCash lub sprawdź sekcję "RADSRV - Instalacja" poniżej.</p>
        </div>
    </div>
</div>
        `;
    }

    /**
     * KROK 2: Wybór środowiska
     */
    function generateStep2() {
        return `
<div class="ep-step-content">
    <div class="ep-step-icon">
        <i class="fas fa-globe"></i>
    </div>
    <h2>Wybierz środowisko</h2>
    <p class="ep-step-description">
        Czy chcesz połączyć się z prawdziwym systemem EuroPlatform, 
        czy tylko przetestować integrację?
    </p>

    <div class="ep-environment-cards">
        <div class="ep-env-card ${wizardData.environment === 'EP/PROD' ? 'selected' : ''}" data-env="EP/PROD">
            <div class="ep-env-icon prod">
                <i class="fas fa-store"></i>
            </div>
            <h3>Produkcja</h3>
            <p>Prawdziwy system EuroPlatform</p>
            <ul>
                <li><i class="fas fa-check"></i> Prawdziwe promocje</li>
                <li><i class="fas fa-check"></i> Dane sklepu z EuroCash</li>
                <li><i class="fas fa-times"></i> Wymaga rejestracji</li>
            </ul>
            <div class="ep-env-badge">EP/PROD</div>
        </div>

        <div class="ep-env-card ${wizardData.environment === 'EP/TEST' ? 'selected' : ''}" data-env="EP/TEST">
            <div class="ep-env-icon test">
                <i class="fas fa-flask"></i>
            </div>
            <h3>Test</h3>
            <p>Środowisko testowe do nauki</p>
            <ul>
                <li><i class="fas fa-check"></i> Bez rejestracji</li>
                <li><i class="fas fa-check"></i> Lokalizacje testowe</li>
                <li><i class="fas fa-times"></i> Brak prawdziwych promocji</li>
            </ul>
            <div class="ep-env-badge test">EP/TEST</div>
        </div>
    </div>

    <div class="ep-current-env" id="ep-current-env">
        <i class="fas fa-info-circle"></i>
        <span>Aktualne środowisko RadServ: <strong id="ep-current-env-name">Sprawdzam...</strong></span>
    </div>
</div>
        `;
    }

    /**
     * KROK 3: Rejestracja sklepu
     */
    function generateStep3() {
        const isTest = wizardData.environment === 'EP/TEST';
        
        return `
<div class="ep-step-content">
    <div class="ep-step-icon">
        <i class="fas fa-user-plus"></i>
    </div>
    <h2>Zarejestruj sklep</h2>
    <p class="ep-step-description">
        ${isTest 
            ? 'Wybierz lokalizację testową lub wprowadź własne dane.' 
            : 'Wprowadź dane otrzymane od EuroCash.'}
    </p>

    ${isTest ? `
    <div class="ep-test-locations">
        <label>Szybki wybór lokalizacji testowej:</label>
        <div class="ep-location-buttons">
            <button class="ep-location-btn" data-loc="10000" data-pin="">
                <span class="ep-loc-id">10000</span>
                <span class="ep-loc-name">Lokalizacja testowa</span>
                <span class="ep-loc-pin">bez PIN</span>
            </button>
            <button class="ep-location-btn" data-loc="10002" data-pin="">
                <span class="ep-loc-id">10002</span>
                <span class="ep-loc-name">Firam 28, Białystok</span>
                <span class="ep-loc-pin">bez PIN</span>
            </button>
            <button class="ep-location-btn" data-loc="10003" data-pin="">
                <span class="ep-loc-id">10003</span>
                <span class="ep-loc-name">Lokalizacja 3</span>
                <span class="ep-loc-pin">bez PIN</span>
            </button>
        </div>
    </div>
    <div class="ep-divider"><span>lub wprowadź ręcznie</span></div>
    ` : `
    <div class="ep-contact-info">
        <i class="fas fa-phone"></i>
        <div>
            <strong>Nie masz danych?</strong>
            <p>Zadzwoń do EuroCash: <a href="tel:221291401">22 12 91 401</a></p>
        </div>
    </div>
    `}

    <div class="ep-form-grid">
        <div class="ep-form-group">
            <label for="ep-location-id">
                <i class="fas fa-map-marker-alt"></i> Location ID
            </label>
            <input type="number" id="ep-location-id" placeholder="np. 10000" 
                   value="${wizardData.locationId}" inputmode="numeric">
            <span class="ep-form-hint">Identyfikator lokalizacji z EuroCash</span>
        </div>

        <div class="ep-form-group">
            <label for="ep-pos-num">
                <i class="fas fa-cash-register"></i> Nr stanowiska
            </label>
            <input type="number" id="ep-pos-num" placeholder="1" 
                   value="${wizardData.posNum}" min="1" inputmode="numeric">
            <span class="ep-form-hint">Unikalny numer tego stanowiska POS</span>
        </div>

        <div class="ep-form-group full-width">
            <label for="ep-pin">
                <i class="fas fa-key"></i> PIN dealera
            </label>
            <input type="password" id="ep-pin" placeholder="${isTest ? 'Zostaw puste dla lokalizacji testowych' : 'PIN od EuroCash'}"
                   value="${wizardData.pin}">
            <span class="ep-form-hint">${isTest ? 'Dla lokalizacji testowych PIN nie jest wymagany' : 'PIN otrzymany od EuroCash'}</span>
        </div>
    </div>

    <button class="ep-btn ep-btn-large ep-btn-primary" id="ep-register-btn">
        <i class="fas fa-user-plus"></i> Zarejestruj sklep w EuroPlatform
    </button>

    <div class="ep-registration-status" id="ep-registration-status"></div>
</div>
        `;
    }

    /**
     * KROK 4: Podsumowanie / Gotowe
     */
    function generateStep4() {
        return `
<div class="ep-step-content ep-step-success">
    <div class="ep-success-animation">
        <div class="ep-success-circle">
            <i class="fas fa-check"></i>
        </div>
    </div>
    
    <h2>Gratulacje! 🎉</h2>
    <p class="ep-step-description">
        Twój sklep jest połączony z EuroPlatform.
    </p>

    <div class="ep-summary-card">
        <h4><i class="fas fa-info-circle"></i> Podsumowanie konfiguracji</h4>
        <div class="ep-summary-grid">
            <div class="ep-summary-item">
                <span class="ep-summary-label">Środowisko</span>
                <span class="ep-summary-value">${wizardData.environment}</span>
            </div>
            <div class="ep-summary-item">
                <span class="ep-summary-label">Location ID</span>
                <span class="ep-summary-value">${wizardData.locationId || 'Nie podano'}</span>
            </div>
            <div class="ep-summary-item">
                <span class="ep-summary-label">Nr stanowiska</span>
                <span class="ep-summary-value">${wizardData.posNum}</span>
            </div>
            <div class="ep-summary-item">
                <span class="ep-summary-label">Status</span>
                <span class="ep-summary-value status-ok"><i class="fas fa-check-circle"></i> Połączony</span>
            </div>
        </div>
    </div>

    <div class="ep-next-steps">
        <h4>Co dalej?</h4>
        <div class="ep-next-step-item">
            <div class="ep-next-step-icon"><i class="fas fa-sync"></i></div>
            <div>
                <strong>Pobierz promocje</strong>
                <p>Kliknij "Synchronizuj promocje" aby pobrać aktualne promocje.</p>
            </div>
        </div>
        <div class="ep-next-step-item">
            <div class="ep-next-step-icon"><i class="fas fa-shopping-cart"></i></div>
            <div>
                <strong>Sprzedawaj!</strong>
                <p>Promocje będą automatycznie naliczane przy kasowaniu.</p>
            </div>
        </div>
    </div>

    <button class="ep-btn ep-btn-large ep-btn-success" id="ep-sync-promos-btn">
        <i class="fas fa-download"></i> Pobierz promocje teraz
    </button>
</div>
        `;
    }

    /**
     * Inicjalizuje wizard
     */
    async function init(container) {
        if (!container) {
            container = document.getElementById('europlatform-wizard-container');
        }
        
        if (!container) {
            console.error('[EuroplatformWizard] Brak kontenera dla wizarda');
            return;
        }

        // Renderuj wizard
        container.innerHTML = generateWizardHTML();

        // Dodaj style jeśli nie istnieją
        if (!document.getElementById('ep-wizard-styles')) {
            addWizardStyles();
        }

        // Podłącz eventy
        attachEvents(container);

        // Uruchom sprawdzanie dla kroku 1
        if (currentStep === 1) {
            await checkConnection();
        }
    }

    /**
     * Podłącza eventy
     */
    function attachEvents(container) {
        // Przycisk Dalej
        const nextBtn = container.querySelector('#ep-next-btn');
        if (nextBtn) {
            nextBtn.addEventListener('click', handleNext);
        }

        // Przycisk Wstecz
        const prevBtn = container.querySelector('#ep-prev-btn');
        if (prevBtn) {
            prevBtn.addEventListener('click', handlePrev);
        }

        // Karty środowiska
        const envCards = container.querySelectorAll('.ep-env-card');
        envCards.forEach(card => {
            card.addEventListener('click', () => {
                envCards.forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                wizardData.environment = card.dataset.env;
            });
        });

        // Przyciski lokalizacji testowych
        const locBtns = container.querySelectorAll('.ep-location-btn');
        locBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                locBtns.forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                
                const locInput = container.querySelector('#ep-location-id');
                const pinInput = container.querySelector('#ep-pin');
                
                if (locInput) locInput.value = btn.dataset.loc;
                if (pinInput) pinInput.value = btn.dataset.pin || '';
                
                wizardData.locationId = btn.dataset.loc;
                wizardData.pin = btn.dataset.pin || '';
            });
        });

        // Przycisk rejestracji
        const registerBtn = container.querySelector('#ep-register-btn');
        if (registerBtn) {
            registerBtn.addEventListener('click', handleRegistration);
        }

        // Przycisk pobierania promocji
        const syncBtn = container.querySelector('#ep-sync-promos-btn');
        if (syncBtn) {
            syncBtn.addEventListener('click', handleSyncPromotions);
        }

        // Inputy formularza
        const locInput = container.querySelector('#ep-location-id');
        const posInput = container.querySelector('#ep-pos-num');
        const pinInput = container.querySelector('#ep-pin');

        if (locInput) locInput.addEventListener('input', () => wizardData.locationId = locInput.value);
        if (posInput) posInput.addEventListener('input', () => wizardData.posNum = posInput.value);
        if (pinInput) pinInput.addEventListener('input', () => wizardData.pin = pinInput.value);
    }

    /**
     * Sprawdza połączenie z RadServ
     */
    async function checkConnection() {
        const statusCard = document.getElementById('ep-connection-status');
        const checkService = document.getElementById('check-service');
        const checkHosts = document.getElementById('check-hosts');
        const checkConnection = document.getElementById('check-connection');

        // Resetuj
        updateCheckItem(checkService, 'checking');
        updateCheckItem(checkHosts, 'checking');
        updateCheckItem(checkConnection, 'checking');

        try {
            // Sprawdź RadSrvClient
            if (typeof RadSrvClient === 'undefined') {
                updateCheckItem(checkService, 'error', 'RadSrvClient nie załadowany');
                updateStatusCard(statusCard, 'error', 'Błąd', 'Moduł RadSrvClient nie jest dostępny');
                return;
            }

            // Sprawdź połączenie
            updateCheckItem(checkService, 'ok', 'Moduł załadowany');
            updateCheckItem(checkHosts, 'ok', 'Sprawdzanie...');

            const connection = await RadSrvClient.checkConnection();

            if (connection.available) {
                updateCheckItem(checkHosts, 'ok', 'OK');
                updateCheckItem(checkConnection, 'ok', `v${connection.version}`);
                updateStatusCard(statusCard, 'success', 'Połączono!', `RadServ v${connection.version} działa poprawnie`);
                wizardData.isConnected = true;
            } else {
                updateCheckItem(checkConnection, 'error', connection.error || 'Brak połączenia');
                updateStatusCard(statusCard, 'error', 'Brak połączenia', 'RadServ nie odpowiada. Sprawdź czy usługa jest uruchomiona.');
            }
        } catch (error) {
            updateCheckItem(checkConnection, 'error', error.message);
            updateStatusCard(statusCard, 'error', 'Błąd', error.message);
        }
    }

    /**
     * Aktualizuje element checklist
     */
    function updateCheckItem(element, status, text) {
        if (!element) return;
        
        const icon = element.querySelector('i');
        const statusSpan = element.querySelector('.ep-check-status');

        element.className = 'ep-check-item ' + status;
        
        if (icon) {
            icon.className = status === 'checking' ? 'fas fa-spinner fa-spin' :
                            status === 'ok' ? 'fas fa-check-circle' :
                            status === 'error' ? 'fas fa-times-circle' : 'fas fa-circle';
        }
        
        if (statusSpan && text) {
            statusSpan.textContent = text;
        }
    }

    /**
     * Aktualizuje kartę statusu
     */
    function updateStatusCard(element, status, title, message) {
        if (!element) return;
        
        element.className = 'ep-status-card ' + status;
        element.innerHTML = `
            <div class="ep-status-icon">
                <i class="fas ${status === 'success' ? 'fa-check-circle' : 
                               status === 'error' ? 'fa-times-circle' : 
                               'fa-spinner fa-spin'}"></i>
            </div>
            <div class="ep-status-text">
                <strong>${title}</strong>
                <span>${message}</span>
            </div>
        `;
    }

    /**
     * Obsługa przycisku Dalej
     */
    async function handleNext() {
        // Walidacja przed przejściem
        if (currentStep === 1 && !wizardData.isConnected) {
            showMessage('error', 'Najpierw nawiąż połączenie z RadServ');
            return;
        }

        if (currentStep === 3 && !wizardData.locationId) {
            showMessage('error', 'Wprowadź Location ID');
            return;
        }

        if (currentStep < 4) {
            currentStep++;
            refresh();
            
            // Dodatkowe akcje po zmianie kroku
            if (currentStep === 2) {
                checkCurrentEnvironment();
            }
        } else {
            // Zakończ wizard
            closeWizard();
        }
    }

    /**
     * Obsługa przycisku Wstecz
     */
    function handlePrev() {
        if (currentStep > 1) {
            currentStep--;
            refresh();
        }
    }

    /**
     * Sprawdza aktualne środowisko RadServ
     */
    async function checkCurrentEnvironment() {
        const envName = document.getElementById('ep-current-env-name');
        if (!envName) return;

        try {
            if (typeof RadSrvClient !== 'undefined') {
                const env = await RadSrvClient.getCurrentEnvironment();
                envName.textContent = env;
                wizardData.environment = env;
                
                // Zaznacz odpowiednią kartę
                const cards = document.querySelectorAll('.ep-env-card');
                cards.forEach(card => {
                    card.classList.toggle('selected', card.dataset.env === env);
                });
            }
        } catch (e) {
            envName.textContent = 'Nieznane';
        }
    }

    /**
     * Obsługa rejestracji
     */
    async function handleRegistration() {
        const statusDiv = document.getElementById('ep-registration-status');
        const registerBtn = document.getElementById('ep-register-btn');
        
        // Pobierz aktualne wartości z inputów
        const locInput = document.getElementById('ep-location-id');
        const posInput = document.getElementById('ep-pos-num');
        const pinInput = document.getElementById('ep-pin');
        
        wizardData.locationId = locInput?.value || wizardData.locationId;
        wizardData.posNum = posInput?.value || wizardData.posNum || 1;
        wizardData.pin = pinInput?.value || '';

        if (!wizardData.locationId) {
            showRegistrationStatus(statusDiv, 'error', 'Wprowadź Location ID');
            return;
        }

        // Pokaż ładowanie
        registerBtn.disabled = true;
        registerBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Rejestruję...';
        showRegistrationStatus(statusDiv, 'loading', 'Trwa rejestracja w EuroPlatform...');

        try {
            if (typeof RadSrvClient !== 'undefined') {
                const result = await RadSrvClient.registerStore(
                    parseInt(wizardData.locationId),
                    parseInt(wizardData.posNum),
                    wizardData.pin || null
                );

                if (result.success) {
                    showRegistrationStatus(statusDiv, 'success', 'Rejestracja zakończona pomyślnie!');
                    wizardData.isRegistered = true;
                    
                    // Automatycznie przejdź do następnego kroku
                    setTimeout(() => {
                        currentStep = 4;
                        refresh();
                    }, 1500);
                } else {
                    showRegistrationStatus(statusDiv, 'error', result.message || 'Błąd rejestracji');
                }
            } else {
                showRegistrationStatus(statusDiv, 'error', 'RadSrvClient nie jest dostępny');
            }
        } catch (error) {
            showRegistrationStatus(statusDiv, 'error', error.message);
        } finally {
            registerBtn.disabled = false;
            registerBtn.innerHTML = '<i class="fas fa-user-plus"></i> Zarejestruj sklep w EuroPlatform';
        }
    }

    /**
     * Pokaż status rejestracji
     */
    function showRegistrationStatus(element, type, message) {
        if (!element) return;
        
        const icons = {
            loading: 'fa-spinner fa-spin',
            success: 'fa-check-circle',
            error: 'fa-times-circle',
            info: 'fa-info-circle'
        };

        element.className = 'ep-registration-status ' + type;
        element.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i> ${message}`;
        element.style.display = 'block';
    }

    /**
     * Obsługa synchronizacji promocji
     */
    async function handleSyncPromotions() {
        const btn = document.getElementById('ep-sync-promos-btn');
        
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Pobieram promocje...';

        try {
            if (typeof RadSrvClient !== 'undefined') {
                const result = await RadSrvClient.downloadPromotions();
                
                if (result.success) {
                    btn.innerHTML = '<i class="fas fa-check"></i> Promocje pobrane!';
                    btn.classList.add('success');
                    
                    if (typeof showSuccessModal === 'function') {
                        showSuccessModal('Promocje pobrane', `Pobrano promocje: Standardowe: ${result.regular || 0}, MIX: ${result.mix || 0}`);
                    }
                } else {
                    btn.innerHTML = '<i class="fas fa-times"></i> ' + (result.message || 'Błąd');
                }
            }
        } catch (error) {
            btn.innerHTML = '<i class="fas fa-times"></i> Błąd: ' + error.message;
        } finally {
            setTimeout(() => {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-download"></i> Pobierz promocje teraz';
                btn.classList.remove('success');
            }, 3000);
        }
    }

    /**
     * Pokaż komunikat
     */
    function showMessage(type, message) {
        const status = document.getElementById('ep-status');
        if (status) {
            status.className = 'ep-wizard-status ' + type;
            status.textContent = message;
            setTimeout(() => { status.textContent = ''; }, 3000);
        }
    }

    /**
     * Odśwież wizard
     */
    function refresh() {
        const container = document.getElementById('ep-wizard')?.parentElement;
        if (container) {
            init(container);
        }
    }

    /**
     * Zamknij wizard
     */
    function closeWizard() {
        // Możesz tu zamknąć modal lub pokazać komunikat końcowy
        if (typeof showSuccessModal === 'function') {
            showSuccessModal('Konfiguracja zakończona', 'EuroPlatform została skonfigurowana pomyślnie!');
        }
    }

    /**
     * Dodaje style CSS dla wizarda
     */
    function addWizardStyles() {
        const style = document.createElement('style');
        style.id = 'ep-wizard-styles';
        style.textContent = `
/* EuroPlatform Wizard Styles */
.ep-wizard {
    font-family: inherit;
    max-width: 800px;
    margin: 0 auto;
}

.ep-wizard-header {
    padding: 1.5rem;
    background: linear-gradient(135deg, rgba(0, 110, 255, 0.1), rgba(0, 204, 153, 0.1));
    border-radius: 12px;
    margin-bottom: 1.5rem;
}

.ep-step-indicator {
    display: flex;
    align-items: center;
    justify-content: space-between;
}

.ep-step {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    opacity: 0.5;
    transition: all 0.3s ease;
}

.ep-step.active {
    opacity: 1;
}

.ep-step-number {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.1);
    border: 2px solid rgba(255, 255, 255, 0.3);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: bold;
    transition: all 0.3s ease;
}

.ep-step.active .ep-step-number {
    background: var(--nexus-blue, #006eff);
    border-color: var(--nexus-blue, #006eff);
    box-shadow: 0 0 20px rgba(0, 110, 255, 0.4);
}

.ep-step-label {
    font-size: 0.75rem;
    text-align: center;
    max-width: 80px;
}

.ep-step-line {
    flex: 1;
    height: 2px;
    background: rgba(255, 255, 255, 0.2);
    margin: 0 0.5rem;
    transition: background 0.3s ease;
}

.ep-step-line.active {
    background: var(--nexus-blue, #006eff);
}

/* Step Content */
.ep-step-content {
    text-align: center;
    padding: 1rem;
}

.ep-step-icon {
    width: 80px;
    height: 80px;
    border-radius: 50%;
    background: linear-gradient(135deg, var(--nexus-blue, #006eff), var(--nexus-green, #00cc99));
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0 auto 1.5rem;
    font-size: 2rem;
}

.ep-step-content h2 {
    margin: 0 0 0.5rem;
    font-size: 1.5rem;
}

.ep-step-description {
    color: rgba(255, 255, 255, 0.7);
    margin-bottom: 2rem;
    max-width: 500px;
    margin-left: auto;
    margin-right: auto;
}

/* Status Card */
.ep-status-card {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1rem 1.5rem;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.05);
    margin-bottom: 1.5rem;
    text-align: left;
}

.ep-status-card.success {
    background: rgba(0, 204, 153, 0.1);
    border: 1px solid rgba(0, 204, 153, 0.3);
}

.ep-status-card.error {
    background: rgba(255, 92, 124, 0.1);
    border: 1px solid rgba(255, 92, 124, 0.3);
}

.ep-status-icon {
    font-size: 2rem;
}

.ep-status-card.success .ep-status-icon { color: var(--nexus-green, #00cc99); }
.ep-status-card.error .ep-status-icon { color: var(--nexus-red, #ff5c7c); }

.ep-status-text strong {
    display: block;
    margin-bottom: 0.25rem;
}

.ep-status-text span {
    font-size: 0.85rem;
    opacity: 0.7;
}

/* Checklist */
.ep-checklist {
    text-align: left;
    max-width: 400px;
    margin: 0 auto 1.5rem;
}

.ep-check-item {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem;
    border-radius: 8px;
    margin-bottom: 0.5rem;
    background: rgba(255, 255, 255, 0.03);
}

.ep-check-item.ok i { color: var(--nexus-green, #00cc99); }
.ep-check-item.error i { color: var(--nexus-red, #ff5c7c); }
.ep-check-item.checking i { color: var(--nexus-blue, #006eff); }

.ep-check-status {
    margin-left: auto;
    font-size: 0.8rem;
    opacity: 0.7;
}

/* Help Box */
.ep-help-box {
    display: flex;
    gap: 1rem;
    padding: 1rem;
    background: rgba(255, 193, 7, 0.1);
    border-radius: 8px;
    border-left: 3px solid #ffc107;
    text-align: left;
    margin-top: 1rem;
}

.ep-help-box i {
    color: #ffc107;
    font-size: 1.5rem;
}

.ep-help-box p {
    margin: 0.25rem 0 0;
    font-size: 0.85rem;
    opacity: 0.8;
}

/* Environment Cards */
.ep-environment-cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-bottom: 1.5rem;
}

.ep-env-card {
    padding: 1.5rem;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 2px solid transparent;
    cursor: pointer;
    transition: all 0.3s ease;
    text-align: left;
    position: relative;
}

.ep-env-card:hover {
    background: rgba(255, 255, 255, 0.08);
}

.ep-env-card.selected {
    border-color: var(--nexus-blue, #006eff);
    background: rgba(0, 110, 255, 0.1);
}

.ep-env-icon {
    width: 50px;
    height: 50px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.5rem;
    margin-bottom: 1rem;
}

.ep-env-icon.prod { background: linear-gradient(135deg, #28a745, #20c997); }
.ep-env-icon.test { background: linear-gradient(135deg, #ffc107, #fd7e14); }

.ep-env-card h3 {
    margin: 0 0 0.25rem;
}

.ep-env-card p {
    font-size: 0.85rem;
    opacity: 0.7;
    margin: 0 0 1rem;
}

.ep-env-card ul {
    list-style: none;
    padding: 0;
    margin: 0;
    font-size: 0.8rem;
}

.ep-env-card li {
    padding: 0.25rem 0;
}

.ep-env-card li i {
    margin-right: 0.5rem;
    width: 14px;
}

.ep-env-card li .fa-check { color: var(--nexus-green, #00cc99); }
.ep-env-card li .fa-times { color: var(--nexus-red, #ff5c7c); }

.ep-env-badge {
    position: absolute;
    top: 1rem;
    right: 1rem;
    padding: 0.25rem 0.5rem;
    border-radius: 4px;
    font-size: 0.7rem;
    font-weight: bold;
    background: var(--nexus-green, #00cc99);
}

.ep-env-badge.test {
    background: #ffc107;
    color: #333;
}

.ep-current-env {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 8px;
    font-size: 0.85rem;
}

/* Test Locations */
.ep-test-locations {
    margin-bottom: 1.5rem;
    text-align: left;
}

.ep-test-locations label {
    display: block;
    margin-bottom: 0.75rem;
    font-weight: 600;
}

.ep-location-buttons {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.75rem;
}

.ep-location-btn {
    padding: 1rem;
    border: 2px solid rgba(255, 255, 255, 0.1);
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.03);
    cursor: pointer;
    transition: all 0.2s ease;
    text-align: center;
}

.ep-location-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(255, 255, 255, 0.2);
}

.ep-location-btn.selected {
    border-color: var(--nexus-blue, #006eff);
    background: rgba(0, 110, 255, 0.1);
}

.ep-loc-id {
    display: block;
    font-size: 1.2rem;
    font-weight: bold;
    color: var(--nexus-blue, #006eff);
}

.ep-loc-name {
    display: block;
    font-size: 0.75rem;
    margin: 0.25rem 0;
    opacity: 0.7;
}

.ep-loc-pin {
    display: block;
    font-size: 0.7rem;
    color: var(--nexus-green, #00cc99);
}

/* Divider */
.ep-divider {
    display: flex;
    align-items: center;
    margin: 1.5rem 0;
}

.ep-divider::before,
.ep-divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: rgba(255, 255, 255, 0.1);
}

.ep-divider span {
    padding: 0 1rem;
    font-size: 0.8rem;
    opacity: 0.5;
}

/* Form */
.ep-form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    text-align: left;
    margin-bottom: 1.5rem;
}

.ep-form-group {
    display: flex;
    flex-direction: column;
}

.ep-form-group.full-width {
    grid-column: span 2;
}

.ep-form-group label {
    font-weight: 600;
    margin-bottom: 0.5rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.ep-form-group input {
    padding: 0.75rem;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.05);
    color: inherit;
    font-size: 1rem;
}

.ep-form-group input:focus {
    outline: none;
    border-color: var(--nexus-blue, #006eff);
    box-shadow: 0 0 0 3px rgba(0, 110, 255, 0.1);
}

.ep-form-hint {
    font-size: 0.75rem;
    opacity: 0.6;
    margin-top: 0.35rem;
}

/* Buttons */
.ep-btn {
    padding: 0.75rem 1.5rem;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    font-size: 0.9rem;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    transition: all 0.2s ease;
}

.ep-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.ep-btn-primary {
    background: linear-gradient(135deg, var(--nexus-blue, #006eff), #0056cc);
    color: white;
}

.ep-btn-primary:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 4px 15px rgba(0, 110, 255, 0.3);
}

.ep-btn-secondary {
    background: rgba(255, 255, 255, 0.1);
    color: white;
}

.ep-btn-secondary:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.15);
}

.ep-btn-success {
    background: linear-gradient(135deg, var(--nexus-green, #00cc99), #00a67d);
    color: white;
}

.ep-btn-large {
    padding: 1rem 2rem;
    font-size: 1rem;
    width: 100%;
    justify-content: center;
}

/* Registration Status */
.ep-registration-status {
    display: none;
    padding: 1rem;
    border-radius: 8px;
    margin-top: 1rem;
    text-align: center;
}

.ep-registration-status.loading {
    background: rgba(0, 110, 255, 0.1);
    color: var(--nexus-blue, #006eff);
}

.ep-registration-status.success {
    background: rgba(0, 204, 153, 0.1);
    color: var(--nexus-green, #00cc99);
}

.ep-registration-status.error {
    background: rgba(255, 92, 124, 0.1);
    color: var(--nexus-red, #ff5c7c);
}

/* Contact Info */
.ep-contact-info {
    display: flex;
    gap: 1rem;
    padding: 1rem;
    background: rgba(0, 110, 255, 0.1);
    border-radius: 8px;
    text-align: left;
    margin-bottom: 1.5rem;
}

.ep-contact-info i {
    font-size: 1.5rem;
    color: var(--nexus-blue, #006eff);
}

.ep-contact-info a {
    color: var(--nexus-blue, #006eff);
    text-decoration: none;
    font-weight: bold;
}

/* Success Step */
.ep-step-success .ep-success-animation {
    margin-bottom: 1.5rem;
}

.ep-success-circle {
    width: 100px;
    height: 100px;
    border-radius: 50%;
    background: linear-gradient(135deg, var(--nexus-green, #00cc99), #00e6ac);
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0 auto;
    font-size: 3rem;
    animation: pulse-success 2s infinite;
}

@keyframes pulse-success {
    0%, 100% { box-shadow: 0 0 0 0 rgba(0, 204, 153, 0.4); }
    50% { box-shadow: 0 0 0 20px rgba(0, 204, 153, 0); }
}

/* Summary Card */
.ep-summary-card {
    background: rgba(255, 255, 255, 0.05);
    border-radius: 12px;
    padding: 1.5rem;
    text-align: left;
    margin-bottom: 1.5rem;
}

.ep-summary-card h4 {
    margin: 0 0 1rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.ep-summary-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
}

.ep-summary-item {
    display: flex;
    flex-direction: column;
}

.ep-summary-label {
    font-size: 0.75rem;
    opacity: 0.6;
    margin-bottom: 0.25rem;
}

.ep-summary-value {
    font-weight: 600;
}

.ep-summary-value.status-ok {
    color: var(--nexus-green, #00cc99);
}

/* Next Steps */
.ep-next-steps {
    text-align: left;
    margin-bottom: 1.5rem;
}

.ep-next-steps h4 {
    margin: 0 0 1rem;
}

.ep-next-step-item {
    display: flex;
    gap: 1rem;
    padding: 0.75rem;
    background: rgba(255, 255, 255, 0.03);
    border-radius: 8px;
    margin-bottom: 0.5rem;
}

.ep-next-step-icon {
    width: 40px;
    height: 40px;
    border-radius: 8px;
    background: rgba(0, 110, 255, 0.1);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--nexus-blue, #006eff);
}

.ep-next-step-item strong {
    display: block;
    margin-bottom: 0.25rem;
}

.ep-next-step-item p {
    margin: 0;
    font-size: 0.85rem;
    opacity: 0.7;
}

/* Footer */
.ep-wizard-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 1.5rem;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    margin-top: 1.5rem;
}

.ep-wizard-status {
    font-size: 0.85rem;
    padding: 0.5rem 1rem;
    border-radius: 20px;
}

.ep-wizard-status.error {
    background: rgba(255, 92, 124, 0.1);
    color: var(--nexus-red, #ff5c7c);
}

.ep-wizard-status.success {
    background: rgba(0, 204, 153, 0.1);
    color: var(--nexus-green, #00cc99);
}

/* Responsive */
@media (max-width: 600px) {
    .ep-environment-cards,
    .ep-form-grid {
        grid-template-columns: 1fr;
    }
    
    .ep-form-group.full-width {
        grid-column: span 1;
    }
    
    .ep-location-buttons {
        grid-template-columns: 1fr;
    }
    
    .ep-step-label {
        display: none;
    }
}
        `;
        document.head.appendChild(style);
    }

    // Publiczne API
    return {
        init,
        refresh,
        goToStep: (step) => { currentStep = step; refresh(); },
        getData: () => ({ ...wizardData }),
        setData: (data) => { Object.assign(wizardData, data); }
    };
})();

// Eksport globalny
window.EuroplatformWizard = EuroplatformWizard;
