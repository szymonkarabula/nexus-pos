# Jak zrestartować Nexus Agent

## W trybie DEV (deweloperskim)

### Metoda 1: Przez PowerShell (zalecane)

**Zatrzymaj agenta:**
```powershell
# Znajdź i zatrzymaj proces agenta
Get-Process node -ErrorAction SilentlyContinue | Where-Object {
    $cmd = (Get-WmiObject Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine
    $cmd -like "*nexus-agent.js*"
} | Stop-Process -Force
```

**Uruchom ponownie:**
```bash
npm start
```

### Metoda 2: Przez portal (jeśli działa)

1. Otwórz portal Nexus Cloud
2. Kliknij przycisk **"Restart Agent"** (jeśli dostępny)
3. Agent zostanie automatycznie zrestartowany

### Metoda 3: Ręcznie (Task Manager)

1. Otwórz **Task Manager** (Ctrl+Shift+Esc)
2. Znajdź proces `node.exe` z argumentem `nexus-agent.js`
3. Kliknij **"End Task"**
4. Uruchom ponownie: `npm start`

### Metoda 4: Zatrzymaj wszystko i uruchom od nowa

```powershell
# Zatrzymaj wszystkie procesy Electron i Node związane z Nexus
Get-Process electron -ErrorAction SilentlyContinue | Stop-Process -Force
Get-Process node -ErrorAction SilentlyContinue | Where-Object {
    $cmd = (Get-WmiObject Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine
    $cmd -like "*nexus*"
} | Stop-Process -Force

# Usuń lock file (jeśli istnieje)
Remove-Item "$env:APPDATA\nexus-pos\agent.lock" -ErrorAction SilentlyContinue

# Uruchom ponownie
npm start
```

## W trybie PROD (produkcyjnym - Windows Service)

### Jeśli agent jest zainstalowany jako Windows Service:

**Zatrzymaj:**
```powershell
Stop-Service -Name "NexusAgent" -ErrorAction SilentlyContinue
```

**Uruchom:**
```powershell
Start-Service -Name "NexusAgent" -ErrorAction SilentlyContinue
```

**Lub zrestartuj:**
```powershell
Restart-Service -Name "NexusAgent" -ErrorAction SilentlyContinue
```

### Sprawdź status:
```powershell
Get-Service -Name "NexusAgent" -ErrorAction SilentlyContinue
```

## Sprawdź czy agent działa

**W logach:**
```bash
type agent_debug.log
```

**W Task Managerze:**
- Szukaj procesu `node.exe` z argumentem `nexus-agent.js`

**W portalu:**
- Status "Komputer" powinien być "Online" (zielony)

## Szybki restart (PowerShell - wszystko w jednym)

```powershell
# Zatrzymaj agenta
Get-Process node -ErrorAction SilentlyContinue | Where-Object {
    $cmd = (Get-WmiObject Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine
    $cmd -like "*nexus-agent.js*"
} | Stop-Process -Force

# Poczekaj chwilę
Start-Sleep -Seconds 2

# Usuń lock
Remove-Item "$env:APPDATA\nexus-pos\agent.lock" -ErrorAction SilentlyContinue

# Uruchom ponownie (w nowym oknie PowerShell)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PWD'; npm start"
```
