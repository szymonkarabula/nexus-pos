/**
 * ================================================
 * MODUŁ UI: Zarządzanie Gazetkami Reklamowymi
 * ================================================
 * Interfejs użytkownika do zarządzania gazetkami
 */

const PromotionalFlyersUI = (() => {
    'use strict';

    /**
     * Inicjalizacja modułu UI
     */
    function init() {
        console.log('[PromotionalFlyersUI] Inicjalizacja interfejsu gazetek');
        
        // Sprawdź czy jesteśmy w modalu ustawień gazetek
        const container = document.getElementById('promotional-flyers-content');
        if (!container) {
            console.warn('[PromotionalFlyersUI] Kontener gazetek nie znaleziony');
            return;
        }

        attachEventListeners();
        refreshFlyersList();
    }

    /**
     * Podpina event listenery
     */
    function attachEventListeners() {
        // Przycisk dodawania gazetki
        const addBtn = document.getElementById('add-flyer-btn');
        if (addBtn) {
            addBtn.addEventListener('click', showAddFlyerModal);
        }

        // Toggle włączenia/wyłączenia systemu gazetek
        const enableToggle = document.getElementById('flyers-enabled-toggle');
        if (enableToggle) {
            enableToggle.checked = AppState.settings.promotionalFlyers?.enabled || false;
            
            // Usuń stare listenery jeśli były (opcjonalnie, zależy od implementacji init)
            const newToggle = enableToggle.cloneNode(true);
            enableToggle.parentNode.replaceChild(newToggle, enableToggle);
            
            newToggle.addEventListener('change', async (e) => {
                console.log('[PromotionalFlyersUI] 🔌 Przełączanie systemu gazetek:', e.target.checked);
                await PromotionalFlyersModule.toggleEnabled(e.target.checked);
                
                if (window.NotificationModule) {
                    NotificationModule.success(
                        e.target.checked ? 'System gazetek został włączony' : 'System gazetek został wyłączony',
                        'Gazetki Reklamowe'
                    );
                }
            });
        }

        // Toggle trybu "Tylko Gazetki"
        const onlyFlyersToggle = document.getElementById('flyers-only-mode-toggle');
        if (onlyFlyersToggle) {
            onlyFlyersToggle.checked = AppState.settings.promotionalFlyers?.onlyFlyersMode || false;
            
            const newOnlyFlyersToggle = onlyFlyersToggle.cloneNode(true);
            onlyFlyersToggle.parentNode.replaceChild(newOnlyFlyersToggle, onlyFlyersToggle);
            
            newOnlyFlyersToggle.addEventListener('change', async (e) => {
                await PromotionalFlyersModule.updateScreensaverSettings({
                    onlyFlyersMode: e.target.checked
                });
                
                if (window.NotificationModule) {
                    NotificationModule.success(
                        e.target.checked ? 'Tryb "Tylko Gazetki" włączony' : 'Tryb "Tylko Gazetki" wyłączony',
                        'Ustawienia Ekranu'
                    );
                }
            });
        }

        // Pola ustawień wygaszacza
        const delayInput = document.getElementById('flyers-delay-input');
        const durationInput = document.getElementById('flyers-page-duration-input');
        
        if (delayInput) {
            delayInput.addEventListener('change', async (e) => {
                const value = parseInt(e.target.value, 10);
                if (value >= 5 && value <= 300) {
                    await PromotionalFlyersModule.updateScreensaverSettings({
                        screensaverDelay: value
                    });
                    
                    if (window.NotificationModule) {
                        NotificationModule.success('Czas bezczynności został zaktualizowany', 'Zapisano');
                    }
                } else {
                    e.target.value = AppState.settings.promotionalFlyers?.screensaverDelay || 30;
                    if (window.NotificationModule) {
                        NotificationModule.error('Czas musi być między 5 a 300 sekundami');
                    }
                }
            });
        }
        
        if (durationInput) {
            durationInput.addEventListener('change', async (e) => {
                const value = parseInt(e.target.value, 10);
                if (value >= 3 && value <= 60) {
                    await PromotionalFlyersModule.updateScreensaverSettings({
                        pageDuration: value
                    });
                    
                    if (window.NotificationModule) {
                        NotificationModule.success('Czas wyświetlania strony został zaktualizowany', 'Zapisano');
                    }
                } else {
                    e.target.value = AppState.settings.promotionalFlyers?.pageDuration || 5;
                    if (window.NotificationModule) {
                        NotificationModule.error('Czas musi być między 3 a 60 sekundami');
                    }
                }
            });
        }
    }

    /**
     * Odświeża listę gazetek
     */
    function refreshFlyersList() {
        const listContainer = document.getElementById('flyers-list');
        const emptyState = document.getElementById('flyers-empty-state');
        
        if (!listContainer) return;

        // Aktualizuj główny toggle
        const enableToggle = document.getElementById('flyers-enabled-toggle');
        if (enableToggle) {
            const isEnabled = AppState.settings.promotionalFlyers?.enabled || false;
            if (enableToggle.checked !== isEnabled) {
                console.log('[PromotionalFlyersUI] 🔄 Aktualizacja toggle z AppState:', isEnabled);
                enableToggle.checked = isEnabled;
            }
        }

        // Aktualizuj toggle "Tylko Gazetki"
        const onlyFlyersToggle = document.getElementById('flyers-only-mode-toggle');
        if (onlyFlyersToggle) {
            onlyFlyersToggle.checked = AppState.settings.promotionalFlyers?.onlyFlyersMode || false;
        }

        // Aktualizuj pola ustawień wygaszacza
        const delayInput = document.getElementById('flyers-delay-input');
        const durationInput = document.getElementById('flyers-page-duration-input');
        
        if (delayInput) {
            delayInput.value = AppState.settings.promotionalFlyers?.screensaverDelay || 30;
        }
        
        if (durationInput) {
            durationInput.value = AppState.settings.promotionalFlyers?.pageDuration || 5;
        }

        const flyers = AppState.settings.promotionalFlyers?.flyers || [];
        
        if (flyers.length === 0) {
            listContainer.style.display = 'none';
            if (emptyState) emptyState.style.display = 'block';
            return;
        }

        listContainer.style.display = 'grid';
        if (emptyState) emptyState.style.display = 'none';

        listContainer.innerHTML = '';
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        flyers.forEach(flyer => {
            const card = createFlyerCard(flyer, today);
            listContainer.appendChild(card);
        });
    }

    /**
     * Tworzy kafelek gazetki
     */
    function createFlyerCard(flyer, today) {
        const card = document.createElement('div');
        card.className = 'flyer-card';
        
        const startDate = new Date(flyer.startDate);
        const endDate = new Date(flyer.endDate);
        startDate.setHours(0, 0, 0, 0);
        endDate.setHours(23, 59, 59, 999);

        let status = 'scheduled';
        let statusText = 'Zaplanowana';
        
        if (today >= startDate && today <= endDate && flyer.enabled) {
            status = 'active';
            statusText = 'Aktywna';
            card.classList.add('active');
        } else if (today > endDate) {
            status = 'expired';
            statusText = 'Wygasła';
        }

        if (!flyer.enabled) {
            card.classList.add('disabled');
            statusText = 'Wyłączona';
        }

        const formatDate = (dateStr) => {
            const d = new Date(dateStr);
            return d.toLocaleDateString('pl-PL');
        };

        const formatFileSize = (bytes) => {
            if (bytes < 1024) return bytes + ' B';
            if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
            return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
        };

        card.innerHTML = `
            <div class="flyer-card-header">
                <h4 class="flyer-card-title">${flyer.name}</h4>
                <span class="flyer-status-badge ${status}">${statusText}</span>
            </div>
            
            <div class="flyer-card-dates">
                <div class="flyer-date-row">
                    <i class="fas fa-calendar-check"></i>
                    <span>Od: ${formatDate(flyer.startDate)}</span>
                </div>
                <div class="flyer-date-row">
                    <i class="fas fa-calendar-times"></i>
                    <span>Do: ${formatDate(flyer.endDate)}</span>
                </div>
            </div>

            <div class="flyer-card-info">
                <div class="flyer-info-item">
                    <i class="fas fa-file-pdf"></i>
                    <span>${flyer.fileName}</span>
                </div>
                <div class="flyer-info-item">
                    <i class="fas fa-hdd"></i>
                    <span>${formatFileSize(flyer.fileSize)}</span>
                </div>
            </div>

            <div class="flyer-card-actions">
                <button class="flyer-action-btn preview" data-flyer-id="${flyer.id}">
                    <i class="fas fa-eye"></i> Podgląd
                </button>
                <button class="flyer-action-btn edit" data-flyer-id="${flyer.id}">
                    <i class="fas fa-edit"></i> Edytuj
                </button>
                <button class="flyer-action-btn toggle" data-flyer-id="${flyer.id}">
                    <i class="fas fa-power-off"></i> ${flyer.enabled ? 'Wyłącz' : 'Włącz'}
                </button>
                <button class="flyer-action-btn delete" data-flyer-id="${flyer.id}">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `;

        // Podpnij event listenery do przycisków
        const previewBtn = card.querySelector('.preview');
        const editBtn = card.querySelector('.edit');
        const toggleBtn = card.querySelector('.toggle');
        const deleteBtn = card.querySelector('.delete');

        previewBtn.addEventListener('click', () => previewFlyer(flyer));
        editBtn.addEventListener('click', () => editFlyer(flyer));
        toggleBtn.addEventListener('click', () => toggleFlyer(flyer));
        deleteBtn.addEventListener('click', () => deleteFlyer(flyer));

        return card;
    }

    /**
     * Pokazuje modal dodawania gazetki
     */
    function showAddFlyerModal() {
        const modalContent = document.createElement('div');
        modalContent.className = 'flyer-upload-modal';

        modalContent.innerHTML = `
            <div class="flyer-form-group">
                <label for="flyer-name">Nazwa gazetki *</label>
                <input type="text" id="flyer-name" placeholder="np. Promocje Luty 2026" maxlength="100">
            </div>

            <div class="flyer-form-group">
                <label for="flyer-start-date">Data rozpoczęcia *</label>
                <input type="date" id="flyer-start-date">
            </div>

            <div class="flyer-form-group">
                <label for="flyer-end-date">Data zakończenia *</label>
                <input type="date" id="flyer-end-date">
            </div>

            <div class="flyer-form-group">
                <label>Plik PDF *</label>
                <div class="flyer-upload-area" id="flyer-upload-area">
                    <i class="fas fa-cloud-upload-alt flyer-upload-icon"></i>
                    <div class="flyer-upload-text">Kliknij lub przeciągnij plik PDF tutaj</div>
                    <div class="flyer-upload-hint">Maksymalny rozmiar: 10 MB</div>
                </div>
                <input type="file" id="flyer-file-input" accept=".pdf" style="display: none;">
                <div class="flyer-file-info" id="flyer-file-info" style="display: none;">
                    <i class="fas fa-file-pdf"></i>
                    <div class="flyer-file-details">
                        <div class="flyer-file-name" id="flyer-file-name"></div>
                        <div class="flyer-file-size" id="flyer-file-size"></div>
                    </div>
                </div>
            </div>
        `;

        // Logika wgrywania pliku
        const uploadArea = modalContent.querySelector('#flyer-upload-area');
        const fileInput = modalContent.querySelector('#flyer-file-input');
        const fileInfo = modalContent.querySelector('#flyer-file-info');
        const fileName = modalContent.querySelector('#flyer-file-name');
        const fileSize = modalContent.querySelector('#flyer-file-size');

        let selectedFile = null;

        uploadArea.addEventListener('click', () => fileInput.click());

        fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file && file.type === 'application/pdf') {
                if (file.size > 10 * 1024 * 1024) {
                    if (window.NotificationModule) {
                        NotificationModule.error('Plik jest zbyt duży. Maksymalny rozmiar to 10 MB.');
                    }
                    return;
                }
                
                selectedFile = file;
                fileName.textContent = file.name;
                fileSize.textContent = formatFileSize(file.size);
                fileInfo.style.display = 'flex';
                uploadArea.classList.add('has-file');
                uploadArea.querySelector('.flyer-upload-text').textContent = 'Plik został wybrany';
            }
        });

        // Przeciąganie pliku
        uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            uploadArea.style.borderColor = 'var(--accent-neon-blue)';
        });

        uploadArea.addEventListener('dragleave', () => {
            uploadArea.style.borderColor = 'var(--border-color)';
        });

        uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadArea.style.borderColor = 'var(--border-color)';
            
            const file = e.dataTransfer.files[0];
            if (file && file.type === 'application/pdf') {
                if (file.size > 10 * 1024 * 1024) {
                    if (window.NotificationModule) {
                        NotificationModule.error('Plik jest zbyt duży. Maksymalny rozmiar to 10 MB.');
                    }
                    return;
                }
                
                selectedFile = file;
                fileName.textContent = file.name;
                fileSize.textContent = formatFileSize(file.size);
                fileInfo.style.display = 'flex';
                uploadArea.classList.add('has-file');
                uploadArea.querySelector('.flyer-upload-text').textContent = 'Plik został wybrany';
            }
        });

        function formatFileSize(bytes) {
            if (bytes < 1024) return bytes + ' B';
            if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
            return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
        }

        if (window.ModalModule) {
            ModalModule.show({
                title: 'Dodaj Gazetkę Reklamową',
                icon: 'fas fa-plus',
                customContent: modalContent,
                size: 'medium',
                actions: [
                    ModalModule.createModalButton('Anuluj', 'cancel-flyer', false, 'fas fa-times', () => {
                        ModalModule.hide();
                    }),
                    ModalModule.createModalButton('Dodaj Gazetkę', 'save-flyer', true, 'fas fa-check', async () => {
                        const name = modalContent.querySelector('#flyer-name').value.trim();
                        const startDate = modalContent.querySelector('#flyer-start-date').value;
                        const endDate = modalContent.querySelector('#flyer-end-date').value;

                        if (!name || !startDate || !endDate || !selectedFile) {
                            if (window.NotificationModule) {
                                NotificationModule.error('Wypełnij wszystkie pola i wybierz plik PDF');
                            }
                            return;
                        }

                        if (new Date(startDate) > new Date(endDate)) {
                            if (window.NotificationModule) {
                                NotificationModule.error('Data zakończenia nie może być wcześniejsza niż data rozpoczęcia');
                            }
                            return;
                        }

                        try {
                            const pdfBase64 = await PromotionalFlyersModule.fileToBase64(selectedFile);
                            
                            await PromotionalFlyersModule.addFlyer({
                                name: name,
                                startDate: startDate,
                                endDate: endDate,
                                pdfBase64: pdfBase64,
                                fileName: selectedFile.name,
                                fileSize: selectedFile.size
                            });

                            if (window.NotificationModule) {
                                NotificationModule.success('Gazetka została dodana pomyślnie!', 'Sukces');
                            }

                            ModalModule.hide();
                            refreshFlyersList();
                        } catch (error) {
                            console.error('[PromotionalFlyersUI] Błąd dodawania gazetki:', error);
                            if (window.NotificationModule) {
                                NotificationModule.error('Nie udało się dodać gazetki: ' + error.message);
                            }
                        }
                    })
                ]
            });
        }
    }

    /**
     * Podgląd gazetki
     */
    function previewFlyer(flyer) {
        const pdfData = 'data:application/pdf;base64,' + flyer.pdfBase64;
        
        const modalContent = document.createElement('div');
        modalContent.style.width = '100%';
        modalContent.style.height = '70vh';
        
        modalContent.innerHTML = `
            <iframe src="${pdfData}" style="width: 100%; height: 100%; border: none; border-radius: 8px;"></iframe>
        `;

        if (window.ModalModule) {
            ModalModule.show({
                title: 'Podgląd: ' + flyer.name,
                icon: 'fas fa-eye',
                customContent: modalContent,
                size: 'large',
                actions: [
                    ModalModule.createModalButton('Zamknij', 'close-preview', false, 'fas fa-times', () => {
                        ModalModule.hide();
                    })
                ]
            });
        }
    }

    /**
     * Edycja gazetki
     */
    function editFlyer(flyer) {
        // Usunięto blokadę dla gazetek z portalu - można teraz edytować wszystkie gazetki
        const modalContent = document.createElement('div');
        modalContent.className = 'flyer-upload-modal';

        modalContent.innerHTML = `
            <div class="flyer-form-group">
                <label for="flyer-name-edit">Nazwa gazetki *</label>
                <input type="text" id="flyer-name-edit" value="${flyer.name}" maxlength="100">
            </div>

            <div class="flyer-form-group">
                <label for="flyer-start-date-edit">Data rozpoczęcia *</label>
                <input type="date" id="flyer-start-date-edit" value="${flyer.startDate}">
            </div>

            <div class="flyer-form-group">
                <label for="flyer-end-date-edit">Data zakończenia *</label>
                <input type="date" id="flyer-end-date-edit" value="${flyer.endDate}">
            </div>
        `;

        if (window.ModalModule) {
            ModalModule.show({
                title: 'Edytuj Gazetkę',
                icon: 'fas fa-edit',
                customContent: modalContent,
                size: 'medium',
                actions: [
                    ModalModule.createModalButton('Anuluj', 'cancel-edit', false, 'fas fa-times', () => {
                        ModalModule.hide();
                    }),
                    ModalModule.createModalButton('Zapisz', 'save-edit', true, 'fas fa-check', async () => {
                        const name = modalContent.querySelector('#flyer-name-edit').value.trim();
                        const startDate = modalContent.querySelector('#flyer-start-date-edit').value;
                        const endDate = modalContent.querySelector('#flyer-end-date-edit').value;

                        if (!name || !startDate || !endDate) {
                            if (window.NotificationModule) {
                                NotificationModule.error('Wypełnij wszystkie pola');
                            }
                            return;
                        }

                        if (new Date(startDate) > new Date(endDate)) {
                            if (window.NotificationModule) {
                                NotificationModule.error('Data zakończenia nie może być wcześniejsza niż data rozpoczęcia');
                            }
                            return;
                        }

                        await PromotionalFlyersModule.updateFlyer(flyer.id, {
                            name: name,
                            startDate: startDate,
                            endDate: endDate
                        });

                        if (window.NotificationModule) {
                            NotificationModule.success('Gazetka została zaktualizowana', 'Sukces');
                        }

                        ModalModule.hide();
                        refreshFlyersList();
                    })
                ]
            });
        }
    }

    /**
     * Przełącza włączenie/wyłączenie gazetki
     */
    async function toggleFlyer(flyer) {
        const newStatus = !flyer.enabled;
        await PromotionalFlyersModule.toggleFlyer(flyer.id, newStatus);

        if (window.NotificationModule) {
            NotificationModule.success(
                newStatus ? 'Gazetka została włączona' : 'Gazetka została wyłączona',
                'Sukces'
            );
        }

        refreshFlyersList();
    }

    /**
     * Usuwa gazetkę
     */
    /**
     * Usuwa gazetkę - PROSTA WERSJA z natywnym confirm()
     */
    async function deleteFlyer(flyer) {
        const flyerName = flyer.name || 'ta gazetka';
        
        // Proste natywne potwierdzenie
        if (!confirm(`Czy na pewno chcesz usunąć gazetkę "${flyerName}"?`)) {
            console.log('[PromotionalFlyersUI] ❌ Usuwanie anulowane');
            return;
        }
        
        console.log('[PromotionalFlyersUI] ✅ Potwierdzono usunięcie:', flyerName);
        
        try {
            await PromotionalFlyersModule.removeFlyer(flyer.id);
            
            if (window.NotificationModule) {
                NotificationModule.success('Gazetka została usunięta', 'Sukces');
            }
            
            refreshFlyersList();
        } catch (error) {
            console.error('[PromotionalFlyersUI] ❌ Błąd usuwania:', error);
            if (window.NotificationModule) {
                NotificationModule.error('Błąd podczas usuwania gazetki: ' + error.message);
            } else {
                alert('Błąd podczas usuwania gazetki: ' + error.message);
            }
        }
    }

    return {
        init,
        refreshFlyersList
    };
})();

// Eksportuj globalnie
window.PromotionalFlyersUI = PromotionalFlyersUI;
