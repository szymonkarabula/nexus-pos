# 🚀 INSTRUKCJA: EuroPlatform Auto Setup w Nexusie

## 📋 CO ZOSTAŁO DODANE

### Nowy Moduł: `europlatform-auto-setup.js`
**Lokalizacja:** `js/europlatform-auto-setup.js`

**Funkcjonalność:**
- ✅ Automatyczne znajdowanie wolnego stanowiska
- ✅ Pobieranie EAH z `company-data.json`
- ✅ Rejestracja przez RadServ
- ✅ Potwierdzenie autoryzacji
- ✅ Restart RadServ
- ✅ Wysyłanie diagnostyki
- ✅ Test promocji (opcjonalnie)

---

## 🎯 JAK UŻYWAĆ

### Metoda 1: Podstawowe Użycie (w Konsoli DevTools)

```javascript
// Prosta rejestracja (bez testu promocji)
const result = await EuroPlatformAutoSetup.autoRegisterAndTest('36499', '399975');

console.log('MPUID:', result.mpuid);
console.log('Token:', result.token);
console.log('Czas:', result.duration, 's');
```

### Metoda 2: Z Testem Promocji

```javascript
// Rejestracja + test Milki
const result = await EuroPlatformAutoSetup.autoRegisterAndTest(
    '36499',     // Location ID
    '399975',    // PIN
    true         // Test promocji? true/false
);

if (result.success) {
    console.log('✅ Stanowisko gotowe!');
    console.log('   MPUID:', result.mpuid);
    console.log('   Rabat Milka:', result.promoTest?.discount, 'PLN');
} else {
    console.error('❌ Błąd:', result.error);
}
```

### Metoda 3: Sprawdź czy już skonfigurowane

```javascript
if (EuroPlatformAutoSetup.isConfigured()) {
    console.log('✅ Stanowisko już skonfigurowane!');
    const config = EuroPlatformAutoSetup.getConfiguration();
    console.log('MPUID:', config.mpuid);
} else {
    console.log('⚠️  Wymagana konfiguracja');
    // Uruchom autoRegisterAndTest...
}
```

---

## 🔧 INTEGRACJA Z NEXUSEM

### Dodaj do funkcji `initializeApp()` w Nexus-Pos.html:

```javascript
// Gdzieś w funkcji initializeApp() (po załadowaniu company-data.json):

async function initializeEuroPlatform() {
    console.log('🚀 Sprawdzam konfigurację EuroPlatform...');
    
    // Sprawdź czy już skonfigurowane
    if (EuroPlatformAutoSetup.isConfigured()) {
        console.log('✅ EuroPlatform już skonfigurowany');
        const config = EuroPlatformAutoSetup.getConfiguration();
        
        // Zapisz do globalnych zmiennych
        window.europlatformConfig = config;
        return true;
    }
    
    // Sprawdź czy użytkownik chce auto-setup
    const europlatformSettings = localStorage.getItem('europlatform_settings');
    if (!europlatformSettings) {
        console.log('ℹ️  EuroPlatform nie skonfigurowany (pomiń)');
        return false;
    }
    
    const settings = JSON.parse(europlatformSettings);
    if (!settings.enabled || !settings.locationId || !settings.pin) {
        console.log('ℹ️  Brak pełnych ustawień EuroPlatform');
        return false;
    }
    
    // Auto-Setup!
    console.log('🚀 Uruchamiam Auto Setup EuroPlatform...');
    showLoadingModal('Konfiguracja EuroPlatform...', 'To może potrwać ~30s');
    
    try {
        const result = await EuroPlatformAutoSetup.autoRegisterAndTest(
            settings.locationId,
            settings.pin,
            false // Bez testu promocji przy starcie
        );
        
        hideLoadingModal();
        
        if (result.success) {
            showNotification('✅ EuroPlatform skonfigurowany!', 'success');
            window.europlatformConfig = {
                mpuid: result.mpuid,
                token: result.token,
                cryptoKey: result.cryptoKey
            };
            return true;
        } else {
            showNotification('❌ Błąd konfiguracji: ' + result.error, 'error');
            return false;
        }
    } catch (e) {
        hideLoadingModal();
        showNotification('❌ Błąd: ' + e.message, 'error');
        return false;
    }
}

// Wywołaj podczas inicjalizacji
await initializeEuroPlatform();
```

---

## 🛒 UŻYCIE W KOSZYKU (Calculate2)

### Dodaj do funkcji wysyłania paragonu:

