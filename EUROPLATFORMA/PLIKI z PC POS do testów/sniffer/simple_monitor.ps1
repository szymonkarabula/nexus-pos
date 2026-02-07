# Simple RadServ Monitor (PowerShell)
# =====================================
# Monitoruje logi RadServ w czasie rzeczywistym
# Nie wymaga Pythona!
#
# Uruchomienie: 
#   Kliknij prawym na plik → "Uruchom z PowerShell"
#   lub: powershell -ExecutionPolicy Bypass -File simple_monitor.ps1

$Host.UI.RawUI.WindowTitle = "RadServ Monitor"

Write-Host ""
Write-Host "╔═══════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║                                                               ║" -ForegroundColor Cyan
Write-Host "║   🔍 RADSRV REAL-TIME MONITOR                                 ║" -ForegroundColor Cyan
Write-Host "║   Monitoruje komunikację z EuroPlatform                       ║" -ForegroundColor Cyan
Write-Host "║                                                               ║" -ForegroundColor Cyan
Write-Host "╚═══════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

$logFile = "C:\rad\trace.log"

if (-not (Test-Path $logFile)) {
    Write-Host "❌ Plik logów nie istnieje: $logFile" -ForegroundColor Red
    Write-Host "   Upewnij się że RadServ jest uruchomiony" -ForegroundColor Yellow
    Read-Host "Naciśnij Enter aby zakończyć"
    exit
}

Write-Host "📄 Monitoruję: $logFile" -ForegroundColor Green
Write-Host "   Szukam: tokenów, autoryzacji, paragonów, błędów..." -ForegroundColor Yellow
Write-Host ""
Write-Host "   Naciśnij Ctrl+C aby zatrzymać" -ForegroundColor Gray
Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════" -ForegroundColor DarkGray
Write-Host ""

# Otwórz plik i monitoruj
Get-Content $logFile -Wait -Tail 0 | ForEach-Object {
    $line = $_
    $timestamp = Get-Date -Format "HH:mm:ss.fff"
    
    # Koloruj różne typy wpisów
    if ($line -match "http-client.*POST|http-client.*GET") {
        Write-Host "[$timestamp] 📤 $line" -ForegroundColor Green
    }
    elseif ($line -match "HTTP/1\.1 200") {
        Write-Host "[$timestamp] ✅ $line" -ForegroundColor Green
    }
    elseif ($line -match "HTTP/1\.1 4\d\d|HTTP/1\.1 5\d\d") {
        Write-Host "[$timestamp] ❌ $line" -ForegroundColor Red
    }
    elseif ($line -match "auth|token|Authorization|Bearer") {
        Write-Host "[$timestamp] 🔑 $line" -ForegroundColor Yellow
    }
    elseif ($line -match "registration|register") {
        Write-Host "[$timestamp] 📝 $line" -ForegroundColor Cyan
    }
    elseif ($line -match "receipt|paragon") {
        Write-Host "[$timestamp] 🧾 $line" -ForegroundColor Magenta
    }
    elseif ($line -match "error|fail|exception" -and $line -notmatch "\[I\]") {
        Write-Host "[$timestamp] ❌ $line" -ForegroundColor Red
    }
    elseif ($line -match "edge-api|europlatform") {
        Write-Host "[$timestamp] 🌐 $line" -ForegroundColor Cyan
    }
    elseif ($line -match "mpuid|mcuid") {
        Write-Host "[$timestamp] 🆔 $line" -ForegroundColor Blue
    }
    elseif ($line -match "\[W\]") {
        Write-Host "[$timestamp] ⚠️ $line" -ForegroundColor Yellow
    }
    elseif ($line -match "\[E\]") {
        Write-Host "[$timestamp] ❌ $line" -ForegroundColor Red
    }
    # Nie pokazuj zwykłych wpisów żeby nie zaśmiecać
}
