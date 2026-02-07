/**
 * ================================================
 * MODUŁ: Zarządzanie Gazetkami Reklamowymi
 * ================================================
 * Pobiera gazetki PDF z chmury (Firebase Storage) i wyświetla je
 * Współpracuje z portalem nexus-pos-cloud-portal przez Firestore
 */

const PromotionalFlyersModule = (() => {
    'use strict';

    // Flaga czy moduł został zainicjalizowany
    let isInitialized = false;

    /**
     * Inicjalizacja modułu
     */
    function init() {
        if (isInitialized) return;
        
        console.log('[PromotionalFlyers] Inicjalizacja modułu gazetek reklamowych');
        
        // Sprawdź czy ustawienia gazetek istnieją
        if (!AppState.settings.promotionalFlyers) {
            AppState.settings.promotionalFlyers = {
                enabled: false,
                flyers: [],
                screensaverDelay: 30, // Sekundy bezczynności przed pokazaniem gazetki
                pageDuration: 5 // Sekundy wyświetlania jednej strony PDF
            };
        }
        
        // Nasłuchuj na aktualizacje gazetek z chmury
        setupCloudListener();
        
        isInitialized = true;
    }

    /**
     * Nasłuchuj na aktualizacje gazetek z Firestore (przez CloudSync)
     */
    function setupCloudListener() {
        if (!window.electronAPI || !window.electronAPI.onPromotionalFlyersUpdated) {
            console.warn('[PromotionalFlyers] electronAPI.onPromotionalFlyersUpdated nie jest dostępne');
            return;
        }
        
        window.electronAPI.onPromotionalFlyersUpdated((data) => {
            console.log('[PromotionalFlyers] 📰 Otrzymano aktualizację gazetek z chmury:', data);
            
            // Zaktualizuj lokalne ustawienia
            if (!AppState.settings.promotionalFlyers) {
                AppState.settings.promotionalFlyers = {};
            }
            
            AppState.settings.promotionalFlyers.flyers = data.flyers || [];
            AppState.settings.promotionalFlyers.enabled = data.enabled !== false;
            
            if (data.screensaverDelay !== undefined) {
                AppState.settings.promotionalFlyers.screensaverDelay = data.screensaverDelay;
            }
            if (data.pageDuration !== undefined) {
                AppState.settings.promotionalFlyers.pageDuration = data.pageDuration;
            }
            if (data.onlyFlyersMode !== undefined) {
                AppState.settings.promotionalFlyers.onlyFlyersMode = data.onlyFlyersMode;
            }
            
            // Powiadom UI o aktualizacji
            if (data.downloadedCount > 0) {
                console.log(`[PromotionalFlyers] ✅ Pobrano ${data.downloadedCount} nowych gazetek`);
                if (window.NotificationModule && !data.isFirstLoad) {
                    NotificationModule.success(`Pobrano ${data.downloadedCount} nowych gazetek z portalu`);
                }
            }
            
            if (data.failedCount > 0) {
                console.warn(`[PromotionalFlyers] ⚠️ ${data.failedCount} gazetek nie udało się pobrać`);
            }
            
            // Odśwież UI jeśli modal gazetek jest otwarty
            const modal = window.DOMElements?.mainModal || document.getElementById('main-modal');
            const flyersList = document.getElementById('flyers-list');
            // Sprawdź czy element listy gazetek jest widoczny (modal otwarty)
            if (flyersList && typeof PromotionalFlyersUI !== 'undefined') {
                console.log('[PromotionalFlyers] 🔄 Odświeżam UI modalu gazetek...');
                PromotionalFlyersUI.refreshFlyersList();
            }
            
            // UWAGA: Ekran klienta jest oddzielnym oknem i otrzymuje własny event 'refresh-flyers' 
            // bezpośrednio z cloudSync.js - nie ma potrzeby wywoływać tu nic dodatkowego
        });
        
        console.log('[PromotionalFlyers] 🎧 Nasłuchiwanie na aktualizacje z chmury aktywne');
    }

    /**
     * Pobiera wszystkie aktualnie aktywne gazetki na podstawie dzisiejszej daty
     */
    function getActiveFlyers() {
        if (!AppState.settings.promotionalFlyers || !AppState.settings.promotionalFlyers.enabled) {
            return [];
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0); // Ustaw na początek dnia

        const flyers = AppState.settings.promotionalFlyers.flyers || [];
        const activeFlyers = [];
        
        for (const flyer of flyers) {
            if (!flyer.enabled) continue;
            
            const startDate = new Date(flyer.startDate);
            const endDate = new Date(flyer.endDate);
            startDate.setHours(0, 0, 0, 0);
            endDate.setHours(23, 59, 59, 999);
            
            if (today >= startDate && today <= endDate) {
                console.log('[PromotionalFlyers] Znaleziono aktywną gazetkę:', flyer.name);
                activeFlyers.push(flyer);
            }
        }
        
        return activeFlyers;
    }

    /**
     * Pobiera pierwszą aktualnie aktywną gazetkę (dla kompatybilności wstecznej)
     */
    function getActiveFlyer() {
        const flyers = getActiveFlyers();
        return flyers.length > 0 ? flyers[0] : null;
    }

    /**
     * Pobiera dane PDF gazetki - priorytet: lokalny plik > pdfUrl > pdfBase64
     */
    async function getFlyerPdfData(flyer) {
        if (!flyer) return null;
        
        // 1. Sprawdź czy jest lokalny plik (pobrany przez CloudSync)
        if (flyer.localPath) {
            try {
                const result = await window.electronAPI.readFlyerAsBase64(flyer.localPath);
                if (result.success && result.base64) {
                    console.log(`[PromotionalFlyers] 📂 Używam lokalnego pliku: ${flyer.localPath}`);
                    return result.base64;
                }
            } catch (err) {
                console.warn('[PromotionalFlyers] Błąd odczytu lokalnego pliku:', err);
            }
        }
        
        // 2. Spróbuj pobrać przez ID
        if (flyer.id && window.electronAPI.getLocalFlyerPath) {
            try {
                const localPath = await window.electronAPI.getLocalFlyerPath(flyer);
                if (localPath) {
                    const result = await window.electronAPI.readFlyerAsBase64(localPath);
                    if (result.success && result.base64) {
                        console.log(`[PromotionalFlyers] 📂 Znaleziono lokalny plik: ${localPath}`);
                        return result.base64;
                    }
                }
            } catch (err) {
                console.warn('[PromotionalFlyers] Błąd szukania lokalnego pliku:', err);
            }
        }
        
        // 3. Fallback do pdfUrl - pobierz teraz
        if (flyer.pdfUrl && window.electronAPI.downloadFlyer) {
            try {
                console.log(`[PromotionalFlyers] 📥 Pobieram gazetkę z URL: ${flyer.name}`);
                const downloadResult = await window.electronAPI.downloadFlyer(flyer);
                if (downloadResult.success && downloadResult.localPath) {
                    const result = await window.electronAPI.readFlyerAsBase64(downloadResult.localPath);
                    if (result.success && result.base64) {
                        return result.base64;
                    }
                }
            } catch (err) {
                console.warn('[PromotionalFlyers] Błąd pobierania z URL:', err);
            }
        }
        
        // 4. Ostateczny fallback - stary format pdfBase64 (dane w Firestore)
        if (flyer.pdfBase64) {
            console.log(`[PromotionalFlyers] 📄 Używam pdfBase64 z Firestore (stary format)`);
            return flyer.pdfBase64;
        }
        
        console.warn(`[PromotionalFlyers] ❌ Brak danych PDF dla gazetki: ${flyer.name}`);
        return null;
    }

    /**
     * Dodaje nową gazetkę (tylko lokalna - gazetki z portalu są automatycznie synchronizowane)
     */
    async function addFlyer(flyerData) {
        if (!AppState.settings.promotionalFlyers) {
            AppState.settings.promotionalFlyers = {
                enabled: true,
                flyers: [],
                screensaverDelay: 60
            };
        }

        const newFlyer = {
            id: Date.now().toString(),
            name: flyerData.name,
            startDate: flyerData.startDate,
            endDate: flyerData.endDate,
            pdfBase64: flyerData.pdfBase64,
            fileName: flyerData.fileName,
            fileSize: flyerData.fileSize,
            enabled: true,
            createdAt: new Date().toISOString(),
            createdFrom: 'terminal' // Gazetka dodana lokalnie
        };

        AppState.settings.promotionalFlyers.flyers.push(newFlyer);
        
        // 1. Zapisz lokalnie
        await window.electronAPI.saveSettings(AppState.settings);
        console.log('[PromotionalFlyers] Dodano nową gazetkę lokalnie:', newFlyer.name);
        
        // 2. Zsynchronizuj z chmurą
        if (window.electronAPI && window.electronAPI.syncAllSettings) {
            console.log('[PromotionalFlyers] ☁️ Synchronizacja nowej gazetki z chmurą...');
            await window.electronAPI.syncAllSettings(AppState.settings);
            console.log('[PromotionalFlyers] ✅ Nowa gazetka zsynchronizowana z chmurą');
        }
        
        return newFlyer;
    }

    /**
     * Usuwa gazetkę (tylko lokalne - gazetki z portalu są zarządzane przez portal)
     */
    async function removeFlyer(flyerId) {
        if (!AppState.settings.promotionalFlyers) return;

        const index = AppState.settings.promotionalFlyers.flyers.findIndex(f => f.id === flyerId);
        if (index !== -1) {
            const removed = AppState.settings.promotionalFlyers.flyers.splice(index, 1);
            console.log('[PromotionalFlyers] Usunięto gazetkę lokalnie:', removed[0].name);
            
            // 1. Zapisz lokalnie
            await window.electronAPI.saveSettings(AppState.settings);
            
            // 2. Zsynchronizuj z chmurą (Firestore) - żeby Portal też widział usunięcie!
            if (window.electronAPI && window.electronAPI.syncAllSettings) {
                console.log('[PromotionalFlyers] ☁️ Synchronizacja usunięcia z chmurą...');
                await window.electronAPI.syncAllSettings(AppState.settings);
                console.log('[PromotionalFlyers] ✅ Usunięcie zsynchronizowane z chmurą');
            }
        }
    }

    /**
     * Aktualizuje gazetkę
     */
    async function updateFlyer(flyerId, updates) {
        if (!AppState.settings.promotionalFlyers) return;

        const flyer = AppState.settings.promotionalFlyers.flyers.find(f => f.id === flyerId);
        if (flyer) {
            Object.assign(flyer, updates);
            
            // 1. Zapisz lokalnie
            await window.electronAPI.saveSettings(AppState.settings);
            console.log('[PromotionalFlyers] Zaktualizowano gazetkę lokalnie:', flyer.name);
            
            // 2. Zsynchronizuj z chmurą
            if (window.electronAPI && window.electronAPI.syncAllSettings) {
                console.log('[PromotionalFlyers] ☁️ Synchronizacja aktualizacji z chmurą...');
                await window.electronAPI.syncAllSettings(AppState.settings);
                console.log('[PromotionalFlyers] ✅ Aktualizacja zsynchronizowana z chmurą');
            }
        }
    }

    /**
     * Przełącza włączenie/wyłączenie gazetki
     */
    async function toggleFlyer(flyerId, enabled) {
        if (!AppState.settings.promotionalFlyers) return;

        const flyer = AppState.settings.promotionalFlyers.flyers.find(f => f.id === flyerId);
        if (flyer) {
            flyer.enabled = enabled;
            
            // 1. Zapisz lokalnie
            await window.electronAPI.saveSettings(AppState.settings);
            
            // 2. Zsynchronizuj z chmurą
            if (window.electronAPI && window.electronAPI.syncAllSettings) {
                console.log('[PromotionalFlyers] ☁️ Synchronizacja statusu pojedynczej gazetki z chmurą...');
                await window.electronAPI.syncAllSettings(AppState.settings);
            }
            
            console.log('[PromotionalFlyers] Zaktualizowano status gazetki:', flyer.name, enabled ? 'WŁĄCZONA' : 'WYŁĄCZONA');
        }
    }

    /**
     * Przełącza włączenie/wyłączenie systemu gazetek
     */
    async function toggleEnabled(enabled) {
        if (!AppState.settings.promotionalFlyers) {
            AppState.settings.promotionalFlyers = {
                enabled: enabled,
                flyers: [],
                screensaverDelay: 30,
                pageDuration: 5
            };
        } else {
            AppState.settings.promotionalFlyers.enabled = enabled;
        }
        
        // 1. Zapisz lokalnie
        await window.electronAPI.saveSettings(AppState.settings);
        
        // 2. Zsynchronizuj z chmurą (Firestore)
        if (window.electronAPI && window.electronAPI.syncAllSettings) {
            console.log('[PromotionalFlyers] ☁️ Synchronizacja włączenia systemu z chmurą...');
            await window.electronAPI.syncAllSettings(AppState.settings);
        }
        
        console.log('[PromotionalFlyers] System gazetek:', enabled ? 'WŁĄCZONY' : 'WYŁĄCZONY');
    }

    /**
     * Aktualizuje ustawienia wygaszacza
     */
    async function updateScreensaverSettings(settings) {
        if (!AppState.settings.promotionalFlyers) {
            AppState.settings.promotionalFlyers = {
                enabled: false,
                flyers: [],
                screensaverDelay: 30,
                pageDuration: 5,
                onlyFlyersMode: false
            };
        }
        
        if (settings.screensaverDelay !== undefined) {
            AppState.settings.promotionalFlyers.screensaverDelay = settings.screensaverDelay;
        }
        
        if (settings.pageDuration !== undefined) {
            AppState.settings.promotionalFlyers.pageDuration = settings.pageDuration;
        }

        if (settings.onlyFlyersMode !== undefined) {
            AppState.settings.promotionalFlyers.onlyFlyersMode = settings.onlyFlyersMode;
        }
        
        // 1. Zapisz lokalnie
        await window.electronAPI.saveSettings(AppState.settings);
        console.log('[PromotionalFlyers] Zaktualizowano ustawienia wygaszacza:', settings);

        // 2. Zsynchronizuj z chmurą (Firestore)
        if (window.electronAPI && window.electronAPI.syncAllSettings) {
            console.log('[PromotionalFlyers] ☁️ Synchronizacja ustawień wygaszacza z chmurą...');
            await window.electronAPI.syncAllSettings(AppState.settings);
            console.log('[PromotionalFlyers] ✅ Ustawienia zsynchronizowane z chmurą');
        }
    }

    /**
     * Konwertuje plik PDF na Base64
     */
    function fileToBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const base64 = reader.result.split(',')[1];
                resolve(base64);
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    /**
     * Otwórz folder gazetek w eksploratorze
     */
    async function openFlyersFolder() {
        if (window.electronAPI && window.electronAPI.openFlyersFolder) {
            await window.electronAPI.openFlyersFolder();
        }
    }

    /**
     * Pobierz ścieżkę do folderu gazetek
     */
    async function getFlyersFolder() {
        if (window.electronAPI && window.electronAPI.getFlyersFolder) {
            return await window.electronAPI.getFlyersFolder();
        }
        return null;
    }

    return {
        init,
        getActiveFlyer,
        getActiveFlyers,
        getFlyerPdfData,
        addFlyer,
        removeFlyer,
        updateFlyer,
        toggleEnabled,
        toggleFlyer,
        updateScreensaverSettings,
        fileToBase64,
        openFlyersFolder,
        getFlyersFolder
    };
})();

// Eksportuj globalnie
window.PromotionalFlyersModule = PromotionalFlyersModule;
