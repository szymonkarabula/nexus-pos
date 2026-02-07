/**
 * ================================================
 * MODUŁ: Cele i Zadania (Goals and Tasks) v1.0
 * ================================================
 * Moduł do wyświetlania celów sprzedażowych i zadań z Firestore
 */

const GoalsTasksModule = (() => {
    'use strict';

    /**
     * Inicjalizacja modułu
     */
    function init() {
        const view = document.getElementById('view-goals');
        if (!view) return;

        // KROK 1: Wstrzyknij szablon do widoku
        const template = document.getElementById('goals-view-template');
        if (template) {
            view.innerHTML = template.innerHTML;
        }
        
        // KROK 2: Dodaj listenery do przycisków wewnątrz wstrzykniętego szablonu
        const subNavButtons = view.querySelectorAll('.nexus-connect-subnav-btn');
        const subViews = view.querySelectorAll('.nexus-connect-subview');

        subNavButtons.forEach(button => {
            button.addEventListener('click', () => {
                subNavButtons.forEach(btn => btn.classList.remove('active'));
                subViews.forEach(sv => sv.classList.remove('active-subview'));

                button.classList.add('active');
                const targetId = `${button.dataset.subview}-subview`;
                const targetView = view.querySelector(`#${targetId}`);
                if (targetView) {
                    targetView.classList.add('active-subview');
                    // Załaduj dane dla aktywnego widoku
                    if (targetId === 'sales-goals-subview') {
                        loadSalesGoals(targetView);
                    } else if (targetId === 'tasks-subview') {
                        loadTasks(targetView);
                    }
                }
            });
        });

        // Dodaj listenery dla zakładek statusu celów
        const goalsStatusTabs = view.querySelectorAll('.goals-status-tab');
        goalsStatusTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const goalsView = view.querySelector('#sales-goals-subview');
                if (goalsView && goalsView.classList.contains('active-subview')) {
                    goalsStatusTabs.forEach(t => t.classList.remove('active'));
                    tab.classList.add('active');
                    loadSalesGoals(goalsView);
                }
            });
        });

        // Załaduj dane dla domyślnego widoku
        const defaultView = view.querySelector('#sales-goals-subview');
        if (defaultView && defaultView.classList.contains('active-subview')) {
            loadSalesGoals(defaultView);
        }
    }

    /**
     * Ładowanie celów sprzedażowych
     */
    async function loadSalesGoals(container) {
        if (!window.electronAPI || !window.electronAPI.getTasksAndGoals) {
            console.error('[GoalsTasks] Brak dostępu do electronAPI.getTasksAndGoals');
            return;
        }

        try {
            const result = await window.electronAPI.getTasksAndGoals();
            if (result.success) {
                // Pobierz aktywną zakładkę statusu
                const activeTab = container.querySelector('.goals-status-tab.active');
                const statusFilter = activeTab ? activeTab.dataset.status : 'active';
                
                // Filtruj cele według statusu
                const filteredGoals = (result.goals || []).filter(goal => {
                    const endDate = goal.endDate ? new Date(goal.endDate.seconds * 1000 || goal.endDate) : null;
                    const isActive = !endDate || endDate > new Date();
                    return statusFilter === 'active' ? isActive : !isActive;
                });
                
                // Renderuj w kontenerze
                const goalsContainer = container.querySelector('#goals-list-container') || container;
                renderSalesGoals(goalsContainer, filteredGoals, statusFilter);
            } else {
                const goalsContainer = container.querySelector('#goals-list-container') || container;
                goalsContainer.innerHTML = `
                    <div class="placeholder-content">
                        <i class="fas fa-exclamation-triangle"></i>
                        <h3>Błąd pobierania celów</h3>
                        <p>${result.error || 'Nie udało się pobrać celów sprzedażowych'}</p>
                    </div>
                `;
            }
        } catch (error) {
            console.error('[GoalsTasks] Błąd:', error);
            const goalsContainer = container.querySelector('#goals-list-container') || container;
            goalsContainer.innerHTML = `
                <div class="placeholder-content">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Błąd</h3>
                    <p>${error.message}</p>
                </div>
            `;
        }
    }

    /**
     * Ładowanie zadań
     */
    async function loadTasks(container) {
        if (!window.electronAPI || !window.electronAPI.getTasksAndGoals) {
            console.error('[GoalsTasks] Brak dostępu do electronAPI.getTasksAndGoals');
            return;
        }

        try {
            const result = await window.electronAPI.getTasksAndGoals();
            if (result.success) {
                renderTasks(container, result.tasks || []);
            } else {
                container.innerHTML = `
                    <div class="placeholder-content">
                        <i class="fas fa-exclamation-triangle"></i>
                        <h3>Błąd pobierania zadań</h3>
                        <p>${result.error || 'Nie udało się pobrać zadań'}</p>
                    </div>
                `;
            }
        } catch (error) {
            console.error('[GoalsTasks] Błąd:', error);
            container.innerHTML = `
                <div class="placeholder-content">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Błąd</h3>
                    <p>${error.message}</p>
                </div>
            `;
        }
    }

    /**
     * Renderowanie celów sprzedażowych
     */
    function renderSalesGoals(container, goals, statusFilter = 'active') {
        if (goals.length === 0) {
            container.innerHTML = `
                <div class="placeholder-content">
                    <i class="fas fa-chart-line"></i>
                    <h3>Brak ${statusFilter === 'active' ? 'Aktywnych' : 'Zakończonych'} Celów</h3>
                    <p>${statusFilter === 'active' 
                        ? 'Centrala nie zdefiniowała jeszcze żadnych aktywnych celów sprzedażowych dla Twojego sklepu.'
                        : 'Brak zakończonych celów sprzedażowych.'}</p>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <div class="goals-list">
                ${goals.map((goal, index) => {
                    const startDate = goal.startDate ? new Date(goal.startDate.seconds * 1000 || goal.startDate) : null;
                    const endDate = goal.endDate ? new Date(goal.endDate.seconds * 1000 || goal.endDate) : null;
                    
                    // Oblicz postęp - jeśli są assignees, użyj ich postępów
                    let currentValue = 0;
                    let targetValue = 0;
                    
                    if (goal.assignees && Object.keys(goal.assignees).length > 0) {
                        // Sumuj postępy wszystkich kasjerów
                        currentValue = Object.values(goal.assignees).reduce((sum, assignee) => {
                            return sum + (assignee.progress || 0);
                        }, 0);
                        
                        // Określ wartość docelową
                        if (goal.rewardTiers && goal.rewardTiers.length > 0) {
                            // Użyj najwyższego progu jako celu
                            targetValue = Math.max(...goal.rewardTiers.map(t => t.threshold || 0));
                        } else if (goal.products && goal.products.length > 0) {
                            targetValue = goal.products.reduce((sum, p) => sum + (p.targetQuantity || 0), 0);
                        } else {
                            targetValue = goal.targetValue || 0;
                        }
                    } else {
                        currentValue = goal.currentValue || 0;
                        targetValue = goal.targetValue || 0;
                    }
                    
                    const progress = targetValue > 0 ? (currentValue / targetValue * 100) : 0;
                    const isActive = !endDate || endDate > new Date();
                    
                    // Sprawdź, czy cel ma szczegóły do wyświetlenia
                    const hasDetails = goal.assignees || goal.products || goal.rewardTiers || goal.reward;
                    const goalId = `goal-${goal.id || Date.now()}`;
                    
                    return `
                        <div class="goal-card ${isActive ? 'active' : 'completed'}" data-goal-id="${goalId}">
                            <div class="goal-header" ${hasDetails ? 'style="cursor: pointer;"' : ''}>
                                <h3><i class="fas fa-bullseye"></i> ${goal.title || 'Cel sprzedażowy'}</h3>
                                <div style="display: flex; align-items: center; gap: 0.5rem;">
                                    <span class="goal-status ${isActive ? 'active' : 'completed'}">
                                        ${isActive ? 'Aktywny' : 'Zakończony'}
                                    </span>
                                    ${hasDetails ? `<button class="goal-expand-btn" aria-label="Rozwiń szczegóły"><i class="fas fa-chevron-down"></i></button>` : ''}
                                </div>
                            </div>
                            <div class="goal-content">
                                ${goal.description ? `<p class="goal-description">${goal.description}</p>` : ''}
                                <div class="goal-progress">
                                    <div class="goal-progress-info">
                                        <span class="goal-current">${formatNumber(currentValue)}</span>
                                        <span class="goal-separator">/</span>
                                        <span class="goal-target">${formatNumber(targetValue)}</span>
                                    </div>
                                    <div class="goal-progress-bar">
                                        <div class="goal-progress-fill" style="width: ${Math.min(progress, 100)}%"></div>
                                    </div>
                                    <div class="goal-progress-percent">${Math.round(progress)}%</div>
                                </div>
                                ${startDate || endDate ? `
                                    <div class="goal-dates">
                                        ${startDate ? `<span><i class="fas fa-calendar-alt"></i> Od: ${startDate.toLocaleDateString('pl-PL')}</span>` : ''}
                                        ${endDate ? `<span><i class="fas fa-calendar-check"></i> Do: ${endDate.toLocaleDateString('pl-PL')}</span>` : ''}
                                    </div>
                                ` : ''}
                            </div>
                            ${hasDetails ? `
                                <div class="goal-details" style="display: none;">
                                    ${renderGoalDetails(goal, targetValue)}
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        
        // Dodaj event listenery do rozwijania celów
        setTimeout(() => {
            attachGoalExpandListeners(container);
        }, 0);
    }

    /**
     * Renderowanie szczegółów celu sprzedażowego
     */
    function renderGoalDetails(goal, targetValue) {
        let detailsHTML = '<div class="goal-details-content">';
        
        // Opis (jeśli jest)
        if (goal.description) {
            detailsHTML += `
                <div class="goal-detail-section">
                    <h4><i class="fas fa-align-left"></i> Opis</h4>
                    <p>${goal.description}</p>
                </div>
            `;
        }
        
        // Postęp kasjerów
        if (goal.assignees && Object.keys(goal.assignees).length > 0) {
            // Sortuj kasjerów według postępu
            const sortedAssignees = Object.entries(goal.assignees).sort((a, b) => {
                const progressA = a[1].progress || 0;
                const progressB = b[1].progress || 0;
                return progressB - progressA;
            });
            
            const maxProgress = sortedAssignees.length > 0 ? (sortedAssignees[0][1].progress || 0) : 0;
            
            detailsHTML += `
                <div class="goal-detail-section">
                    <h4><i class="fas fa-users"></i> Postęp Kasjerów</h4>
                    <div class="goal-assignees-progress">
                        ${sortedAssignees.map(([cashierId, assignee]) => {
                            const progress = assignee.progress || 0;
                            const progressPercent = targetValue > 0 ? Math.min((progress / targetValue) * 100, 100) : 0;
                            const isLeader = progress > 0 && progress === maxProgress;
                            const cashierName = assignee.name || cashierId;
                            
                            return `
                                <div class="assignee-progress-item ${isLeader ? 'is-leader' : ''}">
                                    <div class="assignee-info">
                                        <span class="assignee-name">${isLeader ? '<i class="fas fa-crown"></i> ' : ''}${cashierName}</span>
                                        <span class="assignee-progress-value">${formatNumber(progress)}/${formatNumber(targetValue)}</span>
                                    </div>
                                    <div class="assignee-progress-bar">
                                        <div class="assignee-progress-fill" style="width: ${progressPercent}%"></div>
                                    </div>
                                    <div class="assignee-progress-percent">${Math.round(progressPercent)}%</div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        }
        
        // Produkty
        if (goal.products && goal.products.length > 0) {
            detailsHTML += `
                <div class="goal-detail-section">
                    <h4><i class="fas fa-box"></i> Produkty</h4>
                    <div class="goal-products-list">
                        ${goal.products.map((product, idx) => {
                            const productName = product.name || product.nazwa || 'Nieznany produkt';
                            const productId = product.productId || product.id || '';
                            const variants = product.variants || [];
                            
                            return `
                                <div class="goal-product-item">
                                    <div class="product-main-info">
                                        <span class="product-number">${idx + 1}.</span>
                                        <span class="product-name">${productName}</span>
                                    </div>
                                    ${productId ? `<span class="product-code">ID: ${productId}</span>` : ''}
                                    ${variants.length > 0 ? `
                                        <div class="product-variants">
                                            <strong>Zamienniki:</strong>
                                            ${variants.map(v => `
                                                <span class="variant-item">${v.name || v.nazwa || 'Zamiennik'} ${v.multiplier ? `(x${v.multiplier})` : ''}</span>
                                            `).join('')}
                                        </div>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        }
        
        // Nagrody
        if (goal.rewardTiers && goal.rewardTiers.length > 0) {
            detailsHTML += `
                <div class="goal-detail-section">
                    <h4><i class="fas fa-trophy"></i> Nagrody</h4>
                    <div class="reward-tiers-list">
                        ${goal.rewardTiers.map((tier, idx) => `
                            <div class="reward-tier-item">
                                <div class="tier-info">
                                    <span class="tier-number">Próg ${idx + 1}</span>
                                    <span class="tier-threshold">Cel: ${formatNumber(tier.threshold || 0)} szt.</span>
                                </div>
                                <span class="tier-reward">${formatPrice(tier.reward || 0)}</span>
                            </div>
                        `).join('')}
                    </div>
                    <p class="reward-note"><i class="fas fa-info-circle"></i> Kasjer otrzyma premię tylko z najwyższego osiągniętego progu.</p>
                </div>
            `;
        } else if (goal.reward) {
            detailsHTML += `
                <div class="goal-detail-section">
                    <h4><i class="fas fa-trophy"></i> Nagroda</h4>
                    <p class="reward-amount">${formatPrice(goal.reward)}</p>
                </div>
            `;
        }
        
        detailsHTML += '</div>';
        return detailsHTML;
    }

    /**
     * Dodawanie event listenerów do rozwijania celów
     */
    function attachGoalExpandListeners(container) {
        const goalsList = container.querySelector('.goals-list');
        if (!goalsList) return;
        
        goalsList.addEventListener('click', (e) => {
            const expandBtn = e.target.closest('.goal-expand-btn');
            const goalHeader = e.target.closest('.goal-header');
            const goalCard = e.target.closest('.goal-card');
            
            if (expandBtn || (goalHeader && goalHeader.style.cursor === 'pointer')) {
                e.stopPropagation();
                const card = expandBtn ? expandBtn.closest('.goal-card') : (goalCard || goalHeader?.closest('.goal-card'));
                if (!card) return;
                
                const details = card.querySelector('.goal-details');
                const icon = card.querySelector('.goal-expand-btn i');
                
                if (details) {
                    const isExpanded = details.style.display !== 'none';
                    details.style.display = isExpanded ? 'none' : 'block';
                    if (icon) {
                        icon.classList.toggle('fa-chevron-down', isExpanded);
                        icon.classList.toggle('fa-chevron-up', !isExpanded);
                    }
                    card.classList.toggle('expanded', !isExpanded);
                }
            }
        });
    }

    /**
     * Renderowanie zadań
     */
    function renderTasks(container, tasks) {
        if (tasks.length === 0) {
            container.innerHTML = `
                <div class="placeholder-content">
                    <i class="fas fa-clipboard-check"></i>
                    <h3>Brak Zadań</h3>
                    <p>Wszystkie zadania zostały wykonane lub centrala nie przypisała nowych.</p>
                </div>
            `;
            return;
        }

        // Sortuj zadania: najpierw nieukończone, potem ukończone
        const sortedTasks = [...tasks].sort((a, b) => {
            const aCompleted = a.completed || a.status === 'completed';
            const bCompleted = b.completed || b.status === 'completed';
            if (aCompleted !== bCompleted) return aCompleted ? 1 : -1;
            
            const aDate = a.dueDate ? new Date(a.dueDate.seconds * 1000 || a.dueDate) : new Date(0);
            const bDate = b.dueDate ? new Date(b.dueDate.seconds * 1000 || b.dueDate) : new Date(0);
            return aDate - bDate;
        });

        container.innerHTML = `
            <div class="tasks-list">
                ${sortedTasks.map((task, index) => {
                    const dueDate = task.dueDate ? new Date(task.dueDate.seconds * 1000 || task.dueDate) : null;
                    const createdDate = task.createdAt ? new Date(task.createdAt.seconds * 1000 || task.createdAt) : null;
                    const isCompleted = task.completed || task.status === 'completed';
                    const isOverdue = dueDate && !isCompleted && dueDate < new Date();
                    const priority = task.priority || 'normal';
                    const taskId = `task-${index}-${task.id || Date.now()}`;
                    
                    // Sprawdź, czy zadanie ma szczegóły do wyświetlenia
                    const hasDetails = task.description || task.completions || task.checklist || task.assigneeIds;
                    
                    return `
                        <div class="task-card ${isCompleted ? 'completed' : ''} ${isOverdue ? 'overdue' : ''} priority-${priority}" data-task-id="${taskId}">
                            <div class="task-header" ${hasDetails ? 'style="cursor: pointer;"' : ''}>
                                <div class="task-checkbox">
                                    <input type="checkbox" ${isCompleted ? 'checked' : ''} disabled>
                                </div>
                                <h3>${task.title || 'Zadanie'}</h3>
                                ${priority !== 'normal' ? `<span class="task-priority priority-${priority}">${priority === 'high' ? 'Wysoki' : priority === 'low' ? 'Niski' : 'Normalny'}</span>` : ''}
                                ${hasDetails ? `<button class="task-expand-btn" aria-label="Rozwiń szczegóły"><i class="fas fa-chevron-down"></i></button>` : ''}
                            </div>
                            <div class="task-content">
                                ${task.description ? `<p class="task-description">${task.description}</p>` : ''}
                                <div class="task-meta">
                                    ${createdDate ? `<span><i class="fas fa-calendar-plus"></i> Utworzono: ${createdDate.toLocaleDateString('pl-PL')}</span>` : ''}
                                    ${dueDate ? `<span class="${isOverdue ? 'overdue' : ''}"><i class="fas fa-calendar-times"></i> Termin: ${dueDate.toLocaleDateString('pl-PL')}</span>` : ''}
                                    ${task.assignee ? `<span><i class="fas fa-user"></i> ${task.assignee}</span>` : ''}
                                </div>
                            </div>
                            ${hasDetails ? `
                                <div class="task-details" style="display: none;">
                                    ${renderTaskDetails(task)}
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        
        // Dodaj event listenery do rozwijania zadań - użyj setTimeout aby upewnić się, że HTML jest już w DOM
        setTimeout(() => {
            attachTaskExpandListeners(container);
        }, 0);
    }

    /**
     * Renderowanie szczegółów zadania
     */
    function renderTaskDetails(task) {
        let detailsHTML = '<div class="task-details-content">';
        
        // Opis
        if (task.description) {
            detailsHTML += `
                <div class="task-detail-section">
                    <h4><i class="fas fa-align-left"></i> Opis</h4>
                    <p>${task.description}</p>
                </div>
            `;
        }
        
        // Checklist (lista zadań do wykonania)
        if (task.checklist && task.checklist.length > 0) {
            detailsHTML += `
                <div class="task-detail-section">
                    <h4><i class="fas fa-list-check"></i> Lista Zadań</h4>
                    <div class="task-checklist">
                        ${task.checklist.map((item, idx) => {
                            // Sprawdź, ile kasjerów ukończyło to zadanie
                            const completedCount = task.completions ? Object.values(task.completions).filter(completion => 
                                completion.checklistStatus && completion.checklistStatus[idx] === true
                            ).length : 0;
                            const totalCount = task.assigneeIds ? task.assigneeIds.length : 0;
                            const isCompleted = item.completed || false;
                            
                            return `
                                <div class="checklist-item ${isCompleted ? 'completed' : ''}">
                                    <div class="checklist-item-header">
                                        <input type="checkbox" ${isCompleted ? 'checked' : ''} disabled>
                                        <span class="checklist-text">${item.text || 'Zadanie'}</span>
                                    </div>
                                    ${totalCount > 0 ? `
                                        <div class="checklist-progress">
                                            <span class="checklist-progress-text">Ukończone przez: ${completedCount}/${totalCount} kasjerów</span>
                                            <div class="checklist-progress-bar">
                                                <div class="checklist-progress-fill" style="width: ${(completedCount / totalCount) * 100}%"></div>
                                            </div>
                                        </div>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        }
        
        // Postęp kasjerów (completions)
        if (task.completions && Object.keys(task.completions).length > 0) {
            // Pobierz nazwy kasjerów (jeśli dostępne)
            const getCashierName = async (cashierId) => {
                try {
                    const cashiers = await window.electronAPI.getCashiers();
                    const cashier = cashiers.find(c => c.id === cashierId || c.cashierId === cashierId);
                    return cashier ? cashier.name : cashierId;
                } catch {
                    return cashierId;
                }
            };
            
            detailsHTML += `
                <div class="task-detail-section">
                    <h4><i class="fas fa-users"></i> Postęp Kasjerów</h4>
                    <div class="task-assignees-progress">
                        ${Object.entries(task.completions).map(([cashierId, completion]) => {
                            const checklistStatus = completion.checklistStatus || [];
                            const completedCount = checklistStatus.filter(status => status === true).length;
                            const totalCount = task.checklist ? task.checklist.length : 0;
                            const progressPercent = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;
                            const status = completion.status || 'pending';
                            const notes = completion.notes || '';
                            const completedAt = completion.completedAt ? new Date(completion.completedAt) : null;
                            
                            // Znajdź najwyższy postęp
                            const allProgress = Object.values(task.completions).map(c => {
                                const cs = c.checklistStatus || [];
                                return cs.filter(s => s === true).length;
                            });
                            const maxProgress = Math.max(...allProgress, 0);
                            const isLeader = completedCount > 0 && completedCount === maxProgress;
                            
                            return `
                                <div class="assignee-progress-item ${isLeader ? 'is-leader' : ''}">
                                    <div class="assignee-info">
                                        <span class="assignee-name">${isLeader ? '<i class="fas fa-crown"></i> ' : ''}${cashierId}</span>
                                        <span class="assignee-status status-${status}">${status === 'completed' ? 'Ukończone' : status === 'pending' ? 'W trakcie' : status}</span>
                                    </div>
                                    <div class="assignee-progress-info">
                                        <span class="assignee-progress-value">${completedCount}/${totalCount} zadań</span>
                                        ${completedAt ? `<span class="assignee-completed-date"><i class="fas fa-calendar-check"></i> ${completedAt.toLocaleDateString('pl-PL')}</span>` : ''}
                                    </div>
                                    <div class="assignee-progress-bar">
                                        <div class="assignee-progress-fill" style="width: ${progressPercent}%"></div>
                                    </div>
                                    ${notes ? `<div class="assignee-notes"><i class="fas fa-sticky-note"></i> ${notes}</div>` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        }
        
        // Przypisani kasjerzy (jeśli nie ma completions)
        if (task.assigneeIds && task.assigneeIds.length > 0 && (!task.completions || Object.keys(task.completions).length === 0)) {
            detailsHTML += `
                <div class="task-detail-section">
                    <h4><i class="fas fa-user-friends"></i> Przypisani Kasjerzy</h4>
                    <div class="task-assignees-list">
                        ${task.assigneeIds.map(cashierId => `
                            <div class="assignee-item">
                                <i class="fas fa-user"></i>
                                <span>${cashierId}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        
        detailsHTML += '</div>';
        return detailsHTML;
    }

    /**
     * Dodawanie event listenerów do rozwijania zadań
     */
    function attachTaskExpandListeners(container) {
        // Usuń stare listenery jeśli istnieją
        const tasksList = container.querySelector('.tasks-list');
        if (!tasksList) return;
        
        // Użyj event delegation na kontenerze
        tasksList.addEventListener('click', (e) => {
            const expandBtn = e.target.closest('.task-expand-btn');
            const taskHeader = e.target.closest('.task-header');
            const taskCard = e.target.closest('.task-card');
            
            // Sprawdź, czy kliknięto w przycisk rozwijania lub w nagłówek (jeśli ma cursor: pointer)
            if (expandBtn || (taskHeader && taskHeader.style.cursor === 'pointer' && !e.target.closest('.task-checkbox'))) {
                e.stopPropagation();
                const card = expandBtn ? expandBtn.closest('.task-card') : (taskCard || taskHeader?.closest('.task-card'));
                if (!card) return;
                
                const details = card.querySelector('.task-details');
                const icon = card.querySelector('.task-expand-btn i');
                
                if (details) {
                    const isExpanded = details.style.display !== 'none';
                    details.style.display = isExpanded ? 'none' : 'block';
                    if (icon) {
                        icon.classList.toggle('fa-chevron-down', isExpanded);
                        icon.classList.toggle('fa-chevron-up', !isExpanded);
                    }
                    card.classList.toggle('expanded', !isExpanded);
                }
            }
        });
    }

    /**
     * Formatowanie liczby
     */
    function formatNumber(num) {
        return new Intl.NumberFormat('pl-PL').format(num || 0);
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

    return { init };
})();

// Eksportuj moduł globalnie
window.GoalsTasksModule = GoalsTasksModule;

