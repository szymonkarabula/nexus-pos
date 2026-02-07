// ModuĹ‚ Serwisu Zdalnego (tylko dev mode)
const RemoteServiceModule = (() => {
    let clients = [];
    let currentClientId = null;
    let currentClientName = null;
    let currentStoreId = null;
    let currentStoreName = null;
    let terminalsCache = new Map(); // Cache dla terminali (optymalizacja)
    let terminalDetailsCache = new Map(); // Cache dla szczegĂłĹ‚Ăłw terminali

    async function loadClients() {
        const container = document.getElementById('clients-list-container');
        const emptyState = document.getElementById('clients-empty-state');
        const loading = document.getElementById('clients-loading');
        
        if (!container) return;

        loading.style.display = 'block';
        container.innerHTML = '';
        emptyState.style.display = 'none';

        try {
            // Pobierz wszystkie firmy z Firestore (bez logowania - dostÄ™p do wszystkich)
            const result = await window.electronAPI.remoteAccessGetClients();
            if (result.success && result.clients) {
                clients = result.clients;
                console.log('[RemoteService] Pobrano firm:', clients.length);
                renderClients(clients);
            } else {
                NotificationModule.error(result.error || 'BĹ‚Ä…d pobierania listy firm');
                emptyState.style.display = 'block';
            }
        } catch (error) {
            console.error('[RemoteService] BĹ‚Ä…d:', error);
            NotificationModule.error('Nie udaĹ‚o siÄ™ pobraÄ‡ listy firm');
            emptyState.style.display = 'block';
        } finally {
            loading.style.display = 'none';
        }
    }

    function renderClients(clientsList) {
        const container = document.getElementById('clients-list-container');
        const emptyState = document.getElementById('clients-empty-state');
        
        if (!container) return;

        if (clientsList.length === 0) {
            container.innerHTML = '';
            emptyState.style.display = 'block';
            return;
        }

        emptyState.style.display = 'none';
        
        // Sortuj alfabetycznie
        const sortedClients = [...clientsList].sort((a, b) => {
            return (a.clientName || a.clientId || '').localeCompare(b.clientName || b.clientId || '');
        });
        
        container.innerHTML = sortedClients.map(client => {
            return `
                <div class="client-card" style="background: var(--card-bg); border-radius: 12px; padding: 1.25rem; box-shadow: 0 2px 8px rgba(0,0,0,0.08); border: 1px solid var(--border-color); cursor: pointer;" onclick="RemoteServiceModule.showClientStores('${escapeHtml(client.clientId)}', '${escapeHtml(client.clientName || client.clientId)}')">
                    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.75rem;">
                        <div style="flex: 1; min-width: 0;">
                            <h3 style="margin: 0 0 0.4rem 0; color: var(--text-primary); font-size: 1.1rem; font-weight: 700; display: flex; align-items: center; gap: 0.5rem;">
                                <i class="fas fa-building" style="color: var(--nexus-blue);"></i>
                                <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" id="client-name-${escapeHtml(client.clientId)}">${escapeHtml(client.clientName || client.clientId)}</span>
                                <button onclick="event.stopPropagation(); RemoteServiceModule.editClientName('${escapeHtml(client.clientId)}', '${escapeHtml(client.clientName || client.clientId)}');" style="background: transparent; border: none; color: var(--text-secondary); cursor: pointer; padding: 0.25rem; opacity: 0.6; transition: opacity 0.2s;" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.6'">
                                    <i class="fas fa-edit" style="font-size: 0.75rem;"></i>
                                </button>
                            </h3>
                        </div>
                    </div>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px solid var(--border-color);">
                        <div style="text-align: center;">
                            <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.25rem;">Sklepy</div>
                            <div style="font-size: 1.2rem; font-weight: 700; color: var(--nexus-blue);">${client.storeCount || 0}</div>
                        </div>
                        <div style="text-align: center;">
                            <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.25rem;">Terminale</div>
                            <div style="font-size: 1.2rem; font-weight: 700; color: var(--nexus-teal);">${client.terminalCount || 0}</div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    async function showClientStores(clientId, clientName) {
        currentClientId = clientId;
        
        // PrzeĹ‚Ä…cz widoki - pokaĹĽ widok sklepĂłw
        document.getElementById('remote-service-clients-view').style.display = 'none';
        document.getElementById('remote-service-stores-view').style.display = 'block';
        document.getElementById('remote-service-terminals-view').style.display = 'none';
        
        document.getElementById('selected-client-name').textContent = clientName;
        document.getElementById('selected-client-info').textContent = `Wybierz sklep`;
        
        const loading = document.getElementById('stores-loading');
        const container = document.getElementById('stores-list-container');
        
        if (loading) loading.style.display = 'block';
        if (container) container.innerHTML = '';

        // ZaĹ‚aduj wskaĹşniki utargu firmy
        await loadClientRevenueMetrics(clientId);

        try {
            // Pobierz terminale, a nastÄ™pnie wyodrÄ™bnij unikalne sklepy
            const result = await window.electronAPI.remoteAccessGetClientTerminals(clientId);
            
            if (result.success && result.terminals) {
                // WyodrÄ™bnij unikalne sklepy z terminali
                const storesMap = new Map();
                result.terminals.forEach(term => {
                    if (!storesMap.has(term.storeId)) {
                        storesMap.set(term.storeId, {
                            storeId: term.storeId,
                            storeName: term.storeName || term.storeId
                        });
                    }
                });
                renderStores(Array.from(storesMap.values()), clientId, clientName);
            } else {
                NotificationModule.error(result.error || 'BĹ‚Ä…d pobierania sklepĂłw');
            }
        } catch (error) {
            console.error('[RemoteService] BĹ‚Ä…d:', error);
            NotificationModule.error('Nie udaĹ‚o siÄ™ pobraÄ‡ sklepĂłw');
        } finally {
            if (loading) loading.style.display = 'none';
        }
    }

    // Funkcja pomocnicza do formatowania daty
    function getLocalYYYYMMDD(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    async function loadClientRevenueMetrics(clientId) {
        // Pobierz dane dla dzisiaj lub wybranego okresu
        const startDate = clientRevenueDateRange.start || new Date();
        const endDate = clientRevenueDateRange.end || new Date();
        
        if (!clientRevenueDateRange.start) {
            startDate.setHours(0, 0, 0, 0);
        }
        if (!clientRevenueDateRange.end) {
            endDate.setHours(23, 59, 59, 999);
        }

        const totalValueEl = document.getElementById('client-total-revenue-value');
        const cashValueEl = document.getElementById('client-cash-value');
        const cardValueEl = document.getElementById('client-card-value');
        const fiscalValueEl = document.getElementById('client-fiscal-value');
        const nonFiscalValueEl = document.getElementById('client-nonfiscal-value');
        const fiscalVatEl = document.getElementById('client-fiscal-vat');
        const nonFiscalVatEl = document.getElementById('client-nonfiscal-vat');
        const vatBalanceEl = document.getElementById('client-vat-balance');
        const vatBalanceLabelEl = document.getElementById('client-vat-balance-label');
        const marginValueEl = document.getElementById('client-margin-value');
        const marginPercentageEl = document.getElementById('client-margin-percentage');

        const elements = [totalValueEl, cashValueEl, cardValueEl, fiscalValueEl, nonFiscalValueEl, fiscalVatEl, nonFiscalVatEl, vatBalanceEl, marginValueEl, marginPercentageEl];
        elements.forEach(el => { if(el) el.innerHTML = '<i class="fas fa-spinner fa-spin"></i>' });

        try {
            // Pobierz dane finansowe przez Electron API
            const result = await window.electronAPI.remoteAccessGetClientRevenue(clientId, startDate.toISOString(), endDate.toISOString());
            
            if (result.success && result.data) {
                const data = result.data;
                
                // WyĹ›wietl wskaĹşniki
                if (totalValueEl) totalValueEl.textContent = formatPrice(data.total || 0);
                if (cashValueEl) cashValueEl.textContent = formatPrice(data.cash || 0);
                if (cardValueEl) cardValueEl.textContent = formatPrice(data.card || 0);
                if (fiscalValueEl) fiscalValueEl.textContent = formatPrice(data.fiscal || 0);
                if (nonFiscalValueEl) nonFiscalValueEl.textContent = formatPrice(data.nonFiscal || 0);
                if (fiscalVatEl) fiscalVatEl.textContent = `(VAT: ${formatPrice(data.vatFiscal || 0)})`;
                if (nonFiscalVatEl) nonFiscalVatEl.textContent = `(VAT: ${formatPrice(data.vatNonFiscal || 0)})`;
                
                const vatBalance = (data.vatNonFiscal || 0) - (data.vatFiscal || 0);
                if (vatBalanceEl) {
                    vatBalanceEl.textContent = formatPrice(vatBalance);
                    vatBalanceEl.classList.remove('danger', 'green');
                    vatBalanceEl.classList.add(vatBalance < 0 ? 'danger' : 'green');
                }
                if (vatBalanceLabelEl) vatBalanceLabelEl.textContent = vatBalance < 0 ? 'Przewaga fiskalna' : 'Przewaga niefiskalna';
                
                if (marginValueEl) marginValueEl.textContent = formatPrice(data.marginValue || 0);
                const marginPercentage = data.revenueForMargin > 0 ? ((data.marginValue || 0) / data.revenueForMargin) * 100 : 0;
                if (marginPercentageEl) marginPercentageEl.textContent = `(${marginPercentage.toFixed(2)}%)`;
            } else {
                // JeĹ›li brak danych, wyĹ›wietl zera
                elements.forEach(el => { 
                    if(el && el !== fiscalVatEl && el !== nonFiscalVatEl && el !== vatBalanceLabelEl && el !== marginPercentageEl) {
                        el.textContent = formatPrice(0);
                    }
                });
                if (fiscalVatEl) fiscalVatEl.textContent = '(VAT: 0,00 zĹ‚)';
                if (nonFiscalVatEl) nonFiscalVatEl.textContent = '(VAT: 0,00 zĹ‚)';
                if (vatBalanceEl) {
                    vatBalanceEl.textContent = formatPrice(0);
                    vatBalanceEl.classList.remove('danger', 'green');
                    vatBalanceEl.classList.add('green');
                }
                if (vatBalanceLabelEl) vatBalanceLabelEl.textContent = 'Przewaga niefiskalna';
                if (marginValueEl) marginValueEl.textContent = formatPrice(0);
                if (marginPercentageEl) marginPercentageEl.textContent = '(0.00%)';
            }
        } catch (error) {
            console.error('[RemoteService] BĹ‚Ä…d Ĺ‚adowania wskaĹşnikĂłw utargu:', error);
            elements.forEach(el => { 
                if(el && el !== fiscalVatEl && el !== nonFiscalVatEl && el !== vatBalanceLabelEl && el !== marginPercentageEl) {
                    el.textContent = 'BĹ‚Ä…d';
                }
            });
        }
    }

    // Zmienne do przechowywania wybranego okresu
    let clientRevenueDateRange = { start: null, end: null };
    let storeRevenueDateRange = { start: null, end: null };

    async function loadStoreRevenueMetrics(clientId, storeId) {
        // Pobierz dane dla dzisiaj lub wybranego okresu
        const startDate = storeRevenueDateRange.start || new Date();
        const endDate = storeRevenueDateRange.end || new Date();
        
        if (!storeRevenueDateRange.start) {
            startDate.setHours(0, 0, 0, 0);
        }
        if (!storeRevenueDateRange.end) {
            endDate.setHours(23, 59, 59, 999);
        }

        const totalValueEl = document.getElementById('store-total-revenue-value');
        const cashValueEl = document.getElementById('store-cash-value');
        const cardValueEl = document.getElementById('store-card-value');
        const fiscalValueEl = document.getElementById('store-fiscal-value');
        const nonFiscalValueEl = document.getElementById('store-nonfiscal-value');
        const fiscalVatEl = document.getElementById('store-fiscal-vat');
        const nonFiscalVatEl = document.getElementById('store-nonfiscal-vat');
        const vatBalanceEl = document.getElementById('store-vat-balance');
        const vatBalanceLabelEl = document.getElementById('store-vat-balance-label');
        const marginValueEl = document.getElementById('store-margin-value');
        const marginPercentageEl = document.getElementById('store-margin-percentage');

        const elements = [totalValueEl, cashValueEl, cardValueEl, fiscalValueEl, nonFiscalValueEl, fiscalVatEl, nonFiscalVatEl, vatBalanceEl, marginValueEl, marginPercentageEl];
        elements.forEach(el => { if(el) el.innerHTML = '<i class="fas fa-spinner fa-spin"></i>' });

        try {
            // Pobierz dane finansowe przez Electron API
            const result = await window.electronAPI.remoteAccessGetStoreRevenue(clientId, storeId, startDate.toISOString(), endDate.toISOString());
            
            if (result.success && result.data) {
                const data = result.data;
                
                // WyĹ›wietl wskaĹşniki
                if (totalValueEl) totalValueEl.textContent = formatPrice(data.total || 0);
                if (cashValueEl) cashValueEl.textContent = formatPrice(data.cash || 0);
                if (cardValueEl) cardValueEl.textContent = formatPrice(data.card || 0);
                if (fiscalValueEl) fiscalValueEl.textContent = formatPrice(data.fiscal || 0);
                if (nonFiscalValueEl) nonFiscalValueEl.textContent = formatPrice(data.nonFiscal || 0);
                if (fiscalVatEl) fiscalVatEl.textContent = `(VAT: ${formatPrice(data.vatFiscal || 0)})`;
                if (nonFiscalVatEl) nonFiscalVatEl.textContent = `(VAT: ${formatPrice(data.vatNonFiscal || 0)})`;
                
                const vatBalance = (data.vatNonFiscal || 0) - (data.vatFiscal || 0);
                if (vatBalanceEl) {
                    vatBalanceEl.textContent = formatPrice(vatBalance);
                    vatBalanceEl.classList.remove('danger', 'green');
                    vatBalanceEl.classList.add(vatBalance < 0 ? 'danger' : 'green');
                }
                if (vatBalanceLabelEl) vatBalanceLabelEl.textContent = vatBalance < 0 ? 'Przewaga fiskalna' : 'Przewaga niefiskalna';
                
                if (marginValueEl) marginValueEl.textContent = formatPrice(data.marginValue || 0);
                const marginPercentage = data.revenueForMargin > 0 ? ((data.marginValue || 0) / data.revenueForMargin) * 100 : 0;
                if (marginPercentageEl) marginPercentageEl.textContent = `(${marginPercentage.toFixed(2)}%)`;
            } else {
                // JeĹ›li brak danych, wyĹ›wietl zera
                elements.forEach(el => { 
                    if(el && el !== fiscalVatEl && el !== nonFiscalVatEl && el !== vatBalanceLabelEl && el !== marginPercentageEl) {
                        el.textContent = formatPrice(0);
                    }
                });
                if (fiscalVatEl) fiscalVatEl.textContent = '(VAT: 0,00 zĹ‚)';
                if (nonFiscalVatEl) nonFiscalVatEl.textContent = '(VAT: 0,00 zĹ‚)';
                if (vatBalanceEl) {
                    vatBalanceEl.textContent = formatPrice(0);
                    vatBalanceEl.classList.remove('danger', 'green');
                    vatBalanceEl.classList.add('green');
                }
                if (vatBalanceLabelEl) vatBalanceLabelEl.textContent = 'Przewaga niefiskalna';
                if (marginValueEl) marginValueEl.textContent = formatPrice(0);
                if (marginPercentageEl) marginPercentageEl.textContent = '(0.00%)';
            }
        } catch (error) {
            console.error('[RemoteService] BĹ‚Ä…d Ĺ‚adowania wskaĹşnikĂłw utargu sklepu:', error);
            elements.forEach(el => { 
                if(el && el !== fiscalVatEl && el !== nonFiscalVatEl && el !== vatBalanceLabelEl && el !== marginPercentageEl) {
                    el.textContent = 'BĹ‚Ä…d';
                }
            });
        }
    }

    function showDateRangeModal(type) {
        // type: 'client' lub 'store'
        const isClient = type === 'client';
        const currentRange = isClient ? clientRevenueDateRange : storeRevenueDateRange;
        
        const today = new Date();
        const defaultStart = currentRange.start || new Date(today.getFullYear(), today.getMonth(), 1);
        const defaultEnd = currentRange.end || today;

        const modalHtml = `
            <div class="modal-overlay" id="date-range-modal-overlay" style="position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); z-index: 10000; display: flex; align-items: center; justify-content: center;">
                <div class="modal-dialog" style="background: var(--bg-card); border-radius: 12px; padding: 2rem; max-width: 500px; width: 90%; box-shadow: 0 8px 32px rgba(0,0,0,0.3);">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
                        <h3 style="margin: 0; color: var(--text-primary); font-size: 1.3rem; font-weight: 700;">Wybierz okres</h3>
                        <button id="close-date-range-modal" style="background: transparent; border: none; color: var(--text-secondary); font-size: 1.5rem; cursor: pointer; padding: 0.25rem 0.5rem;">Ă—</button>
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 1rem;">
                        <div>
                            <label style="display: block; margin-bottom: 0.5rem; color: var(--text-secondary); font-size: 0.9rem; font-weight: 600;">Data od:</label>
                            <input type="date" id="date-range-start" class="form-control" value="${defaultStart.toISOString().split('T')[0]}" style="width: 100%; padding: 0.75rem; border: 1px solid var(--border-color); border-radius: 8px; background: var(--bg-main); color: var(--text-primary); font-size: 1rem;">
                        </div>
                        <div>
                            <label style="display: block; margin-bottom: 0.5rem; color: var(--text-secondary); font-size: 0.9rem; font-weight: 600;">Data do:</label>
                            <input type="date" id="date-range-end" class="form-control" value="${defaultEnd.toISOString().split('T')[0]}" style="width: 100%; padding: 0.75rem; border: 1px solid var(--border-color); border-radius: 8px; background: var(--bg-main); color: var(--text-primary); font-size: 1rem;">
                        </div>
                        <div style="display: flex; gap: 0.75rem; margin-top: 0.5rem;">
                            <button id="apply-date-range" style="flex: 1; padding: 0.75rem; background: var(--primary-color); color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 0.95rem;">Zastosuj</button>
                            <button id="reset-date-range" style="padding: 0.75rem 1.5rem; background: var(--bg-accent); color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 0.95rem;">Reset</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // UsuĹ„ istniejÄ…cy modal jeĹ›li istnieje
        const existingModal = document.getElementById('date-range-modal-overlay');
        if (existingModal) existingModal.remove();

        document.body.insertAdjacentHTML('beforeend', modalHtml);

        const overlay = document.getElementById('date-range-modal-overlay');
        const closeBtn = document.getElementById('close-date-range-modal');
        const applyBtn = document.getElementById('apply-date-range');
        const resetBtn = document.getElementById('reset-date-range');

        const closeModal = () => {
            if (overlay) overlay.remove();
        };

        closeBtn.addEventListener('click', closeModal);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });

        applyBtn.addEventListener('click', () => {
            const startInput = document.getElementById('date-range-start');
            const endInput = document.getElementById('date-range-end');
            
            if (startInput && endInput) {
                const start = new Date(startInput.value);
                const end = new Date(endInput.value);
                end.setHours(23, 59, 59, 999);

                if (isClient) {
                    clientRevenueDateRange = { start, end };
                    loadClientRevenueMetrics(currentClientId);
                } else {
                    storeRevenueDateRange = { start, end };
                    if (currentClientId && currentStoreId) {
                        loadStoreRevenueMetrics(currentClientId, currentStoreId);
                    }
                }
            }
            closeModal();
        });

        resetBtn.addEventListener('click', () => {
            if (isClient) {
                clientRevenueDateRange = { start: null, end: null };
                loadClientRevenueMetrics(currentClientId);
            } else {
                storeRevenueDateRange = { start: null, end: null };
                if (currentClientId && currentStoreId) {
                    loadStoreRevenueMetrics(currentClientId, currentStoreId);
                }
            }
            closeModal();
        });
    }

    async function renderStores(storesList, clientId, clientName) {
        const container = document.getElementById('stores-list-container');
        if (!container) return;

        if (storesList.length === 0) {
            container.innerHTML = '<div style="text-align: center; padding: 3rem; color: var(--text-secondary);">Brak sklepĂłw w tej firmie</div>';
            return;
        }

        // Pobierz statusy zmian dla wszystkich sklepĂłw
        const storeStatuses = await Promise.all(storesList.map(async (store) => {
            try {
                const result = await window.electronAPI.remoteAccessGetStoreShiftStatus(clientId, store.storeId);
                return {
                    storeId: store.storeId,
                    hasOpenShift: result.success && result.hasOpenShift === true
                };
            } catch (error) {
                console.error(`[RemoteService] BĹ‚Ä…d pobierania statusu zmiany dla sklepu ${store.storeId}:`, error);
                return { storeId: store.storeId, hasOpenShift: false };
            }
        }));

        const statusMap = new Map(storeStatuses.map(s => [s.storeId, s.hasOpenShift]));

        container.innerHTML = storesList.map(store => {
            const hasOpenShift = statusMap.get(store.storeId) || false;
            return `
                <div class="tile" 
                     data-store-id="${escapeHtml(store.storeId)}"
                     data-store-name="${escapeHtml(store.storeName || store.storeId)}"
                     onclick="RemoteServiceModule.showStoreTerminals('${escapeHtml(clientId)}', '${escapeHtml(clientName)}', '${escapeHtml(store.storeId)}', '${escapeHtml(store.storeName || store.storeId)}')">
                    <div class="tile-content">
                        <i class="fas fa-store"></i>
                        <span class="tile-name">${escapeHtml(store.storeName || store.storeId)}</span>
                        <div class="shift-status" style="margin-top: 0.5rem; font-size: 0.85rem; font-weight: 600; color: ${hasOpenShift ? 'var(--success-color)' : 'var(--danger-color)'};">
                            ${hasOpenShift ? 'Otwarta' : 'ZamkniÄ™ta'}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    async function showStoreTerminals(clientId, clientName, storeId, storeName) {
        // PrzeĹ‚Ä…cz widoki - pokaĹĽ widok terminali
        document.getElementById('remote-service-stores-view').style.display = 'none';
        document.getElementById('remote-service-terminals-view').style.display = 'block';
        
        currentClientId = clientId;
        currentClientName = clientName;
        currentStoreId = storeId;
        currentStoreName = storeName;
        
        document.getElementById('selected-store-name').textContent = storeName;
        document.getElementById('selected-store-info').textContent = `Wybierz terminal`;
        
        const loading = document.getElementById('terminals-loading');
        const container = document.getElementById('terminals-list-container');
        
        if (loading) loading.style.display = 'block';
        if (container) container.innerHTML = '';

        // ZaĹ‚aduj wskaĹşniki utargu sklepu
        await loadStoreRevenueMetrics(clientId, storeId);

        try {
            const cacheKey = `${clientId}_${storeId}`;
            if (terminalsCache.has(cacheKey)) {
                renderTerminals(terminalsCache.get(cacheKey), clientId, storeId);
                if (loading) loading.style.display = 'none';
                return;
            }

            const result = await window.electronAPI.remoteAccessGetClientTerminals(clientId);
            if (result.success && result.terminals) {
                // Filtruj terminale dla wybranego sklepu
                const storeTerminals = result.terminals.filter(t => t.storeId === storeId);
                terminalsCache.set(cacheKey, storeTerminals);
                renderTerminals(storeTerminals, clientId, storeId);
            } else {
                NotificationModule.error(result.error || 'BĹ‚Ä…d pobierania terminali');
            }
        } catch (error) {
            console.error('[RemoteService] BĹ‚Ä…d:', error);
            NotificationModule.error('Nie udaĹ‚o siÄ™ pobraÄ‡ terminali');
        } finally {
            if (loading) loading.style.display = 'none';
        }
    }

    function renderTerminals(terminalsList, clientId, storeId) {
        const container = document.getElementById('terminals-list-container');
        if (!container) return;

        if (terminalsList.length === 0) {
            container.innerHTML = '<div style="text-align: center; padding: 3rem; color: var(--text-secondary);">Brak terminali w tym sklepie</div>';
            return;
        }

        // Sortuj: online najpierw, potem alfabetycznie
        const sorted = [...terminalsList].sort((a, b) => {
            if (a.rustdeskEnabled !== b.rustdeskEnabled) return b.rustdeskEnabled ? 1 : -1;
            return (a.terminalName || '').localeCompare(b.terminalName || '');
        });

        container.innerHTML = sorted.map(terminal => {
            const statusClass = terminal.rustdeskEnabled ? 'status-online' : 'status-offline';
            const statusIcon = terminal.rustdeskEnabled ? 'fa-check-circle' : 'fa-times-circle';
            const statusText = terminal.rustdeskEnabled ? 'Online' : 'Offline';
            
            return `
                <div class="tile" 
                     data-terminal-id="${escapeHtml(terminal.terminalId)}"
                     data-terminal-name="${escapeHtml(terminal.terminalName || terminal.terminalId)}"
                     onclick="RemoteServiceModule.listenToTerminal('${escapeHtml(clientId)}', '${escapeHtml(storeId)}', '${escapeHtml(terminal.terminalId)}', '${escapeHtml(terminal.terminalName || terminal.terminalId)}')">
                    <div class="tile-content">
                        <i class="fas fa-desktop"></i>
                        <span class="tile-name">${escapeHtml(terminal.terminalName || terminal.terminalId)}</span>
                        <div class="${statusClass}" style="margin-top: 0.5rem; padding: 0.25rem 0.6rem; border-radius: 20px; font-size: 0.75rem; display: inline-flex; align-items: center; gap: 0.3rem; white-space: nowrap;">
                            <i class="fas ${statusIcon}"></i>
                            <span>${statusText}</span>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    async function showTerminalDetails(terminal) {
        const modal = document.getElementById('terminal-details-modal');
        const titleEl = document.getElementById('terminal-details-title');
        const contentEl = document.getElementById('terminal-details-content');
        
        if (!modal || !titleEl || !contentEl) return;

        // PokaĹĽ modal
        modal.style.display = 'block';
        titleEl.textContent = `${terminal.terminalName} - ${terminal.storeName}`;
        contentEl.innerHTML = '<div style="text-align: center; padding: 2rem;"><i class="fas fa-spinner fa-spin"></i> Ĺadowanie szczegĂłĹ‚Ăłw...</div>';

        const cacheKey = `${terminal.clientId}_${terminal.storeId}_${terminal.terminalId}`;
        let details = null;

        // SprawdĹş cache
        if (terminalDetailsCache.has(cacheKey)) {
            details = terminalDetailsCache.get(cacheKey);
            renderTerminalDetailsModal(terminal, details);
        } else {
            try {
                const result = await window.electronAPI.remoteAccessGetTerminalDetails({
                    clientId: terminal.clientId,
                    storeId: terminal.storeId,
                    terminalId: terminal.terminalId
                });

                if (result.success) {
                    terminalDetailsCache.set(cacheKey, result.details);
                    details = result.details;
                    renderTerminalDetailsModal(terminal, details);
                } else {
                    contentEl.innerHTML = `<div style="text-align: center; padding: 2rem; color: var(--text-secondary);">Brak danych: ${result.error || 'Nieznany bĹ‚Ä…d'}</div>`;
                }
            } catch (error) {
                console.error('[RemoteService] BĹ‚Ä…d pobierania szczegĂłĹ‚Ăłw:', error);
                contentEl.innerHTML = `<div style="text-align: center; padding: 2rem; color: var(--text-error);">BĹ‚Ä…d Ĺ‚adowania szczegĂłĹ‚Ăłw</div>`;
            }
        }
    }

    function renderTerminalDetailsModal(terminal, details) {
        const contentEl = document.getElementById('terminal-details-content');
        if (!contentEl) return;

        const shift = details.shiftData;
        const stats = details.dailyStats || {};
        const settings = details.settings || {};
        const terminalData = details.terminalData || {};
        const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0,00 zĹ‚" : parseFloat(val).toFixed(2).replace('.', ',') + ' zĹ‚');

        let shiftStatus = 'ZamkniÄ™ta';
        let shiftStatusColor = '#9e9e9e';
        let shiftInfo = '';
        if (shift && shift.isOpen) {
            shiftStatus = 'Otwarta';
            shiftStatusColor = '#4caf50';
            const startTime = shift.startTime ? new Date(shift.startTime).toLocaleString('pl-PL') : 'Nieznana';
            shiftInfo = `RozpoczÄ™ta: ${startTime}`;
        }

        const rustdeskStatus = terminal.rustdeskEnabled ? 'Aktywny' : 'Nieaktywny';
        const rustdeskStatusColor = terminal.rustdeskEnabled ? '#4caf50' : '#9e9e9e';

        contentEl.innerHTML = `
            <div style="display: grid; gap: 1.5rem;">
                <!-- Status i podstawowe info -->
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem;">
                    <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px; border-left: 3px solid ${shiftStatusColor};">
                        <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.5rem; font-weight: 600;">Status zmiany</div>
                        <div style="font-size: 1.1rem; font-weight: 700; color: ${shiftStatusColor};">${shiftStatus}</div>
                        ${shiftInfo ? `<div style="font-size: 0.75rem; color: var(--text-secondary); margin-top: 0.25rem;">${shiftInfo}</div>` : ''}
                    </div>
                    <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px; border-left: 3px solid var(--nexus-blue);">
                        <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.5rem; font-weight: 600;">Utarg dzisiaj</div>
                        <div style="font-size: 1.1rem; font-weight: 700; color: var(--text-primary);">${formatPrice(stats.revenue || 0)}</div>
                        <div style="font-size: 0.75rem; color: var(--text-secondary); margin-top: 0.25rem;">${stats.transactions || 0} transakcji</div>
                    </div>
                    <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px; border-left: 3px solid ${rustdeskStatusColor};">
                        <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.5rem; font-weight: 600;">Status RustDesk</div>
                        <div style="font-size: 1.1rem; font-weight: 700; color: ${rustdeskStatusColor};">${rustdeskStatus}</div>
                        ${terminal.rustdeskId ? `<div style="font-size: 0.75rem; color: var(--text-secondary); margin-top: 0.25rem; font-family: monospace;">ID: ${escapeHtml(terminal.rustdeskId)}</div>` : ''}
                    </div>
                </div>

                ${shift && shift.isOpen ? `
                    <div style="padding: 1rem; background: rgba(76, 175, 80, 0.1); border-radius: 8px; border-left: 3px solid #4caf50;">
                        <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.5rem; font-weight: 600;">GotĂłwka w kasie</div>
                        <div style="font-size: 1.3rem; font-weight: 700; color: var(--nexus-green);">${formatPrice(shift.openingBalance || 0)}</div>
                        ${shift.totalSalesValue ? `<div style="font-size: 0.85rem; color: var(--text-secondary); margin-top: 0.5rem;">SprzedaĹĽ w zmianie: ${formatPrice(shift.totalSalesValue)}</div>` : ''}
                    </div>
                ` : ''}

                <!-- Informacje RustDesk -->
                <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px;">
                    <div style="font-size: 0.9rem; font-weight: 600; color: var(--text-primary); margin-bottom: 0.75rem;">
                        <i class="fas fa-network-wired" style="margin-right: 0.5rem;"></i>PoĹ‚Ä…czenie zdalne
                    </div>
                    ${terminal.rustdeskId ? `
                        <div style="margin-bottom: 1rem;">
                            <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.25rem;">ID RustDesk:</div>
                            <div style="font-family: 'Courier New', monospace; color: var(--text-primary); font-weight: 600; font-size: 1rem; padding: 0.5rem; background: var(--card-bg); border-radius: 4px;">${escapeHtml(terminal.rustdeskId)}</div>
                        </div>
                        <button 
                            class="action-button" 
                            style="width: 100%; padding: 0.75rem; font-size: 1rem; font-weight: 600;"
                            ${!terminal.rustdeskEnabled ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : ''}
                            onclick="RemoteServiceModule.connectToClient('${escapeHtml(terminal.terminalId)}', '${escapeHtml(terminal.rustdeskId || '')}'); document.getElementById('terminal-details-modal').style.display='none';"
                        >
                            <i class="fas fa-plug"></i> 
                            ${terminal.rustdeskEnabled ? 'PoĹ‚Ä…cz siÄ™ zdalnie' : 'RustDesk niedostÄ™pny'}
                        </button>
                    ` : `
                        <div style="padding: 1rem; background: rgba(158, 158, 158, 0.1); border-radius: 6px; text-align: center; color: var(--text-secondary);">
                            <i class="fas fa-exclamation-circle" style="margin-right: 0.5rem;"></i>
                            RustDesk nie jest skonfigurowany dla tego terminala
                        </div>
                    `}
                </div>

                <!-- Ustawienia terminala -->
                ${Object.keys(settings).length > 0 ? `
                    <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px;">
                        <div style="font-size: 0.9rem; font-weight: 600; color: var(--text-primary); margin-bottom: 0.75rem;">
                            <i class="fas fa-cog" style="margin-right: 0.5rem;"></i>Ustawienia terminala
                        </div>
                        <div style="font-size: 0.85rem; color: var(--text-secondary); font-family: monospace; max-height: 200px; overflow-y: auto;">
                            <pre style="margin: 0; white-space: pre-wrap; word-wrap: break-word;">${escapeHtml(JSON.stringify(settings, null, 2))}</pre>
                        </div>
                    </div>
                ` : ''}

                <!-- Statystyki pĹ‚atnoĹ›ci -->
                ${stats.cash !== undefined || stats.card !== undefined ? `
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                        <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px; border-left: 3px solid var(--nexus-green);">
                            <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.5rem; font-weight: 600;">GotĂłwka dzisiaj</div>
                            <div style="font-size: 1.1rem; font-weight: 700; color: var(--nexus-green);">${formatPrice(stats.cash || 0)}</div>
                        </div>
                        <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px; border-left: 3px solid var(--nexus-blue);">
                            <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 0.5rem; font-weight: 600;">Karta dzisiaj</div>
                            <div style="font-size: 1.1rem; font-weight: 700; color: var(--nexus-blue);">${formatPrice(stats.card || 0)}</div>
                        </div>
                    </div>
                ` : ''}

                <!-- Raporty -->
                ${details.reports && details.reports.length > 0 ? `
                    <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px;">
                        <div style="font-size: 0.9rem; font-weight: 600; color: var(--text-primary); margin-bottom: 0.75rem;">
                            <i class="fas fa-file-alt" style="margin-right: 0.5rem;"></i>Ostatnie raporty (${details.reports.length})
                        </div>
                        <div style="max-height: 200px; overflow-y: auto;">
                            ${details.reports.map(report => `
                                <div style="padding: 0.5rem; margin-bottom: 0.5rem; background: var(--card-bg); border-radius: 4px; border-left: 3px solid var(--nexus-orange);">
                                    <div style="font-size: 0.85rem; font-weight: 600; color: var(--text-primary);">${escapeHtml(report.type || 'Brak typu')}</div>
                                    <div style="font-size: 0.75rem; color: var(--text-secondary);">${report.timestamp ? new Date(report.timestamp).toLocaleString('pl-PL') : 'Brak daty'}</div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                <!-- Ostatnie transakcje -->
                ${details.recentTransactions && details.recentTransactions.length > 0 ? `
                    <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px;">
                        <div style="font-size: 0.9rem; font-weight: 600; color: var(--text-primary); margin-bottom: 0.75rem;">
                            <i class="fas fa-receipt" style="margin-right: 0.5rem;"></i>Ostatnie transakcje (${details.recentTransactions.length})
                        </div>
                        <div style="max-height: 200px; overflow-y: auto;">
                            ${details.recentTransactions.map(tx => `
                                <div style="padding: 0.5rem; margin-bottom: 0.5rem; background: var(--card-bg); border-radius: 4px; border-left: 3px solid var(--nexus-teal);">
                                    <div style="display: flex; justify-content: space-between; align-items: center;">
                                        <div>
                                            <div style="font-size: 0.85rem; font-weight: 600; color: var(--text-primary);">${formatPrice(tx.totalAmount || 0)}</div>
                                            <div style="font-size: 0.75rem; color: var(--text-secondary);">${tx.timestamp ? new Date(tx.timestamp).toLocaleString('pl-PL') : 'Brak daty'}</div>
                                        </div>
                                        <div style="font-size: 0.75rem; color: var(--text-secondary);">
                                            ${tx.paymentMethod || 'Nieznana'} â€˘ ${tx.itemsCount || 0} pozycji
                                        </div>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}

                <!-- Dane sklepu i klienta -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                    ${details.storeData ? `
                        <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px;">
                            <div style="font-size: 0.9rem; font-weight: 600; color: var(--text-primary); margin-bottom: 0.75rem;">
                                <i class="fas fa-store" style="margin-right: 0.5rem;"></i>Dane sklepu
                            </div>
                            <div style="font-size: 0.85rem; color: var(--text-secondary);">
                                <div style="margin-bottom: 0.5rem;"><strong>Nazwa:</strong> ${escapeHtml(details.storeData.storeName || details.storeData.name || terminal.storeId)}</div>
                                <div style="margin-bottom: 0.5rem;"><strong>ID:</strong> ${escapeHtml(terminal.storeId)}</div>
                                ${details.storeData.address ? `<div style="margin-bottom: 0.5rem;"><strong>Adres:</strong> ${escapeHtml(details.storeData.address)}</div>` : ''}
                            </div>
                        </div>
                    ` : ''}
                    ${details.clientData ? `
                        <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px;">
                            <div style="font-size: 0.9rem; font-weight: 600; color: var(--text-primary); margin-bottom: 0.75rem;">
                                <i class="fas fa-building" style="margin-right: 0.5rem;"></i>Dane klienta
                            </div>
                            <div style="font-size: 0.85rem; color: var(--text-secondary);">
                                <div style="margin-bottom: 0.5rem;"><strong>Nazwa:</strong> ${escapeHtml(details.clientData.name || details.clientData.clientName || terminal.clientId)}</div>
                                <div style="margin-bottom: 0.5rem;"><strong>ID:</strong> ${escapeHtml(terminal.clientId)}</div>
                            </div>
                        </div>
                    ` : ''}
                </div>

                <!-- Dane terminala z Firestore -->
                <div style="padding: 1rem; background: var(--bg-secondary); border-radius: 8px;">
                    <div style="font-size: 0.9rem; font-weight: 600; color: var(--text-primary); margin-bottom: 0.75rem;">
                        <i class="fas fa-database" style="margin-right: 0.5rem;"></i>Wszystkie dane terminala z Firestore
                    </div>
                    <div style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 1rem;">
                        <div style="margin-bottom: 0.5rem;"><strong>ID Terminala:</strong> ${escapeHtml(terminal.terminalId)}</div>
                        <div style="margin-bottom: 0.5rem;"><strong>Nazwa:</strong> ${escapeHtml(terminalData.terminalName || terminalData.name || 'Brak')}</div>
                        <div style="margin-bottom: 0.5rem;"><strong>ID Sklepu:</strong> ${escapeHtml(terminal.storeId)}</div>
                        <div style="margin-bottom: 0.5rem;"><strong>ID Klienta:</strong> ${escapeHtml(terminal.clientId)}</div>
                        ${terminal.lastSeen ? `<div style="margin-bottom: 0.5rem;"><strong>Ostatnio widziany:</strong> ${new Date(terminal.lastSeen).toLocaleString('pl-PL')}</div>` : ''}
                        ${details.printJobsCount !== undefined ? `<div style="margin-bottom: 0.5rem;"><strong>Zadania drukowania:</strong> ${details.printJobsCount}</div>` : ''}
                        ${details.remoteCommandsCount !== undefined ? `<div style="margin-bottom: 0.5rem;"><strong>Polecenia zdalne:</strong> ${details.remoteCommandsCount}</div>` : ''}
                    </div>
                    <details style="margin-top: 1rem;">
                        <summary style="cursor: pointer; color: var(--nexus-blue); font-weight: 600; margin-bottom: 0.5rem;">PokaĹĽ peĹ‚ne dane JSON</summary>
                        <div style="font-size: 0.75rem; font-family: monospace; color: var(--text-secondary); max-height: 300px; overflow-y: auto; padding: 0.75rem; background: var(--card-bg); border-radius: 4px; margin-top: 0.5rem;">
                            <pre style="margin: 0; white-space: pre-wrap; word-wrap: break-word;">${escapeHtml(JSON.stringify(terminalData, null, 2))}</pre>
                        </div>
                    </details>
                </div>
            </div>
        `;
    }

    function closeTerminalDetailsModal() {
        const modal = document.getElementById('terminal-details-modal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    async function editClientName(clientId, currentName) {
        const newName = await NotificationModule.prompt(
            'Edytuj nazwÄ™ firmy',
            'WprowadĹş nowÄ… nazwÄ™:',
            currentName
        );

        if (newName && newName.value && newName.value.trim() !== currentName) {
            try {
                const result = await window.electronAPI.remoteAccessUpdateClientName({
                    clientId: clientId,
                    newName: newName.value.trim()
                });

                if (result.success) {
                    NotificationModule.success('Nazwa firmy zostaĹ‚a zaktualizowana');
                    // Zaktualizuj w UI
                    const nameEl = document.getElementById(`client-name-${clientId}`);
                    if (nameEl) nameEl.textContent = newName.value.trim();
                    // Zaktualizuj w cache
                    const client = clients.find(c => c.clientId === clientId);
                    if (client) client.clientName = newName.value.trim();
                } else {
                    NotificationModule.error(result.error || 'Nie udaĹ‚o siÄ™ zaktualizowaÄ‡ nazwy');
                }
            } catch (error) {
                console.error('[RemoteService] BĹ‚Ä…d edycji:', error);
                NotificationModule.error('BĹ‚Ä…d podczas aktualizacji nazwy');
            }
        }
    }

    function backToClients() {
        document.getElementById('remote-service-clients-view').style.display = 'block';
        document.getElementById('remote-service-stores-view').style.display = 'none';
        document.getElementById('remote-service-terminals-view').style.display = 'none';
        document.getElementById('terminal-details-container').style.display = 'none';
        currentClientId = null;
    }

    function backToStores() {
        document.getElementById('remote-service-stores-view').style.display = 'block';
        document.getElementById('remote-service-terminals-view').style.display = 'none';
        document.getElementById('terminal-details-container').style.display = 'none';
    }

    // === GLOBALNE ZMIENNE DLA FUNKCJI listenToTerminal ===
    let unsubscribeLiveStatus = () => {};
    let unsubscribeShift = () => {};
    let unsubscribeTransactions = () => {};
    let unsubscribeReports = () => {};
    let allTransactions = [];
    let allReports = [];
    let currentlyDisplayedData = null;
    let currentViewMode = 'live';
    let activePaymentFilters = new Set(['cash', 'card', 'eur', 'usd', 'nip']);

    // === FUNKCJE POMOCNICZE ===
    const formatPrice = (val, currency = 'zĹ‚') => {
        return currency === 'zĹ‚' 
            ? (parseFloat(val) || 0).toFixed(2).replace('.', ',') + ' zĹ‚' 
            : `${(parseFloat(val) || 0).toFixed(2)} ${currency}`;
    };
    
    const formatFullDateTime = (isoString) => {
        return isoString 
            ? new Date(isoString).toLocaleString('pl-PL', { 
                day: '2-digit', 
                month: '2-digit', 
                year: 'numeric', 
                hour: '2-digit', 
                minute: '2-digit' 
            }) 
            : '---';
    };
    
    const formatTimeOnly = (isoString) => {
        return isoString 
            ? new Date(isoString).toLocaleTimeString('pl-PL', { 
                hour: '2-digit', 
                minute: '2-digit' 
            }) 
            : '---';
    };

    function getDateRange(rangeType) {
        const now = new Date();
        const start = new Date(now);
        const end = new Date(now);
        
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);

        switch (rangeType) {
            case 'all_time':
                start.setFullYear(2020, 0, 1);
                break;
            case 'today':
                break;
            case 'yesterday':
                start.setDate(start.getDate() - 1);
                end.setDate(end.getDate() - 1);
                break;
            case 'this_week':
                const dayOfWeek = now.getDay();
                const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
                start.setDate(diff);
                end.setDate(start.getDate() + 6);
                break;
            case 'last_week':
                const lastWeekStart = new Date();
                const day = lastWeekStart.getDay();
                const diffToMonday = lastWeekStart.getDate() - day + (day === 0 ? -6 : 1);
                lastWeekStart.setDate(diffToMonday);
                start.setDate(lastWeekStart.getDate() - 7);
                end.setDate(start.getDate() + 6);
                break;
            case 'this_month':
                start.setDate(1);
                end.setMonth(end.getMonth() + 1);
                end.setDate(0);
                break;
            case 'last_month':
                const lastMonthEnd = new Date();
                lastMonthEnd.setDate(1);
                lastMonthEnd.setDate(lastMonthEnd.getDate() - 1);
                end.setTime(lastMonthEnd.getTime());
                end.setHours(23, 59, 59, 999);
                start.setTime(end.getTime());
                start.setDate(1);
                start.setHours(0, 0, 0, 0);
                break;
            case 'quarterly':
                const quarter = Math.floor(now.getMonth() / 3);
                start.setMonth(quarter * 3, 1);
                end.setMonth(start.getMonth() + 3, 0);
                break;
            case 'half_yearly':
                const half = Math.floor(now.getMonth() / 6);
                start.setMonth(half * 6, 1);
                end.setMonth(start.getMonth() + 6, 0);
                break;
            case 'yearly':
                start.setMonth(0, 1);
                end.setMonth(11, 31);
                break;
        }
        return { start, end };
    }

    function showToast(message, type = 'success', duration = 3000) {
        if (typeof NotificationModule !== 'undefined') {
            if (type === 'success') NotificationModule.success(message);
            else if (type === 'error') NotificationModule.error(message);
            else NotificationModule.info(message);
        } else {
            console.log(`[Toast ${type}]:`, message);
        }
    }

    function createModal(title, content) {
        const modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.innerHTML = `
            <div class="modal-dialog" style="max-width: 800px;">
                <div class="modal-header">
                    <h3>${title}</h3>
                    <button class="close-btn">&times;</button>
                </div>
                <div class="receipt-modal-content modal-form">
                    ${typeof content === 'string' ? content : ''}
                </div>
            </div>`;

        if (content instanceof HTMLElement) {
            const contentContainer = modal.querySelector('.receipt-modal-content.modal-form');
            contentContainer.innerHTML = '';
            contentContainer.appendChild(content);
        }

        document.body.appendChild(modal);

        const close = () => modal.remove();
        modal.querySelector('.close-btn').onclick = close;
        modal.onclick = (e) => { if (e.target === modal) close(); };
        
        return { modal, close };
    }

    function calculateTillStatus(shift) {
        if (!shift || !Array.isArray(shift.cashMovements)) {
            return { currentCashInTill: 0 };
        }
        const { cashMovements, cashSalesTotal, openingBalance } = shift;
        const inSum = cashMovements.filter(m => m.type === 'in').reduce((s, m) => s + (m.amount || 0), 0);
        const outSum = cashMovements.filter(m => m.type === 'out').reduce((s, m) => s + (m.amount || 0), 0);
        const totalCashInAfterOpening = inSum - (openingBalance || 0);
        return { 
            currentCashInTill: (openingBalance || 0) + totalCashInAfterOpening - outSum + (cashSalesTotal || 0) 
        };
    }

    function unsubscribeShiftDataListeners() {
        if (typeof unsubscribeLiveStatus === 'function') unsubscribeLiveStatus();
        if (typeof unsubscribeShift === 'function') unsubscribeShift();
        if (typeof unsubscribeTransactions === 'function') unsubscribeTransactions();
        if (typeof unsubscribeReports === 'function') unsubscribeReports();
        unsubscribeLiveStatus = () => {};
        unsubscribeShift = () => {};
        unsubscribeTransactions = () => {};
        unsubscribeReports = () => {};
    }

    function unsubscribeAll() {
        unsubscribeShiftDataListeners();
    }

    function listenToTerminal(clientId, storeId, terminalId, terminalName) {
        // Ukryj wszystkie widoki wyboru
        document.getElementById('remote-service-clients-view').style.display = 'none';
        document.getElementById('remote-service-stores-view').style.display = 'none';
        document.getElementById('remote-service-terminals-view').style.display = 'none';
        
        // PokaĹĽ kontener szczegĂłĹ‚Ăłw terminala
        const terminalContainer = document.getElementById('terminal-details-container');
        if (!terminalContainer) {
            console.error('[RemoteService] Nie znaleziono terminal-details-container');
            return;
        }

        terminalContainer.style.display = 'block';
        document.getElementById('terminal-details-header').textContent = `Status Terminala: ${terminalName}`;
        
        // Resetowanie filtrĂłw do stanu domyĹ›lnego
        activePaymentFilters = new Set(['cash', 'card', 'eur', 'usd', 'nip']);
        document.querySelectorAll('#transaction-payment-filters input[type="checkbox"]').forEach(cb => {
            cb.checked = true;
            if (cb.dataset.paymentFilter) {
                activePaymentFilters.add(cb.dataset.paymentFilter);
            }
        });

        // Zatrzymanie starych nasĹ‚uchiwaczy
        if (terminalContainer.unsubscribeFiscalListener) {
            terminalContainer.unsubscribeFiscalListener();
            delete terminalContainer.unsubscribeFiscalListener;
        }
        unsubscribeAll();
        
        // Resetowanie stanu dla nowego widoku
        let historicalShiftsInRange = [];
        let currentRange = { start: null, end: null };

        // Referencje do elementĂłw UI
        const shiftStatusEl = document.getElementById('shift-status');
        const shiftCashierEl = document.getElementById('shift-cashier');
        const shiftStartTimeEl = document.getElementById('shift-start-time');
        const shiftDurationEl = document.getElementById('shift-duration');
        const shiftOpeningBalanceEl = document.getElementById('shift-opening-balance');
        const dailyShiftReportCountEl = document.getElementById('daily-shift-report-count');
        const dailyZReportCountEl = document.getElementById('daily-z-report-count');
        const maxReceiptValueEl = document.getElementById('max-receipt-value');
        const minReceiptValueEl = document.getElementById('min-receipt-value');
        const maxReceiptPreviewBtn = document.getElementById('max-receipt-preview-btn');
        const minReceiptPreviewBtn = document.getElementById('min-receipt-preview-btn');
        const shiftTotalSalesEl = document.getElementById('shift-total-sales');
        const shiftCashSalesEl = document.getElementById('shift-cash-sales');
        const shiftCardSalesEl = document.getElementById('shift-card-sales');
        const shiftEurSalesEl = document.getElementById('shift-eur-sales');
        const shiftUsdSalesEl = document.getElementById('shift-usd-sales');
        const cashInTillEl = document.getElementById('cash-in-till');
        const shiftTransactionsCountEl = document.getElementById('shift-transactions-count');
        const liveRevenueEl = document.getElementById('live-revenue');
        const viewLiveCartBtn = document.getElementById('view-live-cart-btn');
        const shiftVoidedReceiptsEl = document.getElementById('shift-voided-receipts');
        const shiftVoidedItemsEl = document.getElementById('shift-voided-items');
        const shiftClearedCartsEl = document.getElementById('shift-cleared-carts');
        const shiftDiscountsEl = document.getElementById('shift-discounts');
        const shiftSurchargesEl = document.getElementById('shift-surcharges');
        const fiscalCard = document.querySelector('.fiscal-status-card');
        
        const basePath = `clients/${clientId}/stores/${storeId}/terminals/${terminalId}`;
        terminalContainer.dataset.basePath = basePath;
        const dateRangeWrapper = document.getElementById('date-range-selector-wrapper');
        if (dateRangeWrapper) dateRangeWrapper.style.display = 'block';

        // === NASĹUCHIWANIE NA USTAWIENIA FISKALNE ===
        // TODO: DostosowaÄ‡ do Electron API
        // terminalContainer.unsubscribeFiscalListener = db.doc(`${basePath}/settings/fiscal`).onSnapshot(doc => {
        //     const fiscalData = doc.data();
        //     _renderFiscalCardWithModals(fiscalData, basePath);
        // }, err => {
        //     console.error("BĹ‚Ä…d nasĹ‚uchiwania na ustawienia fiskalne:", err);
        // });

        // === OBSĹUGA KLIKNIÄÄ† W KONTENERZE TERMINALA ===
        if (terminalContainer._handleActionsListener) {
            terminalContainer.removeEventListener('click', terminalContainer._handleActionsListener);
        }

        terminalContainer._handleActionsListener = function(e) {
            const button = e.target.closest('button');
            if (!button || !button.id) return;
            
            switch(button.id) {
                case 'view-live-cart-btn': {
                    const cartDataString = button.dataset.cartData;
                    const cartItems = cartDataString ? JSON.parse(cartDataString) : [];
                    showLiveCartModal(cartItems);
                    break;
                }
                case 'view-voided-receipts-btn':
                    showCorrectiveActionModal('voidedReceipts', basePath);
                    break;
                case 'view-voided-items-btn':
                    showCorrectiveActionModal('voidedItems', basePath);
                    break;
                case 'view-cleared-carts-btn':
                    showCorrectiveActionModal('clearedCarts', basePath);
                    break;
                case 'max-receipt-preview-btn':
                case 'min-receipt-preview-btn':
                    if (button.dataset.txId) showReceiptModal(button.dataset.txId, basePath);
                    break;
            }
        };
        terminalContainer.addEventListener('click', terminalContainer._handleActionsListener);

        // === INICJALIZACJA KALENDARZA I ZAKĹADEK ===
        const customDateRangePicker = document.getElementById('custom-date-range-picker');
        const customRangeBtn = dateRangeWrapper ? dateRangeWrapper.querySelector('[data-range="custom"]') : null;

        // TODO: Inicjalizacja flatpickr (jeĹ›li dostÄ™pny)
        // const flatpickrInstance = flatpickr(customDateRangePicker, { ... });

        // === OBSĹUGA ZAKĹADEK DAT ===
        if (dateRangeWrapper) {
            dateRangeWrapper.querySelectorAll('.tab-button').forEach(button => {
                button.onclick = () => {
                    const rangeType = button.dataset.range;
                    if (rangeType === 'custom') {
                        // TODO: Inicjalizacja flatpickr
                        // flatpickrInstance.open();
                        return;
                    }
                    
                    resetUIForClosedShift();
                    dateRangeWrapper.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
                    button.classList.add('active');
                    
                    if (rangeType === 'live') {
                        currentRange = { start: null, end: null };
                        currentViewMode = 'live';
                        loadLiveShiftData(basePath);
                    } else {
                        const { start, end } = getDateRange(rangeType);
                        currentRange = { start, end };
                        currentViewMode = 'historical_range';
                        loadAndDisplayDataForRange(basePath, start, end);
                    }
                };
            });
        }

        // === OBSĹUGA FILTRĂ“W TRANSAKCJI ===
        const transactionTabs = document.querySelector('.transactions-card .tabs');
        if (transactionTabs) {
            transactionTabs.querySelectorAll('.tab-button').forEach(button => {
                button.onclick = () => {
                    transactionTabs.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
                    button.classList.add('active');
                    renderTransactions();
                };
            });
        }

        // === OBSĹUGA CHECKBOXĂ“W FILTRĂ“W PĹATNOĹšCI ===
        const paymentFilters = document.getElementById('transaction-payment-filters');
        if (paymentFilters) {
            paymentFilters.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
                checkbox.addEventListener('change', () => {
                    if (checkbox.checked) {
                        activePaymentFilters.add(checkbox.dataset.paymentFilter);
                    } else {
                        activePaymentFilters.delete(checkbox.dataset.paymentFilter);
                    }
                    renderTransactions();
                });
            });
        }

        // === URUCHOMIENIE DOMYĹšLNEGO WIDOKU ===
        if (dateRangeWrapper) {
            const liveBtn = dateRangeWrapper.querySelector('[data-range="live"]');
            if (liveBtn) {
                // Uruchom bez wywoĹ‚ywania powiadomieĹ„
                currentRange = { start: null, end: null };
                currentViewMode = 'live';
                resetUIForClosedShift();
                dateRangeWrapper.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
                liveBtn.classList.add('active');
                loadLiveShiftData(basePath);
            }
        }
    }

    // === FUNKCJE POMOCNICZE DLA listenToTerminal ===
    
    function resetUIForClosedShift() {
        const shiftStatusEl = document.getElementById('shift-status');
        const shiftCashierEl = document.getElementById('shift-cashier');
        const shiftStartTimeEl = document.getElementById('shift-start-time');
        const shiftDurationEl = document.getElementById('shift-duration');
        const shiftOpeningBalanceEl = document.getElementById('shift-opening-balance');
        const dailyShiftReportCountEl = document.getElementById('daily-shift-report-count');
        const dailyZReportCountEl = document.getElementById('daily-z-report-count');
        const maxReceiptValueEl = document.getElementById('max-receipt-value');
        const minReceiptValueEl = document.getElementById('min-receipt-value');
        const maxReceiptPreviewBtn = document.getElementById('max-receipt-preview-btn');
        const minReceiptPreviewBtn = document.getElementById('min-receipt-preview-btn');
        const shiftTotalSalesEl = document.getElementById('shift-total-sales');
        const shiftCashSalesEl = document.getElementById('shift-cash-sales');
        const shiftCardSalesEl = document.getElementById('shift-card-sales');
        const shiftEurSalesEl = document.getElementById('shift-eur-sales');
        const shiftUsdSalesEl = document.getElementById('shift-usd-sales');
        const cashInTillEl = document.getElementById('cash-in-till');
        const shiftTransactionsCountEl = document.getElementById('shift-transactions-count');
        const liveRevenueEl = document.getElementById('live-revenue');
        const shiftVoidedReceiptsEl = document.getElementById('shift-voided-receipts');
        const shiftVoidedItemsEl = document.getElementById('shift-voided-items');
        const shiftClearedCartsEl = document.getElementById('shift-cleared-carts');
        const shiftDiscountsEl = document.getElementById('shift-discounts');
        const shiftSurchargesEl = document.getElementById('shift-surcharges');

        if (shiftStatusEl) {
            shiftStatusEl.innerHTML = 'ZAMKNIÄTA';
            shiftStatusEl.className = 'value closed';
        }
        if (shiftCashierEl) shiftCashierEl.innerHTML = '---';
        if (shiftStartTimeEl) shiftStartTimeEl.textContent = '---';
        if (shiftDurationEl) shiftDurationEl.textContent = '---';
        if (shiftOpeningBalanceEl) shiftOpeningBalanceEl.textContent = '---';
        if (dailyShiftReportCountEl) dailyShiftReportCountEl.textContent = '0';
        if (dailyZReportCountEl) dailyZReportCountEl.textContent = '0';
        if (maxReceiptValueEl) maxReceiptValueEl.textContent = '---';
        if (minReceiptValueEl) minReceiptValueEl.textContent = '---';
        if (maxReceiptPreviewBtn) maxReceiptPreviewBtn.disabled = true;
        if (minReceiptPreviewBtn) minReceiptPreviewBtn.disabled = true;
        if (shiftTotalSalesEl) shiftTotalSalesEl.textContent = formatPrice(0);
        if (shiftCashSalesEl) shiftCashSalesEl.textContent = formatPrice(0);
        if (shiftCardSalesEl) shiftCardSalesEl.textContent = formatPrice(0);
        if (shiftEurSalesEl) shiftEurSalesEl.textContent = formatPrice(0, 'â‚¬');
        if (shiftUsdSalesEl) shiftUsdSalesEl.textContent = formatPrice(0, '$');
        if (document.getElementById('shift-fiscal-sales')) document.getElementById('shift-fiscal-sales').textContent = formatPrice(0);
        if (document.getElementById('shift-nonfiscal-sales')) document.getElementById('shift-nonfiscal-sales').textContent = formatPrice(0);
        if (cashInTillEl) cashInTillEl.textContent = formatPrice(0);
        if (shiftTransactionsCountEl) shiftTransactionsCountEl.textContent = '0';
        if (liveRevenueEl) liveRevenueEl.textContent = formatPrice(0);
        [shiftVoidedReceiptsEl, shiftVoidedItemsEl, shiftClearedCartsEl, shiftDiscountsEl, shiftSurchargesEl].forEach(el => {
            if(el) el.textContent = '0 (0,00 zĹ‚)';
        });
        
        const dailyShiftRow = document.getElementById('daily-shift-report-count')?.closest('.summary-info-row');
        const dailyZRow = document.getElementById('daily-z-report-count')?.closest('.summary-info-row');
        const archivalRow = document.getElementById('archival-shift-report-row');
        if (dailyShiftRow) dailyShiftRow.style.display = 'flex';
        if (dailyZRow) dailyZRow.style.display = 'flex';
        if (archivalRow) archivalRow.style.display = 'none';

        renderCashMovements([]);
        allTransactions = [];
        renderTransactions();
    }

    function renderCashMovements(movementsArray) {
        const movementsContainer = document.getElementById('cash-movements-list-container');
        if (!movementsContainer) return;

        const movements = (movementsArray || []).filter(m => m.note !== 'Saldo poczÄ…tkowe');

        if (movements.length > 0) {
            movements.sort((a, b) => new Date(b.time) - new Date(a.time));
            
            const totalIn = movements.filter(m => m.type === 'in').reduce((sum, m) => sum + m.amount, 0);
            const totalOut = movements.filter(m => m.type === 'out').reduce((sum, m) => sum + m.amount, 0);

            const summaryHtml = `
                <tfoot>
                    <tr>
                        <td colspan="2" class="summary-label">WpĹ‚aty (Ĺ‚Ä…cznie):</td>
                        <td class="summary-value in">+ ${formatPrice(totalIn)}</td>
                    </tr>
                    <tr>
                        <td colspan="2" class="summary-label">WypĹ‚aty (Ĺ‚Ä…cznie):</td>
                        <td class="summary-value out">- ${formatPrice(totalOut)}</td>
                    </tr>
                </tfoot>
            `;

            const tableHtml = '<table id="cash-movements-list"><tbody>' + movements.map(m => `
                <tr>
                    <td class="movement-time">${formatTimeOnly(m.time)}</td>
                    <td class="movement-note">${m.note || (m.type === 'in' ? 'WpĹ‚ata' : 'WypĹ‚ata')}</td>
                    <td class="movement-amount ${m.type === 'in' ? 'in' : 'out'}">
                        ${m.type === 'in' ? '+' : '-'} ${formatPrice(m.amount)}
                    </td>
                </tr>
            `).join('') + '</tbody>' + summaryHtml + '</table>';

            movementsContainer.innerHTML = tableHtml;
        } else {
            movementsContainer.innerHTML = '<p class="placeholder" style="text-align: center; padding: 1rem;">Brak ruchĂłw gotĂłwkowych na tej zmianie.</p>';
        }
    }

    function renderTransactions() {
        const transactionsListContainer = document.getElementById('transactions-list-container');
        if (!transactionsListContainer) return;

        const transactionTabs = document.querySelector('.transactions-card .tabs');
        const currentFilter = transactionTabs?.querySelector('.tab-button.active')?.dataset.filter || 'all';

        const filtered = allTransactions.filter(tx => {
            const tabFilterMatch = (currentFilter === 'all') ||
                                   (currentFilter === 'fiscal' && tx.isFiscal !== false) ||
                                   (currentFilter === 'non-fiscal' && tx.isFiscal === false);

            if (!tabFilterMatch) return false;

            if (activePaymentFilters.size === 0) return true;

            for (const filter of activePaymentFilters) {
                if (filter === 'nip' && tx.nip) return true;
                if (tx.paymentDetails) {
                    const pd = tx.paymentDetails;
                    if (filter === pd.paymentType) return true;
                    if (pd.paymentType === 'mix' && Array.isArray(pd.methods) && pd.methods.some(m => m.type === filter)) return true;
                }
            }
            return false;
        });

        filtered.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        if (filtered.length === 0) {
            transactionsListContainer.innerHTML = '<p style="text-align:center; padding: 2.5rem; color: var(--text-secondary);">Brak transakcji dla wybranego filtra.</p>';
            return;
        }

        transactionsListContainer.innerHTML = '<div class="transactions-list">' + filtered.map(tx => {
            const iconClass = tx.isFiscal !== false ? 'fas fa-receipt' : 'fas fa-file-alt';
            const iconBgClass = tx.isFiscal !== false ? 'fiscal' : 'non-fiscal';
            const title = tx.isFiscal !== false ? 'Transakcja fiskalna' : 'Transakcja niefiskalna';
            const d = new Date(tx.timestamp);
            const dateStr = d.toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' });
            const timeStr = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

            return `
                <div class="transaction-row">
                    <div class="transaction-icon ${iconBgClass}" title="${title}">
                        <i class="${iconClass}"></i>
                    </div>
                    <div class="transaction-details">
                        <div class="transaction-timestamp">${dateStr}<br>${timeStr}</div>
                    </div>
                    <div class="transaction-amount">${formatPrice(tx.totalAmount)}</div>
                    <div class="transaction-action">
                        <button class="action-button" data-tx-id="${tx.id}" title="PokaĹĽ szczegĂłĹ‚y">
                            <i class="fas fa-chevron-right"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('') + '</div>';

        // ObsĹ‚uga klikniÄ™Ä‡ w transakcje
        transactionsListContainer.querySelectorAll('.action-button').forEach(btn => {
            btn.onclick = () => {
                const txId = btn.dataset.txId;
                const terminalContainer = document.getElementById('terminal-details-container');
                const basePath = terminalContainer?.dataset.basePath;
                if (txId && basePath) {
                    showReceiptModal(txId, basePath);
                }
            };
        });
    }

    function showLiveCartModal(cartItems) {
        const existingModal = document.querySelector('.live-cart-modal');
        if (existingModal) existingModal.remove();

        let itemsHtml = '';
        if (Array.isArray(cartItems) && cartItems.length > 0) {
            itemsHtml = cartItems.map(item => `
                <tr>
                    <td class="item-name">${item.name || 'Brak nazwy'}</td>
                    <td class="align-right">${(item.quantity || 0).toFixed(3)}</td>
                    <td class="align-right">${formatPrice(item.price || 0)}</td>
                    <td class="align-right">${formatPrice((item.quantity || 0) * (item.price || 0))}</td>
                </tr>`).join('');
        } else {
            itemsHtml = '<tr><td colspan="4" style="text-align: center; padding: 2rem; color: var(--text-secondary);">Koszyk jest pusty</td></tr>';
        }

        const totalValue = Array.isArray(cartItems) ? cartItems.reduce((sum, item) => sum + ((item.quantity || 0) * (item.price || 0)), 0) : 0;

        const modal = document.createElement('div');
        modal.className = 'modal-overlay live-cart-modal';
        modal.innerHTML = `
            <div class="modal-dialog">
                <div class="modal-header">
                    <h3><i class="fas fa-shopping-basket" style="margin-right: 0.5em;"></i> PodglÄ…d Koszyka na Ĺ»ywo</h3>
                    <button class="close-btn">&times;</button>
                </div>
                <div class="receipt-modal-content">
                    <table class="receipt-items-table">
                        <thead>
                            <tr>
                                <th>Nazwa produktu</th>
                                <th class="align-right">IloĹ›Ä‡</th>
                                <th class="align-right">Cena jedn.</th>
                                <th class="align-right">WartoĹ›Ä‡</th>
                            </tr>
                        </thead>
                        <tbody>${itemsHtml}</tbody>
                    </table>
                </div>
                <div class="receipt-total-section">
                    <div class="total-label">SUMA KOSZYKA:</div>
                    <div class="total-value">${formatPrice(totalValue)}</div>
                </div>
            </div>`;
        
        document.body.appendChild(modal);
        const close = () => modal.remove();
        modal.querySelector('.close-btn').onclick = close;
        modal.onclick = (e) => { if (e.target === modal) close(); };
    }

    async function showReceiptModal(txId, basePath) {
        try {
            // TODO: Pobierz transakcjÄ™ przez Electron API
            // const result = await window.electronAPI.firestoreGetDocument(`${basePath}/transactions/${txId}`);
            // if (result.success && result.data) {
            //     const tx = result.data;
            //     // Renderuj modal z szczegĂłĹ‚ami paragonu
            // }
            // UsuniÄ™to powiadomienie - funkcja bÄ™dzie dostÄ™pna po implementacji
            console.log('[RemoteService] PodglÄ…d paragonu - funkcja w przygotowaniu');
        } catch (error) {
            console.error('[RemoteService] BĹ‚Ä…d pobierania paragonu:', error);
            showToast('Nie udaĹ‚o siÄ™ pobraÄ‡ szczegĂłĹ‚Ăłw paragonu', 'error');
        }
    }

    function showCorrectiveActionModal(actionType, basePath) {
        // UsuniÄ™to powiadomienie - funkcja bÄ™dzie dostÄ™pna po implementacji
        console.log(`[RemoteService] PodglÄ…d ${actionType} - funkcja w przygotowaniu`);
    }

    async function loadLiveShiftData(basePath) {
        unsubscribeShiftDataListeners();
        toggleUiForViewMode('live');
        
        // TODO: Implementacja przez Electron API
        // unsubscribeLiveStatus = window.electronAPI.onFirestoreDocumentUpdate(`${basePath}/status/live`, (doc) => {
        //     const liveData = doc || {};
        //     const liveRevenueEl = document.getElementById('live-revenue');
        //     const viewLiveCartBtn = document.getElementById('view-live-cart-btn');
        //     if (liveRevenueEl) liveRevenueEl.textContent = formatPrice(liveData.currentRevenue || 0);
        //     const currentCartItems = liveData.currentCartItems || [];
        //     if (viewLiveCartBtn) {
        //         viewLiveCartBtn.disabled = currentCartItems.length === 0;
        //         viewLiveCartBtn.dataset.cartData = JSON.stringify(currentCartItems);
        //     }
        // });

        // UsuniÄ™to powiadomienie, aby nie pojawiaĹ‚o siÄ™ co chwilÄ™
    }

    async function loadAndDisplayDataForRange(basePath, startDate, endDate) {
        unsubscribeShiftDataListeners();
        toggleUiForViewMode('historical_range');
        resetUIForClosedShift();
        
        // TODO: Implementacja przez Electron API
        // const reportsResult = await window.electronAPI.firestoreQueryCollection(`${basePath}/reports`, {
        //     where: [
        //         ['type', '==', 'ZamkniÄ™cie Zmiany'],
        //         ['timestamp', '>=', startDate.toISOString()],
        //         ['timestamp', '<=', endDate.toISOString()]
        //     ],
        //     orderBy: [['timestamp', 'asc']]
        // });
        
        // UsuniÄ™to powiadomienia, aby nie pojawiaĹ‚y siÄ™ co chwilÄ™
        // FunkcjonalnoĹ›Ä‡ bÄ™dzie dostÄ™pna po implementacji Electron API
    }

    function toggleUiForViewMode(viewMode) {
        const isRange = viewMode === 'historical_range';
        const isLive = viewMode === 'live';
        const toggleFiscalBtn = document.getElementById('toggle-fiscal-card-btn');
        const fiscalCard = document.querySelector('.fiscal-status-card');
        const cashInTillContainer = document.querySelector('#cash-in-till')?.closest('.stat-group-item');
        const liveCartContainer = document.querySelector('#live-revenue')?.closest('.stat-group-item');
        
        if (toggleFiscalBtn) toggleFiscalBtn.style.display = isLive ? 'block' : 'none';
        if (fiscalCard && fiscalCard.style.display !== 'none' && !isLive) {
            fiscalCard.style.display = 'none';
        }
        if (cashInTillContainer) cashInTillContainer.style.display = isRange ? 'none' : 'flex';
        if (liveCartContainer) liveCartContainer.style.display = isLive ? 'flex' : 'none';
    }

    function aggregateDataForRange(shifts, transactions) {
        const aggregated = {
            isOpen: false,
            startTime: shifts.length > 0 ? shifts[0].startTime : null,
            endTime: shifts.length > 0 ? shifts[shifts.length - 1].endTime : null,
            cashierName: "Wiele zmian",
            totalSalesValue: 0,
            cashSalesTotal: 0,
            cardSalesTotal: 0,
            eurSalesTotal: 0,
            usdSalesTotal: 0,
            transactionsCount: 0,
            openingBalance: 0,
            voidedReceipts: { count: 0, totalValue: 0 },
            voidedItems: { count: 0, totalValue: 0 },
            clearedCarts: { count: 0, totalValue: 0 },
            discounts: { items: 0, cart: 0, count: 0 },
            surcharges: { items: 0, cart: 0, count: 0 },
            drawerOpenings: 0,
            cashMovements: [],
            maxReceipt: { value: 0, id: null },
            minReceipt: { value: Infinity, id: null }
        };

        shifts.forEach((shift, index) => {
            if (index === 0) aggregated.openingBalance = shift.openingBalance || 0;
            aggregated.totalSalesValue += shift.totalSalesValue || 0;
            aggregated.cashSalesTotal += shift.cashSalesTotal || 0;
            aggregated.cardSalesTotal += shift.cardSalesTotal || 0;
            aggregated.eurSalesTotal += shift.eurSalesTotal || 0;
            aggregated.usdSalesTotal += shift.usdSalesTotal || 0;
            aggregated.transactionsCount += shift.transactionsCount || 0;
            aggregated.voidedReceipts.count += shift.voidedReceipts?.count || 0;
            aggregated.voidedReceipts.totalValue += shift.voidedReceipts?.totalValue || 0;
            aggregated.voidedItems.count += shift.voidedItems?.count || 0;
            aggregated.voidedItems.totalValue += shift.voidedItems?.totalValue || 0;
            aggregated.clearedCarts.count += shift.clearedCarts?.count || 0;
            aggregated.clearedCarts.totalValue += shift.clearedCarts?.totalValue || 0;
            aggregated.discounts.count += shift.discounts?.count || 0;
            aggregated.discounts.items += shift.discounts?.items || 0;
            aggregated.discounts.cart += shift.discounts?.cart || 0;
            aggregated.surcharges.count += shift.surcharges?.count || 0;
            aggregated.surcharges.items += shift.surcharges?.items || 0;
            aggregated.surcharges.cart += shift.surcharges?.cart || 0;
            aggregated.drawerOpenings += shift.drawerOpenings || 0;
            if (Array.isArray(shift.cashMovements)) {
                aggregated.cashMovements.push(...shift.cashMovements);
            }
        });

        if (transactions && transactions.length > 0) {
            transactions.forEach(tx => {
                if (tx.totalAmount > aggregated.maxReceipt.value) {
                    aggregated.maxReceipt = { value: tx.totalAmount, id: tx.id };
                }
                if (tx.totalAmount < aggregated.minReceipt.value) {
                    aggregated.minReceipt = { value: tx.totalAmount, id: tx.id };
                }
            });
        }

        return aggregated;
    }

    function displayShiftData(shiftData, transactionsData, viewMode = 'live', cashCountData = null, previousReportData = null) {
        const data = shiftData || {};
        const transactions = transactionsData || [];
        currentlyDisplayedData = { shift: data, cashCount: cashCountData, previousReport: previousReportData };
        
        const salesSplit = transactions.reduce((acc, tx) => {
            const amount = tx.totalAmount || 0;
            if (tx.isFiscal !== false) {
                acc.fiscal += amount;
            } else {
                acc.nonFiscal += amount;
            }
            return acc;
        }, { fiscal: 0, nonFiscal: 0 });

        const shiftStatusEl = document.getElementById('shift-status');
        const shiftCashierEl = document.getElementById('shift-cashier');
        const shiftStartTimeEl = document.getElementById('shift-start-time');
        const shiftDurationEl = document.getElementById('shift-duration');
        const shiftOpeningBalanceEl = document.getElementById('shift-opening-balance');
        const shiftTotalSalesEl = document.getElementById('shift-total-sales');
        const shiftCashSalesEl = document.getElementById('shift-cash-sales');
        const shiftCardSalesEl = document.getElementById('shift-card-sales');
        const shiftEurSalesEl = document.getElementById('shift-eur-sales');
        const shiftUsdSalesEl = document.getElementById('shift-usd-sales');
        const cashInTillEl = document.getElementById('cash-in-till');
        const shiftTransactionsCountEl = document.getElementById('shift-transactions-count');
        const liveRevenueEl = document.getElementById('live-revenue');
        const shiftVoidedReceiptsEl = document.getElementById('shift-voided-receipts');
        const shiftVoidedItemsEl = document.getElementById('shift-voided-items');
        const shiftClearedCartsEl = document.getElementById('shift-cleared-carts');
        const shiftDiscountsEl = document.getElementById('shift-discounts');
        const shiftSurchargesEl = document.getElementById('shift-surcharges');
        const maxReceiptValueEl = document.getElementById('max-receipt-value');
        const minReceiptValueEl = document.getElementById('min-receipt-value');
        const maxReceiptPreviewBtn = document.getElementById('max-receipt-preview-btn');
        const minReceiptPreviewBtn = document.getElementById('min-receipt-preview-btn');

        switch(viewMode) {
            case 'live':
                if (shiftStatusEl) {
                    shiftStatusEl.textContent = data.isOpen ? 'OTWARTA' : 'ZAMKNIÄTA';
                    shiftStatusEl.className = data.isOpen ? 'value open' : 'value closed';
                }
                if (shiftCashierEl) {
                    shiftCashierEl.innerHTML = `<div class="cashier-label-and-name"><div class="label">Kasjer</div><div class="value">${data.cashierName || 'Brak danych'}</div></div>`;
                }
                break;
            case 'historical_range':
                if (shiftStatusEl) {
                    const startStr = data.startTime ? new Date(data.startTime).toLocaleDateString('pl-PL') : '...';
                    const endStr = data.endTime ? new Date(data.endTime).toLocaleDateString('pl-PL') : '...';
                    shiftStatusEl.innerHTML = `Podsumowanie okresu <br> <b>${startStr} - ${endStr}</b>`;
                    shiftStatusEl.className = 'value';
                }
                if (shiftCashierEl) {
                    shiftCashierEl.innerHTML = `<button id="show-shift-selector-btn" class="preview-button" style="font-size: 1rem; font-weight: 600;">Wybierz zmianÄ™ do wczytania</button>`;
                }
                break;
            case 'historical_single':
                if (shiftStatusEl) {
                    shiftStatusEl.textContent = 'PODGLÄ„D ARCHIWALNY';
                    shiftStatusEl.className = 'value';
                }
                if (shiftCashierEl) {
                    shiftCashierEl.innerHTML = `
                        <div class="cashier-section-wrapper">
                            <div class="historical-actions-top">
                                <button id="change-shift-btn" class="preview-button" title="Wybierz innÄ… zmianÄ™ z tego okresu"><i class="fas fa-exchange-alt"></i> ZmieĹ„</button>
                                <button id="show-period-summary-btn" class="preview-button" title="WrĂłÄ‡ do podsumowania caĹ‚ego okresu"><i class="fas fa-calendar-alt"></i> PokaĹĽ podsumowanie</button>
                            </div>
                            <div class="cashier-label-and-name">
                                <div class="label">Kasjer</div>
                                <div class="value">${data.cashierName || 'Brak danych'}</div>
                            </div>
                        </div>`;
                }
                break;
        }

        const summaryDetailsContainer = document.querySelector('.shift-summary-content > .summary-key-metrics + .summary-info-group');
        if (summaryDetailsContainer) {
            let summaryGroupHtml = '';
            if (viewMode === 'live' || viewMode === 'historical_single') {
                summaryGroupHtml += `<div class="summary-info-row"><span class="label">Otwarcie</span><span class="value">${formatFullDateTime(data.startTime)}</span></div>`;
                if ((viewMode === 'live' && !data.isOpen) || viewMode === 'historical_single') {
                    summaryGroupHtml += `<div class="summary-info-row"><span class="label">ZamkniÄ™cie</span><span class="value">${formatFullDateTime(data.endTime)}</span></div>`;
                }
                const start = data.startTime ? new Date(data.startTime) : null;
                const end = (viewMode === 'live' && data.isOpen) ? new Date() : (data.endTime ? new Date(data.endTime) : null);
                if (start && end) {
                    const diffMs = end - start;
                    const hours = Math.floor(diffMs / 3600000);
                    const minutes = Math.floor((diffMs % 3600000) / 60000);
                    summaryGroupHtml += `<div class="summary-info-row"><span class="label">Czas trwania</span><span class="value">${hours}h ${minutes}m</span></div>`;
                }
                summaryGroupHtml += `<div class="summary-info-row"><span class="label">Saldo otwarcia</span><span class="value">${formatPrice(data.openingBalance || 0)}</span></div>`;
            }
            summaryDetailsContainer.innerHTML = summaryGroupHtml;
            summaryDetailsContainer.style.display = (viewMode === 'live' || viewMode === 'historical_single') ? 'flex' : 'none';
        }

        if (shiftTotalSalesEl) shiftTotalSalesEl.textContent = formatPrice(data.totalSalesValue || 0);
        if (shiftCashSalesEl) shiftCashSalesEl.textContent = formatPrice(data.cashSalesTotal || 0);
        if (shiftCardSalesEl) shiftCardSalesEl.textContent = formatPrice(data.cardSalesTotal || 0);
        if (shiftEurSalesEl) shiftEurSalesEl.textContent = formatPrice(data.eurSalesTotal || 0, 'â‚¬');
        if (shiftUsdSalesEl) shiftUsdSalesEl.textContent = formatPrice(data.usdSalesTotal || 0, '$');
        if (document.getElementById('shift-fiscal-sales')) document.getElementById('shift-fiscal-sales').textContent = formatPrice(salesSplit.fiscal);
        if (document.getElementById('shift-nonfiscal-sales')) document.getElementById('shift-nonfiscal-sales').textContent = formatPrice(salesSplit.nonFiscal);
        if (shiftTransactionsCountEl) shiftTransactionsCountEl.textContent = data.transactionsCount || 0;
        
        const till = calculateTillStatus(data);
        if (cashInTillEl) cashInTillEl.textContent = viewMode !== 'historical_range' ? formatPrice(till.currentCashInTill || 0) : '---';
        
        if (shiftVoidedReceiptsEl) shiftVoidedReceiptsEl.textContent = `${data.voidedReceipts?.count || 0} (${formatPrice(data.voidedReceipts?.totalValue || 0)})`;
        if (shiftVoidedItemsEl) shiftVoidedItemsEl.textContent = `${data.voidedItems?.count || 0} (${formatPrice(data.voidedItems?.totalValue || 0)})`;
        if (shiftClearedCartsEl) shiftClearedCartsEl.textContent = `${data.clearedCarts?.count || 0} (${formatPrice(data.clearedCarts?.totalValue || 0)})`;
        if (shiftDiscountsEl) shiftDiscountsEl.textContent = `${(data.discounts?.count || 0)} (${formatPrice((data.discounts?.items || 0) + (data.discounts?.cart || 0))})`;
        if (shiftSurchargesEl) shiftSurchargesEl.textContent = `${(data.surcharges?.count || 0)} (${formatPrice((data.surcharges?.items || 0) + (data.surcharges?.cart || 0))})`;

        if (maxReceiptValueEl) maxReceiptValueEl.textContent = formatPrice(data.maxReceipt?.value || 0);
        if (minReceiptValueEl) minReceiptValueEl.textContent = (data.minReceipt?.value === Infinity) ? '---' : formatPrice(data.minReceipt?.value || 0);
        
        if (maxReceiptPreviewBtn) {
            maxReceiptPreviewBtn.disabled = !(data.maxReceipt && data.maxReceipt.id);
            if (!maxReceiptPreviewBtn.disabled) maxReceiptPreviewBtn.dataset.txId = data.maxReceipt.id;
        }
        if (minReceiptPreviewBtn) {
            minReceiptPreviewBtn.disabled = !(data.minReceipt && data.minReceipt.id && data.minReceipt.value !== Infinity);
            if (!minReceiptPreviewBtn.disabled) minReceiptPreviewBtn.dataset.txId = data.minReceipt.id;
        }
        
        renderCashMovements(data.cashMovements || []);
        allTransactions = transactions;
        renderTransactions();

        const marginValueEl = document.getElementById('shift-margin-value');
        const marginPercentEl = document.getElementById('shift-margin-percentage');
        const avgItemsEl = document.getElementById('shift-avg-items');

        if (marginValueEl && marginPercentEl && avgItemsEl) {
            marginValueEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            marginPercentEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

            const totalItems = transactions.reduce((sum, tx) => sum + (tx.items ? tx.items.length : 0), 0);
            const transactionCount = data.transactionsCount || transactions.length;
            avgItemsEl.textContent = transactionCount > 0 ? (totalItems / transactionCount).toFixed(2) : '0.00';
            
            // TODO: Obliczanie marĹĽy przez Electron API
            marginValueEl.textContent = '---';
            marginPercentEl.textContent = '---';
        }
    }

    async function connectToClient(terminalId, connectionString) {
        if (!connectionString) {
            NotificationModule.warning('Brak informacji o poĹ‚Ä…czeniu VNC dla tego klienta');
            return;
        }

        try {
            const result = await window.electronAPI.vncConnect(connectionString);
            if (result.success) {
                NotificationModule.success('PoĹ‚Ä…czenie VNC zostaĹ‚o uruchomione');
            } else {
                NotificationModule.error(result.error || 'Nie udaĹ‚o siÄ™ poĹ‚Ä…czyÄ‡ z klientem');
            }
        } catch (error) {
            console.error('[RemoteService] BĹ‚Ä…d poĹ‚Ä…czenia:', error);
            NotificationModule.error('BĹ‚Ä…d podczas Ĺ‚Ä…czenia z klientem');
        }
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    return {
        loadClients,
        showClientStores,
        showStoreTerminals,
        listenToTerminal,
        editClientName,
        backToClients,
        backToStores,
        showTerminalDetails,
        closeTerminalDetailsModal,
        connectToClient,
        showDateRangeModal,
        // Eksportuj zmienne dla event listenerĂłw
        get currentClientId() { return currentClientId; },
        get currentClientName() { return currentClientName; },
        get currentStoreId() { return currentStoreId; },
        get currentStoreName() { return currentStoreName; }
    };
})();

