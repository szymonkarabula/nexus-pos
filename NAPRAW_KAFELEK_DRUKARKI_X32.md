# 🔧 Naprawa Niewidocznego Kafelka "Ustawienia Drukarki" x32

**Problem:** Kafelek "Ustawienia Drukarki" nie jest widoczny w menu Ustawienia w wersji x32  
**Status:** 🔴 DO SPRAWDZENIA  
**Data:** 31.01.2026

---

## 🔍 Diagnostyka

### Test 1: Sprawdź czy kafelek jest w DOM

1. Uruchom NEXUS POS x32
2. Przejdź do: Ustawienia
3. Naciśnij F12 (DevTools)
4. W konsoli wpisz:

```javascript
const tile = document.querySelector('[data-modal-target="printer-settings-content"]');
console.log('Kafelek drukarki:', tile);

if (tile) {
    console.log('✅ Kafelek ISTNIEJE w DOM');
    console.log('Style:', window.getComputedStyle(tile).display);
    console.log('Visibility:', window.getComputedStyle(tile).visibility);
    console.log('Opacity:', window.getComputedStyle(tile).opacity);
} else {
    console.log('❌ Kafelek NIE ISTNIEJE w DOM');
}
```

### Test 2: Sprawdź wszystkie kafelki ustawień

```javascript
const tiles = document.querySelectorAll('.setting-card-item');
console.log('Liczba kafelków ustawień:', tiles.length);

tiles.forEach((tile, i) => {
    const title = tile.querySelector('h3')?.textContent;
    const target = tile.getAttribute('data-modal-target');
    const display = window.getComputedStyle(tile).display;
    console.log(`${i+1}. "${title}" (${target}) - display: ${display}`);
});
```

### Test 3: Wymuś wyświetlenie

Jeśli kafelek istnieje ale jest ukryty:

```javascript
const tile = document.querySelector('[data-modal-target="printer-settings-content"]');
if (tile) {
    tile.style.display = 'flex';
    tile.style.visibility = 'visible';
    tile.style.opacity = '1';
    console.log('✅ Wymuszono wyświetlenie kafelka');
}
```

---

## 🛠️ Możliwe Przyczyny

### Przyczyna 1: CSS Problem

**Sprawdzenie:**
```javascript
const tile = document.querySelector('[data-modal-target="printer-settings-content"]');
const styles = window.getComputedStyle(tile);
console.log({
    display: styles.display,
    visibility: styles.visibility,
    opacity: styles.opacity,
    width: styles.width,
    height: styles.height
});
```

**Rozwiązanie:** Sprawdź czy nie ma CSS który ukrywa kafelek na x32

### Przyczyna 2: JavaScript Warunkowo Ukrywa

**Sprawdzenie:**
```javascript
// Sprawdź czy jest jakiś kod który usuwa/ukrywa kafelek
const arch = await window.electronAPI.getArch();
console.log('Architektura:', arch);

// Sprawdź czy SettingsInteraction jest załadowany
console.log('SettingsInteraction:', typeof SettingsInteraction);
console.log('populatePrinterList:', typeof SettingsInteraction?.populatePrinterList);
```

**Rozwiązanie:** Dodaj warunek wyświetlania dla x32

### Przyczyna 3: HTML nie jest Załadowany

**Sprawdzenie:**
```javascript
// Sprawdź czy view-settings jest kompletny
const viewSettings = document.getElementById('view-settings');
const settingsList = viewSettings.querySelector('.settings-list-cards');
console.log('View settings:', viewSettings ? '✅' : '❌');
console.log('Settings list:', settingsList ? '✅' : '❌');
console.log('HTML content length:', viewSettings?.innerHTML?.length);
```

**Rozwiązanie:** Przeładuj widok lub dodaj kafelek dynamicznie

### Przyczyna 4: Build Problem

**Sprawdzenie:**
- Porównaj rozmiar pliku `Nexus-Pos.html` w:
  - Źródło: `C:\Users\szymo\Desktop\nexus_pos\Nexus-Pos.html`
  - x32 build: `release\win-ia32-unpacked\resources\app.asar` (rozpakowany)

**Rozwiązanie:** Rebuild jeśli HTML jest niekompletny

---

## 🔧 Natychmiastowe Rozwiązanie (Patch)

Jeśli kafelek nie jest widoczny, dodaj ten kod do konsoli DevTools:

