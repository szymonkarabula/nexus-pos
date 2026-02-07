/**
 * ================================================
 * MODUŁ: Ustawienia Kart Lojalnościowych
 * ================================================
 * Obsługa modala ustawień kart lojalnościowych (osobny kafelek)
 */

const LoyaltyCardsSettingsModule = (() => {
    'use strict';

    /**
     * Inicjalizacja modala ustawień
     */
    async function init(modal) {
        console.log('[LoyaltyCardsSettings] Inicjalizacja ustawień kart lojalnościowych...');
        
        // Pobierz aktualne ustawienia
        let settings = {};
        try {
            if (window.electronAPI && window.electronAPI.getSettings) {
                const settingsWrapper = await window.electronAPI.getSettings();
                settings = settingsWrapper?.settings || {};
                // Aktualizuj AppState
                if (!window.AppState) window.AppState = {};
                window.AppState.settings = settings;
            } else if (window.AppState && window.AppState.settings) {
                settings = window.AppState.settings;
            }
        } catch (e) {
            console.warn('[LoyaltyCardsSettings] Błąd pobierania ustawień:', e);
        }
        
        // Renderuj zawartość
        render(modal, settings);
        
        // Podłącz listenery
        attachListeners(modal);
    }

    /**
     * Renderuje zawartość modala
     */
    function render(modal, settings) {
        // Obsługa przypadku, gdy modal jest elementem DOM lub obiektem z referencją do elementu
        const modalEl = modal instanceof HTMLElement ? modal : (modal.element || document.getElementById('main-modal'));
        const contentDiv = modalEl.querySelector('.modal-content-area');
        if (!contentDiv) return;

        // Pobierz stan z ustawień - upewnij się, że czytamy z poprawnej ścieżki
        const loyaltyEnabled = settings?.europlatform?.loyaltyCards?.enabled || false;
        
        // Pobierz formaty kart (prefix, długość)
        const formats = settings?.europlatform?.loyaltyCards?.formats || [];
        
        // Jeśli brak formatów, dodaj domyślny
        if (formats.length === 0) {
            formats.push({ prefix: '9989', clientCodeLength: 9, enabled: true });
        }

        // Funkcja pomocnicza do renderowania pojedynczej karty
        const renderCardItem = (format, index) => {
            const exampleClientCode = '0'.repeat(Math.max(0, format.clientCodeLength - 3)) + '123';
            return `
                <div class="lc-card-item" data-index="${index}">
                    <div class="lc-card-header">
                        <div class="lc-card-number">
                            <i class="fas fa-id-card"></i>
                            <span>Karta #${index + 1}</span>
                        </div>
                        <button class="lc-delete-btn" data-index="${index}" title="Usuń kartę">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                    
                    <div class="lc-card-body">
                        <div class="lc-card-inputs">
                            <div class="lc-input-group">
                                <label class="lc-input-label">
                                    <i class="fas fa-hashtag"></i>
                                    Prefiks
                                </label>
                                <input type="text" class="lc-input lc-card-prefix" data-index="${index}" value="${format.prefix || ''}" placeholder="9989" maxlength="10">
                            </div>
                            
                            <div class="lc-input-group">
                                <label class="lc-input-label">
                                    <i class="fas fa-ruler-horizontal"></i>
                                    Długość
                                </label>
                                <input type="number" class="lc-input lc-card-length" data-index="${index}" value="${format.clientCodeLength || 9}" placeholder="9" min="1" max="20">
                            </div>
                        </div>
                        
                        <div class="lc-card-preview">
                            <div class="lc-preview-label">
                                <i class="fas fa-barcode"></i>
                                Przykład
                            </div>
                            <div class="lc-preview-code" data-index="${index}">
                                ${format.prefix || ''}${exampleClientCode}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        };

        contentDiv.innerHTML = `
            <style>
                .lc-container {
                    padding: 0;
                    max-width: 900px;
                    margin: 0 auto;
                }
                
                .lc-toggle-card {
                    background: linear-gradient(135deg, rgba(52, 152, 219, 0.15) 0%, rgba(41, 128, 185, 0.1) 100%);
                    border: 2px solid rgba(52, 152, 219, 0.3);
                    border-radius: 16px;
                    padding: 2rem;
                    margin-bottom: 2rem;
                    transition: all 0.3s ease;
                    position: relative;
                    overflow: hidden;
                }
                
                .lc-toggle-content {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    position: relative;
                    z-index: 1;
                }
                
                .lc-toggle-left {
                    display: flex;
                    gap: 1.5rem;
                    align-items: center;
                    flex: 1;
                }
                
                .lc-toggle-icon {
                    width: 60px;
                    height: 60px;
                    background: linear-gradient(135deg, var(--nexus-blue) 0%, #2980b9 100%);
                    border-radius: 14px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 1.8rem;
                    color: white;
                    box-shadow: 0 4px 12px rgba(52, 152, 219, 0.4);
                }
                
                .lc-toggle-text h3 {
                    margin: 0 0 0.5rem 0;
                    font-size: 1.4rem;
                    font-weight: 700;
                    color: #fff;
                }
                
                .lc-toggle-text p {
                    margin: 0;
                    font-size: 0.95rem;
                    color: rgba(255, 255, 255, 0.7);
                    line-height: 1.5;
                }
                
                .lc-config-section {
                    transition: all 0.3s ease;
                }
                
                .lc-section-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 1.5rem;
                    padding: 1.5rem;
                    background: rgba(0, 0, 0, 0.2);
                    border-radius: 12px;
                    border: 1px solid rgba(255, 255, 255, 0.1);
                }
                
                .lc-section-title {
                    display: flex;
                    align-items: center;
                    gap: 0.8rem;
                }
                
                .lc-section-title i {
                    color: var(--nexus-blue);
                    font-size: 1.3rem;
                }
                
                .lc-section-title h4 {
                    margin: 0;
                    font-size: 1.1rem;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 1px;
                    color: rgba(255, 255, 255, 0.9);
                }
                
                .lc-add-btn {
                    padding: 0.8rem 1.5rem;
                    background: linear-gradient(135deg, #2ecc71 0%, #27ae60 100%);
                    border: none;
                    border-radius: 10px;
                    color: white;
                    font-weight: 600;
                    font-size: 0.95rem;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 0.6rem;
                    transition: all 0.3s ease;
                    box-shadow: 0 2px 8px rgba(46, 204, 113, 0.3);
                }
                
                .lc-add-btn:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(46, 204, 113, 0.5);
                }
                
                .lc-add-btn i {
                    font-size: 1rem;
                }
                
                .lc-cards-list {
                    display: grid;
                    gap: 1.5rem;
                    margin-bottom: 1rem;
                }
                
                .lc-card-item {
                    background: rgba(0, 0, 0, 0.3);
                    border: 2px solid rgba(255, 255, 255, 0.1);
                    border-radius: 16px;
                    overflow: hidden;
                    transition: all 0.3s ease;
                }
                
                .lc-card-item:hover {
                    border-color: rgba(52, 152, 219, 0.4);
                    box-shadow: 0 4px 20px rgba(52, 152, 219, 0.2);
                }
                
                .lc-card-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 1.2rem 1.5rem;
                    background: rgba(52, 152, 219, 0.15);
                    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                }
                
                .lc-card-number {
                    display: flex;
                    align-items: center;
                    gap: 0.8rem;
                    font-weight: 700;
                    font-size: 1rem;
                    color: var(--nexus-blue);
                }
                
                .lc-card-number i {
                    font-size: 1.1rem;
                }
                
                .lc-delete-btn {
                    padding: 0.5rem 1rem;
                    background: rgba(231, 76, 60, 0.2);
                    border: 1px solid rgba(231, 76, 60, 0.4);
                    border-radius: 8px;
                    color: #e74c3c;
                    cursor: pointer;
                    transition: all 0.3s ease;
                    font-size: 0.9rem;
                }
                
                .lc-delete-btn:hover {
                    background: rgba(231, 76, 60, 0.4);
                    transform: scale(1.05);
                }
                
                .lc-card-body {
                    padding: 1.5rem;
                    display: grid;
                    grid-template-columns: 2fr 1fr;
                    gap: 1.5rem;
                    align-items: center;
                }
                
                .lc-card-inputs {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 1rem;
                }
                
                .lc-input-group {
                    position: relative;
                }
                
                .lc-input-label {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    margin-bottom: 0.6rem;
                    font-weight: 600;
                    font-size: 0.85rem;
                    color: rgba(255, 255, 255, 0.7);
                }
                
                .lc-input-label i {
                    color: var(--nexus-blue);
                    font-size: 0.8rem;
                }
                
                .lc-input {
                    width: 100%;
                    padding: 0.8rem;
                    background: linear-gradient(135deg, rgba(0, 0, 0, 0.4) 0%, rgba(0, 0, 0, 0.6) 100%);
                    border: 2px solid rgba(52, 152, 219, 0.3);
                    border-radius: 10px;
                    color: #fff;
                    font-size: 1.1rem;
                    font-family: 'Courier New', monospace;
                    font-weight: bold;
                    text-align: center;
                    box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.4);
                    outline: none;
                    transition: all 0.3s ease;
                }
                
                .lc-input:focus {
                    border-color: var(--nexus-blue);
                    box-shadow: 0 0 0 3px rgba(52, 152, 219, 0.2), inset 0 2px 4px rgba(0, 0, 0, 0.4);
                    transform: translateY(-2px);
                }
                
                .lc-input::placeholder {
                    color: rgba(255, 255, 255, 0.3);
                }
                
                .lc-card-preview {
                    background: linear-gradient(135deg, rgba(46, 204, 113, 0.15) 0%, rgba(39, 174, 96, 0.1) 100%);
                    border: 2px solid rgba(46, 204, 113, 0.3);
                    border-radius: 12px;
                    padding: 1rem;
                    text-align: center;
                }
                
                .lc-preview-label {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.5rem;
                    margin-bottom: 0.8rem;
                    font-size: 0.75rem;
                    text-transform: uppercase;
                    letter-spacing: 1px;
                    font-weight: 700;
                    color: rgba(46, 204, 113, 0.9);
                }
                
                .lc-preview-code {
                    font-family: 'Courier New', monospace;
                    font-size: 1.3rem;
                    font-weight: bold;
                    color: #2ecc71;
                    background: rgba(0, 0, 0, 0.4);
                    padding: 0.8rem;
                    border-radius: 8px;
                    letter-spacing: 2px;
                    box-shadow: 0 2px 8px rgba(46, 204, 113, 0.2);
                    text-shadow: 0 0 8px rgba(46, 204, 113, 0.3);
                    transition: all 0.3s ease;
                    word-break: break-all;
                }
                
                .lc-empty-state {
                    text-align: center;
                    padding: 3rem 2rem;
                    background: rgba(0, 0, 0, 0.2);
                    border: 2px dashed rgba(255, 255, 255, 0.2);
                    border-radius: 16px;
                    color: rgba(255, 255, 255, 0.6);
                }
                
                .lc-empty-state i {
                    font-size: 3rem;
                    margin-bottom: 1rem;
                    opacity: 0.3;
                }
                
                .lc-empty-state p {
                    margin: 0;
                    font-size: 1.1rem;
                }
            </style>
            
            <div class="lc-container">
                <!-- Główny przełącznik -->
                <div class="lc-toggle-card">
                    <div class="lc-toggle-content">
                        <div class="lc-toggle-left">
                            <div class="lc-toggle-icon">
                                <i class="fas fa-id-card"></i>
                            </div>
                            <div class="lc-toggle-text">
                                <h3>Obsługa Kart Lojalnościowych</h3>
                                <p>Automatyczne rozpoznawanie i obsługa kart lojalnościowych podczas skanowania</p>
                            </div>
                        </div>
                        <div class="ep-setting-control">
                            <label class="toggle-switch" style="transform: scale(1.4);">
                                <input type="checkbox" id="lc-enabled-toggle" ${loyaltyEnabled ? 'checked' : ''}>
                                <span class="slider"></span>
                            </label>
                        </div>
                    </div>
                </div>

                <!-- Konfiguracja Kart (widoczna tylko gdy włączone) -->
                <div id="lc-config-section" class="lc-config-section" style="display: ${loyaltyEnabled ? 'block' : 'none'};">
                    
                    <!-- Nagłówek sekcji z przyciskiem dodawania -->
                    <div class="lc-section-header">
                        <div class="lc-section-title">
                            <i class="fas fa-layer-group"></i>
                            <h4>Zdefiniowane Karty (${formats.length})</h4>
                        </div>
                        <button class="lc-add-btn" id="lc-add-card-btn">
                            <i class="fas fa-plus"></i>
                            Dodaj Kartę
                        </button>
                    </div>
                    
                    <!-- Lista kart -->
                    <div class="lc-cards-list" id="lc-cards-list">
                        ${formats.length === 0 ? `
                            <div class="lc-empty-state">
                                <i class="fas fa-id-card"></i>
                                <p>Brak zdefiniowanych kart. Kliknij "Dodaj Kartę" aby rozpocząć.</p>
                            </div>
                        ` : formats.map((format, index) => renderCardItem(format, index)).join('')}
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Podłącz listenery
     */
    function attachListeners(modal) {
        const modalEl = modal instanceof HTMLElement ? modal : (modal.element || document.getElementById('main-modal'));
        const toggle = modalEl.querySelector('#lc-enabled-toggle');
        const configSection = modalEl.querySelector('#lc-config-section');
        const addCardBtn = modalEl.querySelector('#lc-add-card-btn');
        const cardsList = modalEl.querySelector('#lc-cards-list');
        
        // Funkcja aktualizująca podgląd pojedynczej karty
        function updateCardPreview(index) {
            const prefixInput = modalEl.querySelector(`.lc-card-prefix[data-index="${index}"]`);
            const lengthInput = modalEl.querySelector(`.lc-card-length[data-index="${index}"]`);
            const previewCode = modalEl.querySelector(`.lc-preview-code[data-index="${index}"]`);
            
            if (!prefixInput || !lengthInput || !previewCode) return;
            
            const prefix = prefixInput.value || '';
            const length = parseInt(lengthInput.value) || 9;
            
            // Generuj przykładowy kod klienta
            const clientCodeLength = Math.max(0, length);
            const zerosCount = Math.max(0, clientCodeLength - 3);
            const clientCode = '0'.repeat(zerosCount) + '123';
            const fullCode = prefix + clientCode;
            
            // Aktualizuj podgląd z animacją
            previewCode.style.opacity = '0.5';
            previewCode.style.transform = 'scale(0.95)';
            
            setTimeout(() => {
                previewCode.textContent = fullCode || 'Brak danych';
                previewCode.style.opacity = '1';
                previewCode.style.transform = 'scale(1)';
            }, 100);
            
            // Walidacja wizualna
            if (prefix && prefix.length > 0) {
                prefixInput.style.borderColor = 'rgba(46, 204, 113, 0.5)';
            } else {
                prefixInput.style.borderColor = 'rgba(231, 76, 60, 0.5)';
            }
            
            if (length >= 1 && length <= 20) {
                lengthInput.style.borderColor = 'rgba(46, 204, 113, 0.5)';
            } else {
                lengthInput.style.borderColor = 'rgba(231, 76, 60, 0.5)';
            }
        }
        
        // Funkcja do odświeżania indeksów po zmianach
        function refreshCardIndices() {
            const cards = cardsList.querySelectorAll('.lc-card-item');
            cards.forEach((card, newIndex) => {
                card.dataset.index = newIndex;
                card.querySelector('.lc-card-number span').textContent = `Karta #${newIndex + 1}`;
                
                // Aktualizuj data-index dla wszystkich elementów
                card.querySelectorAll('[data-index]').forEach(el => {
                    el.dataset.index = newIndex;
                });
            });
            
            // Aktualizuj licznik w nagłówku
            const titleCount = modalEl.querySelector('.lc-section-title h4');
            if (titleCount) {
                titleCount.textContent = `Zdefiniowane Karty (${cards.length})`;
            }
        }
        
        // Listener dla przełącznika głównego
        if (toggle) {
            toggle.addEventListener('change', () => {
                if (configSection) {
                    if (toggle.checked) {
                        configSection.style.display = 'block';
                        configSection.style.opacity = '0';
                        configSection.style.transform = 'translateY(-10px)';
                        setTimeout(() => {
                            configSection.style.transition = 'all 0.3s ease';
                            configSection.style.opacity = '1';
                            configSection.style.transform = 'translateY(0)';
                        }, 10);
                    } else {
                        configSection.style.opacity = '0';
                        configSection.style.transform = 'translateY(-10px)';
                        setTimeout(() => {
                            configSection.style.display = 'none';
                        }, 300);
                    }
                }
            });
        }
        
        // Listener dla przycisku dodawania karty
        if (addCardBtn) {
            addCardBtn.addEventListener('click', () => {
                const cards = cardsList.querySelectorAll('.lc-card-item');
                const newIndex = cards.length;
                
                // Usuń empty state jeśli istnieje
                const emptyState = cardsList.querySelector('.lc-empty-state');
                if (emptyState) {
                    emptyState.remove();
                }
                
                // Stwórz nową kartę
                const newCard = document.createElement('div');
                newCard.className = 'lc-card-item';
                newCard.dataset.index = newIndex;
                newCard.innerHTML = `
                    <div class="lc-card-header">
                        <div class="lc-card-number">
                            <i class="fas fa-id-card"></i>
                            <span>Karta #${newIndex + 1}</span>
                        </div>
                        <button class="lc-delete-btn" data-index="${newIndex}" title="Usuń kartę">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                    
                    <div class="lc-card-body">
                        <div class="lc-card-inputs">
                            <div class="lc-input-group">
                                <label class="lc-input-label">
                                    <i class="fas fa-hashtag"></i>
                                    Prefiks
                                </label>
                                <input type="text" class="lc-input lc-card-prefix" data-index="${newIndex}" value="" placeholder="9989" maxlength="10">
                            </div>
                            
                            <div class="lc-input-group">
                                <label class="lc-input-label">
                                    <i class="fas fa-ruler-horizontal"></i>
                                    Długość
                                </label>
                                <input type="number" class="lc-input lc-card-length" data-index="${newIndex}" value="9" placeholder="9" min="1" max="20">
                            </div>
                        </div>
                        
                        <div class="lc-card-preview">
                            <div class="lc-preview-label">
                                <i class="fas fa-barcode"></i>
                                Przykład
                            </div>
                            <div class="lc-preview-code" data-index="${newIndex}">
                                000000123
                            </div>
                        </div>
                    </div>
                `;
                
                // Dodaj z animacją
                newCard.style.opacity = '0';
                newCard.style.transform = 'translateY(-20px)';
                cardsList.appendChild(newCard);
                
                setTimeout(() => {
                    newCard.style.transition = 'all 0.3s ease';
                    newCard.style.opacity = '1';
                    newCard.style.transform = 'translateY(0)';
                }, 10);
                
                // Podłącz listenery dla nowej karty
                attachCardListeners(newIndex);
                updateCardPreview(newIndex);
            });
        }
        
        // Funkcja podłączająca listenery dla pojedynczej karty
        function attachCardListeners(index) {
            const prefixInput = modalEl.querySelector(`.lc-card-prefix[data-index="${index}"]`);
            const lengthInput = modalEl.querySelector(`.lc-card-length[data-index="${index}"]`);
            const deleteBtn = modalEl.querySelector(`.lc-delete-btn[data-index="${index}"]`);
            
            if (prefixInput) {
                prefixInput.addEventListener('input', () => updateCardPreview(index));
                prefixInput.addEventListener('focus', function() {
                    this.style.transform = 'translateY(-2px)';
                });
                prefixInput.addEventListener('blur', function() {
                    this.style.transform = 'translateY(0)';
                });
            }
            
            if (lengthInput) {
                lengthInput.addEventListener('input', () => updateCardPreview(index));
                lengthInput.addEventListener('focus', function() {
                    this.style.transform = 'translateY(-2px)';
                });
                lengthInput.addEventListener('blur', function() {
                    this.style.transform = 'translateY(0)';
                });
            }
            
            if (deleteBtn) {
                deleteBtn.addEventListener('click', () => {
                    const card = modalEl.querySelector(`.lc-card-item[data-index="${index}"]`);
                    if (!card) return;
                    
                    // Animacja usuwania
                    card.style.opacity = '0';
                    card.style.transform = 'translateX(-20px)';
                    
                    setTimeout(() => {
                        card.remove();
                        refreshCardIndices();
                        
                        // Jeśli nie ma więcej kart, pokaż empty state
                        const remainingCards = cardsList.querySelectorAll('.lc-card-item');
                        if (remainingCards.length === 0) {
                            cardsList.innerHTML = `
                                <div class="lc-empty-state">
                                    <i class="fas fa-id-card"></i>
                                    <p>Brak zdefiniowanych kart. Kliknij "Dodaj Kartę" aby rozpocząć.</p>
                                </div>
                            `;
                        }
                        
                        // Przepodłącz listenery dla wszystkich kart
                        cardsList.querySelectorAll('.lc-card-item').forEach((c, i) => {
                            attachCardListeners(i);
                        });
                    }, 300);
                });
            }
        }
        
        // Podłącz listenery dla istniejących kart
        const existingCards = cardsList.querySelectorAll('.lc-card-item');
        existingCards.forEach((card, index) => {
            attachCardListeners(index);
            updateCardPreview(index);
        });
    }

    /**
     * Zapisuje ustawienia
     */
    async function save(modal) {
        const modalEl = modal instanceof HTMLElement ? modal : (modal.element || document.getElementById('main-modal'));
        const toggle = modalEl.querySelector('#lc-enabled-toggle');
        const cardsList = modalEl.querySelector('#lc-cards-list');
        
        if (!toggle) return false;
        
        const isEnabled = toggle.checked;
        const formats = [];
        
        if (isEnabled) {
            // Zbierz dane ze wszystkich kart
            const cards = cardsList.querySelectorAll('.lc-card-item');
            
            if (cards.length === 0) {
                if (window.NotificationModule) {
                    NotificationModule.warning('Musisz dodać przynajmniej jedną kartę lojalnościową', 'Błąd');
                }
                return false;
            }
            
            // Walidacja i zbieranie danych z każdej karty
            for (let i = 0; i < cards.length; i++) {
                const prefixInput = cards[i].querySelector('.lc-card-prefix');
                const lengthInput = cards[i].querySelector('.lc-card-length');
                
                if (!prefixInput || !lengthInput) continue;
                
                const prefix = prefixInput.value.trim();
                const length = parseInt(lengthInput.value, 10);
                
                // Walidacja
                if (!prefix) {
                    if (window.NotificationModule) {
                        NotificationModule.warning(`Karta #${i + 1}: Prefiks nie może być pusty`, 'Błąd');
                    }
                    return false;
                }
                
                if (isNaN(length) || length < 1 || length > 20) {
                    if (window.NotificationModule) {
                        NotificationModule.warning(`Karta #${i + 1}: Długość kodu musi być liczbą od 1 do 20`, 'Błąd');
                    }
                    return false;
                }
                
                // Sprawdź duplikaty prefiksów
                if (formats.some(f => f.prefix === prefix)) {
                    if (window.NotificationModule) {
                        NotificationModule.warning(`Karta #${i + 1}: Prefiks "${prefix}" już istnieje`, 'Błąd');
                    }
                    return false;
                }
                
                // Dodaj format
                formats.push({
                    prefix: prefix,
                    clientCodeLength: length,
                    clientCodePattern: 'D',
                    discountLevel: null,
                    enabled: true
                });
            }
        }
        
        try {
            // Pobierz aktualne ustawienia
            let settings = {};
            if (window.electronAPI && window.electronAPI.getSettings) {
                const settingsWrapper = await window.electronAPI.getSettings();
                settings = settingsWrapper?.settings || {};
            } else if (window.AppState && window.AppState.settings) {
                settings = JSON.parse(JSON.stringify(window.AppState.settings));
            }
            
            // Inicjalizacja struktury
            if (!settings.europlatform) settings.europlatform = {};
            if (!settings.europlatform.loyaltyCards) settings.europlatform.loyaltyCards = {};
            
            // Zapisz stan włączenia i formaty
            settings.europlatform.loyaltyCards.enabled = isEnabled;
            settings.europlatform.loyaltyCards.formats = formats;
            
            console.log('[LoyaltyCardsSettings] Próba zapisu ustawień:', {
                enabled: isEnabled,
                formatsCount: formats.length,
                formats: formats
            });

            // Zapisz do pliku
            if (window.electronAPI && window.electronAPI.saveSettings) {
                const result = await window.electronAPI.saveSettings(settings);
                if (result && result.success === false) {
                    throw new Error(result.error || 'Błąd zapisu pliku ustawień');
                }
            }
            
            // Aktualizuj AppState
            if (window.AppState) {
                window.AppState.settings = settings;
                console.log('[LoyaltyCardsSettings] AppState zaktualizowany pomyślnie');
            }
            
            if (window.NotificationModule) {
                NotificationModule.success(
                    `Zapisano ${formats.length} ${formats.length === 1 ? 'kartę' : formats.length < 5 ? 'karty' : 'kart'} lojalnościowych`, 
                    'Sukces'
                );
            }
            
            return true;
        } catch (e) {
            console.error('[LoyaltyCardsSettings] Błąd zapisu:', e);
            if (window.NotificationModule) {
                NotificationModule.error('Nie udało się zapisać ustawień: ' + e.message, 'Błąd');
            }
            return false;
        }
    }

    return {
        init,
        save
    };
})();

// Eksport do globalnego scope
window.LoyaltyCardsSettingsModule = LoyaltyCardsSettingsModule;