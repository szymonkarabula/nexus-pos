// SoundModule - Moduł obsługi dźwięków UI
const SoundModule = (() => {
    let audioContext;

    function init() {
        if (!audioContext && window.AudioContext) {
            const resumeContext = () => {
                if (audioContext && audioContext.state === 'suspended') {
                    audioContext.resume();
                }
                document.body.removeEventListener('click', resumeContext);
                document.body.removeEventListener('keydown', resumeContext);
            };
            document.body.addEventListener('click', resumeContext);
            document.body.addEventListener('keydown', resumeContext);
            audioContext = new AudioContext();
        }
    }

    function _playSound(type) {
        // Sprawdzamy ustawienia, jeśli dostępne
        if (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.appearance && !AppState.settings.appearance.enableUiSounds) return;
        
        if (!audioContext) init();
        if (!audioContext || audioContext.state === 'suspended') return;

        const now = audioContext.currentTime;
        const gainNode = audioContext.createGain();
        gainNode.connect(audioContext.destination);

        switch (type) {
            case 'warning': {
                const osc1 = audioContext.createOscillator();
                const osc2 = audioContext.createOscillator();
                osc1.type = 'triangle';
                osc2.type = 'triangle';
                osc1.frequency.setValueAtTime(392.00, now); // G4
                osc2.frequency.setValueAtTime(587.33, now); // D5
                gainNode.gain.setValueAtTime(0.2, now);
                gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
                osc1.connect(gainNode);
                osc2.connect(gainNode);
                osc1.start(now);
                osc2.start(now);
                osc1.stop(now + 0.18);
                osc2.stop(now + 0.18);
                break;
            }
            case 'success': {
                const osc1 = audioContext.createOscillator();
                const osc2 = audioContext.createOscillator();
                osc1.type = 'sine';
                osc2.type = 'sine';
                osc1.frequency.setValueAtTime(523.25, now); // C5
                osc2.frequency.setValueAtTime(659.25, now); // E5
                gainNode.gain.setValueAtTime(0.25, now);
                gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
                osc1.connect(gainNode);
                osc2.connect(gainNode);
                osc1.start(now);
                osc2.start(now);
                osc1.stop(now + 0.25);
                osc2.stop(now + 0.25);
                break;
            }
            case 'addToCart': {
                const osc = audioContext.createOscillator();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(1518.51, now); // E6
                gainNode.gain.setValueAtTime(0.05, now);
                gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
                osc.connect(gainNode);
                osc.start(now);
                osc.stop(now + 0.08);
                break;
            }
            case 'remove': {
                const osc = audioContext.createOscillator();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(200, now); 
                gainNode.gain.setValueAtTime(0.15, now);
                gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
                osc.connect(gainNode);
                osc.start(now);
                osc.stop(now + 0.15);
                break;
            }
            case 'connect': {
                 const osc = audioContext.createOscillator();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(880, now); 
                gainNode.gain.setValueAtTime(0.1, now);
                gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
                osc.connect(gainNode);
                osc.start(now);
                osc.stop(now + 0.1);
                break;
            }
            case 'disconnect': {
                 const osc = audioContext.createOscillator();
                osc.type = 'square';
                osc.frequency.setValueAtTime(220, now); 
                gainNode.gain.setValueAtTime(0.1, now);
                gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
                osc.connect(gainNode);
                osc.start(now);
                osc.stop(now + 0.1);
                break;
            }
        }
    }

    return {
        init,
        playWarningSound: () => _playSound('warning'),
        playSuccessSound: () => _playSound('success'),
        playAddToCartSound: () => _playSound('addToCart'),
        playRemoveItem: () => _playSound('remove'),
        playConnect: () => _playSound('connect'),
        playDisconnect: () => _playSound('disconnect')
    };
})();

