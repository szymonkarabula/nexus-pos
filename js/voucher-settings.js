/**
 * ================================================
 * MODUŁ: Ustawienia Bonów Rabatowych (v2.0)
 * ================================================
 * Zarządzanie ustawieniami bonów (za kaucję i na paragonach)
 * Obsługuje wiele rodzajów bonów z zaawansowanymi warunkami
 * Synchronizacja z Firestore + drukowanie przez drukarkę systemową
 */

const VoucherSettingsModule = (() => {
    'use strict';

    let receiptVouchersList = []; // Lista bonów na paragonach
    let firestoreListenerActive = false;
    let currentFirestorePath = null;
    let isProcessingFirestoreUpdate = false;

    // =========================================
    // FIRESTORE SYNCHRONIZATION
    // =========================================

    /**
     * Pobiera ścieżkę Firestore dla ustawień bonów
     */
    async function getVoucherSettingsFirestorePath() {
        try {
            const config = await window.electronAPI.getPosConfig();
            if (!config.clientId || !config.storeId || !config.terminalId) {
                console.warn('[VoucherSettings] Brak konfiguracji terminala - nie można utworzyć ścieżki Firestore');
                return null;
            }
            return `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/settings/discountVouchers`;
        } catch (error) {
            console.error('[VoucherSettings] Błąd pobierania ścieżki Firestore:', error);
            return null;
        }
    }

    /**
     * Inicjalizuje nasłuchiwanie na zmiany w Firestore
     */
    async function initFirestoreListener() {
        if (firestoreListenerActive) {
            console.log('[VoucherSettings] ⚠️ Nasłuchiwanie Firestore już aktywne');
            return;
        }

        if (!window.electronAPI || !window.electronAPI.firestoreListenDoc) {
            console.warn('[VoucherSettings] ⚠️ electronAPI.firestoreListenDoc nie jest dostępne');
            return;
        }

        const path = await getVoucherSettingsFirestorePath();
        if (!path) {
            console.warn('[VoucherSettings] ⚠️ Nie można zainicjalizować nasłuchiwania - brak ścieżki Firestore');
            return;
        }

        currentFirestorePath = path;
        console.log('[VoucherSettings] 🎧 Uruchamiam nasłuchiwanie na zmiany bonów w Firestore:', path);

        try {
            window.electronAPI.firestoreListenDoc(path);
            
            window.electronAPI.onFirestoreDocUpdate((update) => {
                if (update.path === path) {
                    if (update.data) {
                        console.log('[VoucherSettings] ✅ Otrzymano aktualizację bonów z Firestore:', update.data);
                        handleFirestoreUpdate(update.data);
                    }
                }
            });

            firestoreListenerActive = true;
            console.log('[VoucherSettings] ✅ Nasłuchiwanie Firestore aktywne');
        } catch (error) {
            console.error('[VoucherSettings] ❌ Błąd inicjalizacji nasłuchiwania Firestore:', error);
            firestoreListenerActive = false;
        }
    }

    /**
     * Obsługuje aktualizację z Firestore
     */
    async function handleFirestoreUpdate(voucherData) {
        if (isProcessingFirestoreUpdate) {
            console.log('[VoucherSettings] ⚠️ Pomijam update - już przetwarzam');
            return;
        }

        try {
            isProcessingFirestoreUpdate = true;
            console.log('[VoucherSettings] 🔄 Aktualizacja z Firestore:', voucherData);

            // Aktualizuj AppState
            if (!AppState.settings.discountVouchers) {
                AppState.settings.discountVouchers = {};
            }

            // Połącz dane z Firestore z lokalnymi ustawieniami
            Object.assign(AppState.settings.discountVouchers, voucherData);
            
            // Aktualizuj lokalną listę bonów
            if (voucherData.receiptVouchers && voucherData.receiptVouchers.vouchers) {
                receiptVouchersList = voucherData.receiptVouchers.vouchers;
            }

            // Odśwież UI jeśli modal jest otwarty
            const modal = document.getElementById('main-modal');
            const vouchersContent = modal?.querySelector('#discount-vouchers-settings-content');
            if (vouchersContent && vouchersContent.offsetParent !== null) {
                await refreshUIFromSettings(modal);
            }

            console.log('[VoucherSettings] ✅ Zaktualizowano ustawienia bonów z Firestore');
        } finally {
            isProcessingFirestoreUpdate = false;
        }
    }

    /**
     * Zapisuje ustawienia bonów do Firestore
     */
    async function syncToFirestore(data) {
        const path = await getVoucherSettingsFirestorePath();
        if (!path || !window.electronAPI.syncToFirebase) {
            console.warn('[VoucherSettings] ⚠️ Nie można zapisać do Firestore');
            return;
        }

        try {
            await window.electronAPI.syncToFirebase(path, data);
            console.log('[VoucherSettings] ✅ Zapisano do Firestore:', path);
        } catch (error) {
            console.error('[VoucherSettings] ❌ Błąd zapisu do Firestore:', error);
        }
    }

    /**
     * Odświeża UI na podstawie ustawień
     */
    async function refreshUIFromSettings(modal) {
        const voucherSettings = AppState.settings.discountVouchers || {};
        const modalContent = modal.querySelector('.receipt-modal-content.modal-form') || 
                            modal.querySelector('.receipt-modal-content') || 
                            modal;

        // Wypełnij pola
        const fields = {
            '#receipt-vouchers-enabled': { type: 'checkbox', value: voucherSettings.receiptVouchers?.enabled },
            '#voucher-auto-print': { type: 'checkbox', value: voucherSettings.autoPrint },
            '#voucher-use-system-printer': { type: 'checkbox', value: true }, // ZAWSZE TRUE dla bonów
            '#voucher-system-printer-select': { type: 'select', value: voucherSettings.systemPrinterName || AppState.settings.printer?.receiptPrinter || '' }
        };

        for (const [selector, config] of Object.entries(fields)) {
            const el = modalContent.querySelector(selector);
            if (el) {
                if (config.type === 'checkbox') {
                    el.checked = config.value || false;
                    el.disabled = false; // Odblokuj checkbox
                } else if (config.type === 'input' || config.type === 'select') {
                    el.value = config.value || '';
                }
            }
        }

        // Odśwież listę bonów
        receiptVouchersList = voucherSettings.receiptVouchers?.vouchers || [];
        const listContainer = modalContent.querySelector('#receipt-vouchers-list');
        if (listContainer) {
            renderReceiptVouchersList(listContainer);
        }
    }

    // =========================================
    // INITIALIZATION
    // =========================================

    /**
     * Inicjalizacja modału ustawień bonów
     */
    async function init(modal) {
        console.log('[VoucherSettings] Inicjalizacja modułu...');
        
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) {
                console.error('[VoucherSettings] Nie można znaleźć modala');
                return;
            }
        }

        // Czekaj na renderowanie DOM
        await new Promise(resolve => setTimeout(resolve, 150));

        const modalContent = modal.querySelector('.receipt-modal-content.modal-form') || 
                            modal.querySelector('.receipt-modal-content') || 
                            modal;
        
        const voucherSettings = AppState.settings.discountVouchers || {};

        // Wypełnij pola formularza
        const receiptVouchersEnabled = modalContent.querySelector('#receipt-vouchers-enabled');
        const autoPrintToggle = modalContent.querySelector('#voucher-auto-print');
        const useSystemPrinterToggle = modalContent.querySelector('#voucher-use-system-printer');
        const receiptVouchersListContainer = modalContent.querySelector('#receipt-vouchers-list');
        const addVoucherBtn = modalContent.querySelector('#add-receipt-voucher-btn');

        if (receiptVouchersEnabled) {
            receiptVouchersEnabled.checked = voucherSettings.receiptVouchers?.enabled || false;
        }
        if (autoPrintToggle) {
            autoPrintToggle.checked = voucherSettings.autoPrint || false;
        }
        if (useSystemPrinterToggle) {
            useSystemPrinterToggle.checked = true; // Domyślnie włączone
            useSystemPrinterToggle.disabled = false; // Odblokowane
        }

        // Załaduj drukarki systemowe i ustaw domyślną z ustawień ogólnych jeśli brak własnej
        const defaultPrinter = voucherSettings.systemPrinterName || AppState.settings.printer?.receiptPrinter;
        await loadSystemPrinters(modalContent, defaultPrinter);

        // Załaduj listę bonów
        receiptVouchersList = voucherSettings.receiptVouchers?.vouchers || [];
        renderReceiptVouchersList(receiptVouchersListContainer);

        // Przycisk dodawania bonu
        if (addVoucherBtn) {
            // Usuń stare handlery
            const newBtn = addVoucherBtn.cloneNode(true);
            addVoucherBtn.parentNode.replaceChild(newBtn, addVoucherBtn);
            newBtn.addEventListener('click', () => {
                openVoucherEditorModal();
            });
        }

        // Inicjalizuj nasłuchiwanie Firestore
        initFirestoreListener();
    }

    /**
     * Ładuje drukarki systemowe do selecta
     */
    async function loadSystemPrinters(modalContent, selectedPrinter) {
        const printerSelect = modalContent.querySelector('#voucher-system-printer-select');
        if (!printerSelect) return;

        try {
            let printers = [];
            if (window.electronAPI && window.electronAPI.getSystemPrinters) {
                printers = await window.electronAPI.getSystemPrinters();
            }

            printerSelect.innerHTML = '<option value="">-- Wybierz drukarkę --</option>';
            printers.forEach(p => {
                const option = document.createElement('option');
                option.value = p.name;
                option.textContent = p.name + (p.isDefault ? ' (domyślna)' : '');
                if (selectedPrinter && p.name === selectedPrinter) {
                    option.selected = true;
                }
                printerSelect.appendChild(option);
            });
        } catch (error) {
            console.error('[VoucherSettings] Błąd ładowania drukarek:', error);
            printerSelect.innerHTML = '<option value="">-- Błąd ładowania drukarek --</option>';
        }
    }

    // =========================================
    // VOUCHER LIST RENDERING
    // =========================================

    /**
     * Renderuje listę bonów na paragonach
     */
    function renderReceiptVouchersList(container) {
        if (!container) return;

        if (receiptVouchersList.length === 0) {
            container.innerHTML = `
                <p style="text-align: center; color: var(--text-secondary, rgba(255, 255, 255, 0.5)); padding: 1rem;">
                    Brak skonfigurowanych bonów. Kliknij "Utwórz Bon" aby utworzyć pierwszy bon.
                </p>
            `;
            return;
        }

        container.innerHTML = receiptVouchersList.map((voucher, index) => {
            const valueText = `${voucher.voucherValue?.amount || 0} zł`;
            const rangeText = voucher.amountTo && voucher.amountTo < 999999
                ? `${voucher.amountFrom || voucher.amountThreshold || 0} - ${voucher.amountTo} zł`
                : `od ${voucher.amountFrom || voucher.amountThreshold || 0} zł`;
            const validityText = voucher.validityDays || voucher.customValidityDays || 30;
            
            // Wyświetl dodatkowe warunki
            const conditions = [];
            if (voucher.requireLoyaltyCard) {
                conditions.push('<i class="fas fa-id-card" title="Wymagana karta lojalnościowa" style="color: #ffc107;"></i>');
            }
            if (voucher.minRedemptionAmount > 0) {
                conditions.push(`<span title="Min. realizacji" style="color: #ffc107;">Min: ${voucher.minRedemptionAmount} zł</span>`);
            }
            const conditionsHTML = conditions.length > 0 
                ? `<span style="margin-left: 0.5rem;">${conditions.join(' ')}</span>`
                : '';

            return `
                <div class="fiscal-compact-row" style="background: var(--bg-accent-light, rgba(255, 255, 255, 0.05)); border-radius: var(--border-radius-base, 8px); padding: 1rem; margin-bottom: 0.75rem; border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));">
                    <div style="flex: 1;">
                        <div style="display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.5rem;">
                            <strong style="color: var(--text-primary, #ffffff); font-size: 1em;">
                                ${voucher.name || `Bon #${index + 1}`}
                            </strong>
                            ${conditionsHTML}
                        </div>
                        <div style="font-size: 0.85em; color: var(--text-secondary, rgba(255, 255, 255, 0.6));">
                            <span style="color: var(--nexus-blue, #006eff); font-weight: 600;">Paragon ${rangeText}</span>
                            → <span style="color: #28a745; font-weight: 600;">Bon ${valueText}</span>
                            | <span>Ważny ${validityText} dni</span>
                        </div>
                    </div>
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="fiscal-btn-compact" data-voucher-index="${index}" data-action="preview" style="padding: 0.5rem 1rem;">
                            <i class="fas fa-eye"></i> Podgląd
                        </button>
                        <button class="fiscal-btn-compact" data-voucher-index="${index}" data-action="edit" style="padding: 0.5rem 1rem;">
                            <i class="fas fa-edit"></i> Edytuj
                        </button>
                        <button class="fiscal-btn-compact" data-voucher-index="${index}" data-action="delete" style="padding: 0.5rem 1rem; background: var(--danger-color, #dc3545);">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        // Dodaj event listenery (używając delegacji na kontenerze)
        if (!container.dataset.listenerAttached) {
            container.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-action]');
                if (!btn) return;

                const index = parseInt(btn.getAttribute('data-voucher-index'));
                const action = btn.getAttribute('data-action');
                
                console.log(`[VoucherSettings] Akcja: ${action} na bonie o indeksie: ${index}`);

                if (action === 'preview') {
                    const voucher = receiptVouchersList[index];
                    showVoucherPreviewModal(createPreviewVoucherFromConfig(voucher));
                } else if (action === 'edit') {
                    openVoucherEditorModal(index);
                } else if (action === 'delete') {
                    if (window.NotificationModule && window.NotificationModule.confirm) {
                        NotificationModule.confirm(
                            'Czy na pewno chcesz usunąć ten bon?',
                            'Potwierdź usunięcie',
                             () => {
                                 console.log('[VoucherSettings] Potwierdzono usuwanie bonu:', index);
                                 receiptVouchersList.splice(index, 1);
                                 
                                 // Zapisz zmiany po usunięciu
                                 if (!AppState.settings.discountVouchers) AppState.settings.discountVouchers = {};
                                 if (!AppState.settings.discountVouchers.receiptVouchers) AppState.settings.discountVouchers.receiptVouchers = {};
                                 AppState.settings.discountVouchers.receiptVouchers.vouchers = receiptVouchersList;
                                 
                                 window.electronAPI.saveSettings(AppState.settings)
                                     .then(() => syncToFirestore(AppState.settings.discountVouchers))
                                     .then(() => {
                                         // HARD REFRESH LISTY
                                         const modal = document.getElementById('main-modal');
                                         const listContainer = modal?.querySelector('#receipt-vouchers-list');
                                         if (listContainer) {
                                             renderReceiptVouchersList(listContainer);
                                         } else {
                                             // Jeśli nie znaleziono przez ID, spróbuj odświeżyć cały widok
                                             init(modal);
                                         }

                                         if (window.NotificationModule && window.NotificationModule.success) {
                                             NotificationModule.success('Bon został usunięty');
                                         }
                                     })
                                     .catch(err => {
                                         console.error('[VoucherSettings] Błąd usuwania bonu:', err);
                                         if (window.NotificationModule && window.NotificationModule.error) {
                                             NotificationModule.error('Błąd podczas usuwania bonu');
                                         }
                                     });
                             }
                         );
                     } else {
                         if (confirm('Czy na pewno chcesz usunąć ten bon?')) {
                             receiptVouchersList.splice(index, 1);
                             
                             if (!AppState.settings.discountVouchers) AppState.settings.discountVouchers = {};
                             if (!AppState.settings.discountVouchers.receiptVouchers) AppState.settings.discountVouchers.receiptVouchers = {};
                             AppState.settings.discountVouchers.receiptVouchers.vouchers = receiptVouchersList;
                             
                             window.electronAPI.saveSettings(AppState.settings)
                                 .then(() => syncToFirestore(AppState.settings.discountVouchers))
                                 .then(() => {
                                     const modal = document.getElementById('main-modal');
                                     const listContainer = modal?.querySelector('#receipt-vouchers-list');
                                     if (listContainer) {
                                         renderReceiptVouchersList(listContainer);
                                     } else {
                                         init(modal);
                                     }
                                 });
                         }
                     }
                }
            });
            container.dataset.listenerAttached = "true";
        }
    }

    /**
     * Tworzy obiekt bonu do podglądu na podstawie konfiguracji
     */
    function createPreviewVoucherFromConfig(config) {
        const voucherSettings = AppState.settings.discountVouchers || {};
        const validityDays = config.validityDays || config.customValidityDays || voucherSettings.validityDays || 30;
        const timestamp = Date.now();
        // Generuj unikalny kod EAN-13 z poprawną cyfrą kontrolną (same cyfry, prefix 23)
        const randomPart = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
        const code12 = '23' + timestamp.toString().slice(-6) + randomPart; // 12 cyfr
        // Oblicz cyfrę kontrolną EAN-13
        let checksum = 0;
        for (let i = 0; i < 12; i++) {
            checksum += parseInt(code12[i]) * (i % 2 === 0 ? 1 : 3);
        }
        const checkDigit = (10 - (checksum % 10)) % 10;
        const barcode = code12 + checkDigit; // 13 cyfr z cyfrą kontrolną

        let amount = 0;
        if (config.voucherValue?.type === 'fixed') {
            amount = config.voucherValue.amount || 10.00;
        } else {
            const exampleReceiptAmount = config.amountFrom || config.amountThreshold || 100;
            amount = exampleReceiptAmount * ((config.voucherValue?.percentage || 10) / 100);
        }

        return {
            barcode: barcode,
            amount: amount,
            expires_at: new Date(Date.now() + (validityDays * 24 * 60 * 60 * 1000)).toISOString(),
            created_at: new Date().toISOString(),
            type: 'receipt_voucher',
            config: {
                ...config,
                requireLoyaltyCard: config.requireLoyaltyCard || false,
                minRedemptionAmount: config.minRedemptionAmount || 0,
                template: config.template || 'custom',
                headerImage: config.headerImage || '',
                headerText: config.headerText || 'BON RABATOWY',
                footerText: config.footerText || 'Bon nie podlega wymianie na gotówkę.'
            }
        };
    }

    // =========================================
    // VOUCHER EDITOR (UPROSZCZONY - INLINE)
    // =========================================

    // Przechowaj referencję do głównego kontenera ustawień
    let mainSettingsContainer = null;

    /**
     * Otwiera prosty formularz tworzenia bonu (inline w tym samym modalu)
     */
    function openVoucherEditorModal(editIndex = null) {
        const isEdit = editIndex !== null;
        const voucher = isEdit ? receiptVouchersList[editIndex] : null;
        
        const voucherData = voucher ? { ...voucher } : {
            name: '',
            companyName: 'NAZWA TWOJEJ FIRMY',
            amountFrom: 100.00,
            amountTo: 999999.00,
            voucherValue: { type: 'fixed', amount: 10.00 },
            validityDays: 3,
            requireLoyaltyCard: false,
            minRedemptionAmount: 0,
            template: 'custom',
            headerImage: '',
            headerText: 'BON RABATOWY',
            bodyText: 'DO WYKORZYSTANIA PRZY KOLEJNYCH ZAKUPACH',
            footerText: '1. Bon uprawnia do jednorazowej znizki przy zakupach.\n2. Bon nie podlega wymianie na gotowke ani wydawaniu reszty.\n3. Promocje nie lacza sie. Wylaczenia: wyroby tytoniowe, alkohol, prasa.\n4. Lista sklepow dostepna w siedzibie firmy oraz na stronie www.',
            showDates: true,
            excludedCategories: ['alkohol', 'papierosy'],
            customExclusions: []
        };

        // Jeśli edytujemy istniejący bon i nie ma on companyName, ustaw domyślną z AppState lub placeholder
        if (isEdit && !voucherData.companyName) {
            const companyData = AppState.settings.company || AppState.settings.companyData || {};
            voucherData.companyName = companyData.name || companyData.Nazwa || 'NAZWA TWOJEJ FIRMY';
        }

        const settingsContent = document.getElementById('discount-vouchers-settings-content');
        if (!settingsContent) return;

        mainSettingsContainer = settingsContent.innerHTML;

        settingsContent.innerHTML = `
            <div class="voucher-editor-form" style="padding: 0.5rem; max-height: 85vh; overflow-y: auto; color: #fff;">
                <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 1rem;">
                    <button type="button" class="fiscal-btn-compact voucher-back-btn" style="padding: 0.5rem 1rem; cursor: pointer; background: #444;">
                        <i class="fas fa-arrow-left"></i> Wróć
                    </button>
                    <h3 style="margin: 0;">${isEdit ? 'Edytuj Bon' : 'Nowy Bon'}</h3>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem;">
                    <!-- LEWA: FORMULARZ -->
                    <div style="display: flex; flex-direction: column; gap: 1rem;">
                        <div style="background: rgba(255,255,255,0.05); padding: 1rem; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1);">
                            <h4 style="margin-top: 0; color: #006eff;"><i class="fas fa-cog"></i> Parametry</h4>
                            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                                <div>
                                    <label style="font-size: 0.8em;">Paragon od (zł):</label>
                                    <input type="number" id="voucher-amount-from" class="fiscal-select-compact" style="width: 100%;" value="${voucherData.amountFrom}">
                                </div>
                                <div>
                                    <label style="font-size: 0.8em;">Wartość bonu (zł):</label>
                                    <input type="number" id="voucher-value" class="fiscal-select-compact" style="width: 100%;" value="${voucherData.voucherValue?.amount}">
                                </div>
                                <div>
                                    <label style="font-size: 0.8em;">Ważność (dni):</label>
                                    <input type="number" id="voucher-validity" class="fiscal-select-compact" style="width: 100%;" value="${voucherData.validityDays}">
                                </div>
                                <div>
                                    <label style="font-size: 0.8em;">Nazwa:</label>
                                    <input type="text" id="voucher-name" class="fiscal-select-compact" style="width: 100%;" value="${voucherData.name}" placeholder="np. Bon 10zł">
                                </div>
                            </div>
                        </div>

                        <div style="background: rgba(255,255,255,0.05); padding: 1rem; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1);">
                            <h4 style="margin-top: 0; color: #ffc107;"><i class="fas fa-edit"></i> Treści na bonie</h4>
                            <div style="display: flex; flex-direction: column; gap: 10px;">
                                <div>
                                    <label style="font-size: 0.8em;">Nagłówek:</label>
                                    <input type="text" id="voucher-header-text" class="fiscal-select-compact" style="width: 100%;" value="${voucherData.headerText}">
                                </div>
                                <div>
                                    <label style="font-size: 0.8em;">Nazwa firmy na bonie:</label>
                                    <input type="text" id="voucher-company-name" class="fiscal-select-compact" style="width: 100%;" value="${voucherData.companyName || ''}" placeholder="Zostaw puste dla domyślnej">
                                </div>
                                <div>
                                    <label style="font-size: 0.8em;">Tekst główny:</label>
                                    <input type="text" id="voucher-body-text" class="fiscal-select-compact" style="width: 100%;" value="${voucherData.bodyText}">
                                </div>
                                <div>
                                    <label style="font-size: 0.8em;">Regulamin / Stopka:</label>
                                    <textarea id="voucher-footer-text" class="fiscal-select-compact" style="width: 100%; height: 120px; font-size: 0.8em; line-height: 1.2;">${voucherData.footerText}</textarea>
                                </div>
                                <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                                    <input type="checkbox" id="voucher-show-dates" ${voucherData.showDates !== false ? 'checked' : ''}>
                                    <span>Pokaż daty na bonie</span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <!-- PRAWA: PODGLĄD -->
                    <div style="display: flex; flex-direction: column; gap: 1rem;">
                        <div style="background: #fff; color: #000; padding: 20px; border-radius: 4px; font-family: 'Courier New', monospace; box-shadow: 0 10px 30px rgba(0,0,0,0.5); position: sticky; top: 0;">
                            <div style="text-align: center;">
                                <div style="font-size: 10px; margin-bottom: 2px;">================================================</div>
                                <div id="preview-header" style="font-size: 18px; font-weight: bold; margin: 5px 0;">${voucherData.headerText.toUpperCase()}</div>
                                <div id="preview-company" style="font-size: 10px; margin-bottom: 5px;">${voucherData.companyName || 'NAZWA TWOJEJ FIRMY'}</div>
                                <div style="font-size: 10px; margin-bottom: 10px;">------------------------------------------------</div>
                                
                                <div style="font-size: 10px; margin-top: 10px;">WARTOSC KUPONU</div>
                                <div id="preview-amount" style="font-size: 32px; font-weight: bold; margin: 5px 0;">${parseFloat(voucherData.voucherValue?.amount || 0).toFixed(2)} PLN</div>
                                
                                <div id="preview-body" style="font-size: 10px; margin: 10px 0; padding: 0 10px;">${voucherData.bodyText}</div>
                                
                                <div id="preview-dates" style="font-size: 10px; font-weight: bold; margin: 10px 0; display: ${voucherData.showDates ? 'block' : 'none'};">
                                    Wazny od: ${new Date().toLocaleDateString('pl-PL')}<br>
                                    Termin uplywa: ${new Date(Date.now() + 86400000 * 3).toLocaleDateString('pl-PL')}
                                </div>

                                <div style="margin: 15px 0;">
                                    <div style="height: 50px; background: repeating-linear-gradient(90deg, #000, #000 2px, #fff 2px, #fff 4px); width: 80%; margin: 0 auto;"></div>
                                    <div style="font-size: 12px; font-weight: bold; margin-top: 5px;">2000000000001</div>
                                </div>

                                <div style="font-size: 10px; margin-bottom: 10px;">================================================</div>
                                
                                <div style="text-align: left; font-size: 9px; line-height: 1.1; white-space: pre-wrap;" id="preview-footer">${voucherData.footerText}</div>
                                
                                <div style="font-size: 10px; margin-top: 15px; font-weight: bold;">DZIEKUJEMY ZA ZAKUPY!</div>
                            </div>
                        </div>

                        <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: auto;">
                            <button type="button" class="fiscal-btn-compact voucher-cancel-btn" style="padding: 10px 20px; background: #444;">Anuluj</button>
                            <button type="button" class="fiscal-btn-compact connect voucher-save-btn" style="padding: 10px 20px;">Zapisz Bon</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        const updatePreview = () => {
            const h = document.getElementById('voucher-header-text').value;
            const c = document.getElementById('voucher-company-name').value;
            const b = document.getElementById('voucher-body-text').value;
            const f = document.getElementById('voucher-footer-text').value;
            const a = parseFloat(document.getElementById('voucher-value').value || 0);
            const d = document.getElementById('voucher-show-dates').checked;

            document.getElementById('preview-header').textContent = h.toUpperCase();
            document.getElementById('preview-company').textContent = c || 'NAZWA TWOJEJ FIRMY';
            document.getElementById('preview-body').textContent = b;
            document.getElementById('preview-footer').textContent = f;
            document.getElementById('preview-amount').textContent = `${a.toFixed(2)} PLN`;
            document.getElementById('preview-dates').style.display = d ? 'block' : 'none';
        };

        ['voucher-header-text', 'voucher-company-name', 'voucher-body-text', 'voucher-footer-text', 'voucher-value'].forEach(id => {
            document.getElementById(id).addEventListener('input', updatePreview);
        });
        document.getElementById('voucher-show-dates').addEventListener('change', updatePreview);

        const clickHandler = async (e) => {
            const btn = e.target.closest('button');
            if (!btn) return;

            if (btn.classList.contains('voucher-back-btn') || btn.classList.contains('voucher-cancel-btn')) {
                settingsContent.removeEventListener('click', clickHandler);
                settingsContent.innerHTML = mainSettingsContainer;
                const modal = document.getElementById('main-modal');
                if (modal) init(modal);
            } else if (btn.classList.contains('voucher-save-btn')) {
                const formData = {
                    ...voucherData,
                    name: document.getElementById('voucher-name').value,
                    companyName: document.getElementById('voucher-company-name').value,
                    amountFrom: parseFloat(document.getElementById('voucher-amount-from').value),
                    voucherValue: { type: 'fixed', amount: parseFloat(document.getElementById('voucher-value').value) },
                    validityDays: parseInt(document.getElementById('voucher-validity').value),
                    headerText: document.getElementById('voucher-header-text').value,
                    bodyText: document.getElementById('voucher-body-text').value,
                    footerText: document.getElementById('voucher-footer-text').value,
                    showDates: document.getElementById('voucher-show-dates').checked
                };

                if (editIndex !== null) receiptVouchersList[editIndex] = formData;
                else receiptVouchersList.push(formData);

                if (!AppState.settings.discountVouchers) AppState.settings.discountVouchers = {};
                if (!AppState.settings.discountVouchers.receiptVouchers) AppState.settings.discountVouchers.receiptVouchers = {};
                AppState.settings.discountVouchers.receiptVouchers.vouchers = receiptVouchersList;

                await window.electronAPI.saveSettings(AppState.settings);
                await syncToFirestore(AppState.settings.discountVouchers);
                
                settingsContent.removeEventListener('click', clickHandler);
                settingsContent.innerHTML = mainSettingsContainer;
                const modal = document.getElementById('main-modal');
                if (modal) init(modal);
                
                if (window.NotificationModule) NotificationModule.success('Bon zapisany');
            }
        };

        settingsContent.addEventListener('click', clickHandler);
    }

    // =========================================
    // VOUCHER PREVIEW
    // =========================================

    /**
     * Wyświetla modal z podglądem bonu
     */
    function showVoucherPreviewModal(voucher) {
        // Usuwamy stary modal jeśli istnieje
        if (window.ModalModule) {
            window.ModalModule.hide();
        }

        const modalContent = document.createElement('div');
        modalContent.style.cssText = 'padding: 1rem; text-align: center; background: #1a1a1a; color: #fff; display: flex; flex-direction: column; align-items: center;';
        
        const voucherHtml = window.VoucherSystemPrintModule ? 
            window.VoucherSystemPrintModule.generateVoucherHTML(voucher, AppState?.settings || {}) : 
            'Błąd modułu drukowania';

        modalContent.innerHTML = `
            <div style="background: #fff; padding: 15px; border-radius: 4px; margin-bottom: 1.5rem; max-height: 60vh; overflow-y: auto; width: 100%; max-width: 350px; border: 1px solid #333;">
                <div style="width: 100%; color: #000; text-align: left;">
                    ${voucherHtml}
                </div>
            </div>
            
            <div style="display: flex; gap: 10px; justify-content: center; width: 100%;">
                <button class="fiscal-btn-compact connect" id="preview-print-system-btn" style="padding: 10px 20px; background: #28a745; border: none; border-radius: 4px; color: white; cursor: pointer; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-print"></i> Drukuj (ESC/POS)
                </button>
                <button class="fiscal-btn-compact" id="preview-close-btn" style="padding: 10px 20px; background: #444; border: none; border-radius: 4px; color: white; cursor: pointer;">
                    <i class="fas fa-times"></i> Zamknij
                </button>
            </div>
        `;

        // Używamy setTimeout aby upewnić się, że poprzedni modal został zamknięty
        setTimeout(() => {
            if (window.ModalModule) {
                window.ModalModule.show({
                    title: 'Podgląd Bonu',
                    icon: 'fas fa-eye',
                    customContent: modalContent,
                    size: 'medium',
                    actions: []
                });

                // Podpinamy zdarzenia po pokazaniu modala
                const printBtn = document.getElementById('preview-print-system-btn');
                const closeBtn = document.getElementById('preview-close-btn');

                printBtn?.addEventListener('click', async () => {
                    try {
                        printBtn.disabled = true;
                        printBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Drukowanie...';
                        
                        console.log('[VoucherPreview] Rozpoczynam drukowanie bonu:', voucher.barcode);
                        console.log('[VoucherPreview] Template:', voucher.config?.template);
                        console.log('[VoucherPreview] Amount:', voucher.amount);
                        
                        // Wyczyść headerImage z base64 przed wysłaniem przez IPC (za duży)
                        const voucherForPrint = JSON.parse(JSON.stringify(voucher));
                        if (voucherForPrint.config?.headerImage && voucherForPrint.config.headerImage.length > 1000) {
                            // Zachowaj tylko małe obrazki, duże base64 pomijamy
                            delete voucherForPrint.config.headerImage;
                        }
                        
                        if (window.electronAPI && window.electronAPI.printVoucherPreview) {
                            console.log('[VoucherPreview] 📤 Wysyłam do IPC:', JSON.stringify(voucherForPrint));
                            
                            const result = await window.electronAPI.printVoucherPreview(voucherForPrint);
                            
                            console.log('[VoucherPreview] 📥 Wynik z IPC (surowy):', result);
                            console.log('[VoucherPreview] Typ wyniku:', typeof result);
                            
                            if (result && typeof result === 'object') {
                                if (result.success) {
                                    console.log('[VoucherPreview] ✅ Sukces drukowania');
                                    if (window.NotificationModule && window.NotificationModule.success) {
                                        NotificationModule.success("Bon został wysłany do drukarki", "Sukces");
                                    } else {
                                        alert("Bon został wysłany do drukarki");
                                    }
                                } else {
                                    console.error('[VoucherPreview] ❌ Błąd zwrócony z IPC:', result.error);
                                    throw new Error(result.error || "Błąd drukarki (brak opisu)");
                                }
                            } else {
                                console.error('[VoucherPreview] ❌ Nieprawidłowy format odpowiedzi z IPC:', result);
                                throw new Error("Nieprawidłowa odpowiedź z systemu drukowania");
                            }
                        } else {
                            throw new Error('Brak API drukowania - sprawdź czy aplikacja jest uruchomiona w Electron');
                        }
                    } catch (error) {
                        console.error('[VoucherPreview] Błąd drukowania:', error);
                        NotificationModule.error(`Błąd drukowania: ${error.message}`);
                    } finally {
                        printBtn.disabled = false;
                        printBtn.innerHTML = '<i class="fas fa-print"></i> Drukuj (ESC/POS)';
                    }
                });

                closeBtn?.addEventListener('click', () => window.ModalModule.hide());
            }
        }, 100);
    }

    // =========================================
    // VOUCHER DESIGN MODAL
    // =========================================

    /**
     * Otwiera modal ustawień wyglądu bonu
     */
    function openVoucherDesignModal(currentDesign = {}) {
        const modalContent = document.createElement('div');
        modalContent.className = 'voucher-design-content';
        modalContent.style.cssText = 'padding: 1.5rem;';

        modalContent.innerHTML = `
            <h3 style="color: var(--text-primary, #ffffff); margin-bottom: 1.5rem; font-size: 1.2em;">
                <i class="fas fa-paint-brush"></i> Personalizacja wyglądu bonu
            </h3>
            
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 2rem;">
                <!-- Lewa kolumna - ustawienia -->
                <div>
                    <div class="fiscal-port-section" style="margin-bottom: 1.5rem;">
                        <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Nagłówek bonu:</label>
                        <input type="text" id="design-header" placeholder="VOUCHER" class="fiscal-select-compact" style="width: 100%; padding: 0.75rem;" value="${currentDesign.headerText || 'VOUCHER'}">
                    </div>
                    
                    <div class="fiscal-port-section" style="margin-bottom: 1.5rem;">
                        <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Kolor początkowy gradientu:</label>
                        <input type="color" id="design-gradient-start" value="${currentDesign.gradientStart || '#667eea'}" style="width: 100%; height: 40px; cursor: pointer;">
                    </div>
                    
                    <div class="fiscal-port-section" style="margin-bottom: 1.5rem;">
                        <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Kolor końcowy gradientu:</label>
                        <input type="color" id="design-gradient-end" value="${currentDesign.gradientEnd || '#764ba2'}" style="width: 100%; height: 40px; cursor: pointer;">
                    </div>
                    
                    <div class="fiscal-port-section" style="margin-bottom: 1.5rem;">
                        <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                            <input type="checkbox" id="design-ascii-frame" ${currentDesign.useAsciiFrame !== false ? 'checked' : ''}>
                            <span>Użyj ramki ASCII (efekt retro)</span>
                        </label>
                    </div>
                    
                    <div class="fiscal-port-section" style="margin-bottom: 1.5rem;">
                        <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">URL logo (opcjonalne):</label>
                        <input type="text" id="design-logo" placeholder="https://..." class="fiscal-select-compact" style="width: 100%; padding: 0.75rem;" value="${currentDesign.logoUrl || ''}">
                        <p style="font-size: 0.75em; color: var(--text-secondary); margin-top: 0.5rem;">Logo będzie wyświetlane na górze bonu</p>
                    </div>
                    
                    <div class="fiscal-port-section" style="margin-bottom: 1.5rem;">
                        <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Treść główna:</label>
                        <input type="text" id="design-body" placeholder="DO WYKORZYSTANIA NA ZAKUPY" class="fiscal-select-compact" style="width: 100%; padding: 0.75rem;" value="${currentDesign.bodyText || 'DO WYKORZYSTANIA NA ZAKUPY'}">
                    </div>
                    
                    <div class="fiscal-port-section" style="margin-bottom: 1.5rem;">
                        <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Stopka bonu:</label>
                        <textarea id="design-footer" rows="3" class="fiscal-select-compact" style="width: 100%; padding: 0.75rem; resize: vertical;" placeholder="Bon można wykorzystać przy zakupach...">${currentDesign.footerText || 'Bon można wykorzystać przy zakupach.\nBon nie podlega wymianie na gotówkę.'}</textarea>
                    </div>
                </div>
                
                <!-- Prawa kolumna - podgląd -->
                <div>
                    <label style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Podgląd:</label>
                    <div id="design-preview" style="background: linear-gradient(135deg, ${currentDesign.gradientStart || '#667eea'} 0%, ${currentDesign.gradientEnd || '#764ba2'} 100%); border-radius: 12px; padding: 1.5rem; color: #fff; text-align: center; min-height: 300px;">
                        <div style="font-size: 1.3em; font-weight: bold; margin-bottom: 0.5rem;" id="preview-header">${currentDesign.headerText || 'VOUCHER'}</div>
                        <div style="font-size: 2em; font-weight: bold; margin: 1rem 0;">10,00 zł</div>
                        <div style="font-size: 0.8em; margin-top: 1rem; opacity: 0.8;">Ważny do: 01.03.2026</div>
                        <div style="background: #fff; padding: 0.5rem; margin: 1rem auto; border-radius: 4px; display: inline-block;">
                            <div style="font-family: monospace; color: #000; font-size: 0.9em;">|||||||||||||||</div>
                            <div style="font-size: 0.7em; color: #000;">1234567890123</div>
            </div>
                    </div>
                </div>
            </div>
            
            <div style="display: flex; justify-content: flex-end; gap: 1rem; margin-top: 2rem; padding-top: 1.5rem; border-top: 1px solid var(--border-color);">
                <button class="fiscal-btn-compact" id="design-cancel-btn" style="padding: 0.75rem 2rem;">
                    <i class="fas fa-times"></i> Anuluj
                </button>
                <button class="fiscal-btn-compact connect" id="design-save-btn" style="padding: 0.75rem 2rem;">
                    <i class="fas fa-check"></i> Zapisz
                </button>
            </div>
        `;

        // Aktualizuj podgląd w czasie rzeczywistym
        const updatePreview = () => {
            const preview = modalContent.querySelector('#design-preview');
            const gradientStart = modalContent.querySelector('#design-gradient-start').value;
            const gradientEnd = modalContent.querySelector('#design-gradient-end').value;
            const header = modalContent.querySelector('#design-header').value || 'VOUCHER';
            const body = modalContent.querySelector('#design-body').value || 'DO WYKORZYSTANIA NA ZAKUPY';
            
            preview.style.background = `linear-gradient(135deg, ${gradientStart} 0%, ${gradientEnd} 100%)`;
            modalContent.querySelector('#preview-header').textContent = header;
            // Dodajmy podgląd treści jeśli nie ma go w HTML
            let bodyPreview = modalContent.querySelector('#preview-body');
            if (!bodyPreview) {
                bodyPreview = document.createElement('div');
                bodyPreview.id = 'preview-body';
                bodyPreview.style.fontSize = '0.9em';
                bodyPreview.style.margin = '0.5rem 0';
                modalContent.querySelector('#preview-header').after(bodyPreview);
            }
            bodyPreview.textContent = body;
        };

        modalContent.querySelector('#design-gradient-start')?.addEventListener('input', updatePreview);
        modalContent.querySelector('#design-gradient-end')?.addEventListener('input', updatePreview);
        modalContent.querySelector('#design-header')?.addEventListener('input', updatePreview);
        modalContent.querySelector('#design-body')?.addEventListener('input', updatePreview);

        // Zapisz
        modalContent.querySelector('#design-save-btn')?.addEventListener('click', async () => {
            const newDesign = {
                headerText: modalContent.querySelector('#design-header').value || 'VOUCHER',
                bodyText: modalContent.querySelector('#design-body').value || 'DO WYKORZYSTANIA NA ZAKUPY',
                gradientStart: modalContent.querySelector('#design-gradient-start').value,
                gradientEnd: modalContent.querySelector('#design-gradient-end').value,
                useAsciiFrame: modalContent.querySelector('#design-ascii-frame').checked,
                logoUrl: modalContent.querySelector('#design-logo').value || '',
                footerText: modalContent.querySelector('#design-footer').value || ''
            };

            // Zapisz do ustawień
            if (!AppState.settings.discountVouchers) {
                AppState.settings.discountVouchers = {};
            }
            AppState.settings.discountVouchers.design = newDesign;

            try {
                await window.electronAPI.saveSettings(AppState.settings);
                await syncToFirestore({ design: newDesign });
                
                        if (window.NotificationModule) {
                    NotificationModule.success('Wygląd bonu został zapisany', 'Sukces');
                        }
                if (window.ModalModule) {
                    ModalModule.hide();
                }
            } catch (error) {
                console.error('[VoucherDesign] Błąd zapisu:', error);
                if (window.NotificationModule) {
                    NotificationModule.error(`Błąd: ${error.message}`, 'Błąd');
                }
            }
        });

        modalContent.querySelector('#design-cancel-btn')?.addEventListener('click', () => {
            if (window.ModalModule) {
                ModalModule.hide();
            }
        });

        if (window.ModalModule) {
            ModalModule.show({
                title: 'Personalizacja Wyglądu Bonu',
                icon: 'fas fa-paint-brush',
                customContent: modalContent,
                size: 'large',
                actions: []
            });
        }
    }

    // =========================================
    // ASSORTMENTS LIST
    // =========================================

    /**
     * Ładuje listę asortymentów do wyboru
     */
    function loadAssortmentsList(container, selectedAssortments = []) {
        if (!container) return;

        const assortments = AppState.knownCategories || [];
        
        if (assortments.length === 0) {
            container.innerHTML = '<p style="font-size: 0.8em; color: var(--text-secondary, rgba(255, 255, 255, 0.5)); text-align: center; padding: 1rem;">Brak dostępnych asortymentów</p>';
            return;
        }

        container.innerHTML = assortments.map(assortment => {
            const isChecked = selectedAssortments.includes(assortment);
            return `
                <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer; padding: 0.3rem; border-radius: 4px; transition: background 0.2s;" 
                       onmouseover="this.style.background='var(--bg-accent-light, rgba(255, 255, 255, 0.1))'" 
                       onmouseout="this.style.background='transparent'">
                    <input type="checkbox" value="${assortment.replace(/"/g, '&quot;')}" 
                           data-assortment="${assortment.replace(/"/g, '&quot;')}" 
                           ${isChecked ? 'checked' : ''} 
                           style="cursor: pointer;">
                    <span style="font-size: 0.9em;">${assortment}</span>
                </label>
            `;
        }).join('');
    }

    // =========================================
    // SAVE SETTINGS
    // =========================================

    /**
     * Zapis ustawień bonów
     */
    async function save(modal) {
        if (!modal) {
            if (window.DOMElements && window.DOMElements.mainModal) {
                modal = window.DOMElements.mainModal;
            } else {
                modal = document.getElementById('main-modal');
            }
            if (!modal) return;
        }

        if (!AppState.settings.discountVouchers) {
            AppState.settings.discountVouchers = {};
        }

        const modalContent = modal.querySelector('.receipt-modal-content.modal-form') || 
                            modal.querySelector('.receipt-modal-content') || 
                            modal;
        
        // Zapis ustawień
        const receiptVouchersEnabled = modalContent.querySelector('#receipt-vouchers-enabled');
        const autoPrintToggle = modalContent.querySelector('#voucher-auto-print');
        const systemPrinterSelect = modalContent.querySelector('#voucher-system-printer-select');
        const useSystemPrinterToggle = modalContent.querySelector('#voucher-use-system-printer');

        AppState.settings.discountVouchers.autoPrint = autoPrintToggle?.checked || false;
        AppState.settings.discountVouchers.useSystemPrinter = useSystemPrinterToggle?.checked || false;
        AppState.settings.discountVouchers.systemPrinterName = systemPrinterSelect?.value || '';

        // Zapis ustawień bonów na paragonach
        if (!AppState.settings.discountVouchers.receiptVouchers) {
            AppState.settings.discountVouchers.receiptVouchers = {};
        }

        AppState.settings.discountVouchers.receiptVouchers.enabled = receiptVouchersEnabled?.checked || false;
        AppState.settings.discountVouchers.receiptVouchers.vouchers = receiptVouchersList;

        try {
            await window.electronAPI.saveSettings(AppState.settings);
            
            // Synchronizuj z Firestore
            await syncToFirestore(AppState.settings.discountVouchers);
            
            if (window.NotificationModule) {
                NotificationModule.success("Ustawienia bonów rabatowych zostały zapisane.", "Zapisano");
            }
            if (window.ModalModule) {
                ModalModule.hide();
            }
        } catch (err) {
            console.error('[VoucherSettings] Błąd zapisu:', err);
            if (window.NotificationModule) {
                NotificationModule.error(`Błąd zapisu: ${err.message}`);
            }
        }
    }

    return {
        init,
        save,
        initFirestoreListener,
        showVoucherPreviewModal,
        createPreviewVoucherFromConfig
    };
})();

// Eksportuj do window dla globalnego dostępu
window.VoucherSettingsModule = VoucherSettingsModule;