```javascript
async function sendReceiptToEuroPlatform(cartItems, totalAmount, loyaltyCard = null) {
    // Sprawdź konfigurację
    if (!EuroPlatformAutoSetup.isConfigured()) {
        console.warn('EuroPlatform nie skonfigurowany');
        return null;
    }
    
    const config = EuroPlatformAutoSetup.getConfiguration();
    
    // Przygotuj items dla calculate2
    const items = cartItems.map((item, index) => ({
        position: String(index + 1),
        prodBarcode: item.ean || item.barcode,
        prodCode: item.code || item.ean,
        // ✅ WAŻNE: Dodaj unit value do nazwy!
        prodName: `${item.name}{=}szt{=}0{=}${item.price.toFixed(2)}`,
        price: item.price.toFixed(2),  // ✅ REGULARNA CENA!
        quantity: item.quantity.toFixed(3),
        value: (item.price * item.quantity).toFixed(2),
        vat: item.vat || 'A',
        discount: '0.00',
        currency: 'PLN',
        group: '1',
        isCancelled: false,
        isPackage: false,
        isReturn: false
    }));
    
    try {
        // KROK 1: Calculate2 (sprawdź promocje)
        console.log('📤 Wysyłam calculate2 do EuroPlatform...');
        
        const calculateResult = await RadSrvClient.calculatePromotions(
            items,
            loyaltyCard,
            {
                mpuid: config.mpuid,
                token: config.token,
                cryptoKey: config.cryptoKey
            }
        );
        
        console.log('📥 Odpowiedź calculate2:', calculateResult);
        
        // Sprawdź rabaty
        let totalDiscount = 0;
        if (calculateResult.receiptDetails) {
            totalDiscount = calculateResult.receiptDetails.reduce((sum, item) => 
                sum + (parseFloat(item.discount) || 0), 0);
        }
        
        if (totalDiscount > 0) {
            console.log(`💰 Znaleziono rabat: ${totalDiscount.toFixed(2)} PLN`);
            
            // Zaktualizuj koszyk cenami po rabacie
            calculateResult.receiptDetails.forEach((item, index) => {
                if (cartItems[index]) {
                    cartItems[index].discountedPrice = parseFloat(item.value);
                    cartItems[index].discount = parseFloat(item.discount);
                    cartItems[index].discountText = item.discountText;
                }
            });
            
            // Przelicz koszyk
            recalculateCart();
        }
        
        // KROK 2: Po fiskalizacji wywołaj confirmPromotions
        // (to będzie w funkcji po wydrukowaniu paragonu fiskalnego)
        window.pendingEuroplatformConfirm = {
            onlineRequestId: calculateResult.onlineRequestId,
            receiptDetails: calculateResult.receiptDetails,
            config: config
        };
        
        return {
            success: true,
            discount: totalDiscount,
            onlineRequestId: calculateResult.onlineRequestId
        };
        
    } catch (e) {
        console.error('❌ Błąd EuroPlatform:', e);
        return {
            success: false,
            error: e.message
        };
    }
}
```

### Po wydrukowaniu paragonu fiskalnego:

```javascript
async function afterFiscalPrint(fiscalData) {
    // Sprawdź czy czeka confirm EuroPlatform
    if (window.pendingEuroplatformConfirm) {
        const pending = window.pendingEuroplatformConfirm;
        
        console.log('📤 Wysyłam confirm do EuroPlatform...');
        
        try {
            const confirmResult = await RadSrvClient.confirmPromotions(
                {
                    onlineRequestId: pending.onlineRequestId,
                    receiptDetails: pending.receiptDetails
                },
                {
                    cardNumber: getCurrentLoyaltyCard(),
                    dailyReportNumber: fiscalData.dailyReportNumber,
                    printerId: fiscalData.printerId,
                    printoutNumber: fiscalData.printoutNumber,
                    receiptNumber: fiscalData.receiptNumber
                },
                {
                    mpuid: pending.config.mpuid,
                    token: pending.config.token,
                    cryptoKey: pending.config.cryptoKey
                }
            );
            
            if (confirmResult.isAccepted) {
                console.log('✅ Paragon wysłany do EuroPlatform!');
            }
            
        } catch (e) {
            console.error('❌ Błąd confirm EuroPlatform:', e);
        } finally {
            window.pendingEuroplatformConfirm = null;
        }
    }
}
```

---

## 🎨 DODAJ PRZYCISK W USTAWIENIACH

### W `europlatform-settings.js` lub w HTML:

