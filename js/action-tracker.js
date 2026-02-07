/**
 * Moduł śledzenia akcji użytkownika dla kontekstu błędów
 * Zbiera informacje o akcjach użytkownika aby pomóc w diagnostyce błędów
 */

const ActionTracker = (() => {
    const MAX_ACTIONS_HISTORY = 50; // Ostatnie 50 akcji
    let actionsHistory = [];
    let currentContext = {
        view: null,
        module: null,
        cartState: null,
        shiftState: null,
        lastUserAction: null
    };

    /**
     * Dodaje akcję użytkownika do historii
     * @param {string} action - Nazwa akcji (np. 'add-product', 'payment-cash', 'open-settings')
     * @param {object} data - Dane kontekstowe akcji
     */
    function trackAction(action, data = {}) {
        const actionEntry = {
            timestamp: new Date().toISOString(),
            action: action,
            data: data,
            view: currentContext.view || 'unknown',
            module: currentContext.module || 'unknown'
        };

        actionsHistory.push(actionEntry);

        // Ogranicz historię do MAX_ACTIONS_HISTORY
        if (actionsHistory.length > MAX_ACTIONS_HISTORY) {
            actionsHistory.shift();
        }

        // Aktualizuj ostatnią akcję
        currentContext.lastUserAction = actionEntry;

        // Aktualizuj kontekst na podstawie akcji
        updateContext(action, data);
    }

    /**
     * Aktualizuje aktualny kontekst aplikacji
     */
    function updateContext(action, data) {
        // Aktualizuj widok jeśli akcja go zmienia
        if (data.view) {
            currentContext.view = data.view;
        }

        // Aktualizuj moduł jeśli akcja go zmienia
        if (data.module) {
            currentContext.module = data.module;
        }

        // Aktualizuj stan koszyka jeśli dotyczy koszyka
        if (action.includes('cart') || action.includes('product')) {
            if (window.ShoppingCartModule && window.ShoppingCartModule.getCartItems) {
                try {
                    const items = window.ShoppingCartModule.getCartItems();
                    currentContext.cartState = {
                        itemCount: items ? items.length : 0,
                        total: window.ShoppingCartModule.getTotal ? window.ShoppingCartModule.getTotal() : 0
                    };
                } catch (e) {
                    // Ignoruj błędy przy pobieraniu stanu koszyka
                }
            }
        }

        // Aktualizuj stan zmiany jeśli dotyczy zmiany
        if (action.includes('shift')) {
            if (window.ShiftManagementModule && window.ShiftManagementModule.getCurrentShift) {
                try {
                    const shift = window.ShiftManagementModule.getCurrentShift();
                    currentContext.shiftState = {
                        isOpen: shift ? shift.isOpen : false,
                        cashier: shift ? shift.cashierName : null
                    };
                } catch (e) {
                    // Ignoruj błędy przy pobieraniu stanu zmiany
                }
            }
        }
    }

    /**
     * Ustawia aktualny widok aplikacji
     */
    function setView(viewName) {
        currentContext.view = viewName;
    }

    /**
     * Ustawia aktualny moduł
     */
    function setModule(moduleName) {
        currentContext.module = moduleName;
    }

    /**
     * Pobiera ostatnie N akcji z historii
     */
    function getRecentActions(count = 10) {
        return actionsHistory.slice(-count);
    }

    /**
     * Pobiera pełny kontekst do użycia w logowaniu błędów
     */
    function getContext() {
        return {
            ...currentContext,
            recentActions: getRecentActions(10),
            fullActionsHistory: actionsHistory.slice(-20), // Ostatnie 20 akcji
            timestamp: new Date().toISOString(),
            userAgent: navigator.userAgent,
            url: window.location.href,
            // Dodaj dodatkowe informacje o stanie aplikacji
            appState: getAppState()
        };
    }

    /**
     * Pobiera aktualny stan aplikacji
     */
    function getAppState() {
        const state = {
            darkMode: document.body.classList.contains('dark-mode'),
            screenSize: {
                width: window.innerWidth,
                height: window.innerHeight
            },
            online: navigator.onLine
        };

        // Dodaj stan AppState jeśli istnieje
        if (typeof AppState !== 'undefined') {
            try {
                state.cashier = AppState.cashier || null;
                state.shift = AppState.shift || null;
                state.settings = AppState.settings ? {
                    fiscal: AppState.settings.fiscal ? {
                        enabled: AppState.settings.fiscal.enabled,
                        driver: AppState.settings.fiscal.driver
                    } : null
                } : null;
            } catch (e) {
                // Ignoruj błędy
            }
        }

        return state;
    }

    /**
     * Czyści historię akcji (np. po restarcie)
     */
    function clearHistory() {
        actionsHistory = [];
        currentContext.lastUserAction = null;
    }

    // Automatyczne śledzenie zmian widoków
    if (typeof window !== 'undefined') {
        // Obserwuj zmiany widoków przez nasłuchiwanie na eventy
        window.addEventListener('click', (event) => {
            const target = event.target;
            if (target && target.closest) {
                const viewTarget = target.closest('[data-view-target]');
                if (viewTarget) {
                    const viewName = viewTarget.getAttribute('data-view-target');
                    setView(viewName);
                    trackAction('view-change', { view: viewName });
                }
            }
        }, true); // Użyj capture phase aby przechwycić wszystkie kliknięcia

        // Obserwuj zmiany w pasku nawigacyjnym
        const navItems = document.querySelectorAll('.header-nav-item');
        navItems.forEach(item => {
            item.addEventListener('click', () => {
                const viewTarget = item.getAttribute('data-view-target');
                if (viewTarget) {
                    setView(viewTarget);
                }
            });
        });
    }

    return {
        trackAction,
        setView,
        setModule,
        getRecentActions,
        getContext,
        clearHistory
    };
})();

// Eksportuj do window jeśli w przeglądarce
if (typeof window !== 'undefined') {
    window.ActionTracker = ActionTracker;
}

// Eksportuj jako moduł jeśli w Node.js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ActionTracker;
}