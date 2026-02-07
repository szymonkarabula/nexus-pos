# 🟢 EuroPlatform PRODUKCJA - Konfiguracja

## Dane sklepu
| Parametr | Wartość |
|----------|---------|
| **Sklep** | Marta Karabuła DELIKATESY |
| **Adres** | ul. Trojanowska 1, 96-500 Sochaczew |
| **ID Lokalizacji** | 36499 |
| **PIN dealera** | 399975 |
| **Numer stanowiska** | 2 |
| **Środowisko** | EP/PROD |

---

## 🚀 Jak uruchomić rejestrację

### Krok 1: Uruchom PowerShell jako Administrator

1. Kliknij prawym przyciskiem na menu Start
2. Wybierz "Windows PowerShell (Administrator)" lub "Terminal (Administrator)"

### Krok 2: Uruchom skrypt rejestracji

```powershell
cd C:\Users\szymo\Desktop\nexus_pos\scripts
.\register_europlatform_prod.ps1
```

### Krok 3: Poczekaj na zakończenie

Skrypt automatycznie:
1. ✅ Sprawdzi czy RadServ jest zainstalowany
2. ✅ Ustawi środowisko na EP/PROD
3. ✅ Zrestartuje usługę RadServ
4. ✅ Zapisze PIN dealera
5. ✅ Zarejestruje stanowisko 2
6. ✅ Pobierze promocje

---

## 📋 Co zostało zmienione w kodzie

### `js/radsrv-client.js`
- Ustawiono tryb produkcyjny (`isProductionMode = true`)
- Dane lokalizacji: 36499, stanowisko: 2
- Wyłączono hardcoded tokeny testowe
- RadServ zarządza tokenem automatycznie

### `europlatform-proxy.js`
- Tryb PRODUKCJA - przekazuje requesty do RadServ
- Nie symuluje promocji lokalnie w produkcji
- Pokazuje dane sklepu w logach

---

## 🔧 Po rejestracji

### W Nexus POS:
1. Uruchom aplikację Nexus POS
2. Przejdź do **Ustawienia** → **EuroPlatform**
3. Włącz integrację
4. Promocje powinny być dostępne automatycznie!

### Testowanie:
1. Dodaj produkty do koszyka
2. Zeskanuj kartę lojalnościową (prefix `9989`, `2040`, `2048`, `2041`)
3. Promocje zostaną automatycznie zastosowane

---

## ❓ Troubleshooting

### RadServ nie odpowiada
```powershell
# Sprawdź status usługi
Get-Service radsrv

# Restart usługi
Restart-Service radsrv

# Sprawdź plik hosts
Get-Content C:\Windows\System32\drivers\etc\hosts | Select-String "rad.mparagon"
```

### Błąd 499 (Token not found)
Stanowisko nie jest zarejestrowane. Uruchom ponownie skrypt rejestracji.

### Błąd 485 (Invalid PIN)
PIN jest nieprawidłowy. Skontaktuj się z EuroCash: **22 12 91 401**

### Sprawdzenie logów
```powershell
# Ostatnie 50 linii logów RadServ
Get-Content C:\rad\trace.log -Tail 50
```

---

## 📞 Kontakt

- **Wsparcie techniczne EuroCash:** 22 12 91 401
- **BOK EuroPlatform:** 22 12 91 400
- **Email:** bok@europlatform.pl

---

*Konfiguracja utworzona: 2026-01-21*
