/**
 * Remote Desktop WebRTC Module - Node.js
 * P2P połączenie - tylko signaling przez Firestore (oszczędność limitów)
 * Screen capture i input handling bez Electron
 */

const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Funkcja logowania do pliku (używa tego samego pliku co agent)
const appDataDir = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos');
const LOG_FILE = path.join(appDataDir, 'agent.log');

// Poziomy logowania: DEBUG, INFO, WARN, ERROR
// DEBUG - tylko dla szczegółowego debugowania (domyślnie wyłączone)
// INFO - ważne informacje o działaniu
// WARN - ostrzeżenia
// ERROR - błędy
const LOG_LEVEL = process.env.REMOTE_DESKTOP_LOG_LEVEL || 'INFO'; // INFO, WARN, ERROR (DEBUG tylko gdy włączony)

const LOG_LEVELS = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 };
const currentLogLevel = LOG_LEVELS[LOG_LEVEL] || LOG_LEVELS.INFO;

function shouldLog(level) {
    return LOG_LEVELS[level] >= currentLogLevel;
}

function logToFile(msg, level = 'INFO') {
    if (!shouldLog(level)) return;
    
    try {
        const timestamp = new Date().toISOString();
        if (!fs.existsSync(appDataDir)) {
            fs.mkdirSync(appDataDir, { recursive: true });
        }
        fs.appendFileSync(LOG_FILE, `[${timestamp}] [RemoteDesktop] [${level}] ${msg}\n`);
    } catch (e) {
        // Ignoruj błędy logowania
    }
}

// Funkcja do logowania tylko do konsoli (bez pliku) - dla ważnych komunikatów
function logConsole(msg, level = 'INFO') {
    if (!shouldLog(level)) return;
    const prefix = `[RemoteDesktop]`;
    if (level === 'ERROR') {
        console.error(`${prefix} ${msg}`);
    } else if (level === 'WARN') {
        console.warn(`${prefix} ${msg}`);
    } else {
        console.log(`${prefix} ${msg}`);
    }
}

// Funkcja do logowania do pliku i konsoli (tylko dla ważnych komunikatów)
function log(msg, level = 'INFO') {
    logToFile(msg, level);
    if (level === 'ERROR' || level === 'WARN' || level === 'INFO') {
        logConsole(msg, level);
    }
}

// WebRTC dla Node.js - z fallbackiem dla spakowanej aplikacji
let RTCPeerConnection, RTCSessionDescription, RTCIceCandidate;
let wrtcError = null;

function findModuleInAsar(moduleName) {
    const possiblePaths = [
        // W dev environment
        path.join(__dirname, 'node_modules', moduleName),
        // W spakowanej aplikacji - moduły są w app.asar/node_modules
        path.join(__dirname, '..', 'app.asar', 'node_modules', moduleName),
        path.join(__dirname, '..', '..', 'app.asar', 'node_modules', moduleName),
        // Alternatywne lokalizacje
        path.join(__dirname, '..', 'node_modules', moduleName),
        path.join(__dirname, '..', '..', 'node_modules', moduleName),
    ];
    
    for (const modulePath of possiblePaths) {
        try {
            // W app.asar Electron automatycznie obsługuje require()
            if (modulePath.includes('app.asar')) {
                try {
                    return require(modulePath);
                } catch (e) {
                    continue;
                }
            } else if (fs.existsSync(modulePath)) {
                return require(modulePath);
            }
        } catch (e) {
            continue;
        }
    }
    return null;
}

try {
    // Najpierw spróbuj standardowego require (działa w dev i jeśli moduły są w node_modules)
    const wrtc = require('wrtc');
    RTCPeerConnection = wrtc.RTCPeerConnection;
    RTCSessionDescription = wrtc.RTCSessionDescription;
    RTCIceCandidate = wrtc.RTCIceCandidate;
    console.log('[RemoteDesktop] ✅ Wrtc załadowany');
} catch (e) {
    wrtcError = e;
    // Spróbuj znaleźć moduł w app.asar (dla spakowanej aplikacji)
    const wrtc = findModuleInAsar('wrtc');
    if (wrtc) {
        RTCPeerConnection = wrtc.RTCPeerConnection;
        RTCSessionDescription = wrtc.RTCSessionDescription;
        RTCIceCandidate = wrtc.RTCIceCandidate;
        console.log('[RemoteDesktop] ✅ Wrtc załadowany z app.asar');
    } else {
        console.warn('[RemoteDesktop] ⚠️ Wrtc nie dostępny:', e.message);
        // Fallback będzie używać prostszego rozwiązania
    }
}

class RemoteDesktopWebRTC {
    constructor(firestoreDb, config) {
        this.firestoreDb = firestoreDb;
        this.config = config;
        this.isActive = false;
        this.signalingListener = null;
        this.peerConnection = null;
        this.dataChannel = null;
        this.screenCaptureProcess = null;
        this.robot = null;
        
        // Ścieżka Firestore dla signaling
        this.basePath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/remote_desktop`;
        
        // Inicjalizuj robotjs dla input handling
        try {
            this.robot = require('robotjs');
            console.log('[RemoteDesktop] ✅ RobotJS załadowany');
        } catch (e) {
            console.warn('[RemoteDesktop] ⚠️ RobotJS nie dostępny:', e.message);
        }
    }

    /**
     * Uruchom serwer zdalnego pulpitu
     */
    async start() {
        if (this.isActive) {
            log('⚠️ Serwer już działa - pomijam uruchomienie', 'WARN');
            return;
        }

        log('🚀 Uruchamianie serwera WebRTC (P2P)...', 'INFO');
        logToFile(`📍 Ścieżka Firestore: ${this.basePath}`, 'DEBUG');
        logToFile(`📋 Config: clientId=${this.config.clientId}, storeId=${this.config.storeId}, terminalId=${this.config.terminalId}`, 'DEBUG');
        
        // Sprawdź dostępność WebRTC
        if (!RTCPeerConnection) {
            const errorMsg = '❌ WebRTC (wrtc) nie jest dostępny - remote desktop nie będzie działał';
            log(errorMsg, 'ERROR');
            if (wrtcError) {
                log(`Szczegóły błędu: ${wrtcError.message}`, 'ERROR');
                log('💡 W spakowanej aplikacji moduły natywne mogą wymagać rebuild', 'WARN');
            }
            // Nie rzucaj błędu - agent powinien kontynuować działanie
            // Remote desktop po prostu nie będzie dostępny
            this.isActive = false;
            return;
        }
        logToFile('✅ WebRTC (wrtc) dostępny', 'DEBUG');
        
        this.isActive = true;

        // Nasłuchuj na żądania połączenia (signaling przez Firestore)
        logToFile('📡 Uruchamianie nasłuchiwania na signaling...', 'DEBUG');
        await this.startSignalingListener();

        // Zaktualizuj status
        logToFile('📝 Aktualizowanie statusu w Firestore...', 'DEBUG');
        await this.updateStatus(true);

        log('✅ Serwer uruchomiony - oczekuje na połączenia P2P', 'INFO');
    }

    /**
     * Zatrzymaj serwer
     */
    async stop() {
        log('Zatrzymywanie serwera...', 'INFO');
        this.isActive = false;

        if (this.signalingListener) {
            this.signalingListener();
            this.signalingListener = null;
        }

        if (this.dataChannel) {
            try {
                if (this.dataChannel.readyState !== 'closed') {
                    this.dataChannel.close();
                }
            } catch (e) {
                // Ignoruj błędy zamykania
            }
            this.dataChannel = null;
        }

        if (this.peerConnection) {
            this.peerConnection.close();
            this.peerConnection = null;
        }

        if (this.screenCaptureProcess) {
            this.screenCaptureProcess.kill();
            this.screenCaptureProcess = null;
        }

        if (this.captureInterval) {
            clearInterval(this.captureInterval);
            this.captureInterval = null;
        }

        await this.updateStatus(false);
        log('Serwer zatrzymany', 'INFO');
    }

    /**
     * Nasłuchuj na żądania połączenia (signaling przez Firestore)
     * Tylko signaling - obraz przesyłany P2P
     */
    async startSignalingListener() {
        const signalingPath = `${this.basePath}/signaling`;
        logToFile(`📡 START SIGNALING LISTENER - Ścieżka: ${signalingPath}`, 'DEBUG');
        
        // Set do śledzenia przetwarzanych sessionId (aby uniknąć duplikatów)
        const processedSessions = new Set();
        let lastProcessedOfferSessionId = null;
        let iceCandidateCount = 0;
        let lastIceCandidateTime = 0;
        
        this.signalingListener = this.firestoreDb.doc(signalingPath).onSnapshot(async (doc) => {
            // Loguj SNAPSHOT EVENT tylko w trybie DEBUG
            logToFile(`📨 SNAPSHOT EVENT - doc.exists: ${doc.exists}, isActive: ${this.isActive}`, 'DEBUG');
            
            if (!doc.exists) {
                logToFile('⚠️ Dokument nie istnieje - pomijam', 'DEBUG');
                return;
            }
            
            if (!this.isActive) {
                logToFile('⚠️ Serwer nie jest aktywny - pomijam', 'DEBUG');
                return;
            }

            const data = doc.data();
            logToFile(`📋 Dane z Firestore: ${JSON.stringify(Object.keys(data))}`, 'DEBUG');
            
            // Nowe żądanie połączenia (offer od klienta)
            if (data.offer && data.sessionId) {
                // Sprawdź czy już przetwarzamy ten sessionId
                if (processedSessions.has(data.sessionId)) {
                    // Loguj duplikaty tylko w trybie DEBUG
                    logToFile(`⚠️ Duplikat offer dla sessionId: ${data.sessionId} - ignoruję`, 'DEBUG');
                    return;
                }
                
                // Loguj tylko nowe offery (nie duplikaty)
                if (lastProcessedOfferSessionId !== data.sessionId) {
                    processedSessions.add(data.sessionId);
                    log(`✅ NOWY OFFER - sessionId: ${data.sessionId}, sdpLength: ${data.offer.sdp?.length || 0}`, 'INFO');
                    
                    // Usuń sessionId z setu po 30 sekundach (na wypadek gdyby trzeba było ponownie)
                    setTimeout(() => {
                        processedSessions.delete(data.sessionId);
                        logToFile(`🗑️ Usunięto sessionId ${data.sessionId} z processedSessions (timeout 30s)`, 'DEBUG');
                    }, 30000);
                    
                    lastProcessedOfferSessionId = data.sessionId;
                    await this.handleOffer(data.offer, data.sessionId);
                }
            } else {
                if (data.offer && !data.sessionId) {
                    logToFile('⚠️ Offer bez sessionId - pomijam', 'DEBUG');
                }
            }

            // ICE candidate od klienta - loguj tylko pierwsze kilka i podsumowanie
            if (data.clientIceCandidate) {
                iceCandidateCount++;
                const now = Date.now();
                
                // Loguj pierwsze 3 candidates i co 10-ty
                if (iceCandidateCount <= 3 || iceCandidateCount % 10 === 0) {
                    logToFile(`📨 ICE CANDIDATE #${iceCandidateCount} - candidate: ${data.clientIceCandidate.candidate?.substring(0, 50) || 'brak'}...`, 'DEBUG');
                }
                
                // Podsumowanie co 20 candidates
                if (iceCandidateCount % 20 === 0) {
                    logToFile(`📊 Otrzymano ${iceCandidateCount} ICE candidates od klienta`, 'INFO');
                }
                
