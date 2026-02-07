// Plik: rozliczenia.js

// === OSTATECZNA, PRZEPISANA I NIEZAWODNA WERSJA MODUŁU ROZLICZEŃ v5.2 (KOMPLETNA) ===

// Plik: rozliczenia.js

// === OSTATECZNA, KOMPLETNA I NIEZAWODNA WERSJA MODUŁU ROZLICZEŃ v6.0 ===

const SettlementsModule = (() => {
    let allInvoices = [];
    let isInitialized = false;
    let settlementsView, storeSelectionView, contentView;
    // === OPTYMALIZACJA: Cache faktur dla wszystkich sklepów ===
    let invoicesCache = new Map(); // storeId -> { invoices: [], timestamp: Date }
    let isPreloadingInvoices = false;
    // === LAZY LOADING ===
    let displayedInvoicesCount = 0;
    const INVOICES_PER_PAGE = 20;
    let currentFilteredInvoices = [];
    let scrollObserver = null;

    // --- Funkcje pomocnicze (PEŁNE WERSJE) ---
    const debounce = (func, delay) => { let timeout; return function(...args) { const context = this; clearTimeout(timeout); timeout = setTimeout(() => func.apply(context, args), delay); }; };
    const calculateDaysRemaining = (dueDateStr) => { if(!dueDateStr)return{days:0,label:'',className:''};const now=new Date();now.setHours(0,0,0,0);const dueDate=new Date(dueDateStr);const diffTime=dueDate.getTime()-now.getTime();const diffDays=Math.ceil(diffTime/(1e3*60*60*24));if(diffDays<0)return{days:diffDays,label:`Po terminie (${Math.abs(diffDays)} dni)`,className:'overdue'};if(diffDays===0)return{days:diffDays,label:`Termin dzisiaj`,className:'overdue'};if(diffDays===1)return{days:diffDays,label:`1 dzień`,className:''};return{days:diffDays,label:`${diffDays} dni`,className:''}};

    // --- Inicjalizacja (wywoływana raz na starcie aplikacji) ---
    function init() {
        if (isInitialized) return;
        settlementsView = document.getElementById('view-invoices');
        isInitialized = true;
        console.log("[SettlementsModule] Moduł zainicjalizowany.");
    }

    // --- Aktywacja (wywoływana przy każdym wejściu do widoku) ---
    async function activate() {
        if (!isInitialized || !settlementsView) {
            console.error("SettlementsModule nie został poprawnie zainicjalizowany.");
            return;
        }
        const template = document.getElementById('settlements-view-template');
        if (!template) {
            settlementsView.innerHTML = '<p class="error-msg">Błąd krytyczny: Brak szablonu dla faktur (#settlements-view-template).</p>';
            return;
        }
        settlementsView.innerHTML = template.innerHTML;
        storeSelectionView = settlementsView.querySelector('#settlements-store-selection');
        contentView = settlementsView.querySelector('#settlements-content-view');
        
        _setupContentViewListeners();
        
        // === ZMIANA: Automatycznie ładuj faktury z bieżącej lokalizacji ===
        try {
            const config = CloudSyncSettingsModule.getConfig();
            if (config && config.storeId) {
                // Mamy storeId - od razu pokaż faktury z tej lokalizacji
                console.log("[SettlementsModule] Automatyczne ładowanie faktur dla sklepu:", config.storeId);
                
                // Pobierz nazwę sklepu (jeśli dostępna)
                let storeName = config.storeId;
                try {
                    const storesResult = await window.electronAPI.getStoresForClient();
                    if (storesResult.success && storesResult.stores.length > 0) {
                        const currentStore = storesResult.stores.find(s => s.id === config.storeId);
                        if (currentStore) {
                            storeName = currentStore.storeName || config.storeId;
                        }
                    }
                } catch (e) {
                    console.warn("[SettlementsModule] Nie udało się pobrać nazwy sklepu:", e);
                }
                
                // Ukryj ekran wyboru sklepu i pokaż faktury
                if (storeSelectionView) storeSelectionView.style.display = 'none';
                await _showInvoiceView(config.storeId, storeName);
            } else {
                // Brak storeId - pokaż wybór sklepów (fallback)
                console.warn("[SettlementsModule] Brak storeId w konfiguracji - pokazuję wybór sklepów");
                _showStoreSelectionView();
            }
        } catch (error) {
            console.error("[SettlementsModule] Błąd podczas aktywacji:", error);
            _showStoreSelectionView();
        }
    }

    // --- Logika przełączania widoków ---
    const _showStoreSelectionView = () => {
        if(contentView) contentView.style.display = 'none';
        if(storeSelectionView) storeSelectionView.style.display = 'block';
        _populateStoreSelection();
    };

    const _showInvoiceView = async (storeId, storeName) => {
        if(storeSelectionView) storeSelectionView.style.display = 'none';
        if(contentView) contentView.style.display = 'block';
        const titleEl = contentView.querySelector('#settlements-view-title');
        if(titleEl) titleEl.innerHTML = `Faktury dla: <strong>${storeName}</strong>`;
        
        await _loadInvoicesForStore(storeId);
        populateAndSetupFilters();
        renderInvoiceList('recent');
    };

    // --- Logika ładowania danych ---
    const _populateStoreSelection = async () => {
        const grid = document.getElementById('settlements-store-grid');
        if (!grid) return;
        grid.innerHTML = `<div class="placeholder-content" style="padding: 4rem 2rem;"><i class="fas fa-spinner fa-spin fa-2x"></i></div>`;
        try {
            const config = CloudSyncSettingsModule.getConfig();
            if (!config || !config.clientId) {
                throw new Error("Brak konfiguracji klienta (clientId). Sprawdź ustawienia synchronizacji z chmurą.");
            }
            const result = await window.electronAPI.getStoresForClient();
            if (!result.success) throw new Error(result.error);
            if (result.stores.length === 0) {
                grid.innerHTML = `<p class="placeholder">Brak skonfigurowanych sklepów w Twojej organizacji.</p>`;
                return;
            }
       // Plik: Rozliczenia z Nexus pos.js.txt
            if (result.stores.length === 1) {
                const store = result.stores[0];
                _showInvoiceView(store.id, store.storeName || store.id);
                return;
            }
            grid.innerHTML = result.stores.map(store => `
                <div class="tile" data-store-id="${store.id}" data-store-name="${store.storeName || store.id}">
                    <div class="tile-content">
                        <i class="fas fa-store-alt"></i>
                        <span class="tile-name">${store.storeName || store.id}</span>
                    </div>
                </div>
            `).join('');
            grid.addEventListener('click', (e) => {
                const tile = e.target.closest('.tile');
                if (tile) {
                    const { storeId, storeName } = tile.dataset;
                    _showInvoiceView(storeId, storeName);
                }
            });
        } catch (error) {
            console.error("Błąd ładowania listy sklepów:", error);
            grid.innerHTML = `<p class="placeholder error-msg">Nie udało się załadować listy sklepów: ${error.message}</p>`;
        }
    };
    
    // Plik: rozliczenia.js
// ZASTĄP CAŁĄ FUNKCJĘ _loadInvoicesForStore PONIŻSZYM KODEM:

const _loadInvoicesForStore = async (storeData) => {
    const listContainer = document.getElementById('invoice-list');
    listContainer.innerHTML = `<div class="placeholder-content" style="padding: 4rem 2rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p style="margin-top: 1.5rem;">Ładowanie faktur...</p></div>`;
    try {
        // Krok 1: Bezpieczne wyodrębnienie ID sklepu z przekazanego argumentu.
        // Ta część kodu poprawnie obsługuje sytuację, gdy do funkcji trafia obiekt lub sam string.
        const storeId = typeof storeData === 'object' && storeData !== null ? storeData.id : storeData;

        // Krok 2: Walidacja, czy po wyodrębnieniu na pewno mamy do czynienia z prawidłowym tekstem.
        if (!storeId || typeof storeId !== 'string') {
            throw new Error("Błąd aplikacji: Nie przekazano prawidłowego ID sklepu.");
        }
        
        // === OPTYMALIZACJA: Sprawdź cache przed pobieraniem z serwera ===
        const cached = invoicesCache.get(storeId);
        const cacheAge = cached ? (Date.now() - cached.timestamp) : Infinity;
        const CACHE_MAX_AGE = 5 * 60 * 1000; // 5 minut
        
        let result;
        if (cached && cacheAge < CACHE_MAX_AGE) {
            // Użyj cache - natychmiastowe wyświetlenie
            console.log(`[SettlementsModule] Używam cache faktur dla sklepu ${storeId} (wiek: ${Math.round(cacheAge / 1000)}s)`);
            result = { success: true, invoices: cached.invoices };
        } else {
            // Cache nie istnieje lub jest stary - pobierz z serwera
            console.log(`[SettlementsModule] Pobieram faktury z serwera dla sklepu ${storeId}...`);
            result = await window.electronAPI.getInvoicesForStore(storeId);
            
            // Zaktualizuj cache
            if (result.success) {
                invoicesCache.set(storeId, {
                    invoices: result.invoices,
                    timestamp: Date.now()
                });
            }
        }
        
        if (!result.success) throw new Error(result.error);
        
        if (result.invoices.length === 0) {
            listContainer.innerHTML = `<div class="placeholder-content"><i class="fas fa-file-alt fa-3x"></i><p style="margin-top:1.5rem;">Brak faktur w tym sklepie.</p></div>`;
            allInvoices = []; 
            return;
        }

        // Dalsza część funkcji pozostaje bez zmian (przetwarzanie i sortowanie faktur)
        allInvoices = result.invoices.map(invoice => {
            const parseSafeDate = (dateValue) => {
                if (!dateValue) return new Date();
                const date = dateValue?.toDate ? dateValue.toDate() : new Date(dateValue);
                return isNaN(date.getTime()) ? new Date() : date;
            };
            const dataWystawienia = parseSafeDate(invoice.dataWystawienia);
            const terminPlatnosciData = parseSafeDate(invoice.terminPlatnosciData);
            const brutto = invoice.kwotaBrutto || 0;
            const zaplacona = Math.abs(invoice.kwotaZaplacona || 0); 
            const kwotaDoZaplatyObliczona = brutto - zaplacona;
            return {
                storeId: storeId,
                id: invoice.id,
                NazwaDostawcy: invoice.dostawca?.nazwa || 'Brak nazwy dostawcy',
                AdresDostawcy: invoice.dostawca?.adres || 'Brak adresu',
                NIPDostawcy: invoice.dostawca?.nip || 'Brak NIP',
                NumerKontaBankowego: invoice.dostawca?.numerKonta || 'Brak numeru konta',
                NumerFaktury: invoice.numerFaktury || 'Brak numeru',
                DokIdFaktury: invoice.numerFaktury || 'Brak numeru',
                DataWystawienia: dataWystawienia.toISOString(),
                TerminPlatnosciData: terminPlatnosciData.toISOString(),
                TerminPlatnosciDni: invoice.terminPlatnosciDni || 0,
                FormaPlatnosci: invoice.formaPlatnosci || 'Nieokreślona',
                KwotaBruttoFaktury: brutto,
                KwotaVATFaktury: invoice.kwotaVAT || 0,
                KwotaZaplacona: zaplacona,
                KwotaDoZaplaty: kwotaDoZaplatyObliczona < 0.01 ? 0 : kwotaDoZaplatyObliczona, 
                items: (invoice.positions || []).map(pos => ({
                    nazwaTowaru: pos.nazwaTowaru, asortyment: pos.asortyment, ilosc: pos.ilosc,
                    cenaNetto: pos.cenaNetto, stawkaVAT: pos.stawkaVAT, cenaBrutto: pos.cenaBrutto
                })),
                payments: invoice.payments || []
            };
        });
        allInvoices.sort((a, b) => new Date(b.DataWystawienia) - new Date(a.DataWystawienia));

    } catch (error) {
        console.error("Błąd podczas ładowania faktur:", error);
        listContainer.innerHTML = `<div class="placeholder-content error-msg"><i class="fas fa-exclamation-triangle fa-3x"></i><p style="margin-top:1.5rem;">Nie udało się załadować danych: ${error.message}</p></div>`;
    }
};

    // --- PEŁNE WERSJE FUNKCJI RENDERUJĄCYCH I OBSŁUGUJĄCYCH INTERAKCJE ---

    const renderInvoiceItem = (invoice, expandedInvoiceId = null) => {
        const isUnpaid = (invoice.KwotaDoZaplaty || 0) > 0.01;
        const status = isUnpaid ? 'unpaid' : 'paid';
        const termInfo = isUnpaid ? calculateDaysRemaining(invoice.TerminPlatnosciData) : { label: 'Zapłacono <i class="fas fa-check-circle" style="color:var(--nexus-green); margin-left: 0.3em;"></i>', className: '' };
        const itemsHtml = (invoice.items && invoice.items.length > 0) ? invoice.items.map(item => `<tr><td>${item.nazwaTowaru || 'Brak nazwy'}</td><td>${item.asortyment || 'Brak'}</td><td class="align-right">${(item.ilosc || 0).toFixed(3)}</td><td class="align-right">${ShoppingCartModule.formatPrice(item.cenaNetto || 0)}</td><td class="align-right">${(item.stawkaVAT || 0).toFixed(0)}%</td><td class="align-right">${ShoppingCartModule.formatPrice(item.cenaBrutto || 0)}</td></tr>`).join('') : '<tr><td colspan="6" class="placeholder" style="text-align: center; padding: 1rem;">Brak pozycji na fakturze.</td></tr>';
        return `<div class="invoice-item-container ${invoice.id === expandedInvoiceId ? 'expanded' : ''}" data-status="${status}"><div class="invoice-summary-view"><div class="invoice-icon"><i class="fas fa-file-invoice"></i></div><div class="invoice-main-info"><div class="supplier-name">${invoice.NazwaDostawcy}</div><div class="invoice-number">Nr: ${invoice.NumerFaktury} <span>${new Date(invoice.DataWystawienia).toLocaleDateString('pl-PL')}</span> <span>${invoice.FormaPlatnosci}</span></div></div>${isUnpaid ? `<div class="invoice-key-stats"><div class="stat-item"><div class="label">Do zapłaty</div><div class="value amount-due">${ShoppingCartModule.formatPrice(invoice.KwotaDoZaplaty)}</div></div><div class="stat-item"><div class="label">Termin</div><div class="value ${termInfo.className}">${termInfo.label}</div></div></div>` : `<div class="invoice-key-stats paid-status"><div class="stat-item"><div class="value"><i class="fas fa-check-circle"></i> Zapłacono w całości</div></div></div>`}<div class="invoice-details-toggle"><i class="fas fa-chevron-down"></i></div></div>




<div class="invoice-details-pane"><div class="invoice-details-content"><div class="invoice-details-left"><table class="invoice-details-table"><tbody><tr><td class="label-cell">Data wystawienia:</td><td class="value-cell">${new Date(invoice.DataWystawienia).toLocaleDateString('pl-PL')}</td></tr><tr><td class="label-cell">Dostawca:</td><td class="value-cell">${invoice.NazwaDostawcy}</td></tr><tr><td class="label-cell">Adres:</td><td class="value-cell">${invoice.AdresDostawcy}</td></tr><tr><td class="label-cell">NIP:</td><td class="value-cell">${invoice.NIPDostawcy}</td></tr><tr><td class="label-cell">Numer konta:</td><td class="value-cell">${invoice.NumerKontaBankowego}</td></tr><tr><td class="label-cell">Numer Faktury:</td><td class="value-cell">${invoice.DokIdFaktury}</td></tr><tr><td class="label-cell">Wartość Brutto:</td><td class="value-cell">${ShoppingCartModule.formatPrice(invoice.KwotaBruttoFaktury)} <span class="sub-value">(w tym VAT: ${ShoppingCartModule.formatPrice(invoice.KwotaVATFaktury)})</span></td></tr><tr><td class="label-cell">Zapłacono:</td><td class="value-cell" style="color: var(--nexus-green);">${ShoppingCartModule.formatPrice(Math.abs(invoice.KwotaZaplacona || 0))}</td></tr><tr><td class="label-cell">Pozostało do zapłaty:</td><td class="value-cell" style="color: #f59e0b; font-weight: 700;">${ShoppingCartModule.formatPrice(invoice.KwotaDoZaplaty || 0)}</td></tr><tr><td class="label-cell">Termin płatności:</td><td class="value-cell">${new Date(invoice.TerminPlatnosciData).toLocaleDateString('pl-PL')} (${invoice.TerminPlatnosciDni} dni)</td></tr><tr><td class="label-cell">Forma płatności:</td><td class="value-cell">${(invoice.FormaPlatnosci.toLowerCase() === 'gotówka' && invoice.TerminPlatnosciDni > 0) ? 'Gotówka (odroczony termin)' : invoice.FormaPlatnosci}</td></tr></tbody></table></div><div class="invoice-details-right"><h4>Akcje</h4><button class="action-btn details-modal-btn" data-invoice-id="${invoice.id}"><i class="fas fa-list-ul"></i> Pokaż pozycje faktury</button><button class="action-btn edit-btn" data-invoice-id="${invoice.id}"><i class="fas fa-pen"></i> Edytuj fakturę</button>${isUnpaid ? `<p>Faktura oczekuje na płatność. Kliknij, aby zarejestrować wpłatę.</p><button class="action-btn pay-btn" data-invoice-id="${invoice.id}"><i class="fas fa-check-circle"></i> Zarejestruj wpłatę</button>` : `<p style="color: var(--nexus-green); font-weight: 600;"><i class="fas fa-check-circle"></i> Ta faktura została w pełni opłacona.</p>`}${(invoice.payments && invoice.payments.length > 0) ? `<div class="invoice-payment-history"><h4>Historia wpłat</h4>${invoice.payments.sort((a,b) => new Date(b.timestamp) - new Date(a.timestamp)).map(p => `<div class="payment-history-item"><div class="details"><strong>${p.method}</strong> &ndash; ${(p.user && p.user.includes('@') ? 'Centrala' : p.user || 'Brak danych')} &ndash; ${new Date(p.timestamp).toLocaleString('pl-PL')}</div><div class="amount">+ ${ShoppingCartModule.formatPrice(p.amount)}</div><button class="delete-payment-btn" data-invoice-id="${invoice.id}" data-payment-id="${p.id}" title="Usuń tę wpłatę"><i class="fas fa-trash-alt"></i></button></div>`).join('')}</div>` : ''}</div></div><div class="invoice-items-section"><h4>Pozycje na fakturze</h4><div class="invoice-items-table-container scrollable"><table class="invoice-items-table"><thead><tr><th>Nazwa Towaru</th><th>Asortyment</th><th class="align-right">Ilość</th><th class="align-right">Cena Netto</th><th class="align-right">VAT</th><th class="align-right">Cena Brutto</th></tr></thead><tbody>${itemsHtml}</tbody></table></div></div></div></div>`;
    };

    const loadMoreInvoices = () => {
        const listContainer = document.getElementById('invoice-list');
        if (!listContainer || displayedInvoicesCount >= currentFilteredInvoices.length) {
            const loader = listContainer?.querySelector('.lazy-loading-loader');
            if (loader) loader.remove();
            return;
        }

        const nextBatch = currentFilteredInvoices.slice(displayedInvoicesCount, displayedInvoicesCount + INVOICES_PER_PAGE);
        const fragment = document.createDocumentFragment();
        
        nextBatch.forEach(invoice => {
            const div = document.createElement('div');
            div.innerHTML = renderInvoiceItem(invoice, currentExpandedInvoiceId);
            fragment.appendChild(div.firstElementChild);
        });

        const loader = listContainer.querySelector('.lazy-loading-loader');
        if (loader) loader.remove();

        listContainer.appendChild(fragment);
        displayedInvoicesCount += nextBatch.length;

        if (displayedInvoicesCount < currentFilteredInvoices.length) {
            const newLoader = document.createElement('div');
            newLoader.className = 'lazy-loading-loader';
            newLoader.innerHTML = '<div class="placeholder-content" style="padding: 2rem;"><i class="fas fa-spinner fa-spin fa-2x"></i><p style="margin-top: 1rem;">Ładowanie więcej faktur...</p></div>';
            listContainer.appendChild(newLoader);
        }
    };

    const setupScrollObserver = () => {
        const listContainer = document.getElementById('invoice-list-container');
        if (!listContainer) return;

        if (scrollObserver) {
            scrollObserver.disconnect();
        }

        scrollObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting && displayedInvoicesCount < currentFilteredInvoices.length) {
                    loadMoreInvoices();
                }
            });
        }, {
            root: listContainer,
            rootMargin: '200px',
            threshold: 0.1
        });

        const loader = listContainer.querySelector('.lazy-loading-loader');
        if (loader) {
            scrollObserver.observe(loader);
        }
    };

    const renderInvoiceList = (filter = 'all', expandedInvoiceId = null) => {
        const listContainer = document.getElementById('invoice-list');
        if (!listContainer) return;
        const supplierQuery = document.getElementById('supplier-filter-input')?.value.toLowerCase() || '';
        const paymentMethodFilter = document.getElementById('payment-method-filter')?.value || 'all';
        const filteredInvoices = allInvoices.filter(invoice => {
            let tabMatch = false;
            const isUnpaid = (invoice.KwotaDoZaplaty || 0) > 0.01;
            if (filter === 'all') { tabMatch = true; } 
            else if (filter === 'recent') {
                const thirtyDaysAgo = new Date(); thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
                const invoiceDate = new Date(invoice.DataWystawienia);
                const isTheNewestInvoice = allInvoices.length > 0 && invoice.id === allInvoices[0].id;
                tabMatch = invoiceDate >= thirtyDaysAgo || isTheNewestInvoice;
            } else if (filter === 'unpaid') { tabMatch = isUnpaid; } 
            else if (filter === 'paid') {
                if (isUnpaid) { tabMatch = false; } 
                else {
                    const dateFilter = document.querySelector('#paid-invoices-date-filter .tab-button.active')?.dataset.days || '30';
                    if (dateFilter === 'all') { tabMatch = true; } 
                    else { const days = parseInt(dateFilter, 10); const cutoffDate = new Date(); cutoffDate.setDate(cutoffDate.getDate() - days); const invoiceDate = new Date(invoice.DataWystawienia); tabMatch = invoiceDate >= cutoffDate; }
                }
            }
            if (!tabMatch) return false;
            const supplierMatch = supplierQuery ? (invoice.NazwaDostawcy || '').toLowerCase().includes(supplierQuery) : true;
            if (!supplierMatch) return false;
            const paymentMethodMatch = (paymentMethodFilter === 'all') ? true : (invoice.FormaPlatnosci === paymentMethodFilter);
            if (!paymentMethodMatch) return false;
            return true;
        });
        if (filter === 'unpaid') { filteredInvoices.sort((a, b) => new Date(a.TerminPlatnosciData) - new Date(b.TerminPlatnosciData)); }
        
        currentFilteredInvoices = filteredInvoices;
        displayedInvoicesCount = 0;
        currentExpandedInvoiceId = expandedInvoiceId;
        
        if (filteredInvoices.length === 0) { 
            listContainer.innerHTML = `<div class="placeholder-content"><i class="fas fa-file-alt fa-3x"></i><p style="margin-top:1.5rem;">Brak faktur w tej kategorii.</p></div>`; 
            return; 
        }
        
        listContainer.innerHTML = '';
        loadMoreInvoices();
        setupScrollObserver();
        
        if (expandedInvoiceId) {
            setTimeout(() => {
                const expandedContainer = listContainer.querySelector(`.invoice-item-container.expanded`);
                if (expandedContainer) {
                    const detailsPane = expandedContainer.querySelector('.invoice-details-pane');
                    if (detailsPane) {
                        detailsPane.style.maxHeight = detailsPane.scrollHeight + 'px';
                    }
                }
            }, 100);
        }
    };





    const _setupContentViewListeners = () => {
        if(!contentView) return;
        const tabsContainer = contentView.querySelector('#settlements-tabs');
        if (tabsContainer) tabsContainer.addEventListener('click', (e) => { const button = e.target.closest('.tab-button'); if (button && !button.classList.contains('active')) { tabsContainer.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active')); button.classList.add('active'); const paidDateFilter = contentView.querySelector('#paid-invoices-date-filter'); paidDateFilter.style.display = button.dataset.filter === 'paid' ? 'flex' : 'none'; renderInvoiceList(button.dataset.filter); } });
        const listContainer = contentView.querySelector('#invoice-list-container');
        if(listContainer) listContainer.addEventListener('click', (e) => { const summaryView = e.target.closest('.invoice-summary-view'); const payButton = e.target.closest('.pay-btn'); const detailsModalBtn = e.target.closest('.details-modal-btn'); const deletePaymentButton = e.target.closest('.delete-payment-btn'); const editButton = e.target.closest('.edit-btn'); if (deletePaymentButton) { e.stopPropagation(); const { invoiceId, paymentId } = deletePaymentButton.dataset; if (invoiceId && paymentId) handleDeletePayment(invoiceId, paymentId); } else if (editButton) { e.stopPropagation(); const invoice = allInvoices.find(inv => inv.id === editButton.dataset.invoiceId); if (invoice) _openInvoiceEditorModal(invoice); } else if (detailsModalBtn) { const invoice = allInvoices.find(inv => inv.id === detailsModalBtn.dataset.invoiceId); showInvoiceItemsModal(invoice); } else if (payButton) { e.stopPropagation(); const invoice = allInvoices.find(inv => inv.id === payButton.dataset.invoiceId); if(invoice) openPaymentModal(invoice); } else if (summaryView) { const container = summaryView.closest('.invoice-item-container'); const detailsPane = container.querySelector('.invoice-details-pane'); if (container.classList.contains('expanded')) { detailsPane.style.maxHeight = null; container.classList.remove('expanded'); } else { container.classList.add('expanded'); detailsPane.style.maxHeight = detailsPane.scrollHeight + 'px'; } } });
        const paidDateFilterContainer = contentView.querySelector('#paid-invoices-date-filter');
        if (paidDateFilterContainer) paidDateFilterContainer.addEventListener('click', (e) => { const button = e.target.closest('.tab-button'); if (button && !button.classList.contains('active')) { paidDateFilterContainer.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active')); button.classList.add('active'); renderInvoiceList('paid'); } });
    };
    
    const populateAndSetupFilters = () => {
        const paymentMethodFilter = document.getElementById('payment-method-filter');
        const supplierFilterInput = document.getElementById('supplier-filter-input');
        if (!paymentMethodFilter || !supplierFilterInput) return;
        const paymentMethods = [...new Set(allInvoices.map(inv => inv.FormaPlatnosci))].sort();
        paymentMethodFilter.innerHTML = '<option value="all">Wszystkie formy płatności</option>';
        paymentMethods.forEach(method => { const option = document.createElement('option'); option.value = method; option.textContent = method; paymentMethodFilter.appendChild(option); });
        const triggerRender = () => { const activeFilter = document.querySelector('#settlements-tabs .tab-button.active')?.dataset.filter || 'recent'; renderInvoiceList(activeFilter); };
        supplierFilterInput.addEventListener('input', debounce(triggerRender, 300));
        paymentMethodFilter.addEventListener('change', triggerRender);
    };

    const showInvoiceItemsModal = (invoice) => {
        if (!invoice) return;
        const itemsHtml = (invoice.items && invoice.items.length > 0) ? invoice.items.map(item => `<tr><td>${item.nazwaTowaru || 'Brak nazwy'}</td><td>${item.asortyment || 'Brak'}</td><td class="align-right">${(item.ilosc || 0).toFixed(3).replace('.', ',')}</td><td class="align-right">${ShoppingCartModule.formatPrice(item.cenaNetto || 0)}</td><td class="align-right">${(item.stawkaVAT || 0).toFixed(0)}%</td><td class="align-right">${ShoppingCartModule.formatPrice(item.cenaBrutto || 0)}</td></tr>`).join('') : '<tr><td colspan="6" class="placeholder" style="text-align: center; padding: 2rem;">Brak pozycji na fakturze.</td></tr>';
        const modalContent = document.createElement('div');
        modalContent.innerHTML = `<table class="items-table"><thead><tr><th>Nazwa Towaru</th><th>Asortyment</th><th class="align-right">Ilość</th><th class="align-right">Cena Netto</th><th class="align-right">VAT</th><th class="align-right">Cena Brutto</th></tr></thead><tbody>${itemsHtml}</tbody></table>`;
        const { modal } = ModalModule.show({ title: `Pozycje na fakturze ${invoice.NumerFaktury}`, icon: 'fas fa-list-ul', customContent: modalContent, size: 'large' });
        modal.classList.add('invoice-items-modal');
    };

    const openPaymentModal = (invoice) => {
        if (!invoice) return;
        const contentHtml = `<div class="payment-modal-invoice-info"><div class="supplier-name">${invoice.NazwaDostawcy}</div><div class="invoice-number">Nr faktury: ${invoice.NumerFaktury}</div></div><div class="payment-modal-summary"><div class="summary-item"><span>Wartość faktury (brutto)</span><strong>${ShoppingCartModule.formatPrice(invoice.KwotaBruttoFaktury)}</strong></div><div class="summary-item"><span>Pozostało do zapłaty</span><strong class="amount-due">${ShoppingCartModule.formatPrice(invoice.KwotaDoZaplaty)}</strong></div></div><div class="payment-modal-form-grid"><div class="payment-modal-form-group"><label for="payment-amount-input">Kwota wpłaty</label><input type="number" id="payment-amount-input" class="input" placeholder="Wprowadź kwotę..." step="0.01" value="${(invoice.KwotaDoZaplaty > 0 ? invoice.KwotaDoZaplaty : '').toFixed(2)}"></div><div class="payment-modal-form-group"><label for="payment-method-select">Forma płatności</label><select id="payment-method-select" class="input"><option>Gotówka</option><option>Karta</option><option>Przelew</option><option>Inna</option></select></div></div><button id="pay-full-amount-btn" class="action-btn secondary-btn" style="width: 100%;">Całość</button>`;
        const { modal, close } = ModalModule.show({ title: "Rejestracja płatności", icon: "fas fa-money-check-alt", customContent: contentHtml, onSave: () => { const amountInput = modal.querySelector('#payment-amount-input'); const methodSelect = modal.querySelector('#payment-method-select'); const amountToPay = parseFloat(amountInput.value.replace(',', '.')); const paymentMethod = methodSelect.value; if (isNaN(amountToPay) || amountToPay <= 0) { NotificationModule.error("Wprowadź prawidłową kwotę większą od zera."); return; } if (amountToPay > invoice.KwotaDoZaplaty + 0.01) { NotificationModule.error("Kwota wpłaty nie może być wyższa niż pozostała do zapłaty."); return; } close(); handlePayment(invoice, amountToPay, paymentMethod); } });
        modal.classList.add('payment-modal');
        modal.querySelector('#pay-full-amount-btn').addEventListener('click', () => { const amountInput = modal.querySelector('#payment-amount-input'); amountInput.value = (invoice.KwotaDoZaplaty || 0).toFixed(2); amountInput.focus(); });
    };

        const handlePayment = async (invoice, amountToPay, paymentMethod) => {
        // Funkcja pomocnicza do zapisu i finalizacji
        const _saveAndFinalizePayment = async (shouldTriggerCashOut = false) => {
            NotificationModule.showLoading("Zapisywanie wpłaty...");
            try {
                const result = await window.electronAPI.saveInvoicePayment({ storeId: invoice.storeId, invoiceId: invoice.id, paymentData: { amount: amountToPay, method: paymentMethod, timestamp: new Date().toISOString(), user: AppState.currentCashier.name } });
                if (!result.success) throw new Error(result.error);
                
                ModalModule.hide();
                NotificationModule.success("Wpłata została zarejestrowana.");

                const invoiceIndex = allInvoices.findIndex(inv => inv.id === invoice.id);
                if (invoiceIndex !== -1) {
                    allInvoices[invoiceIndex].KwotaZaplacona = (allInvoices[invoiceIndex].KwotaZaplacona || 0) + amountToPay;
                    const newAmountDue = allInvoices[invoiceIndex].KwotaDoZaplaty - amountToPay;
                    allInvoices[invoiceIndex].KwotaDoZaplaty = newAmountDue < 0.01 ? 0 : newAmountDue;
                    if (!allInvoices[invoiceIndex].payments) allInvoices[invoiceIndex].payments = [];
                    allInvoices[invoiceIndex].payments.push({ id: result.paymentId, amount: amountToPay, method: paymentMethod, timestamp: new Date().toISOString(), user: AppState.currentCashier.name });
                }
                
                const activeFilter = document.querySelector('#settlements-tabs .tab-button.active')?.dataset.filter || 'recent';
                renderInvoiceList(activeFilter, invoice.id);

                if (shouldTriggerCashOut) {
                    const description = `Zapłata za fakturę: ${invoice.NumerFaktury} od ${invoice.NazwaDostawcy}`;
                    await CashOperationsModule.cashOut(amountToPay, description);
                }
            } catch (error) {
                ModalModule.hide();
                NotificationModule.error(`Nie udało się zapisać wpłaty: ${error.message}`);
            }
        };

        const confirmed = await NotificationModule.confirm(`Czy na pewno chcesz zarejestrować wpłatę w kwocie <strong>${ShoppingCartModule.formatPrice(amountToPay)}</strong> (${paymentMethod})?`, "Potwierdź");
        if (!confirmed.value) return;

        if (paymentMethod.toLowerCase() === 'gotówka') {
            const useTillCash = await NotificationModule.confirm(
                "Czy chcesz pobrać gotówkę z kasy stanowiska?", 
                "Płatność Gotówką", 
                [{ text: "Nie, zarejestruj bez wypłaty", class: "secondary", value: false }, { text: "Tak, z kasy", value: true }]
            );

            if (!useTillCash.confirmed) return; // Użytkownik zamknął modal

            if (useTillCash.value) { // "Tak, z kasy"
                const tillStatus = ShiftManagementModule.calculateTillStatus();
                if (amountToPay > tillStatus.currentCashInTill) {
                    const proceedAnyway = await NotificationModule.confirm(
                        `Brak wystarczającej gotówki w kasie.<br>W kasie jest: <strong>${ShoppingCartModule.formatPrice(tillStatus.currentCashInTill)}</strong>.<br><br>Czy mimo to zarejestrować wpłatę? <br><small>(Operacja wypłaty z kasy nie zostanie zarejestrowana)</small>`,
                        "Niewystarczająca Ilość Gotówki",
                        [{ text: "Anuluj", class: "secondary", value: false }, { text: "Tak, zarejestruj", value: true }]
                    );
                    if (proceedAnyway.value) {
                        await _saveAndFinalizePayment(false); // Zapisz, ale bez wypłaty
                    }
                } else {
                    await _saveAndFinalizePayment(true); // Zapisz i wykonaj wypłatę
                }
            } else { // "Nie, zarejestruj bez wypłaty"
                await _saveAndFinalizePayment(false);
            }
        } else { // Inne metody płatności (Karta, Przelew)
            await _saveAndFinalizePayment(false);
        }
    };
    const handleDeletePayment = async (invoiceId, paymentId) => {
        const invoice = allInvoices.find(inv => inv.id === invoiceId); if (!invoice) return;
        const payment = invoice.payments.find(p => p.id === paymentId); if (!payment) return;
        const confirmed = await NotificationModule.confirm(`Czy na pewno chcesz usunąć wpłatę w kwocie <strong>${ShoppingCartModule.formatPrice(payment.amount)}</strong> z dnia ${new Date(payment.timestamp).toLocaleDateString('pl-PL')}?`, "Potwierdź");
        if (!confirmed.value) return;
        NotificationModule.showLoading("Usuwanie wpłaty...");
        try {
            const result = await window.electronAPI.deleteInvoicePayment({ storeId: invoice.storeId, invoiceId: invoice.id, paymentId: payment.id, amountToReverse: payment.amount });
            if (!result.success) throw new Error(result.error);
            ModalModule.hide();
            NotificationModule.success("Wpłata została usunięta.");
            const invoiceIndex = allInvoices.findIndex(inv => inv.id === invoiceId);
            if (invoiceIndex !== -1) { allInvoices[invoiceIndex].KwotaZaplacona -= payment.amount; allInvoices[invoiceIndex].KwotaDoZaplaty += payment.amount; allInvoices[invoiceIndex].payments = allInvoices[invoiceIndex].payments.filter(p => p.id !== paymentId); }
            const activeFilter = document.querySelector('#settlements-tabs .tab-button.active')?.dataset.filter || 'recent';
            renderInvoiceList(activeFilter, invoice.id);
        } catch (error) {
            ModalModule.hide();
            NotificationModule.error(`Nie udało się usunąć wpłaty: ${error.message}`);
        }
    };
// Plik: rozliczenia.js
// WKLEJ TEN CAŁY BLOK KODU PRZED LINIĄ "return { init, activate };"

    const _openInvoiceEditorModal = (invoice) => {
        const template = document.getElementById('invoice-edit-modal-template');
        if (!template) return;
        const modalContent = document.createElement('div');
        modalContent.innerHTML = template.innerHTML;

        ModalModule.show({
            title: "Edytuj Dane Faktury",
            icon: "fas fa-pen",
            customContent: modalContent,
            onSave: () => _handleSaveInvoiceChanges(invoice),
            saveLabel: "Zapisz Zmiany",
    onShown: () => {
                const modal = document.getElementById('main-modal');
                
                // --- NOWA LOGIKA DLA DOSTAWCY ---
                let selectedSupplier = {
                    nazwa: invoice.NazwaDostawcy,
                    adres: invoice.AdresDostawcy,
                    nip: invoice.NIPDostawcy,
                    numerKonta: invoice.NumerKontaBankowego
                };

                const supplierDisplayInput = modal.querySelector('#edit-invoice-supplier-display');
                const changeSupplierBtn = modal.querySelector('#change-supplier-btn');

                supplierDisplayInput.value = selectedSupplier.nazwa;

                changeSupplierBtn.onclick = () => {
                    _openSupplierSelectorModal(invoice, (newSupplier) => {
                        selectedSupplier = newSupplier;
                        supplierDisplayInput.value = selectedSupplier.nazwa;
                        // Przekazujemy wybranego dostawcę do obiektu do zapisu
                        modal.dataset.selectedSupplier = JSON.stringify(selectedSupplier);
                    });
                };
                
                // Przechowujemy początkowe dane dostawcy
                modal.dataset.selectedSupplier = JSON.stringify(selectedSupplier);
                // --- KONIEC NOWEJ LOGIKI ---

                modal.querySelector('#edit-invoice-payment-method').value = invoice.FormaPlatnosci;
                // === NOWA LOGIKA DLA NOWYCH PÓL ===
                const numberInput = modal.querySelector('#edit-invoice-number');
                const issueDateInput = modal.querySelector('#edit-invoice-issue-date');
                const dueDateInput = modal.querySelector('#edit-invoice-due-date');
                const dueDaysInput = modal.querySelector('#edit-invoice-due-days');

                numberInput.value = invoice.NumerFaktury;
                issueDateInput.value = new Date(invoice.DataWystawienia).toISOString().split('T')[0];
                
                // === NOWA, POPRAWNA LOGIKA IGNORUJĄCA STREFĘ CZASOWĄ ===
                const issueDateUTC = new Date(invoice.DataWystawienia);
                issueDateInput.value = new Date(issueDateUTC.getTime() - (issueDateUTC.getTimezoneOffset() * -60000)).toISOString().split('T')[0];
                
                const dueDateUTC = new Date(invoice.TerminPlatnosciData);
                dueDateInput.value = new Date(dueDateUTC.getTime() - (dueDateUTC.getTimezoneOffset() * -60000)).toISOString().split('T')[0];
                // ========================================================
                
                let issueDate = new Date(invoice.DataWystawienia); // Używamy let zamiast const

                // Ta linia jest teraz w nowym bloku powyżej, ale upewnijmy się, że jest poprawna
                // dueDateInput.value = new Date(invoice.TerminPlatnosciData).toISOString().split('T')[0];
                dueDaysInput.value = invoice.TerminPlatnosciDni;

                dueDateInput.addEventListener('change', () => {
                    const newDueDate = new Date(dueDateInput.value);
                    const diffTime = newDueDate - issueDate;
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                    dueDaysInput.value = diffDays;
                });

                dueDaysInput.addEventListener('change', () => {
                    const newDays = parseInt(dueDaysInput.value, 10);
                    if (!isNaN(newDays)) {
                        const newDueDate = new Date(issueDate);
                        newDueDate.setDate(issueDate.getDate() + newDays);
                        dueDateInput.value = newDueDate.toISOString().split('T')[0];
                    }
                });

                // === NOWA LOGIKA DLA KWOTY ZAPŁACONEJ ===
                const paidAmountInput = modal.querySelector('#edit-invoice-paid-amount');
                const setFullAmountBtn = modal.querySelector('#set-paid-full-amount-btn');

                paidAmountInput.value = (invoice.KwotaZaplacona || 0).toFixed(2);

                setFullAmountBtn.addEventListener('click', () => {
                    paidAmountInput.value = (invoice.KwotaBruttoFaktury || 0).toFixed(2);
                });
                // === KONIEC NOWEJ LOGIKI ===
            }
        });
    };

    const _handleSaveInvoiceChanges = async (invoice) => {
        const modal = document.getElementById('main-modal');
        
        // --- NOWA LOGIKA ODCZYTU DOSTAWCY ---
        const selectedSupplier = JSON.parse(modal.dataset.selectedSupplier || '{}');
        // --- KONIEC NOWEJ LOGIKI ---

        const newInvoiceNumber = modal.querySelector('#edit-invoice-number').value.trim();
        const newIssueDate = new Date(modal.querySelector('#edit-invoice-issue-date').value);
        const newPaymentMethod = modal.querySelector('#edit-invoice-payment-method').value;
        const newDueDate = new Date(modal.querySelector('#edit-invoice-due-date').value);
        const newDueDays = parseInt(modal.querySelector('#edit-invoice-due-days').value, 10);
        const newPaidAmount = parseFloat(modal.querySelector('#edit-invoice-paid-amount').value) || 0;

        // Walidacja kwoty zapłaconej
        if (newPaidAmount < 0 || newPaidAmount > invoice.KwotaBruttoFaktury) {
            NotificationModule.error("Kwota zapłacona nie może być ujemna ani większa od wartości brutto faktury.", "Błąd Walidacji");
            return;
        }

        const newAmountDue = Math.max(0, invoice.KwotaBruttoFaktury - newPaidAmount);

        if (isNaN(newIssueDate.getTime())) {
            NotificationModule.error("Nieprawidłowa data wystawienia.", "Błąd Walidacji");
            return;
        }
        if (!newInvoiceNumber) {
            NotificationModule.error("Numer faktury nie może być pusty.", "Błąd Walidacji");
            return;
        }

        const updatePayload = {
            dostawca: selectedSupplier, // <-- NOWY OBIEKT ZAMIAST POJEDYNCZYCH PÓL
            numerFaktury: newInvoiceNumber,
            dataWystawienia: newIssueDate.toISOString(),
            formaPlatnosci: newPaymentMethod,
            terminPlatnosciData: newDueDate.toISOString(),
            terminPlatnosciDni: newDueDays,
            kwotaZaplacona: newPaidAmount,
            kwotaDoZaplaty: newAmountDue
        };
        NotificationModule.showLoading("Zapisywanie zmian w bazie danych...");

      try {
            const result = await window.electronAPI.updateInvoiceData({
                storeId: invoice.storeId,
                invoiceId: invoice.id,
                updatePayload: updatePayload
            });
            if (!result.success) throw new Error(result.error);

            ModalModule.hide();
            NotificationModule.success("Dane faktury zostały zaktualizowane.");
// Aktualizacja danych w lokalnej pamięci podręcznej
                const invoiceIndex = allInvoices.findIndex(inv => inv.id === invoice.id);
            if (invoiceIndex !== -1) {
                // --- NOWA LOGIKA AKTUALIZACJI DOSTAWCY ---
                allInvoices[invoiceIndex].NazwaDostawcy = selectedSupplier.nazwa;
                allInvoices[invoiceIndex].AdresDostawcy = selectedSupplier.adres;
                allInvoices[invoiceIndex].NIPDostawcy = selectedSupplier.nip;
                allInvoices[invoiceIndex].NumerKontaBankowego = selectedSupplier.numerKonta;
                // --- KONIEC NOWEJ LOGIKI ---
                
                allInvoices[invoiceIndex].NumerFaktury = newInvoiceNumber;
                allInvoices[invoiceIndex].DataWystawienia = newIssueDate.toISOString();
                allInvoices[invoiceIndex].FormaPlatnosci = newPaymentMethod;
                allInvoices[invoiceIndex].TerminPlatnosciData = newDueDate.toISOString();
                allInvoices[invoiceIndex].TerminPlatnosciDni = newDueDays;
                allInvoices[invoiceIndex].KwotaZaplacona = newPaidAmount;
                allInvoices[invoiceIndex].KwotaDoZaplaty = newAmountDue;
            }            
            // Ponowne renderowanie widoku
            const activeFilter = document.querySelector('#settlements-tabs .tab-button.active')?.dataset.filter || 'recent';
            renderInvoiceList(activeFilter, invoice.id);

        } catch (error) {
            ModalModule.hide();
            NotificationModule.error(`Nie udało się zapisać zmian: ${error.message}`);
        }
    };


 const _openSupplierSelectorModal = (currentInvoice, onSupplierSelected) => {
        let allSuppliers = [];

        const modalContent = document.createElement('div');
        modalContent.innerHTML = `
            <div class="modal-content-section" style="padding:0; background:none; border:none;">
                <input type="text" id="supplier-search-input" placeholder="Wyszukaj dostawcę po nazwie lub NIP..." style="width: 100%; font-size: 1.1rem; padding: 0.8em; margin-bottom: 1rem;">
                <div id="supplier-list-container" class="scrollable" style="max-height: 40vh; border: 1px solid var(--border-color); border-radius: var(--border-radius-base);">
                    <p class="placeholder" style="padding: 2rem;"><i class="fas fa-spinner fa-spin"></i> Ładowanie...</p>
                </div>
            </div>
        `;

        ModalModule.show({
            title: "Wybierz Dostawcę",
            icon: "fas fa-truck",
            customContent: modalContent,
            actions: [
                ModalModule.createModalButton("Anuluj", "cancel-supplier", false, "fas fa-times", ModalModule.hide),
                ModalModule.createModalButton("Dodaj Nowego", "add-supplier", false, "fas fa-plus", () => {
                    // Zamknij obecny modal i otwórz formularz dodawania
                    ModalModule.hide();
                    setTimeout(() => _openSupplierFormModal(null, (newSupplier) => {
                        onSupplierSelected(newSupplier);
                    }), 200);
                })
            ],
            onShown: async () => {
                const searchInput = document.getElementById('supplier-search-input');
                const listContainer = document.getElementById('supplier-list-container');
                
                try {
                    const result = await window.electronAPI.getAllSuppliers();
                    if (!result.success) throw new Error(result.error);
                    allSuppliers = result.suppliers;
                    _renderSupplierList(allSuppliers, listContainer, onSupplierSelected);
                } catch (error) {
                    listContainer.innerHTML = `<p class="placeholder error-msg">Błąd ładowania listy: ${error.message}</p>`;
                }

                searchInput.addEventListener('input', () => {
                    const query = searchInput.value.toLowerCase().trim();
                    const filtered = allSuppliers.filter(s => 
                        s.nazwa.toLowerCase().includes(query) || (s.nip && s.nip.includes(query))
                    );
                    _renderSupplierList(filtered, listContainer, onSupplierSelected);
                });

                searchInput.focus();
            }
        });
    };

    const _renderSupplierList = (suppliers, container, onSelect) => {
        if (suppliers.length === 0) {
            container.innerHTML = `<p class="placeholder" style="padding: 2rem;">Brak pasujących dostawców.</p>`;
            return;
        }
        container.innerHTML = suppliers.map(s => `
            <div class="receipt-archive-item" data-supplier-id="${s.id}" style="cursor: pointer;">
                <div>
                    <div class="tx-id">${s.nazwa}</div>
                    <div class="tx-datetime">NIP: ${s.nip || 'Brak'}</div>
                </div>
            </div>
        `).join('');

        container.querySelectorAll('.receipt-archive-item').forEach(item => {
            item.onclick = () => {
                const selectedId = item.dataset.supplierId;
                const selectedSupplier = suppliers.find(s => s.id === selectedId);
                if (selectedSupplier) {
                    onSelect(selectedSupplier);
                    ModalModule.hide();
                }
            };
        });
    };

    const _openSupplierFormModal = (supplier, onSaveCallback) => {
        const isEditing = !!supplier;
        const modalContent = document.createElement('div');
        modalContent.innerHTML = `
            <div class="modal-content-section">
                <label for="supplier-name">Nazwa Dostawcy:</label>
                <input type="text" id="supplier-name" value="${isEditing ? supplier.nazwa : ''}">
                <label for="supplier-address">Adres:</label>
                <input type="text" id="supplier-address" value="${isEditing ? supplier.adres : ''}">
                <label for="supplier-nip">NIP:</label>
                <input type="text" id="supplier-nip" value="${isEditing ? supplier.nip : ''}">
                <label for="supplier-account">Numer konta:</label>
                <input type="text" id="supplier-account" value="${isEditing ? supplier.numerKonta : ''}">
            </div>
        `;

        ModalModule.show({
            title: isEditing ? "Edytuj Dostawcę" : "Dodaj Nowego Dostawcę",
            icon: isEditing ? "fas fa-pen" : "fas fa-plus",
            customContent: modalContent,
            saveLabel: isEditing ? "Zapisz Zmiany" : "Dodaj Dostawcę",
            onSave: async () => {
                const updatedData = {
                    nazwa: document.getElementById('supplier-name').value.trim(),
                    adres: document.getElementById('supplier-address').value.trim(),
                    nip: document.getElementById('supplier-nip').value.trim(),
                    numerKonta: document.getElementById('supplier-account').value.trim()
                };

                if (!updatedData.nazwa) {
                    NotificationModule.error("Nazwa dostawcy jest wymagana.");
                    return;
                }

                try {
                    if (isEditing) {
                        await window.electronAPI.updateSupplier({ supplierId: supplier.id, supplierData: updatedData });
                        onSaveCallback({ ...supplier, ...updatedData });
                    } else {
                        const result = await window.electronAPI.addNewSupplier(updatedData);
                        onSaveCallback({ id: result.id, ...updatedData });
                    }
                    ModalModule.hide();
                } catch (error) {
                    NotificationModule.error(`Błąd zapisu: ${error.message}`);
                }
            }
        });
    };
    return { init, activate };
})();
