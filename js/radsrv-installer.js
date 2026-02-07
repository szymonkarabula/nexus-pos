/**
 * ================================================
 * MODUŁ: Instalator i Konfigurator RADSRV
 * ================================================
 * Moduł do zarządzania instalacją i konfiguracją RADSRV dla EuroPlatform
 */

const RADSRVInstallerModule = (() => {
    'use strict';

    const RADSRV_SERVICE_NAME = 'RADSRV';
    const RADSRV_URL = 'https://rad.mparagon.pl:10443/mplatform';
    const HOSTS_FILE_PATH = 'C:\\Windows\\System32\\drivers\\etc\\hosts';
    const HOSTS_ENTRY = '127.0.0.1 rad.mparagon.pl';
    const INSTALLER_PATH = 'RAD_SERV_3.5.1_INSTALLER.exe';
    // Możliwe lokalizacje pliku config.json RADSRV
    const POSSIBLE_CONFIG_PATHS = [
        'C:\\Program Files\\RADSRV\\config.json',
        'C:\\Program Files (x86)\\RADSRV\\config.json',
        'C:\\ProgramData\\RADSRV\\config.json',
        'C:\\RADSRV\\config.json'
    ];

    /**
     * Sprawdza czy usługa RADSRV jest zainstalowana i działa
     */
    async function checkRADSRVService() {
        try {
            const result = await window.electronAPI.checkServiceStatus(RADSRV_SERVICE_NAME);
            return {
                installed: result.installed || false,
                running: result.running || false,
                status: result.status || 'unknown'
            };
        } catch (error) {
            console.error('[RADSRV] Błąd sprawdzania usługi:', error);
            return {
                installed: false,
                running: false,
                status: 'error',
                error: error.message
            };
        }
    }

    /**
     * Sprawdza czy plik hosts zawiera wymagany wpis
     */
    async function checkHostsFile() {
        try {
            const result = await window.electronAPI.checkHostsFile(HOSTS_FILE_PATH, HOSTS_ENTRY);
            return {
                exists: result.exists || false,
                content: result.content || ''
            };
        } catch (error) {
            console.error('[RADSRV] Błąd sprawdzania pliku hosts:', error);
            return {
                exists: false,
                error: error.message
            };
        }
    }

    /**
     * Sprawdza połączenie z RADSRV
     */
    async function testRADSRVConnection() {
        try {
            // Próba połączenia HTTP z timeoutem
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000);
            
            try {
                const response = await fetch(RADSRV_URL, {
                    method: 'GET',
                    signal: controller.signal,
                    cache: 'no-cache',
                    mode: 'no-cors' // RADSRV może być na localhost, więc używamy no-cors
                });
                
                clearTimeout(timeoutId);
                
                // Z no-cors nie możemy sprawdzić response.ok, ale jeśli nie było błędu, serwer działa
                return {
                    success: true,
                    message: 'Połączenie z RADSRV działa'
                };
            } catch (fetchError) {
                clearTimeout(timeoutId);
                
                // Jeśli to timeout lub błąd sieciowy, sprawdź czy usługa działa
                if (fetchError.name === 'AbortError') {
                    return {
                        success: false,
                        error: 'Timeout połączenia. Sprawdź czy usługa RADSRV jest uruchomiona.'
                    };
                }
                
                if (fetchError.message.includes('Failed to fetch') || fetchError.message.includes('NetworkError')) {
                    return {
                        success: false,
                        error: 'Nie można połączyć się z RADSRV. Sprawdź czy usługa jest uruchomiona i czy plik hosts jest poprawnie skonfigurowany.'
                    };
                }
                
                throw fetchError;
            }
        } catch (error) {
            console.error('[RADSRV] Błąd testowania połączenia:', error);
            return {
                success: false,
                error: error.message || 'Nieznany błąd połączenia'
            };
        }
    }

    /**
     * Dodaje wpis do pliku hosts
     */
    async function addHostsEntry() {
        try {
            const result = await window.electronAPI.addHostsFileEntry(HOSTS_FILE_PATH, HOSTS_ENTRY);
            return {
                success: result.success || false,
                message: result.message || 'Wpis dodany do pliku hosts'
            };
        } catch (error) {
            console.error('[RADSRV] Błąd dodawania wpisu do hosts:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Uruchamia instalator RADSRV
     */
    async function runInstaller(silent = false) {
        try {
            const installerPath = INSTALLER_PATH;
            const result = await window.electronAPI.runInstaller(installerPath, silent ? '/S' : '');
            
            if (!result) {
                return {
                    success: false,
                    error: 'Brak odpowiedzi z procesu uruchamiania instalatora'
                };
            }
            
            return {
                success: result.success || false,
                message: result.message || 'Instalator uruchomiony',
                error: result.error || null
            };
        } catch (error) {
            console.error('[RADSRV] Błąd uruchamiania instalatora:', error);
            return {
                success: false,
                error: error.message || 'Nieznany błąd podczas uruchamiania instalatora'
            };
        }
    }

    /**
     * Sprawdza konfigurację RADSRV (config.json)
     */
    async function checkRADSRVConfig() {
        try {
            const result = await window.electronAPI.checkRADSRVConfig(POSSIBLE_CONFIG_PATHS);
            return {
                found: result.found || false,
                path: result.path || null,
                config: result.config || null,
                environment: result.environment || null,
                environmentOk: result.environment === 'EP/PROD'
            };
        } catch (error) {
            console.error('[RADSRV] Błąd sprawdzania konfiguracji:', error);
            return {
                found: false,
                error: error.message
            };
        }
    }

    /**
     * Sprawdza pełny status RADSRV
     */
    async function checkFullStatus() {
        const serviceStatus = await checkRADSRVService();
        const hostsStatus = await checkHostsFile();
        const connectionStatus = await testRADSRVConnection();
        const configStatus = await checkRADSRVConfig();

        return {
            service: serviceStatus,
            hosts: hostsStatus,
            connection: connectionStatus,
            config: configStatus,
            allOk: serviceStatus.running && hostsStatus.exists && connectionStatus.success && configStatus.environmentOk
        };
    }

    /**
     * Inicjalizacja modułu w ustawieniach
     */
    async function initSettings(modal) {
        console.log('[RADSRV] Inicjalizacja modułu ustawień...');
        
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[RADSRV] Nie można znaleźć modala');
                return;
            }
        }

        // Czekaj na renderowanie DOM
        await new Promise(resolve => setTimeout(resolve, 50));

        const statusContainer = modal.querySelector('#radsrv-status-container');
        const checkStatusBtn = modal.querySelector('#radsrv-check-status-btn');
        const installBtn = modal.querySelector('#radsrv-install-btn');
        const addHostsBtn = modal.querySelector('#radsrv-add-hosts-btn');
        const testConnectionBtn = modal.querySelector('#radsrv-test-connection-btn');

        // Przycisk sprawdzania statusu
        if (checkStatusBtn) {
            if (modal._radsrvCheckStatusHandler) {
                checkStatusBtn.removeEventListener('click', modal._radsrvCheckStatusHandler);
            }

            modal._radsrvCheckStatusHandler = async () => {
                try {
                    if (window.NotificationModule) {
                        NotificationModule.showLoading('Sprawdzanie statusu RADSRV...');
                    }

                    const status = await checkFullStatus();
                    renderStatus(statusContainer, status);

                    if (window.NotificationModule) {
                        NotificationModule.hideLoading();
                        NotificationModule.success('Status RADSRV sprawdzony', 'Sukces');
                    }
                } catch (error) {
                    console.error('[RADSRV] Błąd sprawdzania statusu:', error);
                    if (window.NotificationModule) {
                        NotificationModule.hideLoading();
                        NotificationModule.error(`Błąd: ${error.message}`, 'Błąd');
                    }
                }
            };

            checkStatusBtn.addEventListener('click', modal._radsrvCheckStatusHandler);
        }

        // Przycisk instalacji
        if (installBtn) {
            if (modal._radsrvInstallHandler) {
                installBtn.removeEventListener('click', modal._radsrvInstallHandler);
            }

            modal._radsrvInstallHandler = async () => {
                try {
                    if (window.NotificationModule) {
                        const confirmed = await NotificationModule.confirm(
                            'Czy chcesz uruchomić instalator RADSRV? Instalacja może wymagać uprawnień administratora.',
                            'Instalacja RADSRV'
                        );
                        if (!confirmed.value) return;
                    }

                    if (window.NotificationModule) {
                        NotificationModule.showLoading('Uruchamianie instalatora RADSRV...');
                    }

                    const result = await runInstaller(false);

                    if (window.NotificationModule) {
                        NotificationModule.hideLoading();
                        if (result && result.success) {
                            NotificationModule.success(
                                'Instalator RADSRV został uruchomiony. Postępuj zgodnie z instrukcjami instalatora.',
                                'Instalator Uruchomiony'
                            );
                        } else {
                            const errorMessage = (result && result.error) ? result.error : 'Nie udało się uruchomić instalatora. Sprawdź czy plik RAD_SERV_3.5.1_INSTALLER.exe istnieje w katalogu aplikacji.';
                            NotificationModule.error(`Błąd: ${errorMessage}`, 'Błąd');
                        }
                    }
                } catch (error) {
                    console.error('[RADSRV] Błąd instalacji:', error);
                    if (window.NotificationModule) {
                        NotificationModule.hideLoading();
                        NotificationModule.error(`Błąd: ${error.message}`, 'Błąd');
                    }
                }
            };

            installBtn.addEventListener('click', modal._radsrvInstallHandler);
        }

        // Przycisk dodawania wpisu do hosts
        if (addHostsBtn) {
            if (modal._radsrvAddHostsHandler) {
                addHostsBtn.removeEventListener('click', modal._radsrvAddHostsHandler);
            }

            modal._radsrvAddHostsHandler = async () => {
                try {
                    if (window.NotificationModule) {
                        const confirmed = await NotificationModule.confirm(
                            'Czy chcesz dodać wpis "127.0.0.1 rad.mparagon.pl" do pliku hosts? Wymagane są uprawnienia administratora.',
                            'Edycja pliku hosts'
                        );
                        if (!confirmed.value) return;
                    }

                    if (window.NotificationModule) {
                        NotificationModule.showLoading('Dodawanie wpisu do pliku hosts...');
                    }

                    const result = await addHostsEntry();

                    if (window.NotificationModule) {
                        NotificationModule.hideLoading();
                        if (result.success) {
                            NotificationModule.success(
                                'Wpis został dodany do pliku hosts.',
                                'Sukces'
                            );
                            // Odśwież status
                            if (checkStatusBtn) {
                                checkStatusBtn.click();
                            }
                        } else {
                            NotificationModule.error(`Błąd: ${result.error}`, 'Błąd');
                        }
                    }
                } catch (error) {
                    console.error('[RADSRV] Błąd dodawania wpisu do hosts:', error);
                    if (window.NotificationModule) {
                        NotificationModule.hideLoading();
                        NotificationModule.error(`Błąd: ${error.message}`, 'Błąd');
                    }
                }
            };

            addHostsBtn.addEventListener('click', modal._radsrvAddHostsHandler);
        }

        // Przycisk testowania połączenia
        if (testConnectionBtn) {
            if (modal._radsrvTestConnectionHandler) {
                testConnectionBtn.removeEventListener('click', modal._radsrvTestConnectionHandler);
            }

            modal._radsrvTestConnectionHandler = async () => {
                try {
                    if (window.NotificationModule) {
                        NotificationModule.showLoading('Testowanie połączenia z RADSRV...');
                    }

                    const result = await testRADSRVConnection();

                    if (window.NotificationModule) {
                        NotificationModule.hideLoading();
                        if (result.success) {
                            NotificationModule.success(
                                'Połączenie z RADSRV działa poprawnie.',
                                'Test Połączenia'
                            );
                        } else {
                            NotificationModule.error(`Błąd: ${result.error}`, 'Błąd');
                        }
                    }
                } catch (error) {
                    console.error('[RADSRV] Błąd testowania połączenia:', error);
                    if (window.NotificationModule) {
                        NotificationModule.hideLoading();
                        NotificationModule.error(`Błąd: ${error.message}`, 'Błąd');
                    }
                }
            };

            testConnectionBtn.addEventListener('click', modal._radsrvTestConnectionHandler);
        }

        // Automatyczne sprawdzenie statusu przy otwarciu
        if (statusContainer) {
            setTimeout(async () => {
                try {
                    const status = await checkFullStatus();
                    renderStatus(statusContainer, status);
                } catch (error) {
                    console.error('[RADSRV] Błąd automatycznego sprawdzania statusu:', error);
                }
            }, 500);
        }
    }

    /**
     * Renderuje status RADSRV
     */
    function renderStatus(container, status) {
        if (!container) return;

        const serviceIcon = status.service.running ? '✅' : status.service.installed ? '⚠️' : '❌';
        const hostsIcon = status.hosts.exists ? '✅' : '❌';
        const connectionIcon = status.connection.success ? '✅' : '❌';
        const configIcon = status.config?.environmentOk ? '✅' : status.config?.found ? '⚠️' : '❌';

        container.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 1rem;">
                <div class="radsrv-status-item" style="padding: 1rem; background: var(--bg-accent-light, rgba(255, 255, 255, 0.05)); border-radius: var(--border-radius-base, 6px); border-left: 3px solid ${status.service.running ? 'var(--nexus-green, #00b37a)' : 'var(--nexus-red, #f03a5a)'};">
                    <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem;">
                        <span style="font-size: 1.2em;">${serviceIcon}</span>
                        <strong style="color: var(--text-primary, #ffffff);">Usługa RADSRV</strong>
                    </div>
                    <div style="font-size: 0.9em; color: var(--text-secondary, rgba(255, 255, 255, 0.6));">
                        ${status.service.running 
                            ? 'Usługa jest zainstalowana i działa' 
                            : status.service.installed 
                                ? 'Usługa jest zainstalowana, ale nie działa' 
                                : 'Usługa nie jest zainstalowana'}
                    </div>
                </div>

                <div class="radsrv-status-item" style="padding: 1rem; background: var(--bg-accent-light, rgba(255, 255, 255, 0.05)); border-radius: var(--border-radius-base, 6px); border-left: 3px solid ${status.hosts.exists ? 'var(--nexus-green, #00b37a)' : 'var(--nexus-red, #f03a5a)'};">
                    <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem;">
                        <span style="font-size: 1.2em;">${hostsIcon}</span>
                        <strong style="color: var(--text-primary, #ffffff);">Plik hosts</strong>
                    </div>
                    <div style="font-size: 0.9em; color: var(--text-secondary, rgba(255, 255, 255, 0.6));">
                        ${status.hosts.exists 
                            ? 'Wpis "127.0.0.1 rad.mparagon.pl" znajduje się w pliku hosts' 
                            : 'Brak wymaganego wpisu w pliku hosts'}
                    </div>
                </div>

                <div class="radsrv-status-item" style="padding: 1rem; background: var(--bg-accent-light, rgba(255, 255, 255, 0.05)); border-radius: var(--border-radius-base, 6px); border-left: 3px solid ${status.config?.environmentOk ? 'var(--nexus-green, #00b37a)' : status.config?.found ? 'var(--nexus-orange, #ff7800)' : 'var(--nexus-red, #f03a5a)'};">
                    <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem;">
                        <span style="font-size: 1.2em;">${configIcon}</span>
                        <strong style="color: var(--text-primary, #ffffff);">Konfiguracja RADSRV</strong>
                    </div>
                    <div style="font-size: 0.9em; color: var(--text-secondary, rgba(255, 255, 255, 0.6));">
                        ${status.config?.found 
                            ? (status.config.environmentOk 
                                ? `Środowisko: ${status.config.environment} (poprawne)` 
                                : `Środowisko: ${status.config.environment || 'nieznane'} - wymagane: EP/PROD`)
                            : 'Plik config.json nie został znaleziony'}
                    </div>
                    ${status.config?.found && status.config.config ? `
                        <details style="margin-top: 0.5rem; font-size: 0.85em;">
                            <summary style="cursor: pointer; color: var(--text-secondary, rgba(255, 255, 255, 0.6));">Pokaż szczegóły konfiguracji</summary>
                            <pre style="margin-top: 0.5rem; padding: 0.5rem; background: rgba(0, 0, 0, 0.2); border-radius: 4px; overflow-x: auto; font-size: 0.8em; color: var(--text-secondary, rgba(255, 255, 255, 0.8));">${JSON.stringify(status.config.config, null, 2)}</pre>
                        </details>
                    ` : ''}
                </div>

                <div class="radsrv-status-item" style="padding: 1rem; background: var(--bg-accent-light, rgba(255, 255, 255, 0.05)); border-radius: var(--border-radius-base, 6px); border-left: 3px solid ${status.connection.success ? 'var(--nexus-green, #00b37a)' : 'var(--nexus-red, #f03a5a)'};">
                    <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem;">
                        <span style="font-size: 1.2em;">${connectionIcon}</span>
                        <strong style="color: var(--text-primary, #ffffff);">Połączenie z RADSRV</strong>
                    </div>
                    <div style="font-size: 0.9em; color: var(--text-secondary, rgba(255, 255, 255, 0.6));">
                        ${status.connection.success 
                            ? 'Połączenie z RADSRV działa poprawnie' 
                            : `Błąd połączenia: ${status.connection.error || 'Nieznany błąd'}`}
                    </div>
                </div>

                ${status.allOk ? `
                    <div style="padding: 1rem; background: var(--nexus-green, #00b37a); border-radius: var(--border-radius-base, 6px); color: #ffffff; text-align: center; font-weight: 600;">
                        ✅ RADSRV jest poprawnie skonfigurowany i działa
                    </div>
                ` : `
                    <div style="padding: 1rem; background: var(--nexus-orange, #ff7800); border-radius: var(--border-radius-base, 6px); color: #ffffff; text-align: center; font-weight: 600;">
                        ⚠️ Wymagana konfiguracja RADSRV. Sprawdź status powyżej i wykonaj brakujące kroki.
                    </div>
                `}
            </div>
        `;
    }

    /**
     * Uruchamia usługę RADSRV
     */
    async function startRADSRVService() {
        try {
            const result = await window.electronAPI.startService(RADSRV_SERVICE_NAME);
            return {
                success: result.success,
                error: result.error
            };
        } catch (error) {
            console.error('[RADSRV] Błąd uruchamiania usługi:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Zatrzymuje usługę RADSRV
     */
    async function stopRADSRVService() {
        try {
            const result = await window.electronAPI.stopService(RADSRV_SERVICE_NAME);
            return {
                success: result.success,
                error: result.error
            };
        } catch (error) {
            console.error('[RADSRV] Błąd zatrzymywania usługi:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    return {
        checkRADSRVService,
        startRADSRVService,
        stopRADSRVService,
        checkHostsFile,
        testRADSRVConnection,
        addHostsEntry,
        runInstaller,
        checkRADSRVConfig,
        checkFullStatus,
        initSettings
    };
})();

// Eksportuj do window dla globalnego dostępu
window.RADSRVInstallerModule = RADSRVInstallerModule;
