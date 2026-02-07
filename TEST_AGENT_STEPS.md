# Testowanie agenta - Krok po kroku

## ✅ Krok 1: Agent został zatrzymany
Użyto: `stop-agent.bat`

## 🔄 Krok 2: Uruchom agenta ponownie

**Opcja A: Przez plik .bat (najłatwiej)**
```
Kliknij dwukrotnie: start-agent.bat
```

**Opcja B: Przez npm**
```bash
npm start
```

**Opcja C: Ręcznie**
```bash
node nexus-agent.js
```

## 📋 Krok 3: Sprawdź czy agent działa

**Sprawdź procesy:**
```powershell
Get-Process node -ErrorAction SilentlyContinue | Where-Object {
    $cmd = (Get-WmiObject Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine
    $cmd -like "*nexus-agent.js*"
} | Select-Object Id, ProcessName
```

**Sprawdź logi:**
```bash
type agent_debug.log
```

Powinieneś zobaczyć:
```
[Agent] 🚀 Inicjalizacja Nexus Agent (Node.js)...
[Agent] ✅ Firebase połączony
[Agent] ✅ Konfiguracja załadowana
[Agent] ✅ Uruchamiam nasłuchiwanie na komendy: clients/...
[Agent] ✅ Nasłuchiwanie na komendy jest aktywne
[Agent] ✅ Agent uruchomiony i gotowy do pracy
```

## 🧪 Krok 4: Przetestuj komendy z portalu

1. **Otwórz portal Nexus Cloud**
2. **Sprawdź status** - "Komputer" powinien być "Online" (zielony)
3. **Wyłącz Nexusa** - kliknij "Wyłącz Nexus" w portalu
4. **Poczekaj** - Nexus powinien się zamknąć
5. **Włącz Nexusa** - kliknij "Włącz Nexus" w portalu
6. **Sprawdź** - Nexus powinien się uruchomić

## 📊 Krok 5: Sprawdź logi po komendzie

Po wysłaniu komendy `start_nexus` z portalu, sprawdź logi:

```bash
type agent_debug.log | findstr /I "start_nexus"
```

Powinieneś zobaczyć:
```
[Agent] 📨 Nowa komenda otrzymana: start_nexus (ID: ...)
[Agent] ✅ Komenda start_nexus jest aktualna (wiek: Xs, TTL: 60s)
[Agent] 🔵 Wykonywanie komendy: start_nexus
[Agent] Próba uruchomienia Nexus POS...
[Agent] Uruchamianie Nexus POS (DEV): ... electron.exe . cwd: ...
[Agent] ✅ Nexus POS uruchomiony (PID: ...)
[Agent] ✅ Nexus POS został pomyślnie uruchomiony i działa
```

## ❌ Jeśli coś nie działa:

### Problem: Komenda przeterminowana
```
[Agent] ⚠️ Komenda przeterminowana (start_nexus, wiek: Xs). Odrzucam.
```
**Rozwiązanie:** Zrestartuj agenta (`stop-agent.bat` → `start-agent.bat`)

### Problem: Electron.exe nie istnieje
```
[Agent] ❌ Electron.exe nie istnieje: ...
```
**Rozwiązanie:** 
```bash
npm install
```

### Problem: Proces się nie uruchomił
```
[Agent] ❌ Nie udało się uruchomić procesu (brak PID)
```
**Rozwiązanie:** Sprawdź uprawnienia i ścieżki

### Problem: Agent nie działa w ogóle
**Rozwiązanie:** 
1. Zatrzymaj: `stop-agent.bat`
2. Usuń lock: `Remove-Item "$env:APPDATA\nexus-pos\agent.lock" -ErrorAction SilentlyContinue`
3. Uruchom ponownie: `npm start`

## 📝 Szybkie komendy:

**Zatrzymaj agenta:**
```bash
.\stop-agent.bat
```

**Uruchom agenta:**
```bash
.\start-agent.bat
```

**Sprawdź logi:**
```bash
type agent_debug.log
```

**Sprawdź procesy:**
```powershell
Get-Process node | Where-Object { (Get-WmiObject Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine -like "*nexus*agent*" }
```
