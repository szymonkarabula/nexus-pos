# 🔒 Obfuskacja JavaScript

## Opis

System automatycznej obfuskacji kodu JavaScript w projekcie NEXUS POS. Obfuskacja ukrywa nazwy funkcji i zmiennych, utrudniając czytanie kodu źródłowego w narzędziach deweloperskich (F12).

## Co jest obfuskowane?

1. **Pliki JS w folderze `js/`** - wszystkie pliki `.js` (oprócz `.min.js`)
2. **Inline skrypty w `Nexus-Pos.html`** - wszystkie tagi `<script>` z kodem inline (nie te z `src`)

## Jak to działa?

### Automatyczna obfuskacja przy buildzie

Obfuskacja jest automatycznie wykonywana przed buildem aplikacji:

```bash
npm run build
```

Skrypt `scripts/obfuscate-js.js` jest wywoływany automatycznie przez `scripts/run-build.js`.

### Ręczna obfuskacja

Możesz również uruchomić obfuskację ręcznie:

```bash
node scripts/obfuscate-js.js
```

## Konfiguracja obfuskacji

Obfuskacja używa biblioteki `javascript-obfuscator` z następującymi opcjami:

- ✅ **Kompaktowy kod** - kod w jednej linii
- ✅ **Zmiana nazw zmiennych** - nazwy w formacie hexadecimal (0x1234, a, b, c, etc.)
- ✅ **Spłaszczenie przepływu kontroli** - utrudnia analizę logiki
- ✅ **Kodowanie stringów** - stringi w base64
- ✅ **Transformacja obiektów** - zmiana kluczy obiektów
- ✅ **Self-defending** - ochrona przed formatowaniem kodu
- ❌ **Nie zmienia nazw globalnych** - ważne dla Electron API (`window.electronAPI`, etc.)

## Co NIE jest obfuskowane?

- ❌ Pliki `.min.js` - już zminifikowane, pomijane
- ❌ Zewnętrzne pliki JS (ładowane przez `<script src="...">`)
- ❌ Kod w `main.js` (backend Electron)
- ❌ Kod w `preload.js`

## Uwagi

⚠️ **Ważne:**
- Obfuskacja modyfikuje **oryginalne pliki** - upewnij się, że masz backup przed pierwszym użyciem
- Obfuskowany kod jest trudniejszy do debugowania
- Pełna obfuskacja może nieznacznie spowolnić działanie aplikacji
- Niektóre narzędzia deobfuskacji mogą nadal odtworzyć kod (pełne zabezpieczenie jest niemożliwe)

## Przykład

### Przed obfuskacją:
```javascript
function calculateTotal(items) {
    let total = 0;
    items.forEach(item => {
        total += item.price * item.quantity;
    });
    return total;
}
```

### Po obfuskacji:
```javascript
var _0x1a2b=['forEach','price','quantity','calculateTotal'];(function(_0x3c4d,_0x1a2b){var _0x5e6f=function(_0x7g8h){while(--_0x7g8h){_0x3c4d['push'](_0x3c4d['shift']());}};_0x5e6f(++_0x1a2b);}(_0x1a2b,0x123));function _0x9a0b(_0xbc1d,_0xde2e){_0xbc1d=_0xbc1d-0x0;var _0x1a2b=_0x1a2b[_0xbc1d];return _0x1a2b;}function calculateTotal(_0x1a2b){var _0x3c4d=0x0;_0x1a2b[_0x9a0b('0x0')](function(_0x5e6f){_0x3c4d+=_0x5e6f[_0x9a0b('0x1')]*_0x5e6f[_0x9a0b('0x2')];});return _0x3c4d;}
```

## Instalacja zależności

Jeśli potrzebujesz zainstalować bibliotekę ręcznie:

```bash
npm install --save-dev javascript-obfuscator
```

## Wyłączenie obfuskacji

Jeśli chcesz wyłączyć obfuskację podczas buildu, usuń lub zakomentuj odpowiednią sekcję w `scripts/run-build.js`:

```javascript
// === OBFUSKACJA JAVASCRIPT ===
// ... zakomentuj ten blok kodu ...
```

---

**Uwaga:** Obfuskacja jest tylko jednym z poziomów zabezpieczeń. Zobacz również `ZABEZPIECZENIA_KODU.md` dla pełnego przeglądu zabezpieczeń.






