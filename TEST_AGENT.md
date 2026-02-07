# Testowanie nowego agenta w trybie DEV

## Problem
W trybie DEV może działać stary agent (nexus-watchdog.js) zamiast nowego (nexus-agent.js).

## Rozwiązanie

### 1. Zatrzymaj wszystkie procesy agenta

**W PowerShell:**
```powershell
# Zatrzymaj wszystkie procesy Electron
Get-Process electron -ErrorAction SilentlyContinue | Stop-Process -Force

# Zatrzymaj wszystkie procesy Node związane z agentem
Get-Process node -ErrorAction SilentlyContinue | Where-Object {
    $cmd = (Get-WmiObject Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine
    $cmd -like "*nexus*agent*" -or $cmd -like "*watchdog*"
} | Stop-Process -Force
```

### 2. Usuń lock file

```powershell
Remove-Item "$env:APPDATA\nexus-pos\agent.lock" -ErrorAction SilentlyContinue
```

### 3. Uruchom nowy agent

**Teraz `npm start` automatycznie uruchomi nowego agenta!**

```bash
npm start
```

Powinieneś zobaczyć w konsoli:
```
[StartFull] Uruchamianie Nexus Agent w tle...
[StartFull] ✅ Agent uruchomiony (PID: ...)
```

### 4. Sprawdź logi agenta

```bash
# W trybie DEV logi są w:
type agent_debug.log

# Powinieneś zobaczyć:
# [Agent] 🚀 Inicjalizacja Nexus Agent (Node.js)...
# [Agent] ✅ Firebase połączony
# [Agent] ✅ Konfiguracja załadowana
# [Agent] ✅ Uruchamiam nasłuchiwanie na komendy: clients/...
```

### 5. Sprawdź czy działa

**W Task Managerze:**
- Szukaj procesu `node.exe` z argumentem `nexus-agent.js`
- NIE powinno być procesu `electron.exe` z flagą `--agent`

**W portalu:**
- Status "Komputer" powinien być "Online" (zielony)
- Komendy z portalu powinny działać

## Różnice między starym a nowym agentem

| Stary Agent | Nowy Agent |
|------------|-----------|
| `nexus-watchdog.js` | `nexus-agent.js` |
| Electron (ciężki) | Node.js (lekki) |
| Tray icon | Bez tray (ukryty) |
| Uruchamiany przez Electron | Uruchamiany przez Node.js |
| Lock przez Electron | Lock przez plik |
| Logi: `agent.log` | Logi: `agent_debug.log` (DEV) |

## Jeśli nadal działa stary agent

1. Sprawdź czy nie jest uruchomiony jako Windows Service:
   ```powershell
   Get-Service | Where-Object {$_.Name -like "*Nexus*Agent*"}
   ```

2. Sprawdź autostart Windows:
   - Otwórz `shell:startup`
   - Usuń skróty do starego agenta

3. Sprawdź Task Scheduler:
   - Otwórz Task Scheduler
   - Szukaj zadań związanych z Nexus Agent
   - Usuń stare zadania

4. Sprawdź czy Electron nie uruchamia starego agenta:
   ```powershell
   Get-Process electron -ErrorAction SilentlyContinue | ForEach-Object {
       $cmd = (Get-WmiObject Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine
       if ($cmd -like "*--agent*") {
           Write-Host "Znaleziono Electron z --agent: PID $($_.Id)"
           Write-Host "CommandLine: $cmd"
       }
   }
   ```
