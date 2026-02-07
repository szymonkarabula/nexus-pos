/**
 * ================================================
 * MODUŁ: Terminal Płatniczy
 * ================================================
 * Komunikacja z terminalami płatniczymi przez różne interfejsy
 */

const PaymentTerminalModule = (() => {
    'use strict';

    let connection = null;
    let connectionType = null;
    let connectionConfig = null;
    let isConnected = false;

    /**
     * Połączenie z terminalem
     */
    async function connect(config) {
        try {
            console.log('[PaymentTerminal] Łączenie z terminalem:', config);

            // Rozłącz jeśli już połączony
            if (isConnected) {
                await disconnect();
            }

            connectionType = config.type;
            connectionConfig = config;

            // Połączenie przez port szeregowy
            if (config.type === 'serial') {
                if (!config.port) {
                    throw new Error('Nie podano portu COM');
                }
                // Komunikacja przez IPC do main.js
                if (window.electronAPI && window.electronAPI.paymentTerminalConnectSerial) {
                    await window.electronAPI.paymentTerminalConnectSerial({
                        port: config.port,
                        baudRate: config.baudrate || 9600,
                        provider: config.provider || 'generic'
                    });
                    isConnected = true;
                } else {
                    throw new Error('Funkcja połączenia przez port szeregowy nie jest dostępna');
                }
            }
            // Połączenie przez TCP/IP
            else if (config.type === 'tcp') {
                if (!config.host || !config.port) {
                    throw new Error('Nie podano adresu IP lub portu');
                }
                if (window.electronAPI && window.electronAPI.paymentTerminalConnectTCP) {
                    await window.electronAPI.paymentTerminalConnectTCP({
                        host: config.host,
                        port: config.port,
                        provider: config.provider || 'generic'
                    });
                    isConnected = true;
                } else {
                    throw new Error('Funkcja połączenia przez TCP/IP nie jest dostępna');
                }
            }
            // Połączenie przez USB
            else if (config.type === 'usb') {
                if (!config.usbDevice) {
                    throw new Error('Nie wybrano urządzenia USB');
                }
                if (window.electronAPI && window.electronAPI.paymentTerminalConnectUSB) {
                    await window.electronAPI.paymentTerminalConnectUSB({
                        device: config.usbDevice,
                        provider: config.provider || 'generic'
                    });
                    isConnected = true;
                } else {
                    throw new Error('Funkcja połączenia przez USB nie jest dostępna');
                }
            }
            else {
                throw new Error('Nieznany typ połączenia: ' + config.type);
            }

            console.log('[PaymentTerminal] Połączono z terminalem');
            return { success: true };
        } catch (error) {
            console.error('[PaymentTerminal] Błąd połączenia:', error);
            isConnected = false;
            throw error;
        }
    }

    /**
     * Rozłączenie z terminalem
     */
    async function disconnect() {
        try {
            if (!isConnected) {
                return { success: true };
            }

            if (window.electronAPI && window.electronAPI.paymentTerminalDisconnect) {
                await window.electronAPI.paymentTerminalDisconnect();
            }

            connection = null;
            connectionType = null;
            connectionConfig = null;
            isConnected = false;

            console.log('[PaymentTerminal] Rozłączono z terminalem');
            return { success: true };
        } catch (error) {
            console.error('[PaymentTerminal] Błąd rozłączania:', error);
            throw error;
        }
    }

    /**
     * Wysłanie kwoty do terminala (transakcja sprzedaży)
     */
    async function sendAmount(amount, options = {}) {
        if (!isConnected) {
            throw new Error('Terminal nie jest połączony');
        }

        try {
            if (window.electronAPI && window.electronAPI.paymentTerminalSendAmount) {
                const result = await window.electronAPI.paymentTerminalSendAmount({
                    amount: amount,
                    currency: options.currency || 'PLN',
                    description: options.description || 'Transakcja',
                    ...options
                });
                return result;
            } else {
                throw new Error('Funkcja wysyłania kwoty nie jest dostępna');
            }
        } catch (error) {
            console.error('[PaymentTerminal] Błąd wysyłania kwoty:', error);
            throw error;
        }
    }

    /**
     * Realizacja zwrotu
     */
    async function refund(amount, transactionId, options = {}) {
        if (!isConnected) {
            throw new Error('Terminal nie jest połączony');
        }

        try {
            if (window.electronAPI && window.electronAPI.paymentTerminalRefund) {
                const result = await window.electronAPI.paymentTerminalRefund({
                    amount: amount,
                    transactionId: transactionId,
                    currency: options.currency || 'PLN',
                    ...options
                });
                return result;
            } else {
                throw new Error('Funkcja zwrotu nie jest dostępna');
            }
        } catch (error) {
            console.error('[PaymentTerminal] Błąd zwrotu:', error);
            throw error;
        }
    }

    /**
     * Anulowanie transakcji
     */
    async function cancel(transactionId) {
        if (!isConnected) {
            throw new Error('Terminal nie jest połączony');
        }

        try {
            if (window.electronAPI && window.electronAPI.paymentTerminalCancel) {
                const result = await window.electronAPI.paymentTerminalCancel({
                    transactionId: transactionId
                });
                return result;
            } else {
                throw new Error('Funkcja anulowania nie jest dostępna');
            }
        } catch (error) {
            console.error('[PaymentTerminal] Błąd anulowania:', error);
            throw error;
        }
    }

    /**
     * Sprawdzenie statusu terminala
     */
    async function getStatus() {
        try {
            if (window.electronAPI && window.electronAPI.paymentTerminalGetStatus) {
                const status = await window.electronAPI.paymentTerminalGetStatus();
                isConnected = status && status.connected || false;
                return status;
            } else {
                return {
                    connected: isConnected,
                    type: connectionType,
                    config: connectionConfig
                };
            }
        } catch (error) {
            console.error('[PaymentTerminal] Błąd sprawdzania statusu:', error);
            return {
                connected: false,
                error: error.message
            };
        }
    }

    /**
     * Test połączenia z terminalem
     */
    async function test() {
        try {
            if (!isConnected) {
                throw new Error('Terminal nie jest połączony');
            }

            if (window.electronAPI && window.electronAPI.paymentTerminalTest) {
                const result = await window.electronAPI.paymentTerminalTest();
                return result;
            } else {
                // Symulacja testu
                return {
                    success: true,
                    message: 'Test zakończony pomyślnie (symulacja)'
                };
            }
        } catch (error) {
            console.error('[PaymentTerminal] Błąd testu:', error);
            throw error;
        }
    }

    return {
        connect,
        disconnect,
        sendAmount,
        refund,
        cancel,
        getStatus,
        test,
        get isConnected() {
            return isConnected;
        }
    };
})();

window.PaymentTerminalModule = PaymentTerminalModule;

