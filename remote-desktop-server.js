/**
 * Remote Desktop Server - WebRTC based
 * 
 * Ten moduł obsługuje zdalny pulpit przez WebRTC z niską latencją.
 * Signaling odbywa się przez Firestore.
 */

const { desktopCapturer, screen, ipcMain } = require('electron');
const { exec } = require('child_process');

class RemoteDesktopServer {
    constructor(firestoreDb, config, mainWindow) {
        this.firestoreDb = firestoreDb;
        this.config = config;
        this.mainWindow = mainWindow;
        this.isActive = false;
        this.signalingListener = null;
        this.sessionId = null;
        
        // Ścieżka Firestore dla signaling
        this.basePath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/remote_desktop`;
    }

    /**
     * Uruchom serwer zdalnego pulpitu
     */
    async start() {
        if (this.isActive) {
            console.log('[RemoteDesktop] Serwer już działa');
            return;
        }

        console.log('[RemoteDesktop] Uruchamianie serwera WebRTC...');
        this.isActive = true;

        // Nasłuchuj na żądania połączenia
        await this.startSignalingListener();

        // Zaktualizuj status
        await this.updateStatus(true);

        console.log('[RemoteDesktop] Serwer uruchomiony i oczekuje na połączenia');
    }

    /**
     * Zatrzymaj serwer
     */
    async stop() {
        console.log('[RemoteDesktop] Zatrzymywanie serwera...');
        this.isActive = false;

        if (this.signalingListener) {
            this.signalingListener();
            this.signalingListener = null;
        }

        await this.updateStatus(false);
        console.log('[RemoteDesktop] Serwer zatrzymany');
    }

    /**
     * Nasłuchuj na żądania połączenia (signaling)
     */
    async startSignalingListener() {
        const signalingPath = `${this.basePath}/signaling`;
        console.log(`[RemoteDesktop] Nasłuchuję na signaling: ${signalingPath}`);
        
        this.signalingListener = this.firestoreDb.doc(signalingPath).onSnapshot(async (doc) => {
            console.log(`[RemoteDesktop] Snapshot signaling - exists: ${doc.exists}, isActive: ${this.isActive}`);
            
            if (!doc.exists || !this.isActive) return;

            const data = doc.data();
            console.log(`[RemoteDesktop] Dane signaling:`, {
                hasOffer: !!data.offer,
                sessionId: data.sessionId,
                currentSessionId: this.sessionId,
                hasClientIce: !!data.clientIceCandidate
            });
            
            // Nowe żądanie połączenia (offer od klienta)
            if (data.offer && data.sessionId !== this.sessionId) {
                console.log('[RemoteDesktop] ✅ Otrzymano NOWY offer od klienta, sessionId:', data.sessionId);
                this.sessionId = data.sessionId;
                
                // Odpowiedz przez IPC do renderer process który ma dostęp do WebRTC
                if (this.mainWindow && !this.mainWindow.isDestroyed()) {
                    console.log('[RemoteDesktop] Wysyłam offer do renderer przez IPC...');
                    this.mainWindow.webContents.send('remote-desktop-offer', {
                        offer: data.offer,
                        sessionId: data.sessionId
                    });
                    console.log('[RemoteDesktop] ✅ Offer wysłany do renderer');
                } else {
                    console.error('[RemoteDesktop] ❌ MainWindow niedostępne - nie mogę wysłać offer');
                }
            }

            // ICE candidate od klienta
            if (data.clientIceCandidate && data.clientIceCandidateTime) {
                if (this.mainWindow && !this.mainWindow.isDestroyed()) {
                    console.log('[RemoteDesktop] Wysyłam ICE candidate do renderer...');
                    this.mainWindow.webContents.send('remote-desktop-ice-candidate', {
                        candidate: data.clientIceCandidate
                    });
                }
            }
        }, (error) => {
            console.error('[RemoteDesktop] ❌ Błąd nasłuchiwania signaling:', error);
        });
    }

    /**
     * Wyślij answer do klienta
     */
    async sendAnswer(answer, sessionId) {
        const signalingPath = `${this.basePath}/signaling`;
        await this.firestoreDb.doc(signalingPath).set({
            answer: answer,
            sessionId: sessionId,
            answerTimestamp: new Date().toISOString()
        }, { merge: true });
    }

    /**
     * Wyślij ICE candidate do klienta
     */
    async sendIceCandidate(candidate) {
        const signalingPath = `${this.basePath}/signaling`;
        await this.firestoreDb.doc(signalingPath).set({
            serverIceCandidate: candidate,
            iceCandidateTimestamp: new Date().toISOString()
        }, { merge: true });
    }

    /**
     * Zaktualizuj status serwera
     */
    async updateStatus(active) {
        const statusPath = `${this.basePath}/status`;
        console.log(`[RemoteDesktop] Aktualizuję status serwera: ${active ? 'AKTYWNY' : 'NIEAKTYWNY'}`);
        console.log(`[RemoteDesktop] Ścieżka statusu: ${statusPath}`);
        
        try {
            await this.firestoreDb.doc(statusPath).set({
                serverActive: active,
                lastUpdate: new Date().toISOString(),
                version: '2.0-webrtc'
            }, { merge: true });
            console.log(`[RemoteDesktop] ✅ Status zaktualizowany pomyślnie`);
        } catch (error) {
            console.error(`[RemoteDesktop] ❌ Błąd aktualizacji statusu:`, error);
            throw error;
        }
    }

    /**
     * Obsłuż zdalne wejście (mysz/klawiatura)
     */
    async handleInput(inputData) {
        const { type, x, y, button, key, modifiers, deltaX, deltaY } = inputData;
        
        try {
            // Próbuj użyć robotjs
            const robot = require('robotjs');
            
            switch (type) {
                case 'mousemove':
                    robot.moveMouse(x, y);
                    break;
                case 'click':
                    robot.moveMouse(x, y);
                    robot.mouseClick(button || 'left');
                    break;
                case 'doubleclick':
                    robot.moveMouse(x, y);
                    robot.mouseClick(button || 'left', true);
                    break;
                case 'rightclick':
                    robot.moveMouse(x, y);
                    robot.mouseClick('right');
                    break;
                case 'mousedown':
                    robot.moveMouse(x, y);
                    robot.mouseToggle('down', button || 'left');
                    break;
                case 'mouseup':
                    robot.mouseToggle('up', button || 'left');
                    break;
                case 'scroll':
                    robot.scrollMouse(deltaX || 0, deltaY || 0);
                    break;
                case 'keydown':
                    if (modifiers && modifiers.length > 0) {
                        robot.keyTap(key.toLowerCase(), modifiers);
                    } else {
                        robot.keyTap(key.toLowerCase());
                    }
                    break;
                case 'keypress':
                    robot.typeString(key);
                    break;
            }
        } catch (error) {
            // Fallback do nircmd/PowerShell
            await this.handleInputFallback(inputData);
        }
    }

    /**
     * Fallback dla obsługi wejścia bez robotjs
     */
    async handleInputFallback(inputData) {
        const { type, x, y, button, key } = inputData;
        
        if (process.platform !== 'win32') return;

        return new Promise((resolve) => {
            let cmd = '';
            
            switch (type) {
                case 'mousemove':
                    cmd = `powershell -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${x}, ${y})"`;
                    break;
                case 'click':
                case 'doubleclick':
                case 'rightclick':
                    const clicks = type === 'doubleclick' ? 2 : 1;
                    const btn = type === 'rightclick' ? 'Right' : 'Left';
                    cmd = `powershell -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${x}, ${y}); Add-Type -MemberDefinition '[DllImport(\\\"user32.dll\\\")] public static extern void mouse_event(int f,int x,int y,int d,int e);' -Name U -Namespace W; [W.U]::mouse_event(${btn === 'Left' ? '2,0,0,0,0' : '8,0,0,0,0'}); [W.U]::mouse_event(${btn === 'Left' ? '4,0,0,0,0' : '16,0,0,0,0'})"`;
                    break;
                case 'keypress':
                    const escapedKey = key.replace(/'/g, "''");
                    cmd = `powershell -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${escapedKey}')"`;
                    break;
            }
            
            if (cmd) {
                exec(cmd, { windowsHide: true }, (error) => {
                    if (error) console.error('[RemoteDesktop] Input error:', error.message);
                    resolve();
                });
            } else {
                resolve();
            }
        });
    }
}

module.exports = RemoteDesktopServer;

