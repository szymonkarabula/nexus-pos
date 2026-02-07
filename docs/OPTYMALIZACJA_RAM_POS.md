# Optymalizacja Nexus POS dla urządzeń z ograniczoną pamięcią RAM

## 📋 Spis treści

1. [Problem](#problem)
2. [Analiza obecnego stanu](#analiza-obecnego-stanu)
3. [Optymalizacje Electron](#optymalizacje-electron)
4. [Lazy Loading modułów](#lazy-loading-modułów)
5. [Tryb "Low Memory"](#tryb-low-memory)
6. [Redukcja zależności](#redukcja-zależności)
7. [Optymalizacja Firebase](#optymalizacja-firebase)
8. [Garbage Collection](#garbage-collection)
9. [Refaktoring main.js](#refaktoring-mainjs)
10. [Podsumowanie priorytetów](#podsumowanie-priorytetów)

---

## Problem

Urządzenia POS typu **Novitus Quant** posiadają ograniczone zasoby sprzętowe:
- **RAM**: 2-4 GB
- **Procesor**: Słabszy CPU (często Celeron/Atom)
- **Dysk**: Często wolniejsze eMMC

Aplikacje Electron są znane z wysokiego zużycia pamięci RAM (Chromium + Node.js), co może powodować:
- Wolne uruchamianie aplikacji
- Zawieszanie się podczas intensywnych operacji
- Problemy z responsywnością interfejsu
- Crashe przy niskim poziomie wolnej pamięci

---

## Analiza obecnego stanu

### Co już jest zrobione ✅

```javascript
// main.js - linie 91-98
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-software-rasterizer');
app.commandLine.appendSwitch('no-sandbox');
```

### Problemy zidentyfikowane ⚠️

| Problem | Wpływ na RAM | Lokalizacja |
|---------|--------------|-------------|
| Plik `main.js` ma **15,000+ linii** | Duże zużycie przy parsowaniu | `main.js` |
| Wszystkie moduły ładowane przy starcie | ~200-400MB zbędnego RAM | `main.js` linie 1-183 |
| Ciężkie zależności (wrtc, jimp, robotjs) | ~100-150MB | `package.json` |
| Firebase Admin ładowany zawsze | ~50-80MB | `main.js` linia 159 |
| Brak limitu pamięci V8 | Nieograniczone zużycie | Brak konfiguracji |

### Ciężkie zależności w package.json

| Moduł | Rozmiar (przybliżony) | Czy zawsze potrzebny? |
|-------|----------------------|----------------------|
| `wrtc` | ~50MB | ❌ Tylko dla WebRTC (zdalny pulpit) |
| `jimp` | ~30MB | ❌ Tylko przy przetwarzaniu obrazów |
| `robotjs` | ~15MB | ❌ Tylko dla automatyzacji |
| `screenshot-desktop` | ~10MB | ❌ Tylko dla zdalnego pulpitu |
| `firebase-admin` | ~50MB | ⚠️ Można lazy load |
| `better-sqlite3` | ~20MB | ✅ Zawsze potrzebny |

---

## Optymalizacje Electron

### 1. Flagi linii poleceń (Command Line Switches)

**Gdzie**: Na początku `main.js`, przed `app.whenReady()`

```javascript
// === OPTYMALIZACJA PAMIĘCI DLA URZĄDZEŃ POS ===

// Ograniczenie pamięci V8 do 512MB (lub mniej dla słabszych urządzeń)
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=512');

// Wyłączenie cache V8 (mniej RAM, wolniejszy start - kompromis)
app.commandLine.appendSwitch('v8-cache-options', 'none');

// Redukcja pamięci GPU
app.commandLine.appendSwitch('disable-gpu-memory-buffer-video-frames');
app.commandLine.appendSwitch('disable-gpu-compositing');
app.commandLine.appendSwitch('disable-gpu-vsync');

// Wyłączenie niepotrzebnych funkcji sieciowych w tle
app.commandLine.appendSwitch('disable-background-networking');

// Ograniczenie procesów renderera
app.commandLine.appendSwitch('renderer-process-limit', '2');

// Wyłączenie prefetch
app.commandLine.appendSwitch('disable-features', 'NetworkPrediction');
```

### 2. Konfiguracja webPreferences

**Gdzie**: `main.js` w `new BrowserWindow()` (linia ~1628)

```javascript
webPreferences: {
    // ... istniejące opcje ...
    
    // Throttling procesów w tle - WAŻNE dla oszczędności RAM
    backgroundThrottling: true,
    
    // Wyłączenie cache kodu V8
    v8CacheOptions: 'none',
    
    // Wyłączenie WebSQL (przestarzałe, niepotrzebne)
    webSql: false,
    
    // Ograniczenie zużycia pamięci przez obrazy
    enableBlinkFeatures: 'LazyImageLoading',
}
```

### 3. Automatyczne wykrywanie słabego sprzętu

**Gdzie**: Początek `main.js`

```javascript
const os = require('os');

function detectLowMemoryDevice() {
    const totalRAM = os.totalmem();
    const freeRAM = os.freemem();
    const cpuCores = os.cpus().length;
    const cpuModel = os.cpus()[0]?.model || '';
    
    // Wykryj urządzenia POS (Novitus Quant, itp.)
    const isLowEndCPU = cpuModel.includes('Celeron') || 
                        cpuModel.includes('Atom') || 
                        cpuModel.includes('Pentium');
    
    const isLowRAM = totalRAM < 4 * 1024 * 1024 * 1024; // < 4GB
    const isLowCores = cpuCores <= 2;
    
    if (isLowRAM || isLowEndCPU || isLowCores) {
        console.log('[Hardware] 🔧 Wykryto urządzenie POS z ograniczonymi zasobami');
        console.log(`[Hardware] RAM: ${Math.round(totalRAM / 1024 / 1024 / 1024)}GB`);
        console.log(`[Hardware] CPU: ${cpuModel} (${cpuCores} rdzeni)`);
        return true;
    }
    return false;
}

global.LOW_MEMORY_DEVICE = detectLowMemoryDevice();

if (global.LOW_MEMORY_DEVICE) {
    // Agresywniejsze ograniczenia dla słabych urządzeń
    app.commandLine.appendSwitch('js-flags', '--max-old-space-size=384');
    app.commandLine.appendSwitch('disable-smooth-scrolling');
    app.commandLine.appendSwitch('disable-animations');
}
```

---

## Lazy Loading modułów

### Problem

Obecnie wszystkie moduły są ładowane synchronicznie przy starcie:

```javascript
// main.js - linie 1-183 (wszystko ładowane od razu)
const printServer = require('./printServer.js');
const axios = require('axios');
const jimp = require('jimp');
const admin = require('firebase-admin');
const RemoteDesktopServer = require('./remote-desktop-server.js');
const RustDeskManager = require('./rustdesk-manager.js');
// ... itd.
```

### Rozwiązanie: Lazy Loading Pattern

```javascript
// === LAZY LOADING HELPER ===
function lazyRequire(modulePath) {
    let module = null;
    return function() {
        if (!module) {
            console.log(`[LazyLoad] Ładowanie modułu: ${modulePath}`);
            module = require(modulePath);
        }
        return module;
    };
}

// Użycie dla ciężkich modułów
const getJimp = lazyRequire('jimp');
const getRemoteDesktop = lazyRequire('./remote-desktop-server.js');
const getRustDesk = lazyRequire('./rustdesk-manager.js');

// Następnie w kodzie zamiast:
// const image = await jimp.read(path);

// Użyj:
// const image = await getJimp().read(path);
```

### Moduły do lazy loadingu

| Moduł | Kiedy ładować | Jak wywołać |
|-------|--------------|-------------|
| `jimp` | Przy przetwarzaniu obrazów | `getJimp()` |
| `remote-desktop-server.js` | Przy włączeniu zdalnego pulpitu | `getRemoteDesktop()` |
| `rustdesk-manager.js` | Przy włączeniu RustDesk | `getRustDesk()` |
| `screenshot-desktop` | Przy robieniu screenshota | `getScreenshot()` |
| `wrtc` | Przy połączeniu WebRTC | `getWrtc()` |
| `robotjs` | Przy automatyzacji | `getRobotJs()` |

### Przykład implementacji dla Remote Desktop

```javascript
// Zamiast:
const RemoteDesktopServer = require('./remote-desktop-server.js');
let remoteDesktopServer = null;

// Użyj:
let remoteDesktopServer = null;
let RemoteDesktopServer = null;

function initRemoteDesktop() {
    if (!remoteDesktopServer) {
        if (!RemoteDesktopServer) {
            RemoteDesktopServer = require('./remote-desktop-server.js');
        }
        remoteDesktopServer = new RemoteDesktopServer();
    }
    return remoteDesktopServer;
}

// W IPC handler:
ipcMain.handle('start-remote-desktop', async () => {
    if (global.LOW_MEMORY_DEVICE) {
        return { error: 'Zdalny pulpit niedostępny na tym urządzeniu' };
    }
    const server = initRemoteDesktop();
    return server.start();
});
```

---

## Tryb "Low Memory"

### Koncepcja

Stworzenie specjalnego trybu dla urządzeń POS, który:
- Automatycznie wykrywa słaby sprzęt
- Wyłącza niepotrzebne funkcje
- Ogranicza zużycie pamięci
- Może być włączony ręcznie w ustawieniach

### Implementacja flagi globalnej

```javascript
// Na początku main.js
global.POS_MODE = {
    enabled: false,
    disableRemoteDesktop: true,
    disableAnalytics: true,
    disableWebRTC: true,
    disableImageProcessing: true,
    maxCacheSize: 50,          // mniej pozycji w cache
    maxHistoryItems: 100,      // mniej historii
    reducedAnimations: true,
    aggressiveGC: true
};

// Aktywacja na podstawie sprzętu
if (global.LOW_MEMORY_DEVICE) {
    global.POS_MODE.enabled = true;
}

// LUB na podstawie ustawień użytkownika
function loadPosMode() {
    try {
        const settings = db.prepare('SELECT value FROM settings WHERE key = ?')
                           .get('pos_mode');
        if (settings?.value) {
            const parsed = JSON.parse(settings.value);
            Object.assign(global.POS_MODE, parsed);
        }
    } catch (e) {
        console.warn('[POS_MODE] Błąd ładowania ustawień:', e.message);
    }
}
```

### Użycie w kodzie

```javascript
// Przed uruchomieniem ciężkich operacji
if (global.POS_MODE.enabled && global.POS_MODE.disableRemoteDesktop) {
    console.log('[POS_MODE] Zdalny pulpit wyłączony dla oszczędności pamięci');
    return { error: 'Funkcja niedostępna w trybie POS' };
}

// Dla animacji w frontend (preload.js -> renderer)
contextBridge.exposeInMainWorld('posMode', {
    reducedAnimations: global.POS_MODE?.reducedAnimations || false,
    enabled: global.POS_MODE?.enabled || false
});
```

### UI dla trybu POS

W ustawieniach aplikacji można dodać:

```
┌─────────────────────────────────────────────┐
│ ⚙️ Tryb urządzenia POS                      │
├─────────────────────────────────────────────┤
│ [✓] Włącz tryb niskiego zużycia pamięci     │
│                                             │
│ Ten tryb optymalizuje aplikację dla         │
│ urządzeń z ograniczoną pamięcią RAM         │
│ (np. Novitus Quant, terminale POS)          │
│                                             │
│ Wyłączone funkcje:                          │
│ • Zdalny pulpit                             │
│ • Zaawansowana analityka                    │
│ • Animacje UI                               │
│ • Przetwarzanie obrazów                     │
│                                             │
│ Wykryty sprzęt:                             │
│ RAM: 4GB | CPU: Intel Celeron (2 rdzenie)   │
│ Status: ⚠️ Zalecany tryb POS                │
└─────────────────────────────────────────────┘
```

---

## Redukcja zależności

### Opcja 1: Wersja "Lite" aplikacji

Stworzenie `package.lite.json` bez ciężkich zależności:

```json
{
  "name": "nexus-pos-lite",
  "version": "6.1.190",
  "dependencies": {
    "axios": "^1.10.0",
    "better-sqlite3": "12.2.0",
    "cors": "2.8.5",
    "electron-pos-printer": "1.3.8",
    "electron-updater": "^6.6.2",
    "escpos": "^3.0.0-alpha.6",
    "escpos-serialport": "3.0.0-alpha.4",
    "escpos-usb": "^3.0.0-alpha.4",
    "express": "5.1.0",
    "firebase-admin": "13.5.0",
    "iconv-lite": "0.6.3",
    "node-thermal-printer": "^4.5.0",
    "ntp-client": "^0.5.3",
    "serialport": "13.0.0",
    "usb": "2.16.0",
    "ws": "8.18.3"
  }
}
```

**Usunięte moduły** (oszczędność ~150MB):
- `jimp` - przetwarzanie obrazów
- `robotjs` - automatyzacja
- `screenshot-desktop` - screenshoty
- `wrtc` - WebRTC
- `node-windows` - usługi Windows
- `pdf-to-printer` - drukowanie PDF
- `sudo-prompt` - uprawnienia admina

### Opcja 2: Opcjonalne moduły z try/catch

```javascript
// Bezpieczne ładowanie opcjonalnych modułów
let jimp = null;
let robotjs = null;
let wrtc = null;

try {
    jimp = require('jimp');
} catch (e) {
    console.log('[Optional] jimp niedostępny - przetwarzanie obrazów wyłączone');
}

try {
    robotjs = require('robotjs');
} catch (e) {
    console.log('[Optional] robotjs niedostępny - automatyzacja wyłączona');
}

// Funkcja sprawdzająca dostępność
function isModuleAvailable(moduleName) {
    switch (moduleName) {
        case 'jimp': return jimp !== null;
        case 'robotjs': return robotjs !== null;
        case 'wrtc': return wrtc !== null;
        default: return false;
    }
}
```

### Opcja 3: Skrypt budowania dla różnych wersji

```javascript
// scripts/build-lite.js
const fs = require('fs');
const path = require('path');

// Kopiuj package.json i usuń ciężkie zależności
const pkg = require('../package.json');

const heavyDeps = ['jimp', 'robotjs', 'wrtc', 'screenshot-desktop'];
heavyDeps.forEach(dep => {
    delete pkg.dependencies[dep];
});

pkg.name = 'nexus-pos-lite';
pkg.build.productName = 'NEXUS POS Lite';

fs.writeFileSync(
    path.join(__dirname, '../package.lite.json'),
    JSON.stringify(pkg, null, 2)
);

console.log('✅ Utworzono package.lite.json');
```

---

## Optymalizacja Firebase

### Problem

`firebase-admin` jest ciężkim modułem (~50MB) ładowanym zawsze przy starcie.

### Rozwiązanie: Lazy Initialization

```javascript
// Zamiast:
const admin = require('firebase-admin');
admin.initializeApp({...});

// Użyj:
let admin = null;
let firebaseApp = null;

function getFirebase() {
    if (!admin) {
        console.log('[Firebase] Inicjalizacja Firebase Admin...');
        admin = require('firebase-admin');
        
        const serviceAccount = require('./firebase-admin-key.json');
        firebaseApp = admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
    }
    return { admin, app: firebaseApp };
}

function getFirestore() {
    const { admin } = getFirebase();
    return admin.firestore();
}

// Użycie w IPC:
ipcMain.handle('sync-to-cloud', async (event, data) => {
    const db = getFirestore();
    // ... operacje na Firestore
});
```

### Tryb Offline dla POS

Jeśli urządzenie POS nie potrzebuje synchronizacji w czasie rzeczywistym:

```javascript
if (global.POS_MODE.enabled) {
    // Wyłącz automatyczną synchronizację
    global.FIREBASE_SYNC_INTERVAL = 60 * 60 * 1000; // Co godzinę zamiast ciągle
    
    // Lub całkowicie wyłącz
    global.DISABLE_CLOUD_SYNC = true;
}
```

---

## Garbage Collection

### Wymuszanie GC

```javascript
// Na początku main.js - włącz dostęp do GC
app.commandLine.appendSwitch('expose-gc');

// Funkcja wymuszająca GC
function forceGarbageCollection() {
    if (global.gc) {
        const before = process.memoryUsage();
        global.gc();
        const after = process.memoryUsage();
        
        const freed = Math.round((before.heapUsed - after.heapUsed) / 1024 / 1024);
        console.log(`[Memory] GC zwolnił ${freed}MB pamięci`);
        
        return freed;
    }
    return 0;
}

// Okresowe GC dla urządzeń z małą pamięcią
if (global.LOW_MEMORY_DEVICE) {
    setInterval(() => {
        forceGarbageCollection();
    }, 5 * 60 * 1000); // Co 5 minut
}

// GC po ciężkich operacjach
ipcMain.handle('print-receipt', async (event, data) => {
    const result = await printReceipt(data);
    
    // Po wydrukowaniu paragonu wyczyść pamięć
    if (global.LOW_MEMORY_DEVICE) {
        setTimeout(() => forceGarbageCollection(), 1000);
    }
    
    return result;
});
```

### Monitorowanie pamięci

```javascript
// Monitorowanie zużycia pamięci
function getMemoryStats() {
    const used = process.memoryUsage();
    const total = os.totalmem();
    const free = os.freemem();
    
    return {
        heapUsed: Math.round(used.heapUsed / 1024 / 1024),
        heapTotal: Math.round(used.heapTotal / 1024 / 1024),
        external: Math.round(used.external / 1024 / 1024),
        systemTotal: Math.round(total / 1024 / 1024),
        systemFree: Math.round(free / 1024 / 1024),
        systemUsedPercent: Math.round((1 - free / total) * 100)
    };
}

// Ostrzeżenie przy niskim poziomie pamięci
setInterval(() => {
    const stats = getMemoryStats();
    
    if (stats.systemUsedPercent > 85) {
        console.warn(`[Memory] ⚠️ Wysokie zużycie pamięci: ${stats.systemUsedPercent}%`);
        forceGarbageCollection();
        
        // Powiadom frontend
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('memory-warning', stats);
        }
    }
}, 30 * 1000); // Sprawdzaj co 30 sekund
```

---

## Refaktoring main.js

### Problem

Plik `main.js` ma **ponad 15,000 linii kodu**. To powoduje:
- Długi czas parsowania przy starcie
- Wszystko ładowane do pamięci naraz
- Trudności w utrzymaniu kodu

### Proponowana struktura

```
main.js (500 linii - tylko bootstrap)
├── modules/
│   ├── app-config.js          - konfiguracja Electron
│   ├── window-manager.js      - zarządzanie oknami
│   ├── ipc-handlers/
│   │   ├── fiscal.js          - IPC dla drukarek fiskalnych
│   │   ├── database.js        - IPC dla bazy danych
│   │   ├── printing.js        - IPC dla drukowania
│   │   ├── cloud-sync.js      - IPC dla synchronizacji
│   │   ├── settings.js        - IPC dla ustawień
│   │   └── remote-desktop.js  - IPC dla zdalnego pulpitu
│   ├── services/
│   │   ├── firebase-service.js
│   │   ├── print-service.js
│   │   └── update-service.js
│   └── utils/
│       ├── memory-manager.js
│       ├── error-handler.js
│       └── hardware-detect.js
```

### Przykład modularyzacji

**main.js (uproszczony)**:
```javascript
const { app } = require('electron');
const appConfig = require('./modules/app-config');
const windowManager = require('./modules/window-manager');

// Konfiguracja na podstawie sprzętu
appConfig.configure();

app.whenReady().then(async () => {
    await windowManager.createMainWindow();
    
    // Lazy load IPC handlers
    require('./modules/ipc-handlers/fiscal');
    require('./modules/ipc-handlers/database');
    require('./modules/ipc-handlers/printing');
    
    // Tylko jeśli nie jest to urządzenie POS
    if (!global.LOW_MEMORY_DEVICE) {
        require('./modules/ipc-handlers/remote-desktop');
        require('./modules/ipc-handlers/cloud-sync');
    }
});
```

**modules/ipc-handlers/fiscal.js**:
```javascript
const { ipcMain } = require('electron');

// Lazy load modułu fiskalnego
let receiptModule = null;
function getReceiptModule() {
    if (!receiptModule) {
        receiptModule = require('../../NOVITUS_FISCALCOMMANDS/receipt_module.js');
    }
    return receiptModule;
}

ipcMain.handle('print-fiscal-receipt', async (event, data) => {
    const module = getReceiptModule();
    return module.printReceipt(data);
});

// ... inne handlery fiskalne
```

---

## Podsumowanie priorytetów

### 🔴 Wysoki priorytet (szybkie wdrożenie, duży efekt)

| Optymalizacja | Oszczędność RAM | Trudność | Czas wdrożenia |
|---------------|-----------------|----------|----------------|
| Flagi `--max-old-space-size` | ~200-400MB | ⭐ Łatwa | 15 min |
| Wykrywanie słabego sprzętu | - | ⭐ Łatwa | 30 min |
| `backgroundThrottling: true` | ~50-100MB | ⭐ Łatwa | 5 min |
| Okresowe wymuszanie GC | ~50-100MB | ⭐ Łatwa | 15 min |

### 🟡 Średni priorytet (wymaga więcej pracy)

| Optymalizacja | Oszczędność RAM | Trudność | Czas wdrożenia |
|---------------|-----------------|----------|----------------|
| Lazy loading modułów | ~100-200MB | ⭐⭐ Średnia | 2-4h |
| Tryb "Low Memory" / POS Mode | zmienna | ⭐⭐ Średnia | 4-8h |
| Lazy loading Firebase | ~50-80MB | ⭐⭐ Średnia | 1-2h |
| Wersja Lite (bez ciężkich deps) | ~150MB | ⭐⭐ Średnia | 2-4h |

### 🟢 Niski priorytet (duży nakład pracy)

| Optymalizacja | Oszczędność RAM | Trudność | Czas wdrożenia |
|---------------|-----------------|----------|----------------|
| Refaktoring main.js | ~50-100MB | ⭐⭐⭐ Trudna | 2-3 dni |
| Modularyzacja IPC | ~30-50MB | ⭐⭐⭐ Trudna | 1-2 dni |

---

## Szybki start - minimalna implementacja

Jeśli chcesz szybko poprawić sytuację, dodaj te linie na początku `main.js`:

```javascript
// === QUICK FIX DLA URZĄDZEŃ POS ===
const os = require('os');
const LOW_RAM = os.totalmem() < 4 * 1024 * 1024 * 1024;

if (LOW_RAM) {
    app.commandLine.appendSwitch('js-flags', '--max-old-space-size=384');
    console.log('[POS] Tryb niskiego zużycia pamięci aktywny');
}

app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('renderer-process-limit', '2');
// === KONIEC QUICK FIX ===
```

To powinno od razu zmniejszyć zużycie RAM o 200-400MB na słabszych urządzeniach.

---

## Dodatkowe zasoby

- [Electron Performance Tips](https://www.electronjs.org/docs/latest/tutorial/performance)
- [V8 Memory Management](https://v8.dev/blog/trash-talk)
- [Node.js Memory Management](https://nodejs.org/en/docs/guides/diagnostics/memory)

---

*Dokument utworzony: 2026-01-13*
*Wersja Nexus POS: 6.1.190*
