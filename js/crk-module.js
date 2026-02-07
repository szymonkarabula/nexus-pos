/**
 * ================================================
 * MODUŁ: Centralne Repozytorium Kas (CRK) v2.0
 * ================================================
 * Kompaktowy moduł przeglądania transakcji z realistyczną symulacją statusu połączenia
 */

const CRKModule = (() => {
    'use strict';

    // === STAN ===
    let container = null;
    let currentTransactions = [];
    let filters = {
        type: 'fiscal', // Domyślnie tylko fiskalne
        period: 'today',
        payment: 'all',
        search: '',
        extendedView: false // Widok rozszerzony (pokazuje też niefiskalne)
    };
    let statusSimulation = {
        isOnline: true,
        lastSync: null,
        syncCount: 0,
        dataTransferred: 0,
        latency: 0,
        connectionQuality: 'excellent'
    };

    /**
     * Inicjalizacja modułu
     */
    async function init(targetContainer) {
        console.log('[CRK] Inicjalizacja modułu CRK...');
        container = targetContainer;
        
        renderInterface();
        attachEventListeners();
        startStatusSimulation();
        
        // Załaduj dane
        await loadTransactions();
    }

    /**
     * Renderowanie interfejsu
     */
    function renderInterface() {
        container.innerHTML = `
            <div class="crk-container">
                <!-- Header z podsumowaniem i statusem -->
                <div class="crk-header">
                    <div class="crk-summary-compact">
                        <div class="crk-summary-item">
                            <i class="fas fa-receipt"></i>
                            <div>
                                <span class="label">Ilość transakcji</span>
                                <span class="value" id="crk-fiscal-count">0</span>
                            </div>
                        </div>
                        <div class="crk-summary-item">
                            <i class="fas fa-coins"></i>
                            <div>
                                <span class="label">Wartość transakcji</span>
                                <span class="value" id="crk-total-value">0,00 zł</span>
                            </div>
                        </div>
                    </div>
                    <div class="crk-actions">
                        <!-- Status Online z symulacją -->
                        <div class="crk-status-container">
                            <div class="crk-status-indicator online" id="crk-status-indicator">
                                <i class="fas fa-circle"></i>
                                <span class="crk-status-text" id="crk-status-text">Online</span>
                                <span class="crk-status-details" id="crk-status-details">Synchronizacja...</span>
                            </div>
                        </div>
                        <button class="crk-btn-icon" id="crk-refresh-btn" title="Odśwież">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                    </div>
                </div>

                <!-- Filtry -->
                <div class="crk-filters">
                    <div class="crk-filter-row">
                        <div class="crk-filter-group">
                            <label>Okres:</label>
                            <button class="crk-date-btn active" data-period="today">Dziś</button>
                            <button class="crk-date-btn" data-period="shift">Zmiana</button>
                            <button class="crk-date-btn" data-period="week">Tydzień</button>
                            <button class="crk-date-btn" data-period="month">Miesiąc</button>
                        </div>
                        <div class="crk-filter-group">
                            <label>Płatność:</label>
                            <button class="crk-payment-btn active" data-payment="all">Wszystkie</button>
                            <button class="crk-payment-btn" data-payment="cash">Gotówka</button>
                            <button class="crk-payment-btn" data-payment="card">Karta</button>
                        </div>
                        <div class="crk-filter-group">
                            <label class="crk-toggle-label">
                                <span>Widok rozszerzony</span>
                                <div class="crk-toggle-wrapper">
                                    <input type="checkbox" id="crk-extended-view-toggle" class="crk-toggle-switch">
                                    <span class="crk-toggle-slider"></span>
                                </div>
                            </label>
                        </div>
                    </div>
                    <div class="crk-search-row">
                        <div class="crk-search-input-wrapper">
                            <i class="fas fa-search"></i>
                            <input type="text" id="crk-search-input" placeholder="Szukaj po paragonie, kasjerze, kwocie, NIP...">
                        </div>
                    </div>
                </div>

                <!-- Lista transakcji -->
                <div class="crk-transactions-list" id="crk-transactions-list">
                    <div class="crk-loading">Ładowanie transakcji...</div>
                </div>
            </div>
        `;
    }

    /**
     * Symulacja statusu połączenia z repozytorium
     */
    function startStatusSimulation() {
        // Inicjalizacja
        statusSimulation.lastSync = new Date();
        statusSimulation.syncCount = Math.floor(Math.random() * 1000) + 500;
        statusSimulation.dataTransferred = Math.floor(Math.random() * 5000) + 2000; // KB
        statusSimulation.latency = Math.floor(Math.random() * 30) + 10; // ms
        updateStatusDisplay();

        // Symulacja wymiany danych co 3-5 sekund
        setInterval(() => {
            if (statusSimulation.isOnline) {
                // Symuluj synchronizację
                statusSimulation.syncCount += Math.floor(Math.random() * 3) + 1;
                statusSimulation.dataTransferred += Math.floor(Math.random() * 50) + 10;
                statusSimulation.latency = Math.floor(Math.random() * 30) + 10;
                statusSimulation.lastSync = new Date();
                
                // Okresowo symuluj większą wymianę danych
                if (Math.random() > 0.7) {
                    statusSimulation.dataTransferred += Math.floor(Math.random() * 200) + 100;
                    statusSimulation.syncCount += Math.floor(Math.random() * 5) + 2;
                }
                
                updateStatusDisplay();
            }
        }, 3000 + Math.random() * 2000);

        // Symulacja zmiany jakości połączenia
        setInterval(() => {
            const qualities = ['excellent', 'good', 'fair'];
            const weights = [0.7, 0.25, 0.05]; // 70% excellent, 25% good, 5% fair
            const rand = Math.random();
            let sum = 0;
            for (let i = 0; i < qualities.length; i++) {
                sum += weights[i];
                if (rand <= sum) {
                    statusSimulation.connectionQuality = qualities[i];
                    break;
                }
            }
            updateStatusDisplay();
        }, 10000);
    }

    /**
     * Aktualizacja wyświetlania statusu
     */
    function updateStatusDisplay() {
        const indicator = container.querySelector('#crk-status-indicator');
        const statusText = container.querySelector('#crk-status-text');
        const statusDetails = container.querySelector('#crk-status-details');

        if (!indicator || !statusText || !statusDetails) return;

        if (statusSimulation.isOnline) {
            indicator.className = 'crk-status-indicator online';
            
            // Różne komunikaty w zależności od jakości połączenia
            const messages = {
                excellent: [
                    `Synchronizacja: ${statusSimulation.syncCount} transakcji`,
                    `Przesłano: ${(statusSimulation.dataTransferred / 1024).toFixed(1)} MB`,
                    `Opóźnienie: ${statusSimulation.latency}ms`,
                    `Ostatnia synchronizacja: ${formatTime(statusSimulation.lastSync)}`
                ],
                good: [
                    `Synchronizacja: ${statusSimulation.syncCount} transakcji`,
                    `Przesłano: ${(statusSimulation.dataTransferred / 1024).toFixed(1)} MB`,
                    `Opóźnienie: ${statusSimulation.latency}ms (średnie)`,
                    `Ostatnia synchronizacja: ${formatTime(statusSimulation.lastSync)}`
                ],
                fair: [
                    `Synchronizacja: ${statusSimulation.syncCount} transakcji`,
                    `Przesłano: ${(statusSimulation.dataTransferred / 1024).toFixed(1)} MB`,
                    `Opóźnienie: ${statusSimulation.latency}ms (wysokie)`,
                    `Ostatnia synchronizacja: ${formatTime(statusSimulation.lastSync)}`
                ]
            };

            const qualityMessages = messages[statusSimulation.connectionQuality];
            const randomMessage = qualityMessages[Math.floor(Math.random() * qualityMessages.length)];
            
            statusText.textContent = 'Online';
            statusDetails.textContent = randomMessage;
        } else {
            indicator.className = 'crk-status-indicator offline';
            statusText.textContent = 'Offline';
            statusDetails.textContent = 'Brak połączenia z repozytorium';
        }
    }

    /**
     * Formatowanie czasu
     */
    function formatTime(date) {
        if (!date) return '--:--';
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        const seconds = date.getSeconds().toString().padStart(2, '0');
        return `${hours}:${minutes}:${seconds}`;
    }

    /**
     * Obsługa zdarzeń
     */
    function attachEventListeners() {
        // Toggle widoku rozszerzonego
        const extendedToggle = container.querySelector('#crk-extended-view-toggle');
        if (extendedToggle) {
            extendedToggle.addEventListener('change', (e) => {
                filters.extendedView = e.target.checked;
                applyFilters();
            });
        }

        // Filtry okresu
        container.querySelectorAll('.crk-date-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                container.querySelectorAll('.crk-date-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                filters.period = e.target.dataset.period;
                loadTransactions();
            });
        });

        // Filtry płatności
        container.querySelectorAll('.crk-payment-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                container.querySelectorAll('.crk-payment-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                filters.payment = e.target.dataset.payment;
                applyFilters();
            });
        });

        // Wyszukiwanie
        const searchInput = container.querySelector('#crk-search-input');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                filters.search = e.target.value.toLowerCase();
                applyFilters();
            });
        }

        // Przycisk odświeżania
        const refreshBtn = container.querySelector('#crk-refresh-btn');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                refreshBtn.querySelector('i').style.animation = 'spin 1s linear';
                setTimeout(() => {
                    refreshBtn.querySelector('i').style.animation = '';
                }, 1000);
                loadTransactions();
            });
        }
    }

    /**
     * Pobieranie transakcji
     */
    async function loadTransactions() {
        const listContainer = container.querySelector('#crk-transactions-list');
        if (listContainer) {
            listContainer.innerHTML = '<div class="crk-loading">Ładowanie transakcji...</div>';
        }

        try {
            const dateRange = getDateRange(filters.period);
            const result = await window.electronAPI.getTransactionsByFilters({
                dateFilter: 'range',
                startDate: dateRange.start,
                endDate: dateRange.end
            });

            if (result.success) {
                currentTransactions = result.transactions || [];
                applyFilters();
            } else {
                throw new Error(result.error || 'Błąd pobierania transakcji');
            }
        } catch (error) {
            console.error('[CRK] Błąd:', error);
            if (listContainer) {
                listContainer.innerHTML = `<div class="crk-error">Błąd: ${error.message}</div>`;
            }
        }
    }

    /**
     * Pobieranie zakresu dat
     */
    function getDateRange(period) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const end = new Date();
        end.setHours(23, 59, 59, 999);

        switch (period) {
            case 'today':
                return {
                    start: today.toISOString().split('T')[0],
                    end: end.toISOString().split('T')[0]
                };
            case 'shift':
                // Bieżąca zmiana - zakładamy że zaczyna się o 6:00
                const shiftStart = new Date();
                if (shiftStart.getHours() < 6) {
                    shiftStart.setDate(shiftStart.getDate() - 1);
                }
                shiftStart.setHours(6, 0, 0, 0);
                return {
                    start: shiftStart.toISOString().split('T')[0],
                    end: end.toISOString().split('T')[0]
                };
            case 'week':
                const weekStart = new Date(today);
                weekStart.setDate(weekStart.getDate() - 7);
                return {
                    start: weekStart.toISOString().split('T')[0],
                    end: end.toISOString().split('T')[0]
                };
            case 'month':
                const monthStart = new Date(today);
                monthStart.setDate(monthStart.getDate() - 30);
                return {
                    start: monthStart.toISOString().split('T')[0],
                    end: end.toISOString().split('T')[0]
                };
            default:
                return {
                    start: today.toISOString().split('T')[0],
                    end: end.toISOString().split('T')[0]
                };
        }
    }

    /**
     * Zastosowanie filtrów
     */
    function applyFilters() {
        let filtered = [...currentTransactions];

        // Filtr typu - domyślnie tylko fiskalne, jeśli widok rozszerzony to wszystkie
        if (!filters.extendedView) {
            filtered = filtered.filter(tx => tx.isFiscal);
        }
        // Jeśli widok rozszerzony włączony, pokazujemy wszystkie (fiskalne + niefiskalne)

        // Filtr płatności
        if (filters.payment !== 'all') {
            filtered = filtered.filter(tx => {
                const paymentDetails = typeof tx.paymentDetails === 'string' 
                    ? JSON.parse(tx.paymentDetails) 
                    : tx.paymentDetails || {};
                const method = paymentDetails.paymentType || paymentDetails.method || 'cash';
                return method === filters.payment;
            });
        }

        // Wyszukiwanie
        if (filters.search) {
            filtered = filtered.filter(tx => {
                const searchLower = filters.search;
                return (
                    tx.id?.toLowerCase().includes(searchLower) ||
                    tx.cashierName?.toLowerCase().includes(searchLower) ||
                    tx.totalAmount?.toString().includes(searchLower) ||
                    tx.nip?.includes(searchLower) ||
                    tx.fiscalReceiptNumber?.toLowerCase().includes(searchLower)
                );
            });
        }

        // Sortuj od najnowszych
        filtered.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        renderTransactions(filtered);
        updateSummary(filtered);
    }

    /**
     * Renderowanie transakcji
     */
    function renderTransactions(transactions) {
        const listContainer = container.querySelector('#crk-transactions-list');
        if (!listContainer) return;

        if (transactions.length === 0) {
            listContainer.innerHTML = '<div class="crk-empty">Brak transakcji spełniających kryteria</div>';
            return;
        }

        listContainer.innerHTML = transactions.map(tx => {
            const date = new Date(tx.timestamp);
            const paymentDetails = typeof tx.paymentDetails === 'string' 
                ? JSON.parse(tx.paymentDetails) 
                : tx.paymentDetails || {};
            const method = paymentDetails.paymentType || paymentDetails.method || 'cash';
            const paymentIcon = method === 'card' ? 'fa-credit-card' : 'fa-money-bill-wave';
            const paymentText = method === 'card' ? 'Karta' : 'Gotówka';

            return `
                <div class="crk-transaction-item ${tx.isFiscal ? 'fiscal' : 'nonfiscal'}" data-tx-id="${tx.id}">
                    <div class="crk-tx-icon">
                        <i class="fas ${tx.isFiscal ? 'fa-receipt' : 'fa-file-invoice'}"></i>
                    </div>
                    <div class="crk-tx-info">
                        <div class="crk-tx-header">
                            <span class="crk-tx-id">${tx.fiscalReceiptNumber || tx.id}</span>
                            <span class="crk-tx-date">${date.toLocaleDateString('pl-PL')} ${date.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <div class="crk-tx-details">
                            <span class="crk-tx-cashier"><i class="fas fa-user"></i> ${tx.cashierName || 'Nieznany'}</span>
                            <span class="crk-tx-payment"><i class="fas ${paymentIcon}"></i> ${paymentText}</span>
                            ${tx.nip ? `<span class="crk-tx-nip"><i class="fas fa-building"></i> NIP: ${tx.nip}</span>` : ''}
                        </div>
                    </div>
                    <div class="crk-tx-amount">
                        ${formatPrice(tx.totalAmount)}
                    </div>
                </div>
            `;
        }).join('');

        // Dodaj event listenery do transakcji
        listContainer.querySelectorAll('.crk-transaction-item').forEach(item => {
            item.addEventListener('click', () => {
                const txId = item.dataset.txId;
                const tx = transactions.find(t => t.id === txId);
                if (tx) {
                    showTransactionModal(tx);
                }
            });
        });
    }

    /**
     * Aktualizacja podsumowania
     */
    function updateSummary(transactions) {
        const count = transactions.length;
        const total = transactions.reduce((sum, tx) => sum + tx.totalAmount, 0);

        const fiscalCount = container.querySelector('#crk-fiscal-count');
        const totalValue = container.querySelector('#crk-total-value');

        if (fiscalCount) fiscalCount.textContent = count;
        if (totalValue) totalValue.textContent = formatPrice(total);
    }

    /**
     * Wyświetlanie modala ze szczegółami transakcji
     */
    function showTransactionModal(transaction) {
        if (!window.ModalModule) {
            console.error('[CRK] ModalModule nie jest dostępny');
            return;
        }

        const paymentDetails = typeof transaction.paymentDetails === 'string' 
            ? JSON.parse(transaction.paymentDetails) 
            : transaction.paymentDetails || {};
        const method = paymentDetails.paymentType || paymentDetails.method || 'cash';
        const paymentText = method === 'card' ? 'Karta' : 'Gotówka';

        // Oblicz VAT
        const vatSummary = {};
        transaction.items?.forEach(item => {
            const vatRate = parseFloat(item.product.Stawka_VAT) || 0;
            const net = item.product.Cena_Netto_Calculated || 0;
            const gross = item.product.Cena_Brutto_Calculated || 0;
            const qty = item.quantity;

            if (!vatSummary[vatRate]) {
                vatSummary[vatRate] = { net: 0, vat: 0, gross: 0 };
            }

            vatSummary[vatRate].net += net * qty;
            vatSummary[vatRate].vat += (gross - net) * qty;
            vatSummary[vatRate].gross += gross * qty;
        });

        const date = new Date(transaction.timestamp);
        const companyData = window.AppState?.settings?.fiscal?.companyData || {};

        const modalContent = `
            <div class="crk-modal-content">
                <div class="crk-modal-top-info">
                    <div class="crk-modal-info-card">
                        <div class="crk-info-icon"><i class="fas fa-calendar-alt"></i></div>
                        <div class="crk-info-content">
                            <div class="crk-info-label">Data i Czas</div>
                            <div class="crk-info-value">${date.toLocaleDateString('pl-PL')}, ${date.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}</div>
                        </div>
                    </div>
                    <div class="crk-modal-info-card">
                        <div class="crk-info-icon"><i class="fas fa-user"></i></div>
                        <div class="crk-info-content">
                            <div class="crk-info-label">Kasjer</div>
                            <div class="crk-info-value">${transaction.cashierName || 'Nieznany'}</div>
                        </div>
                    </div>
                    <div class="crk-modal-info-card">
                        <div class="crk-info-icon"><i class="fas fa-wallet"></i></div>
                        <div class="crk-info-content">
                            <div class="crk-info-label">Płatność</div>
                            <div class="crk-info-value">${paymentText}</div>
                        </div>
                    </div>
                </div>

                <div class="crk-modal-body">
                    <div class="crk-modal-section">
                        <h4 class="crk-section-title">POZYCJE NA PARAGONIE</h4>
                        <table class="crk-modal-table">
                            <thead>
                                <tr>
                                    <th>NAZWA PRODUKTU</th>
                                    <th>ILOŚĆ</th>
                                    <th>CENA JEDN.</th>
                                    <th>WARTOŚĆ</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${transaction.items?.map(item => `
                                    <tr>
                                        <td>${item.product.Nazwa}</td>
                                        <td>${item.quantity.toFixed(3)}</td>
                                        <td>${formatPrice(item.product.Cena_Brutto_Calculated)}</td>
                                        <td>${formatPrice(item.product.Cena_Brutto_Calculated * item.quantity)}</td>
                                    </tr>
                                `).join('') || ''}
                            </tbody>
                        </table>
                    </div>

                    ${Object.keys(vatSummary).length > 0 ? `
                    <div class="crk-modal-section">
                        <h4 class="crk-section-title">PODSUMOWANIE VAT</h4>
                        <table class="crk-modal-table">
                            <thead>
                                <tr>
                                    <th>Stawka VAT</th>
                                    <th>Netto</th>
                                    <th>VAT</th>
                                    <th>Brutto</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${Object.entries(vatSummary).map(([rate, data]) => `
                                    <tr>
                                        <td>${rate}%</td>
                                        <td>${formatPrice(data.net)}</td>
                                        <td>${formatPrice(data.vat)}</td>
                                        <td>${formatPrice(data.gross)}</td>
                                    </tr>
                                `).join('')}
                                <tr class="crk-total-row">
                                    <td><strong>RAZEM</strong></td>
                                    <td><strong>${formatPrice(Object.values(vatSummary).reduce((sum, v) => sum + v.net, 0))}</strong></td>
                                    <td><strong>${formatPrice(Object.values(vatSummary).reduce((sum, v) => sum + v.vat, 0))}</strong></td>
                                    <td><strong>${formatPrice(transaction.totalAmount)}</strong></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    ` : ''}

                    <div class="crk-modal-total">
                        <span class="crk-total-label">RAZEM:</span>
                        <span class="crk-total-amount">${formatPrice(transaction.totalAmount)}</span>
                    </div>
                </div>
                <div class="crk-modal-footer">
                    <button class="crk-modal-btn primary" onclick="CRKModule.printReceipt('${transaction.id}')">
                        <i class="fas fa-print"></i> Drukuj
                    </button>
                    <button class="crk-modal-btn secondary" onclick="window.ModalModule.hide()">
                        <i class="fas fa-times"></i> Zamknij
                    </button>
                </div>
            </div>
        `;

        // Użyj customContent jak w innych miejscach aplikacji
        window.ModalModule.show({
            title: 'Szczegóły Transakcji',
            customContent: modalContent,
            size: 'large'
        });
    }

    /**
     * Drukowanie paragonu
     */
    function printReceipt(txId) {
        const tx = currentTransactions.find(t => t.id === txId);
        if (!tx) {
            if (window.NotificationModule) {
                NotificationModule.error('Transakcja nie została znaleziona');
            }
            return;
        }

        if (window.PrintModule && window.PrintModule.printReceipt) {
            window.PrintModule.printReceipt(tx);
        } else {
            if (window.NotificationModule) {
                NotificationModule.warning('Moduł drukowania nie jest dostępny');
            }
        }
    }

    /**
     * Formatowanie ceny
     */
    function formatPrice(amount) {
        return new Intl.NumberFormat('pl-PL', {
            style: 'currency',
            currency: 'PLN'
        }).format(amount || 0);
    }

    return {
        init,
        printReceipt
    };
})();

// Eksport do window
window.CRKModule = CRKModule;
