/**
 * Panel Diagnostyczny dla x32
 * Dla komputerów dotykowych bez fizycznej klawiatury
 */

const DiagnosticPanelX32 = (() => {
    'use strict';
    
    let isOpen = false;
    let panelElement = null;
    
    /**
     * Inicjalizacja panelu diagnostycznego
     */
    function init() {
        console.log('[DiagnosticPanel] Inicjalizacja...');
        
        createFloatingButton();
        createDiagnosticPanel();
        
        // Sprawdź architekturę
        if (window.electronAPI && typeof window.electronAPI.getArch === 'function') {
            window.electronAPI.getArch().then(arch => {
                if (arch === 'ia32') {
                    console.log('[DiagnosticPanel] Wykryto wersję x32 - panel diagnostyczny dostępny');
                    showFloatingButton();
                } else {
                    console.log('[DiagnosticPanel] Wersja x64 - panel diagnostyczny ukryty');
                }
            }).catch(err => {
                console.warn('[DiagnosticPanel] Błąd pobierania architektury:', err);
            });
        } else {
            console.warn('[DiagnosticPanel] window.electronAPI.getArch nie jest dostępne');
        }
    }
    
    /**
     * Tworzy floating button
     */
    function createFloatingButton() {
        const button = document.createElement('button');
        button.id = 'diagnostic-floating-btn';
        button.innerHTML = '<i class="fas fa-tools"></i>';
        button.title = 'Panel Diagnostyczny x32';
        button.style.cssText = `
            position: fixed;
            bottom: 80px;
            right: 20px;
            width: 60px;
            height: 60px;
            border-radius: 50%;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border: none;
            color: white;
            font-size: 24px;
            cursor: pointer;
            box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
            z-index: 9999;
            display: none;
            transition: all 0.3s ease;
        `;
        
        button.onmouseenter = () => {
            button.style.transform = 'scale(1.1)';
            button.style.boxShadow = '0 6px 20px rgba(102, 126, 234, 0.6)';
        };
        
        button.onmouseleave = () => {
            button.style.transform = 'scale(1)';
            button.style.boxShadow = '0 4px 12px rgba(102, 126, 234, 0.4)';
        };
        
        button.onclick = togglePanel;
        
        document.body.appendChild(button);
    }
    
    /**
     * Pokazuje floating button
     */
    function showFloatingButton() {
        const button = document.getElementById('diagnostic-floating-btn');
        if (button) {
            button.style.display = 'flex';
            button.style.alignItems = 'center';
            button.style.justifyContent = 'center';
        }
    }
    
    /**
     * Tworzy panel diagnostyczny
     */
    function createDiagnosticPanel() {
        const panel = document.createElement('div');
        panel.id = 'diagnostic-panel';
        panel.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%) scale(0.8);
            width: 90%;
            max-width: 800px;
            max-height: 90vh;
            background: var(--bg-panel);
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
            z-index: 10000;
            display: none;
            opacity: 0;
            transition: all 0.3s ease;
            overflow: hidden;
        `;
        
        panel.innerHTML = `
            <div style="padding: 24px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <h2 style="margin: 0; font-size: 24px;">🔧 Panel Diagnostyczny x32</h2>
                        <p style="margin: 8px 0 0 0; opacity: 0.9; font-size: 14px;">Testy i diagnostyka dla wersji 32-bitowej</p>
                    </div>
                    <button id="close-diagnostic-panel" style="background: rgba(255,255,255,0.2); border: none; color: white; width: 40px; height: 40px; border-radius: 50%; font-size: 20px; cursor: pointer;">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            </div>
            
            <div style="padding: 24px; overflow-y: auto; max-height: calc(90vh - 200px);">
                
                <!-- Szybkie Akcje -->
                <div style="margin-bottom: 32px;">
                    <h3 style="margin: 0 0 16px 0; color: var(--text-primary); display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-bolt" style="color: #667eea;"></i>
                        Szybkie Akcje
                    </h3>
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px;">
                        <button class="diagnostic-action-btn" onclick="DiagnosticPanelX32.openDevTools()">
                            <i class="fas fa-code"></i> Otwórz DevTools (F12)
                        </button>
                        <button class="diagnostic-action-btn" onclick="DiagnosticPanelX32.reloadApp()">
                            <i class="fas fa-sync"></i> Przeładuj Aplikację
                        </button>
                        <button class="diagnostic-action-btn" onclick="DiagnosticPanelX32.clearResults()">
                            <i class="fas fa-eraser"></i> Wyczyść Wyniki
                        </button>
                    </div>
                </div>
                
                <!-- Test 1: Architektura -->
                <div class="diagnostic-test-card">
                    <h4><i class="fas fa-microchip"></i> Test 1: Sprawdź Architekturę</h4>
                    <p>Sprawdza czy system to x32 czy x64</p>
                    <button class="diagnostic-test-btn" onclick="DiagnosticPanelX32.runTest1()">
                        <i class="fas fa-play"></i> Uruchom Test
                    </button>
                    <div id="test1-result" class="diagnostic-result"></div>
                </div>
                
                <!-- Test 2: Kafelek Drukarki -->
                <div class="diagnostic-test-card">
                    <h4><i class="fas fa-print"></i> Test 2: Kafelek Ustawień Drukarki</h4>
                    <p>Sprawdza czy kafelek "Ustawienia Drukarki" jest widoczny</p>
                    <button class="diagnostic-test-btn" onclick="DiagnosticPanelX32.runTest2()">
                        <i class="fas fa-play"></i> Uruchom Test
                    </button>
                    <button class="diagnostic-fix-btn" onclick="DiagnosticPanelX32.fixPrinterTile()" style="display: none;" id="fix-printer-tile-btn">
                        <i class="fas fa-wrench"></i> Napraw Kafelek
                    </button>
                    <div id="test2-result" class="diagnostic-result"></div>
                </div>
                
                <!-- Test 3: Lista Drukarek -->
                <div class="diagnostic-test-card">
                    <h4><i class="fas fa-list"></i> Test 3: Lista Drukarek Systemowych</h4>
                    <p>Sprawdza czy API drukarek działa poprawnie</p>
                    <button class="diagnostic-test-btn" onclick="DiagnosticPanelX32.runTest3()">
                        <i class="fas fa-play"></i> Uruchom Test
                    </button>
                    <div id="test3-result" class="diagnostic-result"></div>
                </div>
                
                <!-- Test 4: Porty COM -->
                <div class="diagnostic-test-card">
                    <h4><i class="fas fa-plug"></i> Test 4: Porty COM (SerialPort)</h4>
                    <p>Sprawdza czy porty szeregowe są wykrywane</p>
                    <button class="diagnostic-test-btn" onclick="DiagnosticPanelX32.runTest4()">
                        <i class="fas fa-play"></i> Uruchom Test
                    </button>
                    <div id="test4-result" class="diagnostic-result"></div>
                </div>
                
                <!-- Test 5: Wszystkie Kafelki -->
                <div class="diagnostic-test-card">
                    <h4><i class="fas fa-th"></i> Test 5: Wszystkie Kafelki Ustawień</h4>
                    <p>Lista wszystkich kafelków i ich widoczność</p>
                    <button class="diagnostic-test-btn" onclick="DiagnosticPanelX32.runTest5()">
                        <i class="fas fa-play"></i> Uruchom Test
                    </button>
                    <div id="test5-result" class="diagnostic-result"></div>
                </div>
                
                <!-- Test 6: Pełny Raport -->
                <div class="diagnostic-test-card">
                    <h4><i class="fas fa-clipboard-check"></i> Test 6: Pełny Raport Diagnostyczny</h4>
                    <p>Generuje kompletny raport diagnostyczny</p>
                    <button class="diagnostic-test-btn" onclick="DiagnosticPanelX32.runTest6()">
                        <i class="fas fa-play"></i> Uruchom Pełny Test
                    </button>
                    <button class="diagnostic-copy-btn" onclick="DiagnosticPanelX32.copyFullReport()" style="display: none;" id="copy-full-report-btn">
                        <i class="fas fa-copy"></i> Kopiuj Raport
                    </button>
                    <div id="test6-result" class="diagnostic-result"></div>
                </div>
                
            </div>
            
            <!-- Footer -->
            <div style="padding: 16px 24px; background: var(--bg-accent-light); border-top: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center;">
                <span style="color: var(--text-secondary); font-size: 13px;">
                    <i class="fas fa-info-circle"></i> Panel diagnostyczny dla wersji 32-bitowej
                </span>
                <button onclick="DiagnosticPanelX32.closePanel()" style="background: var(--nexus-red); color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer;">
                    Zamknij Panel
                </button>
            </div>
        `;
        
        document.body.appendChild(panel);
        
        // Event listener dla przycisku zamknięcia
        panel.querySelector('#close-diagnostic-panel').onclick = closePanel;
        
        panelElement = panel;
    }
    
    /**
     * Toggle panel
     */
    function togglePanel() {
        if (isOpen) {
            closePanel();
        } else {
            openPanel();
        }
    }
    
    /**
     * Otwiera panel
     */
    function openPanel() {
        if (!panelElement) return;
        
        panelElement.style.display = 'block';
        setTimeout(() => {
            panelElement.style.opacity = '1';
            panelElement.style.transform = 'translate(-50%, -50%) scale(1)';
        }, 10);
        
        isOpen = true;
    }
    
    /**
     * Zamyka panel
     */
    function closePanel() {
        if (!panelElement) return;
        
        panelElement.style.opacity = '0';
        panelElement.style.transform = 'translate(-50%, -50%) scale(0.8)';
        
        setTimeout(() => {
            panelElement.style.display = 'none';
        }, 300);
        
        isOpen = false;
    }
    
    /**
     * Otwiera DevTools
     */
    function openDevTools() {
        if (window.electronAPI && window.electronAPI.openDevTools) {
            window.electronAPI.openDevTools();
            showResult('general', '✅ DevTools otwarte', 'success');
        } else {
            showResult('general', '❌ Funkcja openDevTools niedostępna', 'error');
        }
    }
    
    /**
     * Przeładowuje aplikację
     */
    function reloadApp() {
        if (confirm('Czy na pewno chcesz przeładować aplikację?')) {
            window.location.reload();
        }
    }
    
    /**
     * Czyści wszystkie wyniki
     */
    function clearResults() {
        const results = document.querySelectorAll('.diagnostic-result');
        results.forEach(result => result.innerHTML = '');
        showNotification('Wyniki wyczyszczone', 'info');
    }
    
    /**
     * Test 1: Architektura
     */
    async function runTest1() {
        const resultDiv = document.getElementById('test1-result');
        resultDiv.innerHTML = '<div class="diagnostic-loading"><i class="fas fa-spinner fa-spin"></i> Sprawdzanie...</div>';
        
        try {
            const arch = await window.electronAPI.getArch();
            const is32Bit = arch === 'ia32';
            
            const html = `
                <div class="diagnostic-result-${is32Bit ? 'success' : 'warning'}">
                    <strong>Architektura:</strong> ${arch}<br>
                    <strong>System:</strong> ${is32Bit ? '✅ 32-bit (ia32)' : '⚠️ 64-bit (x64)'}<br>
                    <strong>Status:</strong> ${is32Bit ? 'Panel diagnostyczny potrzebny' : 'Panel diagnostyczny opcjonalny'}
                </div>
                <button class="diagnostic-copy-btn" onclick="DiagnosticPanelX32.copyText('Architektura: ${arch}')">
                    <i class="fas fa-copy"></i> Kopiuj
                </button>
            `;
            
            resultDiv.innerHTML = html;
        } catch (error) {
            resultDiv.innerHTML = `<div class="diagnostic-result-error">❌ Błąd: ${error.message}</div>`;
        }
    }
    
    /**
     * Test 2: Kafelek Drukarki
     */
    async function runTest2() {
        const resultDiv = document.getElementById('test2-result');
        const fixBtn = document.getElementById('fix-printer-tile-btn');
        resultDiv.innerHTML = '<div class="diagnostic-loading"><i class="fas fa-spinner fa-spin"></i> Sprawdzanie...</div>';
        
        try {
            const tile = document.querySelector('[data-modal-target="printer-settings-content"]');
            
            if (!tile) {
                resultDiv.innerHTML = `
                    <div class="diagnostic-result-error">
                        ❌ <strong>Kafelek NIE ISTNIEJE w DOM</strong><br>
                        To jest poważny problem - kafelek nie został załadowany.
                    </div>
                `;
                fixBtn.style.display = 'inline-block';
                return;
            }
            
            const styles = window.getComputedStyle(tile);
            const isVisible = styles.display !== 'none' && styles.visibility !== 'hidden' && styles.opacity !== '0';
            
            const html = `
                <div class="diagnostic-result-${isVisible ? 'success' : 'warning'}">
                    <strong>Kafelek:</strong> ${isVisible ? '✅ Widoczny' : '⚠️ Ukryty'}<br>
                    <strong>Display:</strong> ${styles.display}<br>
                    <strong>Visibility:</strong> ${styles.visibility}<br>
                    <strong>Opacity:</strong> ${styles.opacity}<br>
                    <strong>Width:</strong> ${styles.width}<br>
                    <strong>Height:</strong> ${styles.height}
                </div>
            `;
            
            resultDiv.innerHTML = html;
            
            if (!isVisible) {
                fixBtn.style.display = 'inline-block';
            } else {
                fixBtn.style.display = 'none';
            }
            
        } catch (error) {
            resultDiv.innerHTML = `<div class="diagnostic-result-error">❌ Błąd: ${error.message}</div>`;
        }
    }
    
    /**
     * Naprawia kafelek drukarki
     */
    function fixPrinterTile() {
        const tile = document.querySelector('[data-modal-target="printer-settings-content"]');
        
        if (!tile) {
            // Stwórz nowy kafelek
            const viewSettings = document.getElementById('view-settings');
            const settingsList = viewSettings?.querySelector('.settings-list-cards');
            
            if (!settingsList) {
                showNotification('❌ Nie można znaleźć kontenera ustawień', 'error');
                return;
            }
            
            const newTile = document.createElement('div');
            newTile.className = 'setting-card-item';
            newTile.setAttribute('data-modal-target', 'printer-settings-content');
            newTile.setAttribute('data-modal-title', 'Ustawienia Drukarki');
            newTile.setAttribute('data-modal-icon', 'fas fa-print');
            
            newTile.innerHTML = `
                <div class="setting-card-item-tile tile-color-blue">
                    <i class="fas fa-print"></i>
                </div>
                <div class="setting-card-item-content">
                    <h3>Ustawienia Drukarki</h3>
                    <p>Skonfiguruj drukarkę paragonową. Wybierz domyślne urządzenie do wydruku i ustawienia wyglądu.</p>
                </div>
            `;
            
            settingsList.appendChild(newTile);
            
            showNotification('✅ Kafelek utworzony', 'success');
        } else {
            // Przywróć widoczność
            tile.style.display = 'flex';
            tile.style.visibility = 'visible';
            tile.style.opacity = '1';
            
            showNotification('✅ Kafelek przywrócony', 'success');
        }
        
        // Uruchom test ponownie
        runTest2();
    }
    
    /**
     * Test 3: Lista Drukarek
     */
    async function runTest3() {
        const resultDiv = document.getElementById('test3-result');
        resultDiv.innerHTML = '<div class="diagnostic-loading"><i class="fas fa-spinner fa-spin"></i> Pobieranie listy drukarek...</div>';
        
        try {
            const printers = await window.electronAPI.getSystemPrinters();
            
            if (printers.length === 0) {
                resultDiv.innerHTML = `
                    <div class="diagnostic-result-warning">
                        ⚠️ <strong>Brak drukarek</strong><br>
                        Nie znaleziono żadnych drukarek systemowych.
                    </div>
                `;
                return;
            }
            
            let html = `<div class="diagnostic-result-success">✅ Znaleziono ${printers.length} drukarek:</div><ul style="margin: 8px 0; padding-left: 20px;">`;
            
            printers.forEach((p, i) => {
                html += `<li><strong>${p.displayName || p.name}</strong></li>`;
            });
            
            html += `</ul>`;
            html += `<button class="diagnostic-copy-btn" onclick="DiagnosticPanelX32.copyPrintersList()">
                <i class="fas fa-copy"></i> Kopiuj Listę
            </button>`;
            
            resultDiv.innerHTML = html;
            
            // Zapisz do pamięci dla kopiowania
            window._lastPrintersList = printers;
            
        } catch (error) {
            resultDiv.innerHTML = `<div class="diagnostic-result-error">❌ Błąd: ${error.message}</div>`;
        }
    }
    
    /**
     * Test 4: Porty COM
     */
    async function runTest4() {
        const resultDiv = document.getElementById('test4-result');
        resultDiv.innerHTML = '<div class="diagnostic-loading"><i class="fas fa-spinner fa-spin"></i> Skanowanie portów COM...</div>';
        
        try {
            const ports = await window.electronAPI.scanSerialPorts();
            
            if (ports.length === 0) {
                resultDiv.innerHTML = `
                    <div class="diagnostic-result-warning">
                        ⚠️ <strong>Brak portów COM</strong><br>
                        Nie znaleziono żadnych portów szeregowych.
                    </div>
                `;
                return;
            }
            
            let html = `<div class="diagnostic-result-success">✅ Znaleziono ${ports.length} portów:</div><ul style="margin: 8px 0; padding-left: 20px;">`;
            
            ports.forEach((p, i) => {
                html += `<li><strong>${p.path}</strong> - ${p.manufacturer || 'Unknown'}</li>`;
            });
            
            html += `</ul>`;
            html += `<button class="diagnostic-copy-btn" onclick="DiagnosticPanelX32.copyPortsList()">
                <i class="fas fa-copy"></i> Kopiuj Listę
            </button>`;
            
            resultDiv.innerHTML = html;
            
            // Zapisz do pamięci dla kopiowania
            window._lastPortsList = ports;
            
        } catch (error) {
            resultDiv.innerHTML = `<div class="diagnostic-result-error">❌ Błąd: ${error.message}</div>`;
        }
    }
    
    /**
     * Test 5: Wszystkie Kafelki
     */
    async function runTest5() {
        const resultDiv = document.getElementById('test5-result');
        resultDiv.innerHTML = '<div class="diagnostic-loading"><i class="fas fa-spinner fa-spin"></i> Sprawdzanie kafelków...</div>';
        
        try {
            const tiles = document.querySelectorAll('.setting-card-item');
            
            let html = `<div class="diagnostic-result-info">📊 Znaleziono ${tiles.length} kafelków ustawień:</div><ul style="margin: 8px 0; padding-left: 20px; max-height: 300px; overflow-y: auto;">`;
            
            tiles.forEach((tile, i) => {
                const title = tile.querySelector('h3')?.textContent || 'Bez nazwy';
                const target = tile.getAttribute('data-modal-target') || 'Brak targetu';
                const styles = window.getComputedStyle(tile);
                const isVisible = styles.display !== 'none' && styles.visibility !== 'hidden' && styles.opacity !== '0';
                
                html += `<li style="margin-bottom: 8px;">
                    ${isVisible ? '✅' : '❌'} <strong>${title}</strong><br>
                    <span style="font-size: 12px; color: var(--text-secondary);">Target: ${target}, Display: ${styles.display}</span>
                </li>`;
            });
            
            html += `</ul>`;
            
            resultDiv.innerHTML = html;
            
        } catch (error) {
            resultDiv.innerHTML = `<div class="diagnostic-result-error">❌ Błąd: ${error.message}</div>`;
        }
    }
    
    /**
     * Test 6: Pełny Raport
     */
    async function runTest6() {
        const resultDiv = document.getElementById('test6-result');
        const copyBtn = document.getElementById('copy-full-report-btn');
        resultDiv.innerHTML = '<div class="diagnostic-loading"><i class="fas fa-spinner fa-spin"></i> Generowanie raportu...</div>';
        
        try {
            let report = '=== RAPORT DIAGNOSTYCZNY NEXUS POS x32 ===\n\n';
            report += `Data: ${new Date().toLocaleString('pl-PL')}\n\n`;
            
            // Architektura
            const arch = await window.electronAPI.getArch();
            report += `--- ARCHITEKTURA ---\n`;
            report += `System: ${arch} (${arch === 'ia32' ? '32-bit' : '64-bit'})\n\n`;
            
            // Kafelek drukarki
            const tile = document.querySelector('[data-modal-target="printer-settings-content"]');
            report += `--- KAFELEK DRUKARKI ---\n`;
            if (tile) {
                const styles = window.getComputedStyle(tile);
                const isVisible = styles.display !== 'none' && styles.visibility !== 'hidden' && styles.opacity !== '0';
                report += `Status: ${isVisible ? 'WIDOCZNY' : 'UKRYTY'}\n`;
                report += `Display: ${styles.display}\n`;
                report += `Visibility: ${styles.visibility}\n`;
                report += `Opacity: ${styles.opacity}\n\n`;
            } else {
                report += `Status: NIE ISTNIEJE W DOM\n\n`;
            }
            
            // Drukarki
            const printers = await window.electronAPI.getSystemPrinters();
            report += `--- DRUKARKI SYSTEMOWE ---\n`;
            report += `Liczba: ${printers.length}\n`;
            if (printers.length > 0) {
                printers.forEach((p, i) => {
                    report += `${i+1}. ${p.displayName || p.name}\n`;
                });
            }
            report += `\n`;
            
            // Porty COM
            const ports = await window.electronAPI.scanSerialPorts();
            report += `--- PORTY COM ---\n`;
            report += `Liczba: ${ports.length}\n`;
            if (ports.length > 0) {
                ports.forEach((p, i) => {
                    report += `${i+1}. ${p.path} - ${p.manufacturer || 'Unknown'}\n`;
                });
            }
            report += `\n`;
            
            // Wszystkie kafelki
            const tiles = document.querySelectorAll('.setting-card-item');
            report += `--- KAFELKI USTAWIEŃ ---\n`;
            report += `Liczba: ${tiles.length}\n`;
            tiles.forEach((t, i) => {
                const title = t.querySelector('h3')?.textContent || 'Bez nazwy';
                const target = t.getAttribute('data-modal-target') || 'Brak';
                const styles = window.getComputedStyle(t);
                const isVisible = styles.display !== 'none' && styles.visibility !== 'hidden' && styles.opacity !== '0';
                report += `${i+1}. [${isVisible ? 'OK' : 'HIDDEN'}] ${title} (${target})\n`;
            });
            
            report += `\n=== KONIEC RAPORTU ===`;
            
            // Zapisz raport
            window._fullDiagnosticReport = report;
            
            // Wyświetl
            resultDiv.innerHTML = `
                <div class="diagnostic-result-success">
                    ✅ Raport wygenerowany
                </div>
                <pre style="background: var(--bg-accent-light); padding: 12px; border-radius: 6px; font-size: 12px; max-height: 400px; overflow-y: auto; white-space: pre-wrap;">${report}</pre>
            `;
            
            copyBtn.style.display = 'inline-block';
            
        } catch (error) {
            resultDiv.innerHTML = `<div class="diagnostic-result-error">❌ Błąd: ${error.message}</div>`;
        }
    }
    
    /**
     * Kopiuje tekst do schowka
     */
    function copyText(text) {
        navigator.clipboard.writeText(text).then(() => {
            showNotification('✅ Skopiowano do schowka', 'success');
        }).catch(err => {
            showNotification('❌ Błąd kopiowania: ' + err.message, 'error');
        });
    }
    
    /**
     * Kopiuje listę drukarek
     */
    function copyPrintersList() {
        if (!window._lastPrintersList) {
            showNotification('❌ Brak danych do skopiowania', 'error');
            return;
        }
        
        let text = 'LISTA DRUKAREK:\n\n';
        window._lastPrintersList.forEach((p, i) => {
            text += `${i+1}. ${p.displayName || p.name}\n`;
        });
        
        copyText(text);
    }
    
    /**
     * Kopiuje listę portów
     */
    function copyPortsList() {
        if (!window._lastPortsList) {
            showNotification('❌ Brak danych do skopiowania', 'error');
            return;
        }
        
        let text = 'LISTA PORTÓW COM:\n\n';
        window._lastPortsList.forEach((p, i) => {
            text += `${i+1}. ${p.path} - ${p.manufacturer || 'Unknown'}\n`;
        });
        
        copyText(text);
    }
    
    /**
     * Kopiuje pełny raport
     */
    function copyFullReport() {
        if (!window._fullDiagnosticReport) {
            showNotification('❌ Brak raportu do skopiowania', 'error');
            return;
        }
        
        copyText(window._fullDiagnosticReport);
    }
    
    /**
     * Pokazuje powiadomienie
     */
    function showNotification(message, type = 'info') {
        if (window.NotificationModule) {
            if (type === 'success') {
                NotificationModule.success(message);
            } else if (type === 'error') {
                NotificationModule.error(message);
            } else if (type === 'warning') {
                NotificationModule.warning(message);
            } else {
                NotificationModule.info(message);
            }
        } else {
            alert(message);
        }
    }
    
    // Eksportuj publiczne funkcje
    return {
        init,
        openPanel,
        closePanel,
        togglePanel,
        openDevTools,
        reloadApp,
        clearResults,
        runTest1,
        runTest2,
        runTest3,
        runTest4,
        runTest5,
        runTest6,
        fixPrinterTile,
        copyText,
        copyPrintersList,
        copyPortsList,
        copyFullReport
    };
})();

// Auto-inicjalizacja po załadowaniu DOM
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        DiagnosticPanelX32.init();
    });
} else {
    DiagnosticPanelX32.init();
}

// Eksportuj globalnie
window.DiagnosticPanelX32 = DiagnosticPanelX32;
