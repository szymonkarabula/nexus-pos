# Skrypt do wyzerowania MCUID w RadServ
$ErrorActionPreference = "SilentlyContinue"
[System.Net.ServicePointManager]::ServerCertificateValidationCallback = {$true}

Write-Host "🔧 Zerowanie MCUID w RadServ..." -ForegroundColor Cyan

try {
    # Pobierz ciasteczko sesji
    $loginResponse = Invoke-WebRequest -Uri "https://127.0.0.1:10443/menu/login" `
        -Method GET `
        -SessionVariable session `
        -UseBasicParsing
    
    # Zaloguj do menu serwisowego
    $serviceLoginResponse = Invoke-WebRequest -Uri "https://127.0.0.1:10443/menu/service/login" `
        -Method POST `
        -Body "password=202020" `
        -WebSession $session `
        -ContentType "application/x-www-form-urlencoded" `
        -UseBasicParsing
    
    # Wyzeruj MCUID
    $clearResponse = Invoke-WebRequest -Uri "https://127.0.0.1:10443/menu/service/clear" `
        -Method GET `
        -WebSession $session `
        -UseBasicParsing
    
    Write-Host "✅ MCUID wyzerowany!" -ForegroundColor Green
    Write-Host "   MCUID teraz: 0000000000000000" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "⏭️  Następny krok: Uruchom Nexusa i otwórz DevTools (F12)" -ForegroundColor Cyan
    
} catch {
    Write-Host "❌ Błąd: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host ""
    Write-Host "💡 Spróbuj ręcznie:" -ForegroundColor Yellow
    Write-Host "   1. Otwórz: https://127.0.0.1:10443/menu" -ForegroundColor White
    Write-Host "   2. Przejdź do: Serwis → Hasło: 202020" -ForegroundColor White
    Write-Host "   3. Kliknij: Wyczyść MCUID" -ForegroundColor White
}

Read-Host "Nacisnij Enter aby zamknac"