```html
<div class="europlatform-auto-setup-section">
    <h3>🚀 Szybka Konfiguracja</h3>
    <p>Automatycznie znajdź wolne stanowisko i skonfiguruj EuroPlatform</p>
    
    <div class="form-group">
        <label>Location ID:</label>
        <input type="text" id="auto-setup-location-id" placeholder="36499">
    </div>
    
    <div class="form-group">
        <label>PIN:</label>
        <input type="password" id="auto-setup-pin" placeholder="399975">
    </div>
    
    <div class="form-group">
        <label>
            <input type="checkbox" id="auto-setup-test-promo">
            Test promocji Milka po konfiguracji
        </label>
    </div>
    
    <button id="btn-auto-setup" class="btn btn-primary">
        🚀 Uruchom Auto Setup
    </button>
    
    <div id="auto-setup-status" style="display: none; margin-top: 10px;">
        <div class="progress">
            <div class="progress-bar" style="width: 0%"></div>
        </div>
        <p id="auto-setup-message">Trwa konfiguracja...</p>
    </div>
</div>

<script>
document.getElementById('btn-auto-setup').addEventListener('click', async () => {
    const locationId = document.getElementById('auto-setup-location-id').value;
    const pin = document.getElementById('auto-setup-pin').value;
    const testPromo = document.getElementById('auto-setup-test-promo').checked;
    
    if (!locationId) {
        alert('Podaj Location ID');
        return;
    }
    
    // Pokaż progress
    const statusDiv = document.getElementById('auto-setup-status');
    const messageP = document.getElementById('auto-setup-message');
    const progressBar = statusDiv.querySelector('.progress-bar');
    
    statusDiv.style.display = 'block';
    messageP.textContent = 'Trwa konfiguracja... (~30s)';
    progressBar.style.width = '10%';
    
    document.getElementById('btn-auto-setup').disabled = true;
    
    try {
        // Uruchom Auto Setup
        const result = await EuroPlatformAutoSetup.autoRegisterAndTest(
            locationId,
            pin,
            testPromo
        );
        
        progressBar.style.width = '100%';
        
        if (result.success) {
            messageP.innerHTML = `
                ✅ <b>Sukces!</b><br>
                MPUID: ${result.mpuid}<br>
                Stanowisko: ${result.posNum}<br>
                Czas: ${result.duration}s
                ${result.promoTest && result.promoTest.discount > 0 ? 
                    `<br>💰 Test promocji: ${result.promoTest.discount.toFixed(2)} PLN rabatu` 
                    : ''}
            `;
            
            // Zapisz ustawienia
            localStorage.setItem('europlatform_settings', JSON.stringify({
                enabled: true,
                locationId: locationId,
                pin: pin,
                mpuid: result.mpuid
            }));
            
        } else {
            messageP.innerHTML = `❌ <b>Błąd:</b> ${result.error}`;
        }
        
    } catch (e) {
        progressBar.style.width = '100%';
        progressBar.classList.add('bg-danger');
        messageP.innerHTML = `❌ <b>Błąd:</b> ${e.message}`;
    } finally {
        document.getElementById('btn-auto-setup').disabled = false;
    }
});
</script>
```

---

## 📊 WYNIK

### Co zostanie zapisane w localStorage:

```javascript
{
    "europlatform_mpuid": "737883797084000364990022",
    "europlatform_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "europlatform_crypto_key": "a1b2c3d4e5f6...",
    "europlatform_pos_num": "0022",
    "europlatform_eah": "737883797084"
}
```

### Co zwróci funkcja:

```javascript
{
    success: true,
    mpuid: "737883797084000364990022",
    posNum: "0022",
    token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    cryptoKey: "a1b2c3d4e5f6...",
    eah: "737883797084",
    locationId: "36499",
    promoTest: {
        success: true,
        discount: 8.00,
        response: { /* pełna odpowiedź calculate2 */ }
    },
    duration: 31.4
}
```

---

## ✅ CHECKLIST INTEGRACJI

- [x] Dodany moduł `europlatform-auto-setup.js`
- [x] Import w `Nexus-Pos.html`
- [ ] Dodaj wywołanie w `initializeApp()`
- [ ] Dodaj przycisk w ustawieniach EuroPlatform
- [ ] Zintegruj `calculatePromotions` z koszykiem
- [ ] Zintegruj `confirmPromotions` po fiskalizacji
- [ ] Dodaj format `{=}szt{=}0{=}cena` do nazw produktów
- [ ] Testuj na żywych danych

---

## 🎯 NAJWAŻNIEJSZE ODKRYCIA

### 1. ZAWSZE wysyłaj REGULARNE ceny
```javascript
✅ price: "21.99"  // Cena SKU z bazy
❌ price: "15.99"  // Cena po rabacie
```

### 2. Format prodName z unit value
```javascript
const prodName = `${item.name}{=}szt{=}0{=}${item.price.toFixed(2)}`;
```

### 3. Flow: calculate2 → (fiskalizacja) → confirm
```
calculate2 → otrzymaj rabaty → drukuj fiskalnie → confirm z ID
```

---

## 📞 WSPARCIE

**W razie problemów:**
1. Sprawdź logi konsoli DevTools (F12)
2. Sprawdź czy RadServ działa: `https://127.0.0.1:10443/menu`
3. Sprawdź localStorage: `EuroPlatformAutoSetup.getConfiguration()`
4. Usuń konfigurację i spróbuj ponownie:
   ```javascript
   localStorage.removeItem('europlatform_mpuid');
   localStorage.removeItem('europlatform_token');
   localStorage.removeItem('europlatform_crypto_key');
   ```

---

**Koniec Instrukcji**

*Wygenerowano: 2 Lutego 2026*  
*Wersja: 1.0*
