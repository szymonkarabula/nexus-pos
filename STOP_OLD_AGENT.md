# Jak zatrzymać stary agent i uruchomić nowy

## Problem
W trybie DEV może działać stary agent (nexus-watchdog.js) zamiast nowego (nexus-agent.js).

## Rozwiązanie

### 1. Zatrzymaj wszystkie procesy agenta

**W PowerShell lub CMD:**
```powershell
# Zatrzymaj wszystkie procesy Electron z flagą --agent
Get-Process | Where-Object {$_.ProcessName -eq "electron"} | Stop-Process -Force

# Zatrzymaj wszystkie procesy Node z nexus-agent lub nexus-watchdog
Get-Process node | Where-Object {$_.CommandLine -like "*nexus*agent*"} | Stop-Process -Force
```

**Lub ręcznie w Task Manager:**
- Otwórz Task Manager (Ctrl+Shift+Esc)
- Znajdź procesy `electron.exe` lub `node.exe` związane z agentem
- Zakończ je

### 2. Usuń lock file (jeśli istnieje)

```powershell
Remove-Item "$env:APPDATA\nexus-pos\agent.lock" -ErrorAction SilentlyContinue
```

### 3. Uruchom nowy agent

**Opcja A: Przez npm start (automatycznie)**
```bash
npm start
```
Nowy agent uruchomi się automatycznie w tle.

**Opcja B: Ręcznie**
```bash
node nexus-agent.js
```

**Opcja C: Przez skrypt**
```bash
npm run start:agent
```

### 4. Sprawdź czy działa

**W logach powinieneś zobaczyć:**
```
[Agent] 🚀 Inicjalizacja Nexus Agent (Node.js)...
[Agent] ✅ Firebase połączony
[Agent] ✅ Konfiguracja załadowana
[Agent] ✅ Uruchamiam nasłuchiwanie na komendy: clients/...
[Agent] ✅ Remote Desktop (WebRTC) uruchomiony
[Agent] ✅ Agent uruchomiony i gotowy do pracy
```

**W Task Managerze:**
- Szukaj procesu `node.exe` z argumentem `nexus-agent.js`
- NIE powinno być procesu `electron.exe` z flagą `--agent`

### 5. Sprawdź w portalu

- Status "Komputer" powinien być "Online" (zielony)
- Komendy z portalu powinny działać

## Różnice między starym a nowym agentem

| Stary Agent (nexus-watchdog.js) | Nowy Agent (nexus-agent.js) |
|--------------------------------|----------------------------|
| Electron (ciężki) | Node.js (lekki) |
| Tray icon | Bez tray (ukryty) |
| Uruchamiany przez Electron | Uruchamiany przez Node.js |
| Lock przez Electron | Lock przez plik |
| Logi: `agent.log` | Logi: `agent.log` |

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
