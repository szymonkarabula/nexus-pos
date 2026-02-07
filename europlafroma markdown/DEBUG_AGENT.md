# Debugowanie agenta - Nexus nie uruchamia się

## Jak sprawdzić co się dzieje:

### 1. Sprawdź czy agent działa:

```powershell
Get-Process node -ErrorAction SilentlyContinue | Where-Object {
    $cmd = (Get-WmiObject Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine
    $cmd -like "*nexus-agent.js*"
} | Select-Object Id, ProcessName
```

### 2. Sprawdź logi agenta:

```bash
# W trybie DEV:
type agent_debug.log

# W trybie PROD:
type "$env:APPDATA\nexus-pos\agent.log"
```

### 3. Co szukać w logach:

Po wysłaniu komendy `start_nexus` z portalu, powinieneś zobaczyć:

```
[Agent] 📨 Nowa komenda otrzymana: start_nexus (ID: ...)
[Agent] ✅ Komenda start_nexus jest aktualna (wiek: Xs, TTL: 60s)
[Agent] 🔵 Wykonywanie komendy: start_nexus
[Agent] Próba uruchomienia Nexus POS...
[Agent] Uruchamianie Nexus POS (DEV): ... electron.exe . cwd: ...
[Agent] 🔵 Spawn: exePath="...", args=[".], cwd="..."
[Agent] ✅ Nexus POS uruchomiony (PID: ...)
[Agent] ✅ Nexus POS został pomyślnie uruchomiony i działa
```

### 4. Możliwe problemy:

**Problem 1: Komenda przeterminowana**
```
[Agent] ⚠️ Komenda przeterminowana (start_nexus, wiek: Xs). Odrzucam.
```
**Rozwiązanie:** Agent uruchomił się zbyt późno. Zrestartuj agenta.

**Problem 2: Electron.exe nie istnieje**
```
[Agent] ❌ Electron.exe nie istnieje: ...
```
**Rozwiązanie:** Sprawdź czy `node_modules/electron/dist/electron.exe` istnieje.

**Problem 3: Proces się nie uruchomił**
```
[Agent] ❌ Nie udało się uruchomić procesu (brak PID)
```
**Rozwiązanie:** Sprawdź uprawnienia i ścieżki.

**Problem 4: Proces zakończył się natychmiast**
```
[Agent] ❌ Proces X nie istnieje - zakończył się z błędem
```
**Rozwiązanie:** Sprawdź czy Electron może się uruchomić ręcznie.

### 5. Test ręczny:

**Uruchom Electron ręcznie:**
```bash
npx electron .
```

Jeśli to działa, agent powinien też działać.

### 6. Zrestartuj agenta:

```powershell
# Zatrzymaj
Get-Process node -ErrorAction SilentlyContinue | Where-Object {
    $cmd = (Get-WmiObject Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine
    $cmd -like "*nexus-agent.js*"
} | Stop-Process -Force

# Usuń lock
Remove-Item "$env:APPDATA\nexus-pos\agent.lock" -ErrorAction SilentlyContinue

# Uruchom ponownie
npm start
```

### 7. Sprawdź w portalu:

- Status "Komputer" powinien być "Online" (zielony)
- Po wysłaniu komendy `start_nexus`, status powinien się zmienić na "processing", potem "completed"
