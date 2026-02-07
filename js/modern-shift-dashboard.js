/**
 * modern-shift-dashboard.js
 * Nowy moduł obsługi Pulpitu Zmiany
 */

const ModernShiftDashboard = (() => {
    'use strict';

    function init() {
        console.log("[ModernShiftDashboard] Inicjalizacja...");
        updateView();
    }

    function updateView() {
        if (!AppState.shift) return;

        const container = document.getElementById('reports-view-shift');
        if (!container) return;

        const { isOpen, totalSalesValue, transactionsCount, cashSalesTotal, cardSalesTotal, startTime } = AppState.shift;

        if (!isOpen) {
            renderClosedState(container);
            return;
        }

        renderOpenState(container, AppState.shift);
    }

    function renderClosedState(container) {
        container.innerHTML = `
            <div class="modern-shift-dashboard-container" style="display: flex; align-items: center; justify-content: center; height: 100%;">
                <div class="shift-card" style="text-align: center; max-width: 400px; padding: 3rem;">
                    <i class="fas fa-store-slash" style="font-size: 4rem; color: var(--shift-text-muted); margin-bottom: 1.5rem;"></i>
                    <h2 style="margin-bottom: 1rem;">Zmiana jest zamknięta</h2>
                    <p style="color: var(--shift-text-muted); margin-bottom: 2rem;">Otwórz zmianę, aby rozpocząć sprzedaż i przeglądać statystyki.</p>
                    <button class="modern-btn modern-btn-success" onclick="ShiftManagementModule.showModal('login')" style="width: 100%; padding: 1rem; font-size: 1.1rem;">
                        <i class="fas fa-play-circle"></i> Otwórz Zmianę
                    </button>
                </div>
            </div>
        `;
    }

    function renderOpenState(container, shift) {
        const duration = calculateDuration(shift.startTime);
        const avgReceipt = shift.transactionsCount > 0 ? shift.totalSalesValue / shift.transactionsCount : 0;

        container.innerHTML = `
            <div class="modern-shift-dashboard-container">
                <!-- LEWA KOLUMNA: Statystyki i Czas -->
                <div class="shift-column">
                    <div class="shift-card">
                        <div class="shift-card-header">
                            <i class="fas fa-info-circle"></i>
                            <h3>Informacje o Zmianie</h3>
                        </div>
                        <div class="stats-mini-grid">
                            <div class="stat-mini-item">
                                <span class="label">Kasjer</span>
                                <span class="value">${shift.cashierName || 'Nieznany'}</span>
                            </div>
                            <div class="stat-mini-item">
                                <span class="label">Czas trwania</span>
                                <span class="value">${duration}</span>
                            </div>
                            <div class="stat-mini-item">
                                <span class="label">Otwarto</span>
                                <span class="value">${new Date(shift.startTime).toLocaleTimeString()}</span>
                            </div>
                            <div class="stat-mini-item">
                                <span class="label">ID Zmiany</span>
                                <span class="value">#${shift.startTime.split('T')[0].replace(/-/g, '')}</span>
                            </div>
                        </div>
                    </div>

                    <div class="shift-card">
                        <div class="shift-card-header">
                            <i class="fas fa-chart-pie"></i>
                            <h3>Statystyki Sprzedaży</h3>
                        </div>
                        <div class="stats-mini-grid">
                            <div class="stat-mini-item">
                                <span class="label">Ilość Paragonów</span>
                                <span class="value">${shift.transactionsCount}</span>
                            </div>
                            <div class="stat-mini-item">
                                <span class="label">Średni Paragon</span>
                                <span class="value">${formatPrice(avgReceipt)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- ŚRODKOWA KOLUMNA: Główny Utarg i Płatności -->
                <div class="shift-column">
                    <div class="shift-card sales-hero">
                        <span class="label">ŁĄCZNY UTARG (BRUTTO)</span>
                        <span class="value">${formatPrice(shift.totalSalesValue)}</span>
                        <div style="display: flex; justify-content: center; gap: 2rem; margin-top: 1rem; opacity: 0.9;">
                            <div>
                                <i class="fas fa-money-bill-wave"></i> ${formatPrice(shift.cashSalesTotal)}
                            </div>
                            <div>
                                <i class="fas fa-credit-card"></i> ${formatPrice(shift.cardSalesTotal)}
                            </div>
                        </div>
                    </div>

                    <div class="shift-card">
                        <div class="shift-card-header">
                            <i class="fas fa-cash-register"></i>
                            <h3>Stan Kasy</h3>
                        </div>
                        ${renderTillStatus()}
                    </div>
                </div>

                <!-- PRAWA KOLUMNA: Historia i Akcje -->
                <div class="shift-column">
                    <div class="shift-card" style="flex-grow: 1; display: flex; flex-direction: column;">
                        <div class="shift-card-header">
                            <i class="fas fa-history"></i>
                            <h3>Ostatnie Ruchy Gotówkowe</h3>
                        </div>
                        <div style="flex-grow: 1; overflow-y: auto;">
                            <ul class="history-list">
                                ${renderCashMovements(shift.cashMovements)}
                            </ul>
                        </div>
                    </div>

                    <div class="shift-card" style="background: rgba(239, 68, 68, 0.1); border-color: var(--shift-danger);">
                         <button class="modern-btn modern-btn-danger" onclick="ShiftManagementModule.closeShift()" style="width: 100%; padding: 0.75rem;">
                            <i class="fas fa-stop-circle"></i> Zamknij Zmianę
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    function calculateDuration(startTime) {
        const diff = new Date() - new Date(startTime);
        const hours = Math.floor(diff / 3600000);
        const mins = Math.floor((diff % 3600000) / 60000);
        return `${hours}h ${mins}m`;
    }

    function formatPrice(val) {
        return (val || 0).toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' });
    }

    function renderCashMovements(movements) {
        if (!movements || movements.length === 0) return '<li style="text-align:center; color:var(--shift-text-muted);">Brak ruchów</li>';
        return movements.slice(-5).reverse().map(m => `
            <li class="history-item ${m.type}">
                <span>${m.note || (m.type === 'in' ? 'Wpłata' : 'Wypłata')}</span>
                <span style="font-weight:600; color: ${m.type === 'in' ? 'var(--shift-success)' : 'var(--shift-danger)'}">
                    ${m.type === 'in' ? '+' : '-'}${formatPrice(m.amount)}
                </span>
            </li>
        `).join('');
    }

    function renderTillStatus() {
        if (typeof ShiftManagementModule === 'undefined') return '';
        const till = ShiftManagementModule.calculateTillStatus();
        return `
            <div class="stats-mini-grid">
                <div class="stat-mini-item">
                    <span class="label">W kasie (Gotówka)</span>
                    <span class="value" style="color: var(--shift-success); font-size: 1.4rem;">${formatPrice(till.currentCashInTill)}</span>
                </div>
                <div class="stat-mini-item">
                    <span class="label">Saldo Początkowe</span>
                    <span class="value">${formatPrice(till.openingBalance)}</span>
                </div>
            </div>
        `;
    }

    return { init, updateView };
})();

// updateReportsFinanceView w ShiftManagementModule już deleguje do ModernShiftDashboard.updateView()
// Nie potrzeba nadpisywania — wystarczy inicjalizacja przy starcie
if (typeof ShiftManagementModule !== 'undefined') {
    // Inicjalizuj pulpit po załadowaniu
    setTimeout(() => ModernShiftDashboard.init(), 100);
}
