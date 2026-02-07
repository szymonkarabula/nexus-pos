/**
 * ================================================
 * MODUŁ: Karty Lojalnościowe
 * ================================================
 * Moduł do zarządzania kartami lojalnościowymi i ich formatami
 */

const LoyaltyCardsModule = (() => {
    'use strict';

    /**
     * Sprawdza czy kod EAN pasuje do formatu karty lojalnościowej
     * @param {string} eanCode - Zeskanowany kod EAN
     * @param {Object} format - Format karty lojalnościowej
     * @returns {Object|null} Obiekt z informacją o karcie lub null jeśli nie pasuje
     */
    function matchLoyaltyCard(eanCode, format) {
        if (!eanCode || !format || !format.enabled) return null;

        const prefix = format.prefix || '';
        const clientCodeLength = format.clientCodeLength || 0;
        const totalLength = prefix.length + clientCodeLength;

        // Sprawdź czy kod zaczyna się od prefiksu
        if (!eanCode.startsWith(prefix)) return null;

        // Sprawdź długość
        if (eanCode.length !== totalLength) return null;

        // Wyciągnij kod klienta
        const clientCode = eanCode.substring(prefix.length);

        // Sprawdź czy kod klienta składa się tylko z cyfr (jeśli format wymaga cyfr)
        if (format.clientCodePattern === 'D' && !/^\d+$/.test(clientCode)) {
            return null;
        }

        return {
            cardNumber: eanCode,
            clientCode: clientCode,
            format: format,
            prefix: prefix
        };
    }

    /**
     * Sprawdza czy kod EAN jest kartą lojalnościową
     * @param {string} eanCode - Zeskanowany kod EAN
     * @returns {Object|null} Informacja o karcie lojalnościowej lub null
     */
    function detectLoyaltyCard(eanCode) {
        if (!eanCode) return null;

        const settings = AppState.settings?.europlatform?.loyaltyCards || {};
        if (!settings.enabled) return null;

        const formats = settings.formats || [];
        
        for (const format of formats) {
            const match = matchLoyaltyCard(eanCode, format);
            if (match) {
                return match;
            }
        }

        return null;
    }

    /**
     * Aktywuje kartę lojalnościową w koszyku
     * @param {Object} cardInfo - Informacja o karcie lojalnościowej
     * @param {number} cartIndex - Indeks koszyka
     */
    function activateLoyaltyCard(cardInfo, cartIndex = null) {
        const activeCartIndex = cartIndex !== null ? cartIndex : AppState.activeCartIndex;
        const cart = AppState.carts[activeCartIndex];
        
        if (!cart) return;

        // === WALIDACJA KARTY - sprawdź czy jest zarejestrowana ===
        const cardNumber = String(cardInfo.cardNumber || '');
        const isCardRegistered = (cardNum) => {
            const cardStr = String(cardNum);
            // Karty zarejestrowane zaczynają się od 99890058 lub mają inne znane wzorce
            if (cardStr.startsWith('99890058')) return true;
            // Karty 2040/2048 są zazwyczaj zarejestrowane (karty fizyczne)
            if (cardStr.startsWith('2040') || cardStr.startsWith('2048')) return true;
            // Domyślnie: karta niezarejestrowana
            return false;
        };
        const isRegistered = isCardRegistered(cardNumber);

        cart.loyaltyCard = {
            cardNumber: cardInfo.cardNumber,
            clientCode: cardInfo.clientCode,
            format: cardInfo.format,
            activatedAt: new Date().toISOString(),
            isRegistered: isRegistered // Zapisz status rejestracji
        };

        // Zastosuj promocje z Europlatformy
        applyEuroplatformPromotions(cart);

        // Zaktualizuj widok koszyka
        console.log('[LoyaltyCards] Próbuję zaktualizować widok koszyka. ShoppingCartModule dostępny:', !!window.ShoppingCartModule);
        if (window.ShoppingCartModule && typeof ShoppingCartModule.updateReceiptView === 'function') {
            console.log('[LoyaltyCards] Wywołuję ShoppingCartModule.updateReceiptView()');
            ShoppingCartModule.updateReceiptView();
        } else {
            console.error('[LoyaltyCards] ShoppingCartModule.updateReceiptView nie jest dostępne!');
        }

        // Powiadomienie z informacją o statusie karty
        if (window.NotificationModule) {
            if (isRegistered) {
                NotificationModule.success(
                    `Karta ${cardInfo.clientCode} - ZAREJESTROWANA ✓\nPełne rabaty dostępne!`,
                    "Karta Lojalnościowa"
                );
            } else {
                NotificationModule.warning(
                    `Karta ${cardInfo.clientCode} - NIEZAREJESTROWANA\nCzęściowe rabaty. Zachęć do rejestracji w aplikacji!`,
                    "Karta Lojalnościowa"
                );
            }
        }

        console.log('[LoyaltyCards] Aktywowano kartę lojalnościową:', cart.loyaltyCard, '| Zarejestrowana:', isRegistered);
        console.log('[LoyaltyCards] Stan koszyka po aktywacji:', {
            loyaltyCard: cart.loyaltyCard,
            itemsCount: cart.items?.length || 0
        });
    }

    /**
     * Dezaktywuje kartę lojalnościową w koszyku
     * @param {number} cartIndex - Indeks koszyka
     */
    function deactivateLoyaltyCard(cartIndex = null) {
        const activeCartIndex = cartIndex !== null ? cartIndex : AppState.activeCartIndex;
        const cart = AppState.carts[activeCartIndex];
        
        if (!cart || !cart.loyaltyCard) return;

        delete cart.loyaltyCard;

        // Zaktualizuj widok koszyka
        if (window.ShoppingCartModule && typeof ShoppingCartModule.updateReceiptView === 'function') {
            ShoppingCartModule.updateReceiptView();
        }

        console.log('[LoyaltyCards] Dezaktywowano kartę lojalnościową');
    }

    /**
     * Zastosowuje promocje z Europlatformy dla aktywnej karty lojalnościowej
     * @param {Object} cart - Obiekt koszyka
     */
    async function applyEuroplatformPromotions(cart) {
        if (!cart.loyaltyCard) return;

        const europlatformSettings = AppState.settings?.europlatform || {};
        
        // Sprawdź czy działanie europlatformy jest włączone
        if (europlatformSettings.operationEnabled === false) {
            console.log('[LoyaltyCards] ⏸️ Pomijam promocje EuroPlatformy - działanie jest wstrzymane');
            return;
        }
        
        // Sprawdź czy mamy połączenie z EuroPlatform (mpuid)
        const epData = window.EuroplatformStatus ? window.EuroplatformStatus.getConnectionData() : {};
        if (!epData.mpuid) {
            console.log('[LoyaltyCards] ℹ️ Brak połączenia z EuroPlatform (brak mpuid) - pomijam promocje');
            return;
        }

        try {
            // Pobierz aktywne promocje z Europlatformy
            if (typeof EuroplatformStatus !== 'undefined' && typeof EuroplatformStatus.calculateBasket === 'function') {
                console.log('[LoyaltyCards] Próbuję naliczyć promocje przez EuroplatformStatus');
                
                const cartItems = cart.items || [];
                if (cartItems.length > 0) {
                    // FIX: Przekazuj numer karty (string), nie obiekt!
                    const cardNumber = cart.loyaltyCard?.cardNumber || cart.loyaltyCard;
                    console.log('[LoyaltyCards] Wysyłam kartę:', cardNumber);
                    const result = await EuroplatformStatus.calculateBasket(cartItems, cardNumber);
                    console.log('[LoyaltyCards] Wynik calculateBasket:', result);
                    
                    if (result && result.success) {
                        // Zaktualizuj widok koszyka, aby zastosować promocje
                        if (window.ShoppingCartModule && typeof ShoppingCartModule.updateReceiptView === 'function') {
                            ShoppingCartModule.updateReceiptView();
                        }
                    }
                }
            } else if (typeof EuroplatformPromotions !== 'undefined' && typeof EuroplatformPromotions.getActivePromotions === 'function') {
                const promotions = await EuroplatformPromotions.getActivePromotions();
                
                if (promotions && promotions.length > 0) {
                    // Promocje będą automatycznie zastosowane przez PromotionCalculator
                    // gdy ShoppingCartModule.updateReceiptView() zostanie wywołane
                    // PromotionCalculator sprawdza czy karta lojalnościowa jest aktywna
                    // w funkcji isPromotionApplicable
                    console.log('[LoyaltyCards] Aktywne promocje z Europlatformy:', promotions.length);
                    
                    // Zaktualizuj widok koszyka, aby zastosować promocje
                    if (window.ShoppingCartModule && typeof ShoppingCartModule.updateReceiptView === 'function') {
                        ShoppingCartModule.updateReceiptView();
                    }
                }
            }
        } catch (error) {
            console.error('[LoyaltyCards] Błąd podczas stosowania promocji:', error);
        }
    }

    /**
     * Pobiera aktywną kartę lojalnościową z koszyka
     * @param {number} cartIndex - Indeks koszyka
     * @returns {Object|null} Informacja o karcie lub null
     */
    function getActiveLoyaltyCard(cartIndex = null) {
        const activeCartIndex = cartIndex !== null ? cartIndex : AppState.activeCartIndex;
        const cart = AppState.carts[activeCartIndex];
        return cart?.loyaltyCard || null;
    }

    /**
     * Inicjalizacja modułu ustawień kart lojalnościowych
     */
    async function initSettings(modal) {
        console.log('[LoyaltyCards] Inicjalizacja modułu ustawień...');
        
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[LoyaltyCards] Nie można znaleźć modala');
                return;
            }
        }

        // Czekaj na renderowanie DOM
        await new Promise(resolve => setTimeout(resolve, 50));

        const loyaltySettings = AppState.settings?.europlatform?.loyaltyCards || {};

        // Wypełnij pola formularza
        const enabledToggle = modal.querySelector('#loyalty-cards-enabled');
        const formatsList = modal.querySelector('#loyalty-card-formats-list');
        const addFormatBtn = modal.querySelector('#add-loyalty-card-format-btn');

        if (enabledToggle) {
            enabledToggle.checked = loyaltySettings.enabled || false;
        }

        // Renderuj listę formatów
        renderFormatsList(formatsList, loyaltySettings.formats || []);

        // Przycisk dodawania formatu
        if (addFormatBtn) {
            // Usuń stare listenery
            if (modal._loyaltyAddFormatHandler) {
                addFormatBtn.removeEventListener('click', modal._loyaltyAddFormatHandler);
            }

            modal._loyaltyAddFormatHandler = () => {
                openFormatEditor(null, formatsList, loyaltySettings.formats || []);
            };

            addFormatBtn.addEventListener('click', modal._loyaltyAddFormatHandler);
        }
    }

    /**
     * Renderuje listę formatów kart
     */
    function renderFormatsList(container, formats) {
        if (!container) return;

        if (!formats || formats.length === 0) {
            container.innerHTML = `
                <p style="text-align: center; color: var(--text-secondary, rgba(255, 255, 255, 0.5)); padding: 1rem;">
                    Brak skonfigurowanych formatów. Kliknij "Dodaj format" aby utworzyć pierwszy format karty.
                </p>
            `;
            return;
        }

        container.innerHTML = formats.map((format, index) => {
            const statusClass = format.enabled ? 'active' : 'inactive';
            const statusText = format.enabled ? 'Włączony' : 'Wyłączony';
            const formatDisplay = `${format.prefix || ''}${'D'.repeat(format.clientCodeLength || 0)}`;
            
            return `
                <div class="loyalty-format-item" style="display: flex; justify-content: space-between; align-items: center; padding: 1rem; margin-bottom: 0.5rem; background: var(--bg-accent-light, rgba(255, 255, 255, 0.05)); border-radius: var(--border-radius-base, 6px); border: 1px solid var(--border-color, rgba(255, 255, 255, 0.2));">
                    <div style="flex: 1;">
                        <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem;">
                            <strong style="color: var(--text-primary, #ffffff);">Format: ${formatDisplay}</strong>
                            <span class="fiscal-status-text ${statusClass}" style="font-size: 0.8em;">${statusText}</span>
                        </div>
                        <div style="font-size: 0.85em; color: var(--text-secondary, rgba(255, 255, 255, 0.6));">
                            Prefiks: <strong>${format.prefix || 'brak'}</strong> | 
                            Kod klienta: <strong>${format.clientCodeLength || 0} znaków</strong>
                            ${format.discountLevel ? ` | Poziom rabatu: <strong>${format.discountLevel}</strong>` : ''}
                        </div>
                    </div>
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="fiscal-btn-compact status" data-format-index="${index}" data-action="edit" style="padding: 0.4rem 0.8rem; font-size: 0.85em;">
                            <i class="fas fa-edit"></i> Edytuj
                        </button>
                        <button class="fiscal-btn-compact" data-format-index="${index}" data-action="delete" style="padding: 0.4rem 0.8rem; font-size: 0.85em; background: var(--nexus-red, #f03a5a);">
                            <i class="fas fa-trash"></i> Usuń
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        // Dodaj event listenery dla przycisków
        container.querySelectorAll('[data-action]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = btn.dataset.action;
                const index = parseInt(btn.dataset.formatIndex);
                const formats = AppState.settings?.europlatform?.loyaltyCards?.formats || [];

                if (action === 'edit') {
                    openFormatEditor(formats[index], container, formats);
                } else if (action === 'delete') {
                    deleteFormat(index, container, formats);
                }
            });
        });
    }

    /**
     * Otwiera edytor formatu karty
     */
    function openFormatEditor(format, container, formats) {
        const isNew = !format;
        const formatData = format || {
            prefix: '9989',
            clientCodeLength: 9,
            clientCodePattern: 'D',
            enabled: true,
            discountLevel: null,
            expirationDateFormat: null
        };

        const modalContent = `
            <div style="padding: 1.5rem;">
                <h3 style="color: var(--text-primary, #ffffff); margin-bottom: 1.5rem;">
                    ${isNew ? 'Dodaj nowy format karty' : 'Edytuj format karty'}
                </h3>

                <div class="fiscal-port-section" style="margin-bottom: 1rem;">
                    <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Przedrostek (Prefix):</label>
                    <input type="text" id="loyalty-format-prefix" maxlength="10" value="${formatData.prefix || ''}" class="fiscal-select-compact" style="width: 100%; padding: 0.6rem; font-size: 0.9em; background: var(--bg-input, rgba(255, 255, 255, 0.1)); border: 1px solid var(--border-color, rgba(255, 255, 255, 0.2)); border-radius: var(--border-radius-base, 6px); color: var(--text-primary, #ffffff);" placeholder="9989">
                    <p style="font-size: 0.75em; color: var(--text-secondary, rgba(255, 255, 255, 0.6)); margin-top: 0.5rem; margin-bottom: 0;">Prefiks kodu EAN karty lojalnościowej</p>
                </div>

                <div class="fiscal-port-section" style="margin-bottom: 1rem;">
                    <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Kod klienta (liczba znaków):</label>
                    <input type="number" id="loyalty-format-client-code-length" min="1" max="20" value="${formatData.clientCodeLength || 9}" class="fiscal-select-compact" style="width: 100%; padding: 0.6rem; font-size: 0.9em; background: var(--bg-input, rgba(255, 255, 255, 0.1)); border: 1px solid var(--border-color, rgba(255, 255, 255, 0.2)); border-radius: var(--border-radius-base, 6px); color: var(--text-primary, #ffffff);" placeholder="9">
                    <p style="font-size: 0.75em; color: var(--text-secondary, rgba(255, 255, 255, 0.6)); margin-top: 0.5rem; margin-bottom: 0;">Liczba cyfr w kodzie klienta (np. 9 dla DDDDDDDDD)</p>
                </div>

                <div class="fiscal-port-section" style="margin-bottom: 1rem;">
                    <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Wzór kodu klienta:</label>
                    <select id="loyalty-format-client-code-pattern" class="fiscal-select-compact" style="width: 100%; padding: 0.6rem; font-size: 0.9em; background: var(--bg-input, rgba(255, 255, 255, 0.1)); border: 1px solid var(--border-color, rgba(255, 255, 255, 0.2)); border-radius: var(--border-radius-base, 6px); color: var(--text-primary, #ffffff);">
                        <option value="D" ${formatData.clientCodePattern === 'D' ? 'selected' : ''}>D - cyfra (np. DDDD)</option>
                        <option value="C" ${formatData.clientCodePattern === 'C' ? 'selected' : ''}>C - litera lub cyfra (np. CCCC)</option>
                    </select>
                    <p style="font-size: 0.75em; color: var(--text-secondary, rgba(255, 255, 255, 0.6)); margin-top: 0.5rem; margin-bottom: 0;">Format kodu klienta</p>
                </div>

                <div class="fiscal-port-section" style="margin-bottom: 1rem;">
                    <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Poziom rabatu (opcjonalnie):</label>
                    <input type="text" id="loyalty-format-discount-level" value="${formatData.discountLevel || ''}" class="fiscal-select-compact" style="width: 100%; padding: 0.6rem; font-size: 0.9em; background: var(--bg-input, rgba(255, 255, 255, 0.1)); border: 1px solid var(--border-color, rgba(255, 255, 255, 0.2)); border-radius: var(--border-radius-base, 6px); color: var(--text-primary, #ffffff);" placeholder="Pozostaw puste">
                    <p style="font-size: 0.75em; color: var(--text-secondary, rgba(255, 255, 255, 0.6)); margin-top: 0.5rem; margin-bottom: 0;">Domyślny poziom rabatu dla tego formatu karty</p>
                </div>

                <div class="fiscal-toggle-item" style="margin-bottom: 1.5rem;">
                    <label class="toggle-switch">
                        <input type="checkbox" id="loyalty-format-enabled" ${formatData.enabled ? 'checked' : ''}>
                        <span class="slider"></span>
                    </label>
                    <div class="fiscal-toggle-label">
                        <strong>Format aktywny</strong>
                        <span class="fiscal-status-text">Włącz rozpoznawanie tego formatu</span>
                    </div>
                </div>

                <div class="fiscal-buttons-row" style="margin-top: 1.5rem;">
                    <button id="loyalty-format-save-btn" class="fiscal-btn-compact connect" style="flex: 1;">
                        <i class="fas fa-check"></i> Zapisz
                    </button>
                    <button id="loyalty-format-cancel-btn" class="fiscal-btn-compact" style="flex: 1; background: var(--nexus-red, #f03a5a);">
                        <i class="fas fa-times"></i> Anuluj
                    </button>
                </div>
            </div>
        `;

        if (window.ModalModule) {
            ModalModule.show({
                title: isNew ? 'Dodaj format karty' : 'Edytuj format karty',
                icon: 'fas fa-id-card',
                customContent: modalContent,
                size: 'medium',
                onShown: () => {
                    const modalEl = document.getElementById('main-modal');
                    if (!modalEl) return;
                    
                    const saveBtn = modalEl.querySelector('#loyalty-format-save-btn');
                    const cancelBtn = modalEl.querySelector('#loyalty-format-cancel-btn');

                    if (saveBtn) {
                        saveBtn.addEventListener('click', () => {
                            saveFormat(format, container, formats, modalEl);
                        });
                    }

                    if (cancelBtn) {
                        cancelBtn.addEventListener('click', () => {
                            ModalModule.hide();
                        });
                    }
                }
            });
        }
    }

    /**
     * Zapisuje format karty
     */
    async function saveFormat(originalFormat, container, formats, modalEl) {
        const prefix = modalEl.querySelector('#loyalty-format-prefix')?.value?.trim() || '';
        const clientCodeLength = parseInt(modalEl.querySelector('#loyalty-format-client-code-length')?.value) || 0;
        const clientCodePattern = modalEl.querySelector('#loyalty-format-client-code-pattern')?.value || 'D';
        const discountLevel = modalEl.querySelector('#loyalty-format-discount-level')?.value?.trim() || null;
        const enabled = modalEl.querySelector('#loyalty-format-enabled')?.checked || false;

        if (!prefix) {
            if (window.NotificationModule) {
                NotificationModule.error('Prefiks jest wymagany', 'Błąd');
            }
            return;
        }

        if (clientCodeLength <= 0) {
            if (window.NotificationModule) {
                NotificationModule.error('Długość kodu klienta musi być większa od 0', 'Błąd');
            }
            return;
        }

        const formatData = {
            prefix: prefix,
            clientCodeLength: clientCodeLength,
            clientCodePattern: clientCodePattern,
            discountLevel: discountLevel,
            enabled: enabled
        };

        if (originalFormat) {
            // Edycja istniejącego formatu
            const index = formats.indexOf(originalFormat);
            if (index !== -1) {
                formats[index] = formatData;
            }
        } else {
            // Dodawanie nowego formatu
            formats.push(formatData);
        }

        // Zapisz ustawienia
        if (!AppState.settings.europlatform) {
            AppState.settings.europlatform = {};
        }
        if (!AppState.settings.europlatform.loyaltyCards) {
            AppState.settings.europlatform.loyaltyCards = {};
        }
        AppState.settings.europlatform.loyaltyCards.formats = formats;

        try {
            await window.electronAPI.saveSettings(AppState.settings);
            
            // Odśwież listę formatów
            renderFormatsList(container, formats);

            if (window.ModalModule) {
                ModalModule.hide();
            }

            if (window.NotificationModule) {
                NotificationModule.success('Format karty został zapisany', 'Sukces');
            }
        } catch (error) {
            console.error('[LoyaltyCards] Błąd zapisu formatu:', error);
            if (window.NotificationModule) {
                NotificationModule.error(`Błąd zapisu: ${error.message}`, 'Błąd');
            }
        }
    }

    /**
     * Usuwa format karty
     */
    async function deleteFormat(index, container, formats) {
        if (window.NotificationModule) {
            const confirmed = await NotificationModule.confirm(
                'Czy na pewno chcesz usunąć ten format karty?',
                'Potwierdzenie usunięcia'
            );
            if (!confirmed.value) return;
        }

        formats.splice(index, 1);

        // Zapisz ustawienia
        if (!AppState.settings.europlatform) {
            AppState.settings.europlatform = {};
        }
        if (!AppState.settings.europlatform.loyaltyCards) {
            AppState.settings.europlatform.loyaltyCards = {};
        }
        AppState.settings.europlatform.loyaltyCards.formats = formats;

        try {
            await window.electronAPI.saveSettings(AppState.settings);
            
            // Odśwież listę formatów
            renderFormatsList(container, formats);

            if (window.NotificationModule) {
                NotificationModule.success('Format karty został usunięty', 'Sukces');
            }
        } catch (error) {
            console.error('[LoyaltyCards] Błąd usuwania formatu:', error);
            if (window.NotificationModule) {
                NotificationModule.error(`Błąd usuwania: ${error.message}`, 'Błąd');
            }
        }
    }

    /**
     * Zapisuje ustawienia kart lojalnościowych
     */
    async function saveSettings(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) return;
        }

        if (!AppState.settings.europlatform) {
            AppState.settings.europlatform = {};
        }
        if (!AppState.settings.europlatform.loyaltyCards) {
            AppState.settings.europlatform.loyaltyCards = {};
        }

        const enabledToggle = modal.querySelector('#loyalty-cards-enabled');
        AppState.settings.europlatform.loyaltyCards.enabled = enabledToggle?.checked || false;

        try {
            await window.electronAPI.saveSettings(AppState.settings);
            console.log('[LoyaltyCards] Ustawienia zapisane');
        } catch (error) {
            console.error('[LoyaltyCards] Błąd zapisu ustawień:', error);
            if (window.NotificationModule) {
                NotificationModule.error(`Błąd zapisu: ${error.message}`, 'Błąd');
            }
        }
    }

    return {
        detectLoyaltyCard,
        activateLoyaltyCard,
        deactivateLoyaltyCard,
        getActiveLoyaltyCard,
        initSettings,
        saveSettings
    };
})();

// Eksportuj do window dla globalnego dostępu
window.LoyaltyCardsModule = LoyaltyCardsModule;