```javascript
// === PATCH: Dodaj kafelek drukarki jeśli go nie ma ===
(function() {
    console.log('[PATCH] Sprawdzam kafelek drukarki...');
    
    const viewSettings = document.getElementById('view-settings');
    if (!viewSettings) {
        console.error('[PATCH] Nie znaleziono view-settings');
        return;
    }
    
    const settingsList = viewSettings.querySelector('.settings-list-cards');
    if (!settingsList) {
        console.error('[PATCH] Nie znaleziono settings-list-cards');
        return;
    }
    
    let printerTile = document.querySelector('[data-modal-target="printer-settings-content"]');
    
    if (printerTile) {
        console.log('[PATCH] Kafelek istnieje, sprawdzam widoczność...');
        const styles = window.getComputedStyle(printerTile);
        
        if (styles.display === 'none' || styles.visibility === 'hidden' || styles.opacity === '0') {
            console.log('[PATCH] Kafelek ukryty, przywracam widoczność...');
            printerTile.style.display = 'flex';
            printerTile.style.visibility = 'visible';
            printerTile.style.opacity = '1';
            console.log('[PATCH] ✅ Kafelek przywrócony');
        } else {
            console.log('[PATCH] ✅ Kafelek jest widoczny');
        }
    } else {
        console.log('[PATCH] ❌ Kafelek nie istnieje, tworzę nowy...');
        
        // Znajdź kafelek "Zarządzaj Ekranem Klienta" aby wstawić po nim
        const customerDisplayTile = document.getElementById('manage-customer-display-btn');
        
        // Stwórz nowy kafelek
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
        
        // Wstaw po kafelku ekranu klienta
        if (customerDisplayTile && customerDisplayTile.nextSibling) {
            settingsList.insertBefore(newTile, customerDisplayTile.nextSibling);
        } else {
            settingsList.appendChild(newTile);
        }
        
        console.log('[PATCH] ✅ Nowy kafelek utworzony');
        
        // Dodaj event listener
        newTile.addEventListener('click', () => {
            console.log('[PATCH] Kafelek kliknięty, otwieram modal...');
            if (window.ModalModule && window.SettingsInteraction) {
                ModalModule.showFromTarget('printer-settings-content', 'Ustawienia Drukarki', 'fas fa-print');
            }
        });
    }
})();
```

---

## 📝 Stała Naprawa w Kodzie

Jeśli powyższy patch działa, dodaj ten kod do `Nexus-Pos.html`:

```javascript
// W sekcji inicjalizacji widoku ustawień
async function initSettingsView() {
    const arch = await window.electronAPI.getArch();
    console.log('[Settings] Inicjalizacja widoku, architektura:', arch);
    
    // Sprawdź czy kafelek drukarki jest widoczny
    const printerTile = document.querySelector('[data-modal-target="printer-settings-content"]');
    
    if (!printerTile) {
        console.warn('[Settings] Kafelek drukarki nie znaleziony, dodaję dynamicznie...');
        // ... kod z patcha powyżej ...
    }
    
    // Wymuszenie widoczności na x32 (workaround dla potencjalnych problemów CSS)
    if (arch === 'ia32' && printerTile) {
        printerTile.style.display = 'flex';
        printerTile.style.visibility = 'visible';
        printerTile.style.opacity = '1';
        console.log('[Settings x32] Wymuszono widoczność kafelka drukarki');
    }
}

// Wywołaj po załadowaniu widoku
document.addEventListener('viewchange', (e) => {
    if (e.detail?.view === 'view-settings') {
        initSettingsView();
    }
});
```

---

## 🧪 Testy

### Test Po Zastosowaniu Patcha

1. ✅ Uruchom NEXUS POS x32
2. ✅ Przejdź do Ustawienia
3. ✅ Sprawdź czy kafelek "Ustawienia Drukarki" jest widoczny
4. ✅ Kliknij na kafelek
5. ✅ Sprawdź czy modal się otwiera
6. ✅ Sprawdź czy lista drukarek jest widoczna

### Test Porównawczy x64 vs x32

**x64:**
```javascript
const tiles = document.querySelectorAll('.setting-card-item');
console.log('x64 - Liczba kafelków:', tiles.length);
```

**x32:**
```javascript
const tiles = document.querySelectorAll('.setting-card-item');
console.log('x32 - Liczba kafelków:', tiles.length);
// Powinno być IDENTYCZNA liczba!
```

---

## 📞 Zgłoś Wynik

Po zastosowaniu patcha i testach, zgłoś:

1. **Rezultat Testu 1:** Czy kafelek jest w DOM?
2. **Rezultat Testu 2:** Ile kafelków ustawień pokazuje x32?
3. **Rezultat Patcha:** Czy patch naprawił problem?
4. **Screenshot:** Widok ustawień x32 przed i po patchu

---

**Status:** ⏳ CZEKAM NA WYNIKI TESTÓW  
**Data:** 31.01.2026  
**Build:** `release/NEXUS POS SETUP 6.1.191-32bit.exe`
