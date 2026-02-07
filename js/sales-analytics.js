/**
 * ================================================
 * MODUŁ: Analiza Sprzedaży (Sales Analytics) v3.0
 * ================================================
 * Zaawansowany dashboard analityczny z prognozami i dodatkowymi analizami
 */

const SalesAnalyticsModule = (() => {
    'use strict';

    // === STAN ===
    let contextContainer = null;
    let currentTransactions = [];
    let currentStartDate = null;
    let currentEndDate = null;
    let previousPeriodData = null;
    let autoRefreshInterval = null;
    let isViewVisible = false;
    let lastTransactionCount = 0;
    let transactionSavedHandler = null; // Handler dla zdarzenia transaction-saved

    /**
     * Inicjalizacja modułu
     */
    async function init(container) {
        console.log('[SA] Inicjalizacja Analiz Sprzedaży...');
        contextContainer = container;
        
        // Zatrzymaj poprzedni interval jeśli istnieje
        if (autoRefreshInterval) {
            clearInterval(autoRefreshInterval);
            autoRefreshInterval = null;
        }
        
        renderInterface();
        attachEventListeners();
        
        // Domyślnie załaduj dzisiejsze dane
        setToday();
        
        // Rozpocznij automatyczne odświeżanie
        startAutoRefresh();
        
        // Nasłuchuj na widoczność widoku
        observeViewVisibility();
        
        // Nasłuchuj na nowe transakcje
        interceptSaveTransaction();
    }
    
    /**
     * Obserwacja widoczności widoku
     */
    function observeViewVisibility() {
        const checkVisibility = () => {
            const reportsView = document.getElementById('reports-view-sales');
            const wasVisible = isViewVisible;
            isViewVisible = reportsView && reportsView.offsetParent !== null;
            
            // Jeśli widok stał się widoczny, odśwież dane
            if (!wasVisible && isViewVisible && currentStartDate && currentEndDate) {
                console.log('[SA] Widok stał się widoczny, odświeżanie danych...');
                loadData(currentStartDate, currentEndDate);
            }
        };
        
        // Sprawdź od razu
        checkVisibility();
        
        // Sprawdź co sekundę
        setInterval(checkVisibility, 1000);
    }
    
    /**
     * Rozpocznij automatyczne odświeżanie
     */
    function startAutoRefresh() {
        // Odświeżaj co 5 sekund jeśli widok jest widoczny
        autoRefreshInterval = setInterval(() => {
            if (isViewVisible && currentStartDate && currentEndDate) {
                // Sprawdź czy liczba transakcji się zmieniła
                checkForNewTransactions();
            }
        }, 5000); // 5 sekund
    }
    
    /**
     * Sprawdź czy pojawiły się nowe transakcje
     */
    async function checkForNewTransactions() {
        try {
            const result = await window.electronAPI.getTransactionsByFilters({
                dateFilter: 'range',
                startDate: currentStartDate,
                endDate: currentEndDate
            });
            
            if (result.success) {
                const newCount = result.transactions?.length || 0;
                if (newCount !== lastTransactionCount) {
                    console.log('[SA] Wykryto zmiany w transakcjach, odświeżanie...');
                    lastTransactionCount = newCount;
                    loadData(currentStartDate, currentEndDate);
                }
            }
        } catch (error) {
            console.error('[SA] Błąd sprawdzania nowych transakcji:', error);
        }
    }
    
    /**
     * Zatrzymaj automatyczne odświeżanie
     */
    function stopAutoRefresh() {
        if (autoRefreshInterval) {
            clearInterval(autoRefreshInterval);
            autoRefreshInterval = null;
        }
    }
    
    /**
     * Nasłuchiwanie na zapisane transakcje
     * Używa custom event zamiast przechwytywania funkcji (bezpieczniejsze rozwiązanie)
     */
    function interceptSaveTransaction() {
        if (!window.electronAPI) return;
        
        // Sprawdź czy już nie nasłuchujemy
        if (transactionSavedHandler) return;
        
        // Nasłuchuj na zdarzenie transaction-saved
        transactionSavedHandler = (event) => {
            // Jeśli widok analizy jest widoczny, odśwież dane po krótkim opóźnieniu
            if (isViewVisible && currentStartDate && currentEndDate) {
                setTimeout(() => {
                    console.log('[SA] Wykryto nową transakcję, odświeżanie danych...');
                    loadData(currentStartDate, currentEndDate);
                }, 1000); // Opóźnienie 1 sekunda
            }
        };
        
        window.addEventListener('transaction-saved', transactionSavedHandler);
        
        console.log('[SA] Nasłuchiwanie na zapisane transakcje aktywne');
    }

    /**
     * Renderowanie głównego szkieletu - ZWARTY
     */
    function renderInterface() {
        contextContainer.innerHTML = `
            <div class="sa-container-compact">
                <!-- Header - Kompaktowy -->
                <div class="sa-header-compact">
                    <h2><i class="fas fa-chart-line"></i> Analiza Sprzedaży</h2>
                </div>
                
                <!-- Date Controls - Centrowane -->
                <div class="sa-date-controls-center">
                    <input type="date" id="sa-date-from" class="sa-date-input">
                    <span class="sa-date-arrow">→</span>
                    <input type="date" id="sa-date-to" class="sa-date-input">
                    <button id="sa-btn-load" class="sa-btn-compact primary">
                        <i class="fas fa-sync-alt"></i> Generuj
                    </button>
                    <button id="sa-btn-export" class="sa-btn-compact secondary">
                        <i class="fas fa-file-csv"></i>
                    </button>
                </div>

                <!-- Dashboard Grid - Zwarty -->
                <div class="sa-dashboard-compact" id="sa-dashboard">
                    <!-- KPI Cards będą tutaj -->
                </div>
            </div>
        `;
    }

    /**
     * Obsługa zdarzeń
     */
    function attachEventListeners() {
        const btnLoad = contextContainer.querySelector('#sa-btn-load');
        const btnExport = contextContainer.querySelector('#sa-btn-export');
        const dateFrom = contextContainer.querySelector('#sa-date-from');
        const dateTo = contextContainer.querySelector('#sa-date-to');

        btnLoad.addEventListener('click', () => {
            const start = dateFrom.value;
            const end = dateTo.value;
            if (start && end) {
                loadData(start, end);
            } else {
                if (window.NotificationModule) NotificationModule.error('Wybierz zakres dat');
            }
        });

        btnExport.addEventListener('click', () => {
            if (currentTransactions.length > 0) {
                exportToCSV(currentTransactions);
            } else {
                if (window.NotificationModule) NotificationModule.warning('Brak danych do eksportu');
            }
        });
    }

    /**
     * Ustawienie daty na dziś
     */
    function setToday() {
        const today = new Date().toISOString().split('T')[0];
        contextContainer.querySelector('#sa-date-from').value = today;
        contextContainer.querySelector('#sa-date-to').value = today;
        loadData(today, today);
    }

    /**
     * Pobieranie i przetwarzanie danych
     */
    async function loadData(startDate, endDate) {
        currentStartDate = startDate;
        currentEndDate = endDate;

        if (window.NotificationModule) NotificationModule.showLoading("Analizowanie danych...");
        
        try {
            // Pobierz dane dla wybranego okresu
            const result = await window.electronAPI.getTransactionsByFilters({
                dateFilter: 'range',
                startDate: startDate,
                endDate: endDate
            });

            // Pobierz dane dla poprzedniego okresu (do porównania)
            const start = new Date(startDate);
            const end = new Date(endDate);
            const daysDiff = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
            const prevStart = new Date(start);
            prevStart.setDate(prevStart.getDate() - daysDiff);
            const prevEnd = new Date(start);
            prevEnd.setDate(prevEnd.getDate() - 1);

            let prevResult = null;
            try {
                prevResult = await window.electronAPI.getTransactionsByFilters({
                    dateFilter: 'range',
                    startDate: prevStart.toISOString().split('T')[0],
                    endDate: prevEnd.toISOString().split('T')[0]
                });
            } catch (e) {
                console.warn('[SA] Nie udało się pobrać danych poprzedniego okresu');
            }

            if (window.ModalModule) ModalModule.hide();

            if (result.success) {
                currentTransactions = result.transactions || [];
                lastTransactionCount = currentTransactions.length;
                previousPeriodData = prevResult?.success ? prevResult.transactions || [] : null;
                await processAndRenderData(currentTransactions);
            } else {
                throw new Error(result.error);
            }
        } catch (error) {
            console.error('[SA] Błąd:', error);
            if (window.ModalModule) ModalModule.hide();
            if (window.NotificationModule) {
                NotificationModule.error("Błąd pobierania danych: " + error.message);
            }
        }
    }

    /**
     * Przetwarzanie danych i renderowanie dashboardu
     */
    async function processAndRenderData(transactions) {
        const dashboard = contextContainer.querySelector('#sa-dashboard');
        
        // 1. Oblicz podstawowe KPI
        const totalRevenue = transactions.reduce((sum, t) => sum + t.totalAmount, 0);
        const totalOrders = transactions.length;
        const avgTicket = totalOrders > 0 ? totalRevenue / totalOrders : 0;

        // 2. Porównanie z poprzednim okresem
        const prevRevenue = previousPeriodData ? previousPeriodData.reduce((sum, t) => sum + t.totalAmount, 0) : 0;
        const prevOrders = previousPeriodData ? previousPeriodData.length : 0;
        const revenueChange = prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue * 100) : 0;
        const ordersChange = prevOrders > 0 ? ((totalOrders - prevOrders) / prevOrders * 100) : 0;

        // 3. Prognoza (Tylko jeśli wybrano "Dziś")
        const now = new Date();
        const isToday = currentStartDate === now.toISOString().split('T')[0] && currentEndDate === currentStartDate;
        let forecastValue = totalRevenue;
        let forecastLabel = "Brak prognozy";
        
        if (isToday) {
            const currentHour = now.getHours();
            if (currentHour < 22 && currentHour >= 8) {
                const hoursOpen = currentHour - 8 + (now.getMinutes() / 60);
                const avgPerHour = hoursOpen > 0 ? totalRevenue / hoursOpen : 0;
                const hoursLeft = 22 - currentHour;
                const projected = avgPerHour * hoursLeft;
                forecastValue = totalRevenue + projected;
                forecastLabel = `Est. +${formatPrice(projected)}`;
            } else {
                forecastLabel = "Dzień zakończony";
            }
        }

        // 4. Analiza VAT
        const vatAnalysis = analyzeVAT(transactions);

        // 5. Analiza dni tygodnia
        const dayOfWeekAnalysis = analyzeDayOfWeek(transactions);

        // 6. Analiza kategorii produktów
        const categoryAnalysis = analyzeCategories(transactions);

        // 7. Analiza średniego czasu transakcji
        const avgTransactionTime = calculateAvgTransactionTime(transactions);

        // 8. Pobierz wszystkich kasjerów ze sklepu
        let allCashiers = [];
        try {
            if (window.electronAPI && window.electronAPI.getCashiers) {
                allCashiers = await window.electronAPI.getCashiers();
            }
        } catch (e) {
            console.warn('[SA] Nie udało się pobrać listy kasjerów:', e);
        }

        // 9. Przygotuj dane do wykresów
        const hourlySales = new Array(24).fill(0);
        const paymentMethods = { cash: 0, card: 0, other: 0 };
        const productSales = {};
        const cashierSales = {};

        // Inicjalizuj wszystkich kasjerów z zerową sprzedażą
        allCashiers.forEach(cashier => {
            const name = cashier.name || cashier.id;
            if (name) {
                cashierSales[name] = 0;
            }
        });

        transactions.forEach(tx => {
            const hour = new Date(tx.timestamp).getHours();
            hourlySales[hour] += tx.totalAmount;

            // Poprawne rozpoznawanie metod płatności
            const paymentDetails = tx.paymentDetails || {};
            
            // Sprawdź czy paymentDetails jest stringiem (z bazy danych)
            let parsedPaymentDetails = paymentDetails;
            if (typeof paymentDetails === 'string') {
                try {
                    parsedPaymentDetails = JSON.parse(paymentDetails);
                } catch (e) {
                    console.warn('[SA] Błąd parsowania paymentDetails:', e);
                    parsedPaymentDetails = {};
                }
            }
            
            // Użyj paymentType (główna metoda) lub method (alternatywna)
            const paymentType = parsedPaymentDetails.paymentType || parsedPaymentDetails.method || 'other';
            
            // Mapuj typy płatności
            if (paymentType === 'cash') {
                paymentMethods.cash += tx.totalAmount;
            } else if (paymentType === 'card') {
                paymentMethods.card += tx.totalAmount;
            } else if (paymentType === 'eur' || paymentType === 'EURO') {
                paymentMethods.other += tx.totalAmount; // EURO traktujemy jako "Inne"
            } else if (paymentType === 'usd' || paymentType === 'USD') {
                paymentMethods.other += tx.totalAmount; // USD traktujemy jako "Inne"
            } else {
                paymentMethods.other += tx.totalAmount;
            }

            const cashier = tx.cashierName || 'Nieznany';
            if (!cashierSales[cashier]) cashierSales[cashier] = 0;
            cashierSales[cashier] += tx.totalAmount;

            tx.items?.forEach(item => {
                const name = item.product.Nazwa;
                const val = item.product.Cena_Brutto_Calculated * item.quantity;
                if (!productSales[name]) productSales[name] = { qty: 0, val: 0 };
                productSales[name].qty += item.quantity;
                productSales[name].val += val;
            });
        });

        // Prognoza dla wykresu godzinowego
        let hourlyDataForChart = [...hourlySales];
        let forecastBarIndex = -1;
        if (isToday && now.getHours() < 23) {
            const nextHour = now.getHours() + 1;
            if (nextHour < 24) {
                const h = now.getHours();
                const last3Avg = ((hourlySales[h] || 0) + (hourlySales[h-1] || 0) + (hourlySales[h-2] || 0)) / 3;
                hourlyDataForChart[nextHour] = last3Avg || 0;
                forecastBarIndex = nextHour;
            }
        }

        // 9. Generuj HTML - ZWARTY LAYOUT
        dashboard.innerHTML = `
            <!-- KPI CARDS - Kompaktowe -->
            <div class="sa-kpi-compact revenue">
                <div class="sa-kpi-compact-icon"><i class="fas fa-coins"></i></div>
                <div class="sa-kpi-compact-content">
                    <span class="sa-kpi-compact-label">Obrót</span>
                    <span class="sa-kpi-compact-value">${formatPrice(totalRevenue)}</span>
                    ${previousPeriodData ? `<span class="sa-kpi-compact-change ${revenueChange >= 0 ? 'positive' : 'negative'}">${revenueChange >= 0 ? '↑' : '↓'} ${Math.abs(revenueChange).toFixed(1)}%</span>` : ''}
                </div>
            </div>

            <div class="sa-kpi-compact orders">
                <div class="sa-kpi-compact-icon"><i class="fas fa-receipt"></i></div>
                <div class="sa-kpi-compact-content">
                    <span class="sa-kpi-compact-label">Transakcje</span>
                    <span class="sa-kpi-compact-value">${totalOrders}</span>
                    ${previousPeriodData ? `<span class="sa-kpi-compact-change ${ordersChange >= 0 ? 'positive' : 'negative'}">${ordersChange >= 0 ? '↑' : '↓'} ${Math.abs(ordersChange).toFixed(1)}%</span>` : ''}
                </div>
            </div>

            <div class="sa-kpi-compact avg">
                <div class="sa-kpi-compact-icon"><i class="fas fa-shopping-basket"></i></div>
                <div class="sa-kpi-compact-content">
                    <span class="sa-kpi-compact-label">Średni koszyk</span>
                    <span class="sa-kpi-compact-value">${formatPrice(avgTicket)}</span>
                </div>
            </div>

            <div class="sa-kpi-compact forecast">
                <div class="sa-kpi-compact-icon"><i class="fas fa-rocket"></i></div>
                <div class="sa-kpi-compact-content">
                    <span class="sa-kpi-compact-label">Prognoza</span>
                    <span class="sa-kpi-compact-value">${formatPrice(forecastValue)}</span>
                    <span class="sa-kpi-compact-sub">${forecastLabel}</span>
                </div>
            </div>

            <!-- NOWE KPI -->
            <div class="sa-kpi-compact vat">
                <div class="sa-kpi-compact-icon"><i class="fas fa-percent"></i></div>
                <div class="sa-kpi-compact-content">
                    <span class="sa-kpi-compact-label">VAT Razem</span>
                    <span class="sa-kpi-compact-value">${formatPrice(vatAnalysis.totalVAT)}</span>
                    <span class="sa-kpi-compact-sub">Netto: ${formatPrice(vatAnalysis.totalNet)}</span>
                </div>
            </div>

            <div class="sa-kpi-compact time">
                <div class="sa-kpi-compact-icon"><i class="fas fa-clock"></i></div>
                <div class="sa-kpi-compact-content">
                    <span class="sa-kpi-compact-label">Śr. czas trans.</span>
                    <span class="sa-kpi-compact-value">${avgTransactionTime}s</span>
                </div>
            </div>

            <!-- WYKRESY I ANALIZY - Układ 2 kolumny -->
            
            <!-- 1. Wykres Godzinowy - Pełna szerokość -->
            <div class="sa-chart-compact sa-chart-full-compact">
                <div class="sa-section-title-compact">
                    <i class="far fa-clock"></i> Sprzedaż wg Godzin ${isToday ? '(z prognozą)' : ''}
                </div>
                ${renderBarChart(hourlyDataForChart, 24, (i) => `${i}:00`, forecastBarIndex)}
            </div>

            <!-- 2. Analiza Dni Tygodnia -->
            <div class="sa-chart-compact sa-chart-side">
                <div class="sa-section-title-compact">
                    <i class="fas fa-calendar-week"></i> Dni Tygodnia
                </div>
                ${renderDayOfWeekChart(dayOfWeekAnalysis)}
            </div>

            <!-- 3. Analiza VAT -->
            <div class="sa-chart-compact sa-chart-side">
                <div class="sa-section-title-compact">
                    <i class="fas fa-percent"></i> Struktura VAT
                </div>
                ${renderVATChart(vatAnalysis)}
            </div>

            <!-- 4. Top Produkty -->
            <div class="sa-chart-compact sa-chart-side">
                <div class="sa-section-title-compact">
                    <i class="fas fa-trophy"></i> Top 5 Produktów
                </div>
                <div class="sa-ranking-compact">
                    ${renderTopProducts(productSales)}
                </div>
            </div>

            <!-- 5. Top Kategorie -->
            <div class="sa-chart-compact sa-chart-side">
                <div class="sa-section-title-compact">
                    <i class="fas fa-tags"></i> Top Kategorie
                </div>
                <div class="sa-ranking-compact">
                    ${renderTopCategories(categoryAnalysis)}
                </div>
            </div>

            <!-- 6. Ranking Kasjerów -->
            <div class="sa-chart-compact sa-chart-side">
                <div class="sa-section-title-compact">
                    <i class="fas fa-user-tie"></i> Ranking Kasjerów
                </div>
                <div class="sa-ranking-compact">
                    ${renderTopCashiers(cashierSales)}
                </div>
            </div>

            <!-- 7. Metody Płatności -->
            <div class="sa-chart-compact sa-chart-side">
                <div class="sa-section-title-compact">
                    <i class="fas fa-wallet"></i> Metody Płatności
                </div>
                ${renderPaymentChart(paymentMethods, totalRevenue)}
            </div>
        `;
    }

    /**
     * Analiza VAT
     */
    function analyzeVAT(transactions) {
        const vat = { A: 0, B: 0, C: 0, totalNet: 0, totalVAT: 0 };
        
        transactions.forEach(tx => {
            tx.items?.forEach(item => {
                const vatRate = parseFloat(item.product.Stawka_VAT) || 0;
                const net = item.product.Cena_Netto_Calculated || 0;
                const gross = item.product.Cena_Brutto_Calculated || 0;
                const qty = item.quantity;
                
                const itemNet = net * qty;
                const itemVAT = (gross - net) * qty;
                
                vat.totalNet += itemNet;
                vat.totalVAT += itemVAT;
                
                if (vatRate >= 22) vat.A += itemVAT;
                else if (vatRate >= 7) vat.B += itemVAT;
                else vat.C += itemVAT;
            });
        });
        
        return vat;
    }

    /**
     * Analiza dni tygodnia
     */
    function analyzeDayOfWeek(transactions) {
        const days = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
        const sales = new Array(7).fill(0);
        const counts = new Array(7).fill(0);
        
        transactions.forEach(tx => {
            const day = new Date(tx.timestamp).getDay();
            sales[day] += tx.totalAmount;
            counts[day]++;
        });
        
        return { days, sales, counts };
    }

    /**
     * Analiza kategorii produktów
     */
    function analyzeCategories(transactions) {
        const categories = {};
        
        transactions.forEach(tx => {
            tx.items?.forEach(item => {
                const category = item.product.Asortyment || 'Brak kategorii';
                const val = item.product.Cena_Brutto_Calculated * item.quantity;
                
                if (!categories[category]) {
                    categories[category] = { val: 0, qty: 0 };
                }
                categories[category].val += val;
                categories[category].qty += item.quantity;
            });
        });
        
        return categories;
    }

    /**
     * Obliczanie średniego czasu transakcji
     */
    function calculateAvgTransactionTime(transactions) {
        if (transactions.length === 0) return 0;
        
        let totalTime = 0;
        let count = 0;
        
        transactions.forEach(tx => {
            if (tx.items && tx.items.length > 0) {
                // Przybliżony czas: 5 sekund na pozycję + 10 sekund bazowych
                const estimatedTime = (tx.items.length * 5) + 10;
                totalTime += estimatedTime;
                count++;
            }
        });
        
        return count > 0 ? Math.round(totalTime / count) : 0;
    }

    /**
     * Helper: Renderowanie wykresu słupkowego CSS
     */
    function renderBarChart(data, labelsCount, labelFormatter, forecastIndex = -1) {
        const max = Math.max(...data, 1); 
        let html = '<div class="sa-bar-chart-compact">';
        
        for (let i = 0; i < labelsCount; i++) {
            const val = data[i] || 0;
            const height = (val / max) * 100;
            const label = labelFormatter(i);
            const showLabel = i % 3 === 0 || labelsCount < 12; 
            const isForecast = i === forecastIndex;

            html += `
                <div class="sa-bar-group-compact">
                    <div class="sa-bar-compact ${isForecast ? 'forecast-bar' : ''}" 
                         style="height: ${height}%" 
                         data-value="${isForecast ? 'PROGNOZA: ' : ''}${formatPrice(val)}">
                    </div>
                    <div class="sa-bar-label-compact">${showLabel ? label : ''}</div>
                </div>
            `;
        }
        html += '</div>';
        return html;
    }

    /**
     * Helper: Renderowanie wykresu dni tygodnia
     */
    function renderDayOfWeekChart(analysis) {
        const max = Math.max(...analysis.sales, 1);
        let html = '<div class="sa-bar-chart-compact">';
        
        analysis.days.forEach((day, i) => {
            const val = analysis.sales[i] || 0;
            const height = (val / max) * 100;
            const shortDay = day.substring(0, 3);
            
            html += `
                <div class="sa-bar-group-compact">
                    <div class="sa-bar-compact" style="height: ${height}%" data-value="${formatPrice(val)}"></div>
                    <div class="sa-bar-label-compact">${shortDay}</div>
                </div>
            `;
        });
        
        html += '</div>';
        return html;
    }

    /**
     * Helper: Renderowanie wykresu VAT
     */
    function renderVATChart(vat) {
        const total = vat.totalVAT;
        const data = [
            { label: 'VAT A (23%)', value: vat.A, color: '#667eea' },
            { label: 'VAT B (8%)', value: vat.B, color: '#48bb78' },
            { label: 'VAT C (5%)', value: vat.C, color: '#ed8936' }
        ];
        
        let html = '<div class="sa-ranking-compact">';
        
        data.forEach(item => {
            const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
            html += `
                <div class="sa-ranking-item-compact">
                    <div class="sa-rank-info-compact">
                        <span class="sa-rank-name-compact">${item.label}</span>
                        <div class="sa-progress-bar-compact">
                            <div class="sa-progress-fill-compact" style="width: ${pct}%; background: ${item.color};"></div>
                        </div>
                    </div>
                    <div class="sa-rank-value-compact">${formatPrice(item.value)}</div>
                </div>
            `;
        });
        
        html += '</div>';
        return html;
    }

    /**
     * Helper: Renderowanie wykresu płatności
     */
    function renderPaymentChart(methods, total) {
        const data = [methods.cash, methods.card, methods.other];
        const labels = ['Gotówka', 'Karta', 'Inne'];
        const icons = ['money-bill-wave', 'credit-card', 'question-circle'];
        
        let html = '<div class="sa-ranking-compact">';
        
        labels.forEach((label, i) => {
            const val = data[i];
            const pct = total > 0 ? Math.round((val / total) * 100) : 0;
            
            html += `
                <div class="sa-ranking-item-compact">
                    <div class="sa-rank-info-compact">
                        <span class="sa-rank-name-compact"><i class="fas fa-${icons[i]}"></i> ${label}</span>
                        <div class="sa-progress-bar-compact">
                            <div class="sa-progress-fill-compact" style="width: ${pct}%;"></div>
                        </div>
                    </div>
                    <div class="sa-rank-value-compact">
                        ${formatPrice(val)}<br>
                        <small>${pct}%</small>
                    </div>
                </div>
            `;
        });
        html += '</div>';
        return html;
    }

    /**
     * Helper: Renderowanie Top Produktów
     */
    function renderTopProducts(salesMap) {
        const sorted = Object.entries(salesMap)
            .sort((a, b) => b[1].val - a[1].val)
            .slice(0, 5);
            
        if (sorted.length === 0) return '<p class="sa-empty">Brak danych</p>';

        return sorted.map(([name, data], index) => `
            <div class="sa-ranking-item-compact">
                <div class="sa-rank-number-compact">${index + 1}</div>
                <div class="sa-rank-info-compact">
                    <span class="sa-rank-name-compact">${name.length > 25 ? name.substring(0, 25) + '...' : name}</span>
                    <span class="sa-rank-sub-compact">${data.qty} szt.</span>
                </div>
                <div class="sa-rank-value-compact">${formatPrice(data.val)}</div>
            </div>
        `).join('');
    }

    /**
     * Helper: Renderowanie Top Kategorii
     */
    function renderTopCategories(categories) {
        const sorted = Object.entries(categories)
            .sort((a, b) => b[1].val - a[1].val)
            .slice(0, 5);
            
        if (sorted.length === 0) return '<p class="sa-empty">Brak danych</p>';

        return sorted.map(([name, data], index) => `
            <div class="sa-ranking-item-compact">
                <div class="sa-rank-number-compact">${index + 1}</div>
                <div class="sa-rank-info-compact">
                    <span class="sa-rank-name-compact">${name}</span>
                    <span class="sa-rank-sub-compact">${data.qty} szt.</span>
                </div>
                <div class="sa-rank-value-compact">${formatPrice(data.val)}</div>
            </div>
        `).join('');
    }

    /**
     * Helper: Renderowanie Top Kasjerów - Wszyscy kasjerzy ze sklepu
     */
    function renderTopCashiers(salesMap) {
        // Sortuj wszystkich kasjerów według sprzedaży (malejąco)
        const sorted = Object.entries(salesMap)
            .sort((a, b) => b[1] - a[1]);

        if (sorted.length === 0) return '<p class="sa-empty">Brak danych</p>';

        return sorted.map(([name, val], index) => {
            const hasSales = val > 0;
            return `
            <div class="sa-ranking-item-compact ${!hasSales ? 'no-sales' : ''}">
                <div class="sa-rank-number-compact">${index + 1}</div>
                <div class="sa-rank-info-compact">
                    <span class="sa-rank-name-compact">${name}</span>
                    ${!hasSales ? '<span class="sa-rank-sub-compact">Brak sprzedaży</span>' : ''}
                </div>
                <div class="sa-rank-value-compact">${formatPrice(val)}</div>
            </div>
        `;
        }).join('');
    }

    /**
     * Eksport do CSV
     */
    function exportToCSV(transactions) {
        const headers = ["ID", "Data", "Kasjer", "Typ", "Metoda", "Kwota", "NIP"];
        const rows = transactions.map(tx => [
            tx.id,
            new Date(tx.timestamp).toLocaleString(),
            tx.cashierName,
            tx.isFiscal ? "Fiskalny" : "Niefiskalny",
            tx.paymentDetails?.method === 'card' ? 'Karta' : 'Gotówka',
            tx.totalAmount.toFixed(2),
            tx.nip || ""
        ]);

        let csvContent = "data:text/csv;charset=utf-8," 
            + headers.join(";") + "\n" 
            + rows.map(e => e.join(";")).join("\n");

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `nexus_export_${currentStartDate}_${currentEndDate}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        if (window.NotificationModule) NotificationModule.success("Plik CSV został pobrany");
    }

    function formatPrice(amount) {
        return new Intl.NumberFormat('pl-PL', {
            style: 'currency',
            currency: 'PLN'
        }).format(amount);
    }

    /**
     * Ręczne odświeżenie danych
     */
    function refresh() {
        if (currentStartDate && currentEndDate) {
            loadData(currentStartDate, currentEndDate);
        }
    }
    
    /**
     * Zatrzymanie modułu (czyszczenie intervalu i nasłuchiwania)
     */
    function cleanup() {
        stopAutoRefresh();
        isViewVisible = false;
        
        // Usuń nasłuchiwanie na zdarzenie transaction-saved
        if (transactionSavedHandler) {
            window.removeEventListener('transaction-saved', transactionSavedHandler);
            transactionSavedHandler = null;
        }
    }

    return { 
        init,
        refresh,
        cleanup
    };
})();

window.SalesAnalyticsModule = SalesAnalyticsModule;
