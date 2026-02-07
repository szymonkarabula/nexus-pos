/**
 * ================================================
 * MODUŁ: Gazetki na Ekranie Klienta
 * ================================================
 * Obsługuje wyświetlanie gazetek PDF na ekranie klienta
 */

// Ten plik będzie wstrzyknięty do customer_display.html

(function() {
    'use strict';

    let flyersSettings = {
        enabled: false,
        flyers: [],
        screensaverDelay: 5, // Zawsze 5 sekund na starcie
        pageDuration: 5,
        onlyFlyersMode: false
    };

    let currentFlyerPages = [];
    let currentPageIndex = 0;
    let screensaverTimeout = null;
    let pageInterval = null;
    let isScreensaverActive = false;

    /**
     * Inicjalizacja modułu gazetek
     */
    async function initFlyers() {
        console.log('='.repeat(80));
        console.log('[CustomerDisplayFlyers] 🚀 INICJALIZACJA MODUŁU GAZETEK');
        console.log('='.repeat(80));
        
        try {
            // Załaduj ustawienia
            console.log('[CustomerDisplayFlyers] Krok 1: Ładowanie ustawień...');
            await loadFlyersSettings();
            
            console.log('[CustomerDisplayFlyers] Krok 2: Stan po załadowaniu ustawień:');
            console.log('  - flyersSettings.enabled:', flyersSettings.enabled);
            console.log('  - flyersSettings.flyers.length:', flyersSettings.flyers.length);
            console.log('  - flyersSettings.screensaverDelay:', flyersSettings.screensaverDelay);
            console.log('  - flyersSettings.pageDuration:', flyersSettings.pageDuration);
            
            // Sprawdź czy są aktywne gazetki
            console.log('[CustomerDisplayFlyers] Krok 3: Sprawdzanie aktywnych gazetek...');
            const activeFlyers = getActiveFlyers();
            console.log('[CustomerDisplayFlyers] Liczba aktywnych gazetek:', activeFlyers.length);
            
            if (activeFlyers.length > 0) {
                console.log('[CustomerDisplayFlyers] ✓ Znaleziono aktywne gazetki:');
                activeFlyers.forEach((f, i) => {
                    console.log(`  ${i+1}. ${f.name} (${f.startDate} - ${f.endDate})`);
                });
                
                // Przygotuj strony ze wszystkich aktywnych gazetek
                console.log('[CustomerDisplayFlyers] Krok 4: Przygotowywanie stron PDF...');
                currentFlyerPages = [];
                for (const flyer of activeFlyers) {
                    await prepareFlyerPages(flyer);
                }
                
                console.log('[CustomerDisplayFlyers] ✓ Łącznie przygotowano stron:', currentFlyerPages.length);
            } else {
                console.warn('[CustomerDisplayFlyers] ✗ Brak aktywnych gazetek');
                console.log('[CustomerDisplayFlyers] Dzisiejsza data:', new Date().toISOString().split('T')[0]);
            }
            
            // Uruchom timer wygaszacza
            console.log('[CustomerDisplayFlyers] Krok 5: Uruchamianie timera wygaszacza...');
            resetScreensaverTimer();
            
            console.log('='.repeat(80));
            console.log('[CustomerDisplayFlyers] ✓ Inicjalizacja zakończona pomyślnie');
            console.log('='.repeat(80));
            
        } catch (error) {
            console.error('[CustomerDisplayFlyers] ✗ Błąd inicjalizacji:', error);
            console.error('[CustomerDisplayFlyers] Stack trace:', error.stack);
        }
    }

    /**
     * Ładuje ustawienia gazetek
     */
    async function loadFlyersSettings() {
        try {
            if (window.electronAPI && window.electronAPI.getSettings) {
                const allSettings = await window.electronAPI.getSettings();
                const settings = allSettings.settings || allSettings;
                
                if (settings.promotionalFlyers) {
                    flyersSettings = {
                        enabled: settings.promotionalFlyers.enabled || false,
                        flyers: settings.promotionalFlyers.flyers || [],
                        screensaverDelay: 5, // Wymuszamy 5 sekund
                        pageDuration: settings.promotionalFlyers.pageDuration || 5,
                        onlyFlyersMode: settings.promotionalFlyers.onlyFlyersMode || false
                    };
                    
                    console.log('[CustomerDisplayFlyers] Załadowano ustawienia:');
                    console.log('  - Enabled:', flyersSettings.enabled);
                    console.log('  - Only Flyers Mode:', flyersSettings.onlyFlyersMode);
                    console.log('  - Liczba gazetek:', flyersSettings.flyers.length);
                    console.log('  - Screensaver delay:', flyersSettings.screensaverDelay, 's');
                    console.log('  - Page duration:', flyersSettings.pageDuration, 's');
                    console.log('  - Gazetki:', flyersSettings.flyers.map(f => ({
                        name: f.name,
                        enabled: f.enabled,
                        startDate: f.startDate,
                        endDate: f.endDate
                    })));
                }
            }
        } catch (error) {
            console.error('[CustomerDisplayFlyers] Błąd ładowania ustawień:', error);
        }
    }

    /**
     * Pobiera wszystkie aktualnie aktywne gazetki
     */
    function getActiveFlyers() {
        if (!flyersSettings.enabled || !flyersSettings.flyers) {
            return [];
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const activeFlyers = [];

        for (const flyer of flyersSettings.flyers) {
            if (!flyer.enabled) continue;
            
            const startDate = new Date(flyer.startDate);
            const endDate = new Date(flyer.endDate);
            startDate.setHours(0, 0, 0, 0);
            endDate.setHours(23, 59, 59, 999);
            
            if (today >= startDate && today <= endDate) {
                activeFlyers.push(flyer);
            }
        }
        
        console.log('[CustomerDisplayFlyers] Znaleziono aktywnych gazetek:', activeFlyers.length);
        return activeFlyers;
    }

    /**
     * Pobiera dane PDF gazetki - priorytet: lokalny plik > pdfUrl > pdfBase64
     */
    async function getFlyerPdfData(flyer) {
        if (!flyer) return null;
        
        // 1. Sprawdź czy jest lokalny plik (pobrany przez CloudSync)
        if (flyer.localPath && window.electronAPI && window.electronAPI.readFlyerAsBase64) {
            try {
                const result = await window.electronAPI.readFlyerAsBase64(flyer.localPath);
                if (result.success && result.base64) {
                    console.log(`[CustomerDisplayFlyers] 📂 Używam lokalnego pliku: ${flyer.localPath}`);
                    return result.base64;
                }
            } catch (err) {
                console.warn('[CustomerDisplayFlyers] Błąd odczytu lokalnego pliku:', err);
            }
        }
        
        // 2. Spróbuj pobrać przez ID
        if (flyer.id && window.electronAPI && window.electronAPI.getLocalFlyerPath) {
            try {
                const localPath = await window.electronAPI.getLocalFlyerPath(flyer);
                if (localPath) {
                    const result = await window.electronAPI.readFlyerAsBase64(localPath);
                    if (result.success && result.base64) {
                        console.log(`[CustomerDisplayFlyers] 📂 Znaleziono lokalny plik: ${localPath}`);
                        return result.base64;
                    }
                }
            } catch (err) {
                console.warn('[CustomerDisplayFlyers] Błąd szukania lokalnego pliku:', err);
            }
        }
        
        // 3. Fallback do pdfUrl - pobierz teraz
        if (flyer.pdfUrl && window.electronAPI && window.electronAPI.downloadFlyer) {
            try {
                console.log(`[CustomerDisplayFlyers] 📥 Pobieram gazetkę z URL: ${flyer.name}`);
                const downloadResult = await window.electronAPI.downloadFlyer(flyer);
                if (downloadResult.success && downloadResult.localPath) {
                    const result = await window.electronAPI.readFlyerAsBase64(downloadResult.localPath);
                    if (result.success && result.base64) {
                        return result.base64;
                    }
                }
            } catch (err) {
                console.warn('[CustomerDisplayFlyers] Błąd pobierania z URL:', err);
            }
        }
        
        // 4. Ostateczny fallback - stary format pdfBase64 (dane w Firestore)
        if (flyer.pdfBase64) {
            console.log(`[CustomerDisplayFlyers] 📄 Używam pdfBase64 z Firestore (stary format)`);
            return flyer.pdfBase64;
        }
        
        console.warn(`[CustomerDisplayFlyers] ❌ Brak danych PDF dla gazetki: ${flyer.name}`);
        return null;
    }

    /**
     * Przygotowuje strony z PDF-a i dodaje je do tablicy
     */
    async function prepareFlyerPages(flyer) {
        try {
            console.log('[CustomerDisplayFlyers] Przygotowuję strony z PDF-a:', flyer.name);
            
            // Pobierz dane PDF (lokalny plik > URL > Base64)
            const pdfData = await getFlyerPdfData(flyer);
            
            if (!pdfData) {
                console.error('[CustomerDisplayFlyers] Brak danych PDF dla gazetki:', flyer.name);
                return;
            }
            
            // Konwertuj Base64 na Blob
            const byteCharacters = atob(pdfData);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
                byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const pdfBlob = new Blob([byteArray], { type: 'application/pdf' });
            const pdfUrl = URL.createObjectURL(pdfBlob);
            
            // Użyj PDF.js do renderowania stron
            if (window.pdfjsLib) {
                const pdf = await window.pdfjsLib.getDocument(pdfUrl).promise;
                console.log('[CustomerDisplayFlyers] PDF załadowany:', flyer.name, ', liczba stron:', pdf.numPages);
                
                // Renderuj każdą stronę do canvas i konwertuj na obraz
                for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
                    const page = await pdf.getPage(pageNum);
                    const viewport = page.getViewport({ scale: 2.0 });
                    
                    const canvas = document.createElement('canvas');
                    const context = canvas.getContext('2d');
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;
                    
                    await page.render({
                        canvasContext: context,
                        viewport: viewport
                    }).promise;
                    
                    const imageData = canvas.toDataURL('image/png');
                    currentFlyerPages.push(imageData);
                    
                    console.log(`[CustomerDisplayFlyers] ${flyer.name}: Strona ${pageNum}/${pdf.numPages} przygotowana`);
                }
                
                console.log(`[CustomerDisplayFlyers] ${flyer.name}: Wszystkie strony dodane`);
            } else {
                console.warn('[CustomerDisplayFlyers] PDF.js nie jest załadowany');
                // Fallback: dodaj URL do PDF
                currentFlyerPages.push(pdfUrl);
            }
            
        } catch (error) {
            console.error('[CustomerDisplayFlyers] Błąd przygotowania stron:', flyer.name, error);
        }
    }

    /**
     * Pokazuje wygaszacz z gazetką
     */
    function showFlyers() {
        console.log('='.repeat(80));
        console.log('[CustomerDisplayFlyers] 📺 POKAZYWANIE GAZETKI');
        console.log('='.repeat(80));
        
        if (currentFlyerPages.length === 0) {
            console.error('[CustomerDisplayFlyers] ✗ Brak stron do wyświetlenia!');
            return;
        }

        console.log('[CustomerDisplayFlyers] ✓ Pokazuję gazetkę, liczba stron:', currentFlyerPages.length);
        isScreensaverActive = true;
        
        const screensaver = document.getElementById('screensaver');
        const mainContainer = document.getElementById('main-container');
        
        if (screensaver && mainContainer) {
            // Wyczyść poprzednią zawartość
            screensaver.innerHTML = '';
            
            console.log('[CustomerDisplayFlyers] Pokazuję gazetkę');
            
            // Utwórz slajdy dla każdej strony
            currentFlyerPages.forEach((pageData, index) => {
                const slide = document.createElement('div');
                slide.className = 'screensaver-slide';
                slide.style.opacity = index === 0 ? '1' : '0';
                slide.style.transition = 'opacity 0.8s ease-in-out';
                slide.style.position = 'absolute';
                slide.style.top = '0';
                slide.style.left = '0';
                slide.style.width = '100%';
                slide.style.height = '100%';
                
                const img = document.createElement('img');
                img.src = pageData;
                img.style.width = '100%';
                img.style.height = '100%';
                img.style.objectFit = 'contain';
                img.style.display = 'block';
                
                slide.appendChild(img);
                screensaver.appendChild(slide);
            });
            
            screensaver.classList.add('active');
            mainContainer.classList.add('hidden');
            
            console.log('[CustomerDisplayFlyers] Screensaver aktywny, slajdów:', screensaver.querySelectorAll('.screensaver-slide').length);
            
            // Uruchom slideshow
            startPageRotation();
        }
    }

    /**
     * Ukrywa wygaszacz
     * @param {boolean} startTimer - jeśli true, uruchomi timer wygaszacza po ukryciu
     */
    function hideFlyers(startTimer = false) {
        console.log('[CustomerDisplayFlyers] Ukrywam gazetkę, startTimer:', startTimer);
        isScreensaverActive = false;
        
        const screensaver = document.getElementById('screensaver');
        const mainContainer = document.getElementById('main-container');
        
        if (screensaver && mainContainer) {
            screensaver.classList.remove('active');
            mainContainer.classList.remove('hidden');
        }
        
        stopPageRotation();
        
        // Opcjonalnie uruchom timer - użyj setTimeout żeby uniknąć stack overflow
        if (startTimer) {
            setTimeout(() => resetScreensaverTimer(), 100);
        }
    }

    /**
     * Rozpoczyna rotację stron
     */
    function startPageRotation() {
        stopPageRotation();
        
        if (currentFlyerPages.length <= 1) {
            return; // Tylko jedna strona, nie rotuj
        }
        
        currentPageIndex = 0;
        const slides = document.querySelectorAll('.screensaver-slide');
        
        pageInterval = setInterval(() => {
            // Ukryj aktualną stronę
            if (slides[currentPageIndex]) {
                slides[currentPageIndex].style.opacity = '0';
            }
            
            // Przejdź do następnej strony
            currentPageIndex = (currentPageIndex + 1) % slides.length;
            
            // Pokaż następną stronę
            if (slides[currentPageIndex]) {
                slides[currentPageIndex].style.opacity = '1';
            }
        }, flyersSettings.pageDuration * 1000);
        
        console.log('[CustomerDisplayFlyers] Rotacja stron uruchomiona, interwał:', flyersSettings.pageDuration, 's');
    }

    /**
     * Zatrzymuje rotację stron
     */
    function stopPageRotation() {
        if (pageInterval) {
            clearInterval(pageInterval);
            pageInterval = null;
        }
    }

    /**
     * Resetuje timer wygaszacza
     * @param {boolean} forceReload - jeśli true, wymusza przeładowanie stron gazetek
     */
    async function resetScreensaverTimer(forceReload = false) {
        console.log('[CustomerDisplayFlyers] resetScreensaverTimer wywołany, forceReload:', forceReload);
        
        if (screensaverTimeout) {
            clearTimeout(screensaverTimeout);
            console.log('[CustomerDisplayFlyers] Wyczyszczono poprzedni timer');
        }
        
        if (isScreensaverActive) {
            console.log('[CustomerDisplayFlyers] Screensaver jest aktywny, ukrywam');
            hideFlyers(true); // true = uruchom timer po ukryciu
            return; // timer zostanie uruchomiony przez hideFlyers z setTimeout
        }
        
        // Sprawdź czy koszyk jest pusty
        const hasItems = document.querySelectorAll('.cart-item').length > 0;
        console.log('[CustomerDisplayFlyers] Koszyk ma przedmioty:', hasItems);
        console.log('[CustomerDisplayFlyers] Gazetki włączone:', flyersSettings.enabled);
        console.log('[CustomerDisplayFlyers] Tryb "Tylko Gazetki":', flyersSettings.onlyFlyersMode);
        console.log('[CustomerDisplayFlyers] Liczba stron gazetek:', currentFlyerPages.length);
        
        // Jeśli koszyk jest pusty (LUB tryb "Tylko Gazetki"), gazetki włączone, ale strony puste - przeładuj strony
        const shouldLoadPages = (!hasItems || flyersSettings.onlyFlyersMode) && flyersSettings.enabled && currentFlyerPages.length === 0;
        
        if (shouldLoadPages) {
            console.log('[CustomerDisplayFlyers] 🔄 Strony puste, próbuję przeładować gazetki...');
            
            // Załaduj ustawienia jeśli potrzeba
            if (!flyersSettings.flyers || flyersSettings.flyers.length === 0) {
                await loadFlyersSettings();
            }
            
            const activeFlyers = getActiveFlyers();
            console.log('[CustomerDisplayFlyers] Aktywnych gazetek:', activeFlyers.length);
            
            if (activeFlyers.length > 0) {
                for (const flyer of activeFlyers) {
                    await prepareFlyerPages(flyer);
                }
                console.log('[CustomerDisplayFlyers] ✓ Przeładowano strony:', currentFlyerPages.length);
            }
        }
        
        const shouldShowFlyer = (!hasItems || flyersSettings.onlyFlyersMode) && flyersSettings.enabled && currentFlyerPages.length > 0;

        if (shouldShowFlyer) {
            // Jeśli tryb "Tylko Gazetki" jest włączony, pokaż natychmiast (delay = 0)
            const delay = flyersSettings.onlyFlyersMode ? 0 : (flyersSettings.screensaverDelay * 1000);
            console.log('[CustomerDisplayFlyers] ✓ Ustawiam timer wygaszacza na', delay, 'ms');
            
            screensaverTimeout = setTimeout(() => {
                // Sprawdź ponownie czy koszyk jest pusty (chyba że tryb tylko gazetki)
                const hasItemsNow = document.querySelectorAll('.cart-item').length > 0;
                console.log('[CustomerDisplayFlyers] Timer wygasł, koszyk ma przedmioty:', hasItemsNow);
                
                if (!hasItemsNow || flyersSettings.onlyFlyersMode) {
                    console.log('[CustomerDisplayFlyers] Pokazuję gazetkę!');
                    showFlyers();
                } else {
                    console.log('[CustomerDisplayFlyers] Koszyk nie jest pusty, nie pokazuję gazetki');
                }
            }, delay);
        } else {
            console.log('[CustomerDisplayFlyers] ✗ NIE ustawiam timera. Powody:');
            if (hasItems && !flyersSettings.onlyFlyersMode) console.log('  - Koszyk ma przedmioty (i tryb tylko gazetki wyłączony)');
            if (!flyersSettings.enabled) console.log('  - Gazetki są wyłączone w ustawieniach');
            if (currentFlyerPages.length === 0) console.log('  - Brak stron gazetek do wyświetlenia');
        }
    }

    /**
     * Odświeża gazetki (wywoływane gdy przyjdą nowe dane z chmury)
     * @param {boolean} skipLoadSettings - jeśli true, pomija ładowanie ustawień z lokalnego storage (używane gdy dane przyszły z chmury)
     */
    async function refreshFlyers(skipLoadSettings = false) {
        console.log('[CustomerDisplayFlyers] 🔄 Odświeżanie gazetek...', skipLoadSettings ? '(dane z chmury)' : '(dane lokalne)');
        
        // Załaduj ponownie ustawienia tylko jeśli nie pominięto (dane nie przyszły z chmury)
        if (!skipLoadSettings) {
            await loadFlyersSettings();
        } else {
            console.log('[CustomerDisplayFlyers] ⏭️ Pomijam loadFlyersSettings - używam danych z chmury');
            console.log('[CustomerDisplayFlyers] 🔌 Stan enabled:', flyersSettings.enabled);
        }
        
        // Sprawdź aktywne gazetki
        const activeFlyers = getActiveFlyers();
        
        // Przygotuj strony na nowo
        currentFlyerPages = [];
        for (const flyer of activeFlyers) {
            await prepareFlyerPages(flyer);
        }
        
        console.log('[CustomerDisplayFlyers] ✓ Odświeżono gazetki, liczba stron:', currentFlyerPages.length);
        
        // Zresetuj timer wygaszacza
        resetScreensaverTimer();
    }

    // Eksportuj funkcje globalnie
    window.CustomerDisplayFlyers = {
        init: initFlyers,
        resetTimer: resetScreensaverTimer,
        hide: hideFlyers,
        show: showFlyers, // Do testów
        refreshFlyers: refreshFlyers, // Odświeżanie z chmury
        // Debug info
        getSettings: () => flyersSettings,
        getPages: () => currentFlyerPages,
        isActive: () => isScreensaverActive
    };
    
    // Alias dla kompatybilności z PromotionalFlyersModule
    window.CustomerDisplayFlyersModule = window.CustomerDisplayFlyers;

    /**
     * Nasłuchuj na sygnał odświeżenia gazetek z CloudSync
     */
    function setupCloudRefreshListener() {
        if (window.electronAPI && window.electronAPI.onRefreshFlyers) {
            window.electronAPI.onRefreshFlyers(async (data) => {
                console.log('[CustomerDisplayFlyers] 🔄 Otrzymano sygnał refresh-flyers z chmury');
                console.log('[CustomerDisplayFlyers] Nowe ustawienia:', {
                    enabled: data.enabled,
                    flyersCount: data.flyers?.length,
                    screensaverDelay: data.screensaverDelay,
                    pageDuration: data.pageDuration
                });
                
                // Zaktualizuj lokalne ustawienia DANYMI Z CHMURY
                flyersSettings.enabled = data.enabled !== false;
                flyersSettings.flyers = data.flyers || [];
                flyersSettings.screensaverDelay = 5; // Wymuszamy 5 sekund przy aktualizacji z chmury
                flyersSettings.pageDuration = data.pageDuration || 5;
                flyersSettings.onlyFlyersMode = data.onlyFlyersMode || false;
                
                console.log('[CustomerDisplayFlyers] 🔌 Ustawiono enabled z chmury:', flyersSettings.enabled);
                console.log('[CustomerDisplayFlyers] 🔌 Ustawiono onlyFlyersMode z chmury:', flyersSettings.onlyFlyersMode);
                
                // Odśwież gazetki (skipLoadSettings=true - nie nadpisuj danych z lokalnego storage!)
                await refreshFlyers(true);
            });
            console.log('[CustomerDisplayFlyers] 🎧 Nasłuchiwanie na refresh-flyers aktywne');
        } else {
            console.warn('[CustomerDisplayFlyers] ⚠️ electronAPI.onRefreshFlyers nie jest dostępne');
        }
    }

    // Auto-inicjalizacja po załadowaniu
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            // Poczekaj chwilę na załadowanie PDF.js
            setTimeout(() => {
                initFlyers();
                setupCloudRefreshListener();
            }, 500);
        });
    } else {
        // Poczekaj chwilę na załadowanie PDF.js
        setTimeout(() => {
            initFlyers();
            setupCloudRefreshListener();
        }, 500);
    }
})();
