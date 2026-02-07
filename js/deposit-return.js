/**
 * ================================================
 * MODUŁ: Zwrot Kaucji (Deposit Return)
 * ================================================
 * Obsługa modala zwrotu kaucji z nowoczesnym interfejsem
 */

const DepositReturnModule = (() => {
    'use strict';

    let selectedDeposit = null;

    /**
     * ETAP 1: Wybór kaucji
     */
    async function init() {
        console.log('[DepositReturn] Inicjalizacja modala wyboru kaucji...');
        
        // Sprawdź dostępność AppState
        if (typeof AppState === 'undefined' || !AppState) {
            console.error('[DepositReturn] AppState nie jest dostępne podczas inicjalizacji');
            if (window.NotificationModule) {
                NotificationModule.error("Błąd inicjalizacji. Spróbuj ponownie.", "Błąd");
            }
            return;
        }
        
        // Sprawdź, czy zmiana jest otwarta
        if (AppState.shift && !AppState.shift.isOpen) {
            if (window.ShiftManagementModule && window.ShiftManagementModule.showModal) {
                window.ShiftManagementModule.showModal('initial');
            }
            return;
        }
        
        // Pobierz unikalne kaucje z bazy produktów
        console.log('[DepositReturn] Wywołuję getUniqueDeposits()...');
        const uniqueDeposits = getUniqueDeposits();
        console.log('[DepositReturn] getUniqueDeposits() zwróciło:', uniqueDeposits);
        console.log('[DepositReturn] Liczba znalezionych kaucji:', uniqueDeposits.length);
        
        if (uniqueDeposits.length === 0) {
            console.warn('[DepositReturn] ⚠️ Brak kaucji - pokazuję alert');
            if (window.NotificationModule) {
                NotificationModule.alert("Brak skonfigurowanych kaucji w bazie produktów.", "Brak Kaucji");
            }
            return;
        }

        console.log('[DepositReturn] ✅ Znaleziono kaucje, pokazuję modal wyboru');
        // Pokaż modal wyboru kaucji (ETAP 1)
        showDepositSelectionModal(uniqueDeposits);
    }

    /**
     * Modal wyboru kaucji (bez ilości, tylko przyciski)
     */
    function showDepositSelectionModal(deposits) {
        const modalContent = document.createElement('div');
        modalContent.className = 'deposit-selection-modal';

        modalContent.innerHTML = `
            <div class="deposit-selection-content">
                <div class="modal-content-section">
                    <h4 style="text-align: center; margin-bottom: 0.5rem;">
                        <i class="fas fa-box"></i> Wybierz typ kaucji
                    </h4>
                    <p class="section-description" style="text-align: center; color: var(--text-secondary); margin-bottom: 1.5rem;">
                        Kliknij rodzaj opakowania, które chcesz zwrócić
                    </p>
                    <div id="deposit-tiles-container" class="deposit-tiles-grid"></div>
                </div>
            </div>
        `;
        
        if (window.ModalModule) {
            ModalModule.show({
                title: "Zwrot Kaucji",
                icon: 'fas fa-undo',
                customContent: modalContent,
                size: 'medium',
                actions: [
                    ModalModule.createModalButton("Anuluj", "deposit-cancel", false, "fas fa-times", () => {
                        ModalModule.hide();
                        selectedDeposit = null;
                    })
                ],
                onShown: () => {
                    setTimeout(() => {
                        initDepositSelection(modalContent, deposits);
                    }, 100);
                }
            });
        }
    }

    /**
     * Inicjalizuje kafelki wyboru kaucji
     */
    function initDepositSelection(modalContent, deposits) {
        const tilesContainer = modalContent.querySelector('#deposit-tiles-container');
        
        if (!tilesContainer) {
            console.error('[DepositReturn] Nie znaleziono kontenera kafelków');
            return;
        }

        // Utwórz kafelki dla każdej kaucji
        deposits.forEach((deposit, index) => {
            const tile = createDepositTile(deposit);
            tile.addEventListener('click', () => {
                // Po wyborze kaucji przejdź do ETAPU 2
                selectedDeposit = deposit;
                ModalModule.hide();
                // Małe opóźnienie przed pokazaniem drugiego modala
                setTimeout(() => {
                    showQuantityModal(deposit);
                }, 150);
            });
            tilesContainer.appendChild(tile);
        });
    }
    /**
     * ETAP 2: Modal pytania o ilość
     */
    function showQuantityModal(deposit) {
        const modalContent = document.createElement('div');
        modalContent.className = 'cash-operation-modal has-numpad';

        const formattedPrice = window.ShoppingCartModule?.formatPrice 
            ? window.ShoppingCartModule.formatPrice(deposit.price)
            : `${deposit.price.toFixed(2)} zł`;

        // Formatuj listę kodów produktów - UKRYTE (zgrupowane kody są nieczytelne)
        let codesHTML = '';
        /*
        if (deposit.codes && deposit.codes.length > 0) {
            codesHTML = `
                <p style="font-size: 0.9rem; color: var(--text-secondary); margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px solid var(--border-color-light);">
                    <i class="fas fa-barcode" style="color: var(--nexus-blue);"></i> 
                    Kody produktów: <strong style="color: var(--text-primary);">${deposit.codes.join(', ')}</strong>
                </p>
            `;
        }
        */

        modalContent.innerHTML = `
            <div class="cash-operation-main">
                <div class="modal-content-section" style="text-align: center;">
                    <div class="deposit-info-header" style="margin-bottom: 2rem; padding: 1.5rem; background: var(--bg-accent-light); border-radius: 12px;">
                        <div style="font-size: 3rem; color: var(--nexus-blue); margin-bottom: 0.5rem;">
                            <i class="fas fa-wine-bottle"></i>
                        </div>
                        <h3 style="font-size: 1.3rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.5rem;">
                            ${deposit.name}
                        </h3>
                        <p style="font-size: 1.1rem; color: var(--text-secondary);">
                            Cena jednostkowa: <strong style="color: var(--nexus-green);">${formattedPrice}</strong>
                        </p>
                        ${codesHTML}
                    </div>

                    <h4 style="font-size: 1.2rem; margin-bottom: 1rem; color: var(--text-primary);">
                        <i class="fas fa-calculator"></i> Ile sztuk zwracasz?
                    </h4>
                    <div class="quantity-input-wrapper" style="margin-bottom: 2rem;">
                        <input type="text" 
                               id="deposit-quantity-input" 
                               value="1" 
                               inputmode="none"
                               class="payment-amount-input numpad-input-modern"
                               placeholder="1"
                               autocomplete="off"
                               style="font-size: 3rem; text-align: center; height: 100px;">
                    </div>
                </div>
                
                <div class="cash-operation-actions">
                    <button class="cash-op-action-tile cash-op-action-cancel" id="deposit-quantity-cancel-btn">
                        <i class="fas fa-arrow-left"></i>
                        <span>Wróć</span>
                    </button>
                    <button class="cash-op-action-tile cash-op-action-confirm" id="deposit-quantity-confirm-btn">
                        <i class="fas fa-check"></i>
                        <span>Zatwierdź Zwrot</span>
                    </button>
                </div>
            </div>
            <div class="cash-operation-numpad-sidebar" id="deposit-numpad-sidebar"></div>
        `;
        
        // Dodaj numpad do sidebara
        const numpadSidebar = modalContent.querySelector('#deposit-numpad-sidebar');
        if (numpadSidebar && window.NumpadInputModule) {
            const numpad = NumpadInputModule.createNumpad('deposit-quantity-input');
            numpadSidebar.appendChild(numpad);
        }
        
        if (window.ModalModule) {
            ModalModule.show({
                title: "Ilość Zwracanej Kaucji",
                icon: 'fas fa-hashtag',
                customContent: modalContent,
                size: 'large',
                actions: [],
                onShown: () => {
                    setTimeout(() => {
                        initQuantityModal(modalContent, deposit);
                    }, 100);
                }
            });
            
            // Dodaj klasę layoutu
            document.getElementById('main-modal')?.classList.add('cash-operation-modal-layout');
        }
    }

    /**
     * Inicjalizuje modal ilości
     */
    function initQuantityModal(modalContent, deposit) {
        const quantityInput = modalContent.querySelector('#deposit-quantity-input');
        const cancelBtn = modalContent.querySelector('#deposit-quantity-cancel-btn');
        const confirmBtn = modalContent.querySelector('#deposit-quantity-confirm-btn');
        
        if (!quantityInput) {
            console.error('[DepositReturn] Nie znaleziono pola ilości');
            return;
        }

        // Inicjalizuj numpad
        const modalDialog = document.getElementById('main-modal');
        if (modalDialog && window.NumpadInputModule) {
            setTimeout(() => NumpadInputModule.initForModal(modalDialog), 50);
        }

        // Focus i select na pole ilości
        setTimeout(() => {
            quantityInput.focus();
            quantityInput.select();
        }, 150);

        // Walidacja ilości
        quantityInput.addEventListener('input', (e) => {
            const value = e.target.value.replace(/[^0-9]/g, '');
            e.target.value = value || '1';
        });
        
        quantityInput.addEventListener('keydown', (e) => {
            if (['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) return;
            if (e.key === 'Enter') {
                e.preventDefault();
                handleConfirmReturn(deposit, quantityInput);
                return;
            }
            if (!/[0-9]/.test(e.key) && !e.ctrlKey && !e.metaKey) e.preventDefault();
        });

        quantityInput.addEventListener('blur', (e) => {
            const value = parseInt(e.target.value, 10);
            if (isNaN(value) || value <= 0) {
                e.target.value = '1';
            }
        });
        
        // Obsługa przycisków
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => {
                ModalModule.hide();
                // Wróć do wyboru kaucji
                setTimeout(() => {
                    init();
                }, 150);
            });
        }
        
        if (confirmBtn) {
            confirmBtn.addEventListener('click', () => {
                handleConfirmReturn(deposit, quantityInput);
            });
        }
    }
    

    /**
     * Pobiera unikalne kaucje z bazy produktów i z koszyka
     */
    function getUniqueDeposits() {
        console.log('[DepositReturn] === ROZPOCZYNAM SPRAWDZANIE KAUCJI ===');
        console.log('[DepositReturn] typeof AppState:', typeof AppState);
        console.log('[DepositReturn] AppState:', AppState);
        
        // Używamy bezpośredniego dostępu do AppState (jest globalny)
        if (typeof AppState === 'undefined' || !AppState) {
            console.error('[DepositReturn] ❌ AppState nie jest dostępne!');
            console.error('[DepositReturn] window.AppState:', window.AppState);
            return [];
        }

        console.log('[DepositReturn] ✅ AppState jest dostępne');
        console.log('[DepositReturn] AppState.posProductDatabase:', AppState.posProductDatabase ? 'istnieje' : 'nie istnieje');
        console.log('[DepositReturn] AppState.productDatabase:', AppState.productDatabase ? 'istnieje' : 'nie istnieje');

        // Sprawdź różne możliwe nazwy bazy produktów
        const productDatabase = AppState.posProductDatabase || 
                                AppState.productDatabase || 
                                [];
        
        console.log('[DepositReturn] 📦 Liczba produktów w bazie:', productDatabase.length);
        console.log('[DepositReturn] productDatabase jest tablicą:', Array.isArray(productDatabase));
        
        // Pobierz również produkty-kaucje z koszyka (te które mają is_deposit_item: true)
        const cartDeposits = [];
        if (AppState.carts && Array.isArray(AppState.carts)) {
            AppState.carts.forEach(cart => {
                if (cart.items && Array.isArray(cart.items)) {
                    cart.items.forEach(item => {
                        if (item.product && item.product.is_deposit_item === true) {
                            cartDeposits.push(item.product);
                        }
                    });
                }
            });
        }
        console.log('[DepositReturn] Liczba produktów-kaucji w koszyku:', cartDeposits.length);
        
        if (!Array.isArray(productDatabase) || productDatabase.length === 0) {
            console.warn('[DepositReturn] Baza produktów jest pusta lub nie jest tablicą');
            // Jeśli baza jest pusta, ale są kaucje w koszyku, użyj tylko tych z koszyka
            if (cartDeposits.length === 0) {
                return [];
            }
        }

        // Sprawdź pierwszy produkt, aby zobaczyć strukturę
        if (productDatabase.length > 0) {
            console.log('[DepositReturn] Przykładowy produkt:', Object.keys(productDatabase[0]));
        }

        const depositsMap = {};
        let foundCount = 0;
        let checkedCount = 0;
        
        console.log('[DepositReturn] 🔍 Rozpoczynam przeglądanie produktów...');
        
        productDatabase.forEach((p, index) => {
            checkedCount++;
            
            // Loguj pierwsze 3 produkty dla debugowania
            if (index < 3) {
                console.log(`[DepositReturn] Produkt ${index}:`, {
                    Nazwa: p.Nazwa,
                    Nazwa_Kaucji: p.Nazwa_Kaucji,
                    Cena_Kaucji: p.Cena_Kaucji,
                    nazwa_kaucji: p.nazwa_kaucji,
                    cena_kaucji: p.cena_kaucji,
                    depositName: p.depositName,
                    depositPrice: p.depositPrice
                });
            }
            
            // Sprawdź różne możliwe nazwy pól dla kaucji
            let depositNameRaw = p.Nazwa_Kaucji || p.nazwa_kaucji || p.depositName || '';
            let depositPrice = parseFloat(p.Cena_Kaucji || p.cena_kaucji || p.depositPrice || 0);
            
            // NOWA LOGIKA: Sprawdź czy produkt sam w sobie jest kaucją (opakowaniem zwrotnym)
            // typTowaru === 1 oznacza opakowanie zwrotne w systemie
            const isSelfDeposit = parseInt(p.typTowaru) === 1 || (p.Stawka_VAT === -0.01) || (p.stawka === -1);
            
            if (isSelfDeposit) {
                const selfName = p.Nazwa || 'Kaucja';
                const selfPrice = parseFloat(p.Cena_Brutto_Calculated || p.Cena_Detaliczna || 0);
                
                if (selfPrice > 0) {
                    const key = `${selfName}_${selfPrice.toFixed(2)}`;
                    if (!depositsMap[key]) {
                        depositsMap[key] = {
                            name: selfName,
                            price: selfPrice,
                            codes: [p.Kod_EAN || p.Kod_PLU || p.kod || p.Id_Towaru].filter(Boolean)
                        };
                        foundCount++;
                        console.log(`[DepositReturn] ✅ Wykryto produkt-kaucję (typTowaru=1): "${selfName}", cena: ${selfPrice}`);
                    } else {
                        const code = p.Kod_EAN || p.Kod_PLU || p.kod || p.Id_Towaru;
                        if (code && !depositsMap[key].codes.includes(code)) {
                            depositsMap[key].codes.push(code);
                        }
                    }
                    return; // Przejdź do następnego produktu
                }
            }

            // Jeśli mamy Nazwa_Kaucji i Cena_Kaucji > 0, to jest to produkt z przypisaną kaucją
            if (depositNameRaw && depositPrice > 0) {
                const key = `${depositNameRaw}_${depositPrice}`;
                if (!depositsMap[key]) {
                    depositsMap[key] = {
                        name: depositNameRaw,
                        price: depositPrice,
                        codes: [p.Kod_EAN || p.Kod_PLU || p.kod || p.Id_Towaru].filter(Boolean)
                    };
                    foundCount++;
                } else {
                    const code = p.Kod_EAN || p.Kod_PLU || p.kod || p.Id_Towaru;
                    if (code && !depositsMap[key].codes.includes(code)) {
                        depositsMap[key].codes.push(code);
                    }
                }
                return; // Przejdź do następnego produktu
            }
        });

        // Dodaj również produkty-kaucje z koszyka (te które mają is_deposit_item: true)
        // ORAZ produkty wykryte po nazwie
        cartDeposits.forEach(depositProduct => {
            let depositName = depositProduct.Nazwa_Kaucji || depositProduct.nazwa_kaucji || depositProduct.Nazwa || '';
            let depositPrice = parseFloat(depositProduct.Cena_Kaucji || depositProduct.cena_kaucji || depositProduct.Cena_Brutto_Calculated || 0);
            
            // Sprawdź czy to produkt-kaucja (typTowaru=1)
            const isSelfDeposit = parseInt(depositProduct.typTowaru) === 1 || (depositProduct.Stawka_VAT === -0.01) || (depositProduct.stawka === -1);
            
            if (isSelfDeposit) {
                depositName = depositProduct.Nazwa || 'Kaucja';
                depositPrice = parseFloat(depositProduct.Cena_Brutto_Calculated || depositProduct.Cena_Detaliczna || 0);
            }

            if (depositName && depositPrice > 0) {
                const key = `${depositName.trim()}_${depositPrice.toFixed(2)}`;
                
                if (!depositsMap[key]) {
                    depositsMap[key] = {
                        name: depositName.trim(),
                        price: depositPrice,
                        codes: []
                    };
                    foundCount++;
                }
                
                // Dodaj kod produktu z koszyka
                const productCode = depositProduct.Kod_EAN || depositProduct.Kod_PLU || depositProduct.Id_Towaru || depositProduct.kod || '';
                if (productCode && depositsMap[key]) {
                    if (!depositsMap[key].codes.includes(productCode)) {
                        depositsMap[key].codes.push(productCode);
                    }
                }
            }
        });
        
        console.log(`[DepositReturn] 📊 PODSUMOWANIE:`);
        console.log(`[DepositReturn]   - Sprawdzono produktów: ${checkedCount}`);
        console.log(`[DepositReturn]   - Znaleziono produktów z kaucją: ${foundCount}`);
        console.log(`[DepositReturn]   - Unikalnych kaucji: ${Object.keys(depositsMap).length}`);
        console.log(`[DepositReturn] 📋 Lista znalezionych kaucji:`, Object.values(depositsMap));
        
        const result = Object.values(depositsMap);
        console.log(`[DepositReturn] 🎯 Zwracam tablicę z ${result.length} kaucjami`);
        
        return result;
    }


    /**
     * Tworzy kafelek dla kaucji
     */
    function createDepositTile(deposit) {
        const tile = document.createElement('button');
        tile.className = 'deposit-tile';
        tile.type = 'button';

        // Określ typ i ikonę
        const isBeer = deposit.name.toLowerCase().includes('piwa') || 
                      deposit.name.toLowerCase().includes('piwo');
        const iconClass = isBeer ? 'fas fa-beer-mug-empty' : 'fas fa-wine-bottle';
        const typeClass = isBeer ? 'beer-type' : 'beverage-type';

        tile.classList.add(typeClass);

        // Formatuj cenę
        const formattedPrice = window.ShoppingCartModule?.formatPrice 
            ? window.ShoppingCartModule.formatPrice(deposit.price)
            : `${deposit.price.toFixed(2)} zł`;

        // Formatuj kody produktów - UKRYTE
        let codesHTML = '';
        /*
        if (deposit.codes && deposit.codes.length > 0) {
            const displayedCodes = deposit.codes.slice(0, 2);
            const remainingCount = deposit.codes.length - displayedCodes.length;
            codesHTML = `<span class="deposit-codes">${displayedCodes.join(', ')}${remainingCount > 0 ? ` +${remainingCount}` : ''}</span>`;
        }
        */

        tile.innerHTML = `
            <div class="deposit-tile-icon">
                <i class="${iconClass}"></i>
            </div>
            <div class="deposit-tile-content">
                <span class="deposit-name">${deposit.name}</span>
                <span class="deposit-price">${formattedPrice}</span>
                ${codesHTML}
            </div>
            <div class="deposit-tile-check">
                <i class="fas fa-check"></i>
            </div>
        `;

        return tile;
    }

    /**
     * Obsługuje potwierdzenie zwrotu (ETAP 2)
     */
    function handleConfirmReturn(deposit, quantityInput) {
        if (!quantityInput) {
            console.error('[DepositReturn] Nie znaleziono pola ilości');
            return;
        }

        const quantity = parseInt(quantityInput.value, 10);
        if (isNaN(quantity) || quantity <= 0) {
            if (window.NotificationModule) {
                NotificationModule.warning("Wprowadź prawidłową ilość (minimum 1).", "Błąd");
            }
            return;
        }

        // Dodaj pozycję zwrotu do koszyka
        console.log('[DepositReturn] Próba dodania zwrotu:', { name: deposit.name, price: deposit.price, quantity });
        
        if (window.ShoppingCartModule && window.ShoppingCartModule.addReturnItem) {
            try {
                window.ShoppingCartModule.addReturnItem(
                    deposit.name,
                    deposit.price,
                    quantity
                );
                console.log('[DepositReturn] Wywołano addReturnItem');
            } catch (error) {
                console.error('[DepositReturn] Błąd podczas dodawania zwrotu:', error);
                if (window.NotificationModule) {
                    NotificationModule.error(`Błąd podczas dodawania zwrotu: ${error.message}`, "Błąd");
                }
                return; // Nie zamykaj modala jeśli wystąpił błąd
            }
        } else {
            console.error('[DepositReturn] ShoppingCartModule.addReturnItem nie jest dostępne');
            if (window.NotificationModule) {
                NotificationModule.error("Błąd: Moduł koszyka nie jest dostępny.", "Błąd");
            }
            return; // Nie zamykaj modala jeśli funkcja nie jest dostępna
        }

        // Zamknij modal
        if (window.ModalModule) {
            ModalModule.hide();
        }

        // Pokaż powiadomienie
        if (window.NotificationModule) {
            NotificationModule.success(
                `Zwrócono ${quantity} szt. kaucji "${deposit.name}".`
            );
        }

        // Resetuj wybór
        selectedDeposit = null;
    }

    return {
        init
    };
})();

// Eksportuj globalnie
window.DepositReturnModule = DepositReturnModule;