                await this.handleIceCandidate(data.clientIceCandidate);
            }
        }, (error) => {
            const errorMsg = `❌ BŁĄD SIGNALING LISTENER: ${error.message}`;
            log(errorMsg + ` Stack: ${error.stack}`, 'ERROR');
        });
        
        log('✅ Signaling listener uruchomiony i nasłuchuje', 'INFO');
    }

    /**
     * Obsłuż offer od klienta i utwórz odpowiedź
     */
    async handleOffer(offer, sessionId) {
        try {
            log(`🔄 Przetwarzanie offer (sessionId: ${sessionId})...`, 'INFO');
            logToFile(`📋 Offer details: type=${offer.type}, sdp.length=${offer.sdp.length}`, 'DEBUG');
            
            if (!offer || !offer.type || !offer.sdp) {
                const errorMsg = `❌ Nieprawidłowy offer - brak type lub sdp`;
                log(errorMsg, 'ERROR');
                throw new Error('Nieprawidłowy offer');
            }
            
            const answer = await this.createAnswer(offer);
            
            // Sprawdź czy createAnswer zwrócił błąd (obiekt z error zamiast answer)
            if (!answer || answer.error || !answer.type || !answer.sdp) {
                const errorMsg = answer?.error || 'Nie udało się utworzyć answer';
                log(`❌ Nie można utworzyć answer: ${errorMsg}`, 'ERROR');
                return; // Przerwij obsługę offer
            }
            
            logToFile(`✅ Answer utworzony: type=${answer.type}, sdp.length=${answer.sdp.length}`, 'DEBUG');
            
            // Wyślij answer przez Firestore (signaling)
            await this.sendAnswer(answer, sessionId);
            
            log(`✅ Answer wysłany do klienta (sessionId: ${sessionId})`, 'INFO');
            
            // Screen capture zostanie uruchomiony w createAnswer
            
        } catch (error) {
            const errorMsg = `❌ Błąd obsługi offer: ${error.message}`;
            log(errorMsg + ` Stack: ${error.stack}`, 'ERROR');
        }
    }

    /**
     * Utwórz odpowiedź WebRTC (answer) - P2P
     */
    async createAnswer(offer) {
        logToFile('🔄 CREATE ANSWER START', 'DEBUG');
        
        if (!RTCPeerConnection) {
            const errorMsg = '❌ WebRTC nie dostępny - wymagany pakiet wrtc';
            log(errorMsg, 'ERROR');
            // Nie rzucaj błędu - zwróć informację o braku WebRTC
            return { success: false, error: 'WebRTC nie dostępny - wymagany pakiet wrtc' };
        }

        // ZAWSZE resetuj data channel na początku createAnswer (nawet jeśli peerConnection nie istnieje)
        if (this.dataChannel) {
            log(`🔄 Resetuję istniejący data channel (readyState: ${this.dataChannel.readyState})`, 'INFO');
            try {
                // Zatrzymaj screen capture jeśli działa
                if (this.captureInterval) {
                    clearInterval(this.captureInterval);
                    this.captureInterval = null;
                    logToFile('🛑 Zatrzymano screen capture loop', 'DEBUG');
                }
                
                // Zamknij data channel
                if (this.dataChannel.readyState !== 'closed' && this.dataChannel.readyState !== 'closing') {
                    this.dataChannel.close();
                }
            } catch (e) {
                logToFile(`⚠️ Błąd zamykania data channel: ${e.message}`, 'DEBUG');
            }
            this.dataChannel = null;
            log('✅ Data channel zresetowany', 'INFO');
        }

        // Jeśli peerConnection już istnieje i jest w stanie stable, zamknij go i utwórz nowy
        if (this.peerConnection) {
            const state = this.peerConnection.signalingState;
            logToFile(`⚠️ Istniejący peerConnection - state: ${state}`, 'DEBUG');
            
            if (state === 'stable' || state === 'closed') {
                logToFile(`🔒 Zamykam stare peerConnection (state: ${state})`, 'DEBUG');
                try {
                    // Data channel już został zresetowany na początku funkcji
                    // Tylko zamykamy peerConnection
                    this.peerConnection.close();
                    logToFile('✅ Stare peerConnection zamknięte', 'DEBUG');
                } catch (e) {
                    logToFile(`⚠️ Błąd zamykania peerConnection: ${e.message}`, 'WARN');
                }
                this.peerConnection = null;
            } else {
                // PeerConnection jest w trakcie negocjacji - nie można utworzyć nowego
                const errorMsg = `❌ PeerConnection już w trakcie negocjacji (state: ${state})`;
                log(errorMsg, 'ERROR');
                throw new Error('PeerConnection już w trakcie negocjacji (state: ' + state + ')');
            }
        }
        
        logToFile('📝 Tworzenie nowego RTCPeerConnection...', 'DEBUG');

        // Konfiguracja WebRTC (P2P)
        const rtcConfig = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                {
                    urls: 'turn:global.relay.metered.ca:80',
                    username: 'e8dd65c92f5c9fb4e4a49040',
                    credential: '3qMeoSKOOu+NxBi9'
                },
                {
                    urls: 'turn:global.relay.metered.ca:443',
                    username: 'e8dd65c92f5c9fb4e4a49040',
                    credential: '3qMeoSKOOu+NxBi9'
                }
            ],
            iceCandidatePoolSize: 2
        };

        // Utwórz peer connection
        logToFile('🔧 Tworzenie RTCPeerConnection z konfiguracją ICE servers...', 'DEBUG');
        this.peerConnection = new RTCPeerConnection(rtcConfig);
        logToFile('✅ RTCPeerConnection utworzony', 'DEBUG');

        // Obsługa ICE candidates (P2P)
        let serverIceCandidateCount = 0;
        this.peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                serverIceCandidateCount++;
                // Loguj tylko pierwsze 3 candidates i co 10-ty
                if (serverIceCandidateCount <= 3 || serverIceCandidateCount % 10 === 0) {
                    logToFile(`🧊 ICE candidate #${serverIceCandidateCount} wygenerowany: ${event.candidate.candidate?.substring(0, 50) || 'brak'}...`, 'DEBUG');
                }
                
                // W bibliotece wrtc candidate może nie mieć toJSON(), użyj bezpośrednio właściwości
                const candidateData = {
                    candidate: event.candidate.candidate,
                    sdpMid: event.candidate.sdpMid,
                    sdpMLineIndex: event.candidate.sdpMLineIndex,
                    usernameFragment: event.candidate.usernameFragment
                };
                this.sendIceCandidate(candidateData);
            } else {
                logToFile(`🧊 ICE candidate generation zakończone - wygenerowano ${serverIceCandidateCount} candidates`, 'INFO');
            }
        };
        
        // Obsługa błędów ICE candidates (może nie być dostępne w bibliotece wrtc)
        if (this.peerConnection.onicecandidateerror !== undefined) {
            this.peerConnection.onicecandidateerror = (event) => {
                log(`❌ Błąd ICE candidate: ${event.errorCode || 'unknown'}, ${event.errorText || event.message || 'no details'}`, 'ERROR');
                log(`📊 URL: ${event.url || 'unknown'}, Address: ${event.address || 'unknown'}`, 'ERROR');
            };
        }

        // Obsługa data channel (input od klienta)
        this.peerConnection.ondatachannel = (event) => {
            const channel = event.channel;
            logToFile(`📨 Otrzymano data channel: ${channel.label}`, 'DEBUG');
            
            if (channel.label === 'input') {
                // Data channel dla inputu od klienta
                log('✅ Data channel "input" otrzymany od klienta', 'INFO');
                
                // Licznik otrzymanych wiadomości input
                let inputMessageCount = 0;
                
                channel.onopen = () => {
                    log('✅ Data channel "input" otwarty - readyState: ' + channel.readyState, 'INFO');
                };
                
                channel.onmessage = (msgEvent) => {
                    inputMessageCount++;
                    // Loguj tylko pierwsze kilka i co 10-ty input, żeby nie spamować logów
                    const shouldLog = inputMessageCount <= 5 || inputMessageCount % 10 === 0;
                    if (shouldLog) {
                        logToFile(`📥 Otrzymano input #${inputMessageCount} - typ danych: ${typeof msgEvent.data}, długość: ${msgEvent.data?.length || 0}`, 'DEBUG');
                        // Dla pierwszych kilku loguj także zawartość
                        if (inputMessageCount <= 3) {
                            logToFile(`📥 Input data: ${typeof msgEvent.data === 'string' ? msgEvent.data.substring(0, 200) : JSON.stringify(msgEvent.data).substring(0, 200)}`, 'DEBUG');
                        }
                    }
                    
                    try {
                        this.handleInput(msgEvent.data);
                    } catch (e) {
                        log(`❌ Błąd obsługi input: ${e.message}`, 'ERROR');
                    }
                };
                
                channel.onerror = (error) => {
                    log(`❌ Błąd data channel "input": ${error.message || error}`, 'ERROR');
                };
                
                channel.onclose = () => {
                    log(`🔒 Data channel "input" zamknięty (otrzymano ${inputMessageCount} wiadomości)`, 'WARN');
                };
            } else if (channel.label === 'screen') {
                // Data channel dla screen capture (utworzony przez nas)
                // UWAGA: To nie powinno się zdarzyć - data channel "screen" jest tworzony przez nas, nie przez klienta
                log('⚠️ Otrzymano data channel "screen" przez ondatachannel - to nie powinno się zdarzyć!', 'WARN');
                
                // Jeśli this.dataChannel już istnieje, nie nadpisuj go
                if (!this.dataChannel) {
                    logToFile('⚠️ this.dataChannel nie istnieje - ustawiam z ondatachannel', 'DEBUG');
                    this.dataChannel = channel;
                    
                    // Ustaw handler onopen dla tego data channel
                    channel.onopen = () => {
                        log('✅ Data channel "screen" otwarty (z ondatachannel) - rozpoczynam screen capture', 'INFO');
                        this.startScreenCaptureLoop();
                    };
                } else {
                    logToFile('⚠️ this.dataChannel już istnieje - ignoruję ondatachannel', 'DEBUG');
                }
            }
        };

        // Obsługa connection state - loguj tylko ważne przejścia
        let lastConnectionState = null;
        this.peerConnection.onconnectionstatechange = () => {
            const state = this.peerConnection.connectionState;
            
            // Loguj tylko gdy stan się zmienia na ważny (connected, disconnected, failed)
            if (state !== lastConnectionState && (state === 'connected' || state === 'disconnected' || state === 'failed')) {
                log(`🔗 Connection state: ${lastConnectionState || 'null'} -> ${state}`, 'INFO');
                
                // Szczegółowa diagnostyka dla stanu "failed"
                if (state === 'failed') {
                    log(`❌ Połączenie WebRTC nie powiodło się!`, 'ERROR');
                    log(`📊 Signaling state: ${this.peerConnection.signalingState}`, 'ERROR');
                    log(`📊 ICE connection state: ${this.peerConnection.iceConnectionState}`, 'ERROR');
                    if (this.dataChannel) {
                        log(`📊 Data channel "screen" readyState: ${this.dataChannel.readyState}`, 'ERROR');
                    }
                }
            } else {
                logToFile(`🔗 Connection state change: ${state}`, 'DEBUG');
            }
            lastConnectionState = state;
            
            // Gdy połączenie jest nawiązane, sprawdź czy data channel jest otwarty
            if (state === 'connected' && this.dataChannel) {
                logToFile(`🔍 Connection connected - sprawdzam data channel readyState: ${this.dataChannel.readyState}`, 'DEBUG');
                
                // Sprawdź czy data channel jest otwarty
                if (this.dataChannel.readyState === 'open') {
                    log('✅ Data channel "screen" jest otwarty (po connection connected) - uruchamiam screen capture', 'INFO');
                    
                    // Uruchom screen capture jeśli jeszcze nie działa
                    if (!this.captureInterval) {
                        try {
                            this.startScreenCaptureLoop();
                        } catch (e) {
                            log(`❌ Błąd wywołania startScreenCaptureLoop (po connection connected): ${e.message}`, 'ERROR');
                        }
                    }
                } else if (this.dataChannel.readyState === 'connecting') {
                    logToFile('⏳ Data channel "screen" jest w stanie connecting - oczekuję...', 'DEBUG');
                } else {
                    log(`⚠️ Data channel "screen" nie jest otwarty - readyState: ${this.dataChannel.readyState}`, 'WARN');
                    
                    // Spróbuj poczekać chwilę i sprawdzić ponownie (data channel może otworzyć się z opóźnieniem)
                    setTimeout(() => {
                        if (this.dataChannel && this.dataChannel.readyState === 'open' && !this.captureInterval) {
                            log('✅ Data channel "screen" otwarty po opóźnieniu - uruchamiam screen capture', 'INFO');
                            try {
                                this.startScreenCaptureLoop();
                            } catch (e) {
                                log(`❌ Błąd wywołania startScreenCaptureLoop (po opóźnieniu): ${e.message}`, 'ERROR');
                            }
                        } else if (this.dataChannel && this.dataChannel.readyState !== 'open') {
                            log(`⚠️ Data channel "screen" nadal nie jest otwarty po opóźnieniu - readyState: ${this.dataChannel.readyState}`, 'WARN');
                        }
                    }, 1000); // Poczekaj 1 sekundę
                }
            }
        };
        
        // Obsługa ICE connection state (dodatkowa diagnostyka)
        this.peerConnection.oniceconnectionstatechange = () => {
            const iceState = this.peerConnection.iceConnectionState;
            if (iceState === 'failed' || iceState === 'disconnected') {
                log(`❌ ICE connection state: ${iceState}`, 'ERROR');
                log(`📊 Connection state: ${this.peerConnection.connectionState}`, 'ERROR');
            } else if (iceState === 'connected' || iceState === 'completed') {
                log(`✅ ICE connection state: ${iceState}`, 'INFO');
            }
        };
        
        // Obsługa signaling state - loguj tylko ważne przejścia
        let lastSignalingState = null;
        this.peerConnection.onsignalingstatechange = () => {
            const state = this.peerConnection.signalingState;
            
            // Loguj tylko gdy stan się zmienia na ważny (stable, have-remote-offer)
            if (state !== lastSignalingState && (state === 'stable' || state === 'have-remote-offer')) {
                logToFile(`📡 Signaling state: ${lastSignalingState || 'null'} -> ${state}`, 'DEBUG');
            } else {
                logToFile(`📡 Signaling state change: ${state}`, 'DEBUG');
            }
            lastSignalingState = state;
        };

        // Ustaw remote description (offer od klienta) NAJPIERW
        logToFile('📥 Ustawianie remote description (offer)...', 'DEBUG');
        try {
            await this.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
            logToFile(`✅ Remote description ustawione - signalingState: ${this.peerConnection.signalingState}`, 'DEBUG');
            
            // Sprawdź czy w offer jest data channel (może portal tworzy go w offer?)
            if (offer.sdp) {
                const hasApplicationInOffer = offer.sdp.includes('m=application');
                logToFile(`📊 Offer SDP analysis: m=application=${hasApplicationInOffer}`, 'DEBUG');
                if (hasApplicationInOffer) {
                    log('⚠️ Offer zawiera m=application - może portal tworzy data channel w offer?', 'WARN');
                }
            }
        } catch (e) {
            const errorMsg = `❌ Błąd setRemoteDescription: ${e.message}`;
            log(errorMsg, 'ERROR');
            throw e;
        }

        // Utwórz data channel dla screen capture PRZED createAnswer()
        // Data channel musi być utworzony przed createAnswer(), żeby był w SDP answer
        // Data channel został już zresetowany na początku funkcji, więc zawsze tworzymy nowy
        logToFile('📡 Tworzenie data channel "screen" PRZED createAnswer()...', 'DEBUG');
        
        // Sprawdź czy data channel przypadkiem nie istnieje (nie powinien, bo został zresetowany)
        if (this.dataChannel) {
            log(`⚠️ Data channel nadal istnieje po resecie! (readyState: ${this.dataChannel.readyState}) - wymuszam reset`, 'WARN');
            try {
                if (this.dataChannel.readyState !== 'closed' && this.dataChannel.readyState !== 'closing') {
                    this.dataChannel.close();
                }
            } catch (e) {
                // Ignoruj błędy
            }
            this.dataChannel = null;
        }
        
        // Zawsze tworzymy nowy data channel
        if (!this.dataChannel) {
            logToFile('📡 Tworzenie data channel "screen"...', 'DEBUG');
            
            this.dataChannel = this.peerConnection.createDataChannel('screen', {
                ordered: true
            });
            
            logToFile(`✅ Data channel "screen" utworzony - readyState: ${this.dataChannel.readyState}`, 'DEBUG');
            logToFile(`📊 Data channel details: label=${this.dataChannel.label}, id=${this.dataChannel.id}`, 'DEBUG');
            
            // Monitoruj zmiany readyState - ZAWSZE
            let lastReadyState = this.dataChannel.readyState;
            const startTime = Date.now();
            const readyStateCheckInterval = setInterval(() => {
                if (this.dataChannel) {
                    const currentState = this.dataChannel.readyState;
                    if (currentState !== lastReadyState) {
                        log(`🔄 Data channel "screen" readyState zmieniony: ${lastReadyState} -> ${currentState}`, 'INFO');
                        lastReadyState = currentState;
                        
                        // Jeśli się otworzył, uruchom capture (backup na wypadek, gdyby onopen nie zadziałał)
                        if (currentState === 'open' && !this.captureInterval) {
                            log('⚡ Data channel "screen" otwarty (detekcja przez monitoring) - rozpoczynam screen capture', 'INFO');
                            try {
                                this.startScreenCaptureLoop();
                            } catch (e) {
                                log(`❌ Błąd wywołania startScreenCaptureLoop (z monitoring): ${e.message}`, 'ERROR');
                            }
                        }
                    }
                    
                    // Zatrzymaj monitoring po 15 sekundach lub gdy kanał jest otwarty/zamknięty
                    if (currentState === 'open' || currentState === 'closed' || Date.now() - startTime > 15000) {
                        if (currentState === 'closed' && Date.now() - startTime > 5000) {
                            log(`⚠️ Data channel "screen" pozostał zamknięty przez ${Math.round((Date.now() - startTime) / 1000)}s - może portal nie otwiera go poprawnie`, 'WARN');
                        }
                        clearInterval(readyStateCheckInterval);
                    }
                } else {
                    clearInterval(readyStateCheckInterval);
                }
            }, 200); // Sprawdzaj co 200ms (szybciej niż wcześniej)
            
            // Ustaw handler onopen PRZED utworzeniem answer
            this.dataChannel.onopen = () => {
                log('✅ Data channel "screen" otwarty (onopen callback) - rozpoczynam screen capture', 'INFO');
                
                try {
                    this.startScreenCaptureLoop();
                } catch (e) {
                    log(`❌ Błąd wywołania startScreenCaptureLoop: ${e.message} Stack: ${e.stack}`, 'ERROR');
                }
            };
            
            this.dataChannel.onerror = (error) => {
                log(`❌ Błąd data channel "screen": ${error?.message || error || 'unknown error'}`, 'ERROR');
                log(`📊 Data channel readyState: ${this.dataChannel?.readyState || 'null'}`, 'ERROR');
            };
            
            this.dataChannel.onclose = () => {
                log(`🔒 Data channel "screen" zamknięty (onclose callback) - readyState: ${this.dataChannel?.readyState || 'null'}`, 'WARN');
                // Zatrzymaj capture jeśli data channel się zamknął
                if (this.captureInterval) {
                    clearInterval(this.captureInterval);
                    this.captureInterval = null;
                    log('🛑 Screen capture zatrzymany - data channel zamknięty', 'WARN');
                }
            };
            
            // Sprawdź czy data channel jest już otwarty (może być otwarty natychmiast)
            if (this.dataChannel.readyState === 'open') {
                log('⚡ Data channel "screen" jest już otwarty - wywołuję startScreenCaptureLoop() natychmiast', 'INFO');
                try {
                    this.startScreenCaptureLoop();
                } catch (e) {
                    log(`❌ Błąd wywołania startScreenCaptureLoop (natychmiast): ${e.message}`, 'ERROR');
                }
            }
        } else {
            log(`⚠️ Data channel "screen" już istnieje - readyState: ${this.dataChannel.readyState}`, 'WARN');
            logToFile(`⚠️ Data channel "screen" już istnieje - pomijam tworzenie, readyState: ${this.dataChannel.readyState}`, 'DEBUG');
            
            // Jeśli data channel jest zamknięty, spróbuj go otworzyć ponownie (może być problem z portalem)
            if (this.dataChannel.readyState === 'closed') {
                log('⚠️ Data channel "screen" jest zamknięty - może portal nie akceptuje go poprawnie', 'WARN');
                // Ustaw handler onopen na wypadek gdyby się otworzył później
                this.dataChannel.onopen = () => {
                    log('✅ Data channel "screen" otwarty (onopen - późne otwarcie) - rozpoczynam screen capture', 'INFO');
                    try {
                        this.startScreenCaptureLoop();
                    } catch (e) {
                        log(`❌ Błąd wywołania startScreenCaptureLoop: ${e.message}`, 'ERROR');
                    }
                };
            }
        }

        // Utwórz answer (data channel "screen" będzie w SDP)
        logToFile('📤 Tworzenie answer (z data channel "screen" w SDP)...', 'DEBUG');
        
        // Sprawdź czy data channel jest poprawnie utworzony przed createAnswer
        if (this.dataChannel) {
            logToFile(`📊 Data channel przed createAnswer: label=${this.dataChannel.label}, id=${this.dataChannel.id}, readyState=${this.dataChannel.readyState}`, 'DEBUG');
        } else {
            log('❌ Data channel nie istnieje przed createAnswer!', 'ERROR');
        }
        
        const answer = await this.peerConnection.createAnswer();
        logToFile(`✅ Answer utworzony - type: ${answer.type}, sdp.length: ${answer.sdp?.length || 0}`, 'DEBUG');
        
        // Sprawdź czy data channel jest w SDP - szczegółowa analiza
        if (answer.sdp) {
            const hasApplication = answer.sdp.includes('m=application');
            const hasDataChannel = answer.sdp.includes('webrtc-datachannel') || answer.sdp.includes('DataChannel');
            const hasScreenLabel = answer.sdp.includes('screen');
            
            log(`📊 SDP analysis: m=application=${hasApplication}, webrtc-datachannel=${hasDataChannel}, screen label=${hasScreenLabel}`, 'INFO');
            
            if (hasApplication) {
                logToFile('✅ Data channel jest w SDP answer (m=application znaleziony)', 'DEBUG');
                // Wyciągnij fragment SDP z data channel
                const appMatch = answer.sdp.match(/m=application[^\r\n]*[\r\n]+([^\r\n]+)/);
                if (appMatch) {
                    logToFile(`📋 Data channel SDP line: ${appMatch[0]}`, 'DEBUG');
                }
            } else {
                log('⚠️ Data channel NIE jest w SDP answer (brak m=application)', 'WARN');
                logToFile(`SDP answer (pierwsze 1000 znaków): ${answer.sdp?.substring(0, 1000)}`, 'DEBUG');
            }
        }
        
        logToFile('📤 Ustawianie local description (answer)...', 'DEBUG');
        await this.peerConnection.setLocalDescription(answer);
        logToFile(`✅ Local description ustawione - signalingState: ${this.peerConnection.signalingState}`, 'DEBUG');
        
        // Sprawdź stan data channel PO ustawieniu local description
        if (this.dataChannel) {
            log(`📊 Data channel PO setLocalDescription: readyState=${this.dataChannel.readyState}, label=${this.dataChannel.label}, id=${this.dataChannel.id}`, 'INFO');
            
            // W bibliotece wrtc, data channel może nie otworzyć się automatycznie
            // Portal powinien otrzymać go przez ondatachannel, ale może być problem z negocjacją
            if (this.dataChannel.readyState === 'open') {
                log('⚡ Data channel "screen" jest już otwarty PO setLocalDescription - wywołuję startScreenCaptureLoop()', 'INFO');
                try {
                    this.startScreenCaptureLoop();
                } catch (e) {
                    log(`❌ Błąd wywołania startScreenCaptureLoop (po setLocalDescription): ${e.message}`, 'ERROR');
                }
            } else {
                log(`⏳ Data channel "screen" nie jest jeszcze otwarty - readyState: ${this.dataChannel.readyState}`, 'INFO');
                logToFile('💡 Oczekuję na onopen callback lub na akceptację przez portal...', 'DEBUG');
                
                // W bibliotece wrtc, data channel może nie otworzyć się automatycznie
                // Portal musi otrzymać go przez ondatachannel i zaakceptować
                // Jeśli portal nie otrzymuje data channel, może być problem z SDP lub negocjacją
            }
        } else {
            log('❌ Data channel "screen" nie istnieje PO setLocalDescription!', 'ERROR');
        }

        // W bibliotece wrtc answer może nie mieć toJSON(), użyj bezpośrednio właściwości
        return {
            type: answer.type,
            sdp: answer.sdp
        };
    }

    /**
     * Wyślij answer przez Firestore (signaling)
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
     * Obsłuż ICE candidate od klienta (P2P)
     */
    async handleIceCandidate(candidate) {
        if (this.peerConnection && this.peerConnection.remoteDescription) {
            try {
                await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
                // Loguj tylko w trybie DEBUG - dodawanie candidates jest częste
                logToFile('✅ Dodano ICE candidate od klienta (P2P)', 'DEBUG');
            } catch (e) {
                log(`❌ Błąd dodawania ICE candidate: ${e.message}`, 'ERROR');
            }
        }
    }

    /**
     * Wyślij ICE candidate przez Firestore (signaling)
     */
    async sendIceCandidate(candidate) {
        const signalingPath = `${this.basePath}/signaling`;
        await this.firestoreDb.doc(signalingPath).set({
            serverIceCandidate: candidate,
            candidateTimestamp: new Date().toISOString()
        }, { merge: true });
        // Loguj tylko w trybie DEBUG - wysyłanie candidates jest częste
        logToFile('📤 Wysłano ICE candidate (signaling)', 'DEBUG');
    }

    /**
     * Rozpocznij screen capture loop (data channel już utworzony)
     * Używa screenshot-desktop i przesyła przez data channel (P2P)
     */
    startScreenCaptureLoop() {
        logToFile('🎥 START SCREEN CAPTURE LOOP - sprawdzam data channel...', 'DEBUG');
        
        if (!this.dataChannel) {
            const errorMsg = '❌ Data channel nie istnieje - nie można rozpocząć screen capture';
            log(errorMsg, 'ERROR');
            return;
        }

        const readyState = this.dataChannel.readyState;
        logToFile(`✅ Data channel istnieje - readyState: ${readyState}`, 'DEBUG');
        
        // Sprawdź czy data channel jest otwarty
        if (readyState !== 'open') {
            const warningMsg = `⚠️ Data channel nie jest otwarty (readyState: ${readyState}) - nie można rozpocząć screen capture. Oczekuję na otwarcie...`;
            log(warningMsg, 'WARN');
            
            // Jeśli data channel jest w stanie "connecting", poczekaj chwilę i sprawdź ponownie
            if (readyState === 'connecting') {
                setTimeout(() => {
                    if (this.dataChannel && this.dataChannel.readyState === 'open' && !this.captureInterval) {
                        log('✅ Data channel "screen" otwarty po opóźnieniu - uruchamiam screen capture', 'INFO');
                        this.startScreenCaptureLoop(); // Spróbuj ponownie
                    } else if (this.dataChannel && this.dataChannel.readyState !== 'open') {
                        logToFile(`⚠️ Data channel "screen" nadal nie jest otwarty - readyState: ${this.dataChannel.readyState}`, 'WARN');
                    }
                }, 2000); // Poczekaj 2 sekundy
            }
            return; // Nie uruchamiaj capture jeśli data channel nie jest otwarty
        }
        
        // Sprawdź czy capture już działa
        if (this.captureInterval) {
            logToFile('⚠️ Screen capture już działa - pomijam ponowne uruchomienie', 'DEBUG');
            return;
        }
        
        log('🎥 Rozpoczynam screen capture loop...', 'INFO');
        
        try {
            logToFile('📦 Ładowanie screenshot-desktop...', 'DEBUG');
            let screenshot;
            try {
                screenshot = require('screenshot-desktop');
            } catch (e) {
                // Spróbuj załadować z app.asar
                const screenshotModule = findModuleInAsar('screenshot-desktop');
                if (screenshotModule) {
                    screenshot = screenshotModule;
                } else {
                    throw e;
                }
            }
            logToFile('✅ screenshot-desktop załadowany', 'DEBUG');
            
            this.startScreenCaptureLoopWithScreenshot(screenshot);
        } catch (e) {
            const errorMsg = `❌ Błąd screen capture: ${e.message}`;
            log(errorMsg + ` Stack: ${e.stack}`, 'ERROR');
            log('💡 Upewnij się, że moduł screenshot-desktop jest zainstalowany', 'WARN');
            throw e;
        }
    }

    /**
     * Pętla screen capture - przesyła przez data channel (P2P)
     * WAŻNE: Obsługuje bufferedAmount aby uniknąć przepełnienia bufora
     */
    startScreenCaptureLoopWithScreenshot(screenshot) {
        let isCapturing = false;
        let frameCount = 0;
        let iterationCount = 0;
        let lastCaptureEndTime = null;
        let skippedDueToBuffer = 0;
        let consecutiveErrors = 0;
        const MAX_CONSECUTIVE_ERRORS = 5;
        
        // Limit bufora - jeśli bufferedAmount przekroczy ten limit, pomijamy klatkę
        // WebRTC data channel ma domyślny limit ~16MB, ale używamy mniejszego dla płynności
        const MAX_BUFFERED_AMOUNT = 1 * 1024 * 1024; // 1 MB - bezpieczny limit
        const BUFFER_CHECK_THRESHOLD = 512 * 1024; // 512 KB - ostrzeżenie
        
        log('🔄 Screen capture loop rozpoczęty - interval: 150ms (~6-7 FPS), max buffer: 1MB', 'INFO');
        
        const captureInterval = setInterval(async () => {
            iterationCount++;
            
            // Loguj co iterację dla pierwszych 10 iteracji, żeby zobaczyć co się dzieje
            if (iterationCount <= 10) {
                logToFile(`🔄 Iteracja #${iterationCount} - isCapturing: ${isCapturing}, frameCount: ${frameCount}, dataChannel readyState: ${this.dataChannel?.readyState || 'null'}`, 'DEBUG');
            }
            
            // Sprawdź stan data channel PRZED każdą iteracją
            if (!this.dataChannel) {
                const warningMsg = `⚠️ Data channel nie istnieje - zatrzymuję capture (iteration: ${iterationCount}, frameCount: ${frameCount})`;
                log(warningMsg, 'WARN');
                clearInterval(captureInterval);
                this.captureInterval = null;
                return;
            }
            
            const channelReadyState = this.dataChannel.readyState;
            if (channelReadyState !== 'open') {
                const warningMsg = `⚠️ Data channel nie jest otwarty - zatrzymuję capture (readyState: ${channelReadyState}, iteration: ${iterationCount}, frameCount: ${frameCount})`;
                log(warningMsg, 'WARN');
                clearInterval(captureInterval);
                this.captureInterval = null;
                return;
            }
            
            // WAŻNE: Sprawdź bufferedAmount PRZED rozpoczęciem capture
            const bufferedAmount = this.dataChannel.bufferedAmount || 0;
            if (bufferedAmount > MAX_BUFFERED_AMOUNT) {
                skippedDueToBuffer++;
                // Loguj tylko co 10-te pominięcie
                if (skippedDueToBuffer <= 3 || skippedDueToBuffer % 10 === 0) {
                    log(`⏳ Pomijam klatkę - bufor pełny (${Math.round(bufferedAmount / 1024)}KB > ${Math.round(MAX_BUFFERED_AMOUNT / 1024)}KB), pominięto: ${skippedDueToBuffer}`, 'WARN');
                }
                return; // Nie rozpoczynaj nowego capture jeśli bufor jest pełny
            }
            
            // Ostrzeżenie jeśli bufor zaczyna się zapełniać
            if (bufferedAmount > BUFFER_CHECK_THRESHOLD && frameCount > 5 && frameCount % 20 === 0) {
                logToFile(`⚠️ Bufor zaczyna się zapełniać: ${Math.round(bufferedAmount / 1024)}KB`, 'DEBUG');
            }
            
            if (isCapturing) {
                // Sprawdź czy capture nie trwa zbyt długo (może blokować pętlę)
                const timeSinceLastCapture = lastCaptureEndTime ? (Date.now() - lastCaptureEndTime) : null;
                if (timeSinceLastCapture && timeSinceLastCapture > 500) {
                    log(`⚠️ Capture trwa zbyt długo - ${timeSinceLastCapture}ms od poprzedniego zakończenia (iteration: ${iterationCount}, frameCount: ${frameCount})`, 'WARN');
                }
                
                if (iterationCount <= 10) {
                    logToFile(`⏳ Pomijam iterację #${iterationCount} - capture w toku (frameCount: ${frameCount})`, 'DEBUG');
                }
                return;
            }
            isCapturing = true;
            
            try {
                const captureStartTime = Date.now();
                
                // Użyj JPEG zamiast PNG - znacznie mniejszy rozmiar (~10x mniejszy)
                // Uwaga: screenshot-desktop używa 'jpg' nie 'jpeg'
                const img = await screenshot({ format: 'jpg' });
                const captureTime = Date.now() - captureStartTime;
                
                // Wyślij przez data channel (P2P - nie przez Firestore!)
                if (this.dataChannel && this.dataChannel.readyState === 'open') {
                    // Kompresuj i wyślij jako base64
                    const encodeStartTime = Date.now();
                    const base64 = img.toString('base64');
                    const encodeTime = Date.now() - encodeStartTime;
                    
                    // Sprawdź czy rozmiar nie jest zbyt duży
                    const frameSize = base64.length;
                    if (frameSize > 2 * 1024 * 1024) { // > 2MB
                        log(`⚠️ Klatka zbyt duża: ${Math.round(frameSize / 1024)}KB - pomijam`, 'WARN');
                        return;
                    }
                    
                    const frameData = JSON.stringify({
                        type: 'frame',
                        data: base64,
                        format: 'jpeg', // Informuj klienta o formacie
                        timestamp: Date.now()
                    });
                    
                    const sendStartTime = Date.now();
                    
                    // Ostateczne sprawdzenie przed wysłaniem
                    if (!this.dataChannel || this.dataChannel.readyState !== 'open') {
                        log(`⚠️ Data channel zamknięty PRZED send() - readyState: ${this.dataChannel?.readyState || 'null'}`, 'WARN');
                        throw new Error(`Data channel nie jest otwarty - readyState: ${this.dataChannel?.readyState || 'null'}`);
                    }
                    
                    // Sprawdź ponownie bufferedAmount przed wysłaniem
                    const currentBuffered = this.dataChannel.bufferedAmount || 0;
                    if (currentBuffered + frameData.length > MAX_BUFFERED_AMOUNT * 1.5) {
                        skippedDueToBuffer++;
                        logToFile(`⏳ Pomijam klatkę - bufor by się przepełnił po wysłaniu`, 'DEBUG');
                        return;
                    }
                    
                    // Wyślij z obsługą błędów
                    try {
                        this.dataChannel.send(frameData);
                        const sendTime = Date.now() - sendStartTime;
                        
                        frameCount++;
                        consecutiveErrors = 0; // Reset licznika błędów po sukcesie
                        
                        // Loguj wydajność dla pierwszych kilku klatek i co 50-tą
                        if (frameCount <= 5 || frameCount % 50 === 0) {
                            const totalTime = Date.now() - captureStartTime;
                            const bufferedAfter = this.dataChannel.bufferedAmount || 0;
                            log(`📊 Frame #${frameCount}: capture=${captureTime}ms, encode=${encodeTime}ms, send=${sendTime}ms, total=${totalTime}ms, size=${Math.round(frameSize/1024)}KB, buffer=${Math.round(bufferedAfter/1024)}KB`, 'INFO');
                        }
                        
                        // Loguj tylko pierwszą klatkę szczegółowo
                        if (frameCount === 1) {
                            log(`✅ Pierwsza klatka wysłana! (rozmiar: ${Math.round(frameSize/1024)}KB, capture: ${captureTime}ms, encode: ${encodeTime}ms, send: ${sendTime}ms)`, 'INFO');
                        }
                        
                    } catch (sendError) {
                        consecutiveErrors++;
                        log(`❌ Błąd wysyłania klatki #${frameCount + 1}: ${sendError.message} (consecutive: ${consecutiveErrors})`, 'ERROR');
                        log(`📊 Data channel readyState: ${this.dataChannel?.readyState || 'null'}, bufferedAmount: ${this.dataChannel?.bufferedAmount || 0}`, 'ERROR');
                        
                        // Jeśli zbyt wiele błędów pod rząd, zatrzymaj capture
                        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
                            log(`❌ Zbyt wiele błędów wysyłania (${consecutiveErrors}) - zatrzymuję capture`, 'ERROR');
                            clearInterval(captureInterval);
                            this.captureInterval = null;
                            return;
                        }
                    }
                } else {
                    log(`⚠️ Data channel nie jest otwarty podczas wysyłania (readyState: ${this.dataChannel?.readyState || 'null'})`, 'WARN');
                }
            } catch (e) {
                consecutiveErrors++;
                // Loguj błędy zawsze dla pierwszych kilku klatek, potem rzadziej
                if (frameCount <= 5 || frameCount % 10 === 0) {
                    log(`❌ Błąd screenshot: ${e.message}`, 'ERROR');
                    log(`📊 Data channel readyState: ${this.dataChannel?.readyState || 'null'}`, 'ERROR');
                }
                
                // Jeśli zbyt wiele błędów pod rząd, zatrzymaj capture
                if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
                    log(`❌ Zbyt wiele błędów screenshot (${consecutiveErrors}) - zatrzymuję capture`, 'ERROR');
                    clearInterval(captureInterval);
                    this.captureInterval = null;
                    return;
                }
            } finally {
                isCapturing = false;
                lastCaptureEndTime = Date.now();
                
                // Loguj co 100-tą iterację, że pętla nadal działa (jeśli nie ma błędów)
                if (iterationCount % 100 === 0) {
                    logToFile(`✅ Pętla capture działa - iteracja: ${iterationCount}, wysłano ${frameCount} klatek, pominięto ${skippedDueToBuffer} (bufor), dataChannel readyState: ${this.dataChannel?.readyState || 'null'}`, 'DEBUG');
                }
                
                // Loguj dla pierwszych 10 iteracji, żeby widzieć co się dzieje
                if (iterationCount <= 10) {
                    logToFile(`✅ Iteracja #${iterationCount} zakończona - frameCount: ${frameCount}, isCapturing: ${isCapturing}, readyState: ${this.dataChannel?.readyState || 'null'}`, 'DEBUG');
                }
            }
        }, 150); // ~6-7 FPS - wolniejszy ale stabilniejszy
        
        // Zapisz interval ID dla cleanup
        this.captureInterval = captureInterval;
        logToFile('✅ Screen capture loop uruchomiony (interval ID zapisany)', 'DEBUG');
    }


    /**
     * Obsłuż input (mysz, klawiatura) przez WebRTC data channel (P2P)
     */
    async handleInput(data) {
        if (!this.robot) {
            log('⚠️ RobotJS nie dostępny - input nieobsługiwany', 'WARN');
            return;
        }

        try {
            // Parsuj dane (mogą być stringiem lub już obiektem)
            let inputData;
            if (typeof data === 'string') {
                try {
                    inputData = JSON.parse(data);
                } catch (e) {
                    log(`❌ Błąd parsowania JSON input: ${e.message}, dane: ${data?.substring(0, 100)}`, 'ERROR');
                    return;
                }
            } else {
                inputData = data;
            }
            
            const { type, x, y, button, key, modifiers } = inputData;
            logToFile(`🖱️ Input: type=${type}, x=${x}, y=${y}, button=${button || 'none'}, key=${key || 'none'}`, 'DEBUG');

            // Pobierz rozmiar ekranu (async)
            const screenSize = await this.getScreenSize();
            logToFile(`📺 Rozmiar ekranu: ${screenSize.width}x${screenSize.height}`, 'DEBUG');

            if (type === 'mousemove') {
                const screenX = Math.round(x * screenSize.width);
                const screenY = Math.round(y * screenSize.height);
                logToFile(`🖱️ Mouse move: ${screenX}, ${screenY}`, 'DEBUG');
                this.robot.moveMouse(screenX, screenY);
            } else if (type === 'mousedown') {
                logToFile(`🖱️ Mouse down: ${button || 'left'}`, 'DEBUG');
                this.robot.mouseToggle('down', button || 'left');
            } else if (type === 'mouseup') {
                logToFile(`🖱️ Mouse up: ${button || 'left'}`, 'DEBUG');
                this.robot.mouseToggle('up', button || 'left');
            } else if (type === 'click') {
                const screenX = Math.round(x * screenSize.width);
                const screenY = Math.round(y * screenSize.height);
                log(`🖱️ Mouse click: ${screenX}, ${screenY}, button=${button || 'left'}`, 'INFO');
                this.robot.moveMouse(screenX, screenY);
                this.robot.mouseClick(button || 'left');
            } else if (type === 'keydown' && key) {
                logToFile(`⌨️ Key down: ${key}, modifiers=${JSON.stringify(modifiers || [])}`, 'DEBUG');
                try {
                    this.robot.keyTap(key.toLowerCase(), modifiers || []);
                } catch (e) {
                    log(`❌ Błąd keyTap: ${e.message}`, 'ERROR');
                }
            } else {
                logToFile(`⚠️ Nieznany typ input: ${type}`, 'DEBUG');
            }
        } catch (e) {
            log(`❌ Błąd obsługi input: ${e.message}, stack: ${e.stack}`, 'ERROR');
        }
    }

    /**
     * Pobierz rozmiar ekranu
     */
    getScreenSize() {
        // Dla Windows użyj PowerShell
        return new Promise((resolve) => {
            exec('powershell -Command "[System.Windows.Forms.Screen]::PrimaryScreen.Bounds"', (error, stdout) => {
                if (error || !stdout) {
                    // Fallback
                    resolve({ width: 1920, height: 1080 });
                    return;
                }
                try {
                    // Parsuj output PowerShell (np. "Width: 1920 Height: 1080")
                    const match = stdout.match(/Width:\s*(\d+).*Height:\s*(\d+)/);
                    if (match) {
                        resolve({ width: parseInt(match[1]), height: parseInt(match[2]) });
                    } else {
                        resolve({ width: 1920, height: 1080 });
                    }
                } catch (e) {
                    resolve({ width: 1920, height: 1080 });
                }
            });
        });
    }

    /**
     * Zaktualizuj status w Firestore
     */
    async updateStatus(active) {
        const statusPath = `${this.basePath}/status`;
        await this.firestoreDb.doc(statusPath).set({
            serverActive: active,
            provider: 'webrtc-node',
            lastUpdate: new Date().toISOString(),
            p2pEnabled: true // Oznacz że używamy P2P
        }, { merge: true });
    }
}

module.exports = RemoteDesktopWebRTC;
