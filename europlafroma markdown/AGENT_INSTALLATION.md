# Instalacja Nexus Agent (Node.js)

## Opis

Nexus Agent to lekki agent Node.js (bez Electron) do zarządzania Nexus POS i zdalnego dostępu. Agent działa jako Windows Service i uruchamia się automatycznie z systemem Windows.

## Funkcjonalności

- ✅ Zarządzanie Nexus POS (start/stop/restart)
- ✅ WebRTC Remote Desktop (P2P - tylko signaling przez Firestore)
- ✅ RustDesk jako awaryjny dostęp
- ✅ Monitorowanie statusu systemu
- ✅ Autostart z Windows
- ✅ Wszystkie komendy z portalu

## Instalacja

### 1. Zainstaluj zależności

```bash
npm install
```

### 2. Zainstaluj jako Windows Service

```bash
node agent-windows-service.js install
```

To utworzy Windows Service "Nexus Agent" który będzie uruchamiał się automatycznie z systemem.

### 3. Sprawdź status

Service powinien być uruchomiony automatycznie. Możesz sprawdzić w:
- Services (services.msc) - szukaj "Nexus Agent"
- Task Manager - proces node.exe z nexus-agent.js

## Zarządzanie Service

```bash
# Uruchom service
node agent-windows-service.js start

# Zatrzymaj service
node agent-windows-service.js stop

# Odinstaluj service
node agent-windows-service.js uninstall
```

## Logi

Logi agenta znajdują się w:
- **Development**: `agent_debug.log` (w katalogu projektu)
- **Production**: `%AppData%\nexus-pos\agent.log`

## Remote Desktop

### WebRTC (Główne rozwiązanie)
- **P2P połączenie** - obraz przesyłany bezpośrednio (nie przez Firestore)
- **Tylko signaling przez Firestore** - oszczędność limitów
- **Bez ingerencji użytkownika** - automatyczne połączenie

### RustDesk (Awaryjne)
- Uruchamiane przez komendę `start_rustdesk` z portalu
- Wyświetla okno z ID i hasłem (jak obecnie)
- Używane gdy WebRTC nie działa

## Komendy z portalu

Wszystkie przyciski w portalu są przypisane do agenta:
- **Start Nexus** → `start_nexus`
- **Stop Nexus** → `stop_nexus`
- **Restart Nexus** → `restart_nexus`
- **Restart Agent** → `restart_agent`
- **Restart System** → `restart_system`
- **Start RustDesk** → `start_rustdesk` (awaryjny dostęp)

## Wymagania

- Node.js (wersja z instalacji Nexusa)
- Windows (dla Windows Service)
- Uprawnienia administratora (do instalacji service)
- Firebase Admin Key (`firebase-admin-key.json`)
- Konfiguracja terminala (`pos-config.json`)

## Rozwiązywanie problemów

### Agent nie startuje
1. Sprawdź logi w `agent.log`
2. Sprawdź czy `firebase-admin-key.json` istnieje
3. Sprawdź czy `pos-config.json` ma pełną konfigurację

### WebRTC nie działa
1. Sprawdź czy pakiet `wrtc` jest zainstalowany: `npm install wrtc`
2. Sprawdź logi agenta
3. Użyj RustDesk jako fallback

### Service nie uruchamia się
1. Sprawdź czy masz uprawnienia administratora
2. Sprawdź Event Viewer (Windows Logs → Application)
3. Spróbuj uruchomić ręcznie: `node nexus-agent.js`
