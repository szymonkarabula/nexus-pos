  // Twoja konfiguracja Firebase - ZMIEŃ NA SWOJĄ!
  const firebaseConfig = {
      apiKey: "AIzaSyAuecCeoXUgi40U4pPIW9INziooJMFQRB8",
      authDomain: "grafik-ewidencja.firebaseapp.com",
      databaseURL: "https://grafik-ewidencja-default-rtdb.europe-west1.firebasedatabase.app", // To jest teraz poprawne!
      projectId: "grafik-ewidencja",
      storageBucket: "grafik-ewidencja.firebasestorage.app",
      messagingSenderId: "990047028409",
      appId: "1:990047028409:web:c044bcd3bbbd39df4ac768"
    };

// ===============================================
// INICJALIZACJA FIREBASE (JEDNORAZOWA)
// ===============================================
let firebaseApp;
let firebaseDatabase;
try {
    firebaseApp = firebase.initializeApp(firebaseConfig);
    firebaseDatabase = firebase.database();
    console.log("✅ Firebase App Initialized successfully!");
} catch (error) {
    if (error.code === 'app/duplicate-app') {
        // Firebase już zainicjalizowane, użyj istniejącej instancji
        firebaseApp = firebase.app();
        firebaseDatabase = firebase.database();
        console.log("✅ Firebase App already initialized, using existing instance.");
    } else {
        console.error("❌ Firebase App Initialization FAILED:", error);
    }
}

document.addEventListener('DOMContentLoaded', () => {

        // ===============================================
        // LOKALNY CACHE DANYCH (SYNCHRONIZOWANY Z FIREBASE)
        // ===============================================
        const appData = {
            users: {},
            shifts: {},
            schedule: {}, // date -> userId -> shiftId
            timesheet: {}, // entryId -> {userId, clockIn, clockOut}
            leaveRequests: {}, // requestId -> {userId, date, requestType, status}
            generalRequests: {}, // requestId -> {userId, date, requestType, details, status, submittedAt}
            eventLog: {}, // logId -> {timestamp, type, message, details}
            advances: {}, // advanceId -> {userId, date, amount}
            settings: { // General settings will be grouped
                adminPass: '1320', // Default, will be loaded from Firebase
                companyHours: {openTime: '07:00', closeTime: '22:00'},
                emergencyContacts: {
                    managerName: 'Kierownik', managerPhone: '---',
                    ownerName: 'Właściciel', ownerPhone: '---'
                }
            }
        };

        const appState = {
            scheduleOffset: 0,
            adminScheduleOffset: 0,
            viewMode: 'weekly', // 'weekly' or 'monthly'
            scheduleDisplayMode: 'name', // 'name' or 'time'
            currentUserSummary: { userId: null, startDate: null, endDate: null },
            currentUserRole: 'employee',
            timesheetDisplayMode: 'view', // 'view' lub 'edit'
            selectedUserId: null, // Używane do clock-in/out
            actionType: null // 'in' or 'out' for clock-in/out
        };

        let currentMaskedPinValue = '';
        let pinInputEl = null;

        // ===============================================
        // FIREBASE DATABASE ABSTRAKCJA (z użyciem lokalnego cache'u)
        // ===============================================
        const db = {
            // Funkcja inicjalizująca nasłuchiwanie na wszystkie dane
            init: () => {
                // Używamy już zainicjalizowanej instancji Firebase
                const database = firebaseDatabase || firebase.database();

                // Konfiguracja nasłuchiwania dla każdej głównej gałęzi danych
                const setupListener = (path, cacheKey, renderFunc) => {
                    database.ref(path).on('value', (snapshot) => {
                        appData[cacheKey] = snapshot.val() || {};
                        // Konwertujemy obiekty na tablice dla łatwiejszego przetwarzania w UI
                        if (cacheKey === 'users' || cacheKey === 'timesheet' || cacheKey === 'advances' ||
                            cacheKey === 'leaveRequests' || cacheKey === 'generalRequests' || cacheKey === 'eventLog') {
                            appData[cacheKey] = Object.values(appData[cacheKey] || {}).map(item => ({...item, fbId: item.fbId || snapshot.child(item.id || '').key}));
                            // Dodajemy fbId do każdego elementu, aby później móc go usunąć/edytować w Firebase
                            // Dla 'users' i 'shifts', które mają ID w obiekcie, możemy je zmapować
                            if (cacheKey === 'users' || cacheKey === 'shifts') {
                                appData[cacheKey] = Object.values(snapshot.val() || {}).map(item => ({...item, id: item.id}));
                            }
                        } else if (cacheKey === 'schedule') {
                             // Schedule requires a specific structure: date -> userId -> shiftId
                             // Firebase returns date -> { userId1: shiftId1, userId2: shiftId2 }
                             // We want to keep this structure as it's efficient for schedule lookups.
                             // No conversion to array needed here.
                             appData[cacheKey] = snapshot.val() || {};
                        }


                        console.log(`Firebase data for ${cacheKey} updated:`, appData[cacheKey]);
                        if (renderFunc) renderFunc();
                    }, (error) => {
                        console.error(`Error loading data from Firebase path /${path}:`, error);
                        ui.showInfoModal(`Błąd ładowania danych z serwera: ${error.message}`, "Błąd");
                    });
                };

                // Ustawiamy wszystkich listenerów
                setupListener('users', 'users', actions.renderAdminUsers);
                setupListener('shifts', 'shifts', actions.renderAdminShifts);
                setupListener('schedule', 'schedule', ui.renderMainDashboard); // Schedule changes update both main and admin views
                setupListener('timesheet', 'timesheet', actions.renderTimesheetManagementPanel); // Timesheet changes re-render timesheet panel
                setupListener('leaveRequests', 'leaveRequests', actions.renderAdminRequestsAndSchedule);
                setupListener('generalRequests', 'generalRequests', actions.renderAdminRequestsAndSchedule);
                setupListener('eventLog', 'eventLog', ui.renderEventLog);
                setupListener('advances', 'advances', null); // Advances don't have a direct rendering function on their own
                setupListener('settings', 'settings', () => { ui.renderDateHeader(); actions.renderAdminTools(); }); // Settings update date header and admin tools

                // Sprawdzamy, czy dane są puste i jeśli tak, generujemy dane startowe
                database.ref('users').once('value', (snapshot) => {
                    if (!snapshot.exists()) {
                        console.log("No data in Firebase, generating seed data...");
                        actions.generateSeedData();
                    } else {
                        console.log("Firebase data already exists.");
                    }
                });
            },

            // === GETTERY (ODCZYT Z LOKALNEGO CACHE) ===
            getUsers: (activeOnly = false) => {
                const users = Object.values(appData.users || {});
                return activeOnly ? users.filter(u => u.active) : users;
            },
            getAllUsers: () => Object.values(appData.users || {}),
            getShifts: () => appData.shifts || {}, // Shifts are already an object of objects
            getSchedule: () => appData.schedule || {},
            getTimesheet: () => Object.values(appData.timesheet || {}),
            getLeaveRequests: () => Object.values(appData.leaveRequests || {}),
            getGeneralRequests: () => Object.values(appData.generalRequests || {}),
            getEventLog: () => Object.values(appData.eventLog || {}).sort((a, b) => b.timestamp - a.timestamp), // Sort by timestamp descending
            getAdvances: () => Object.values(appData.advances || {}),
            getCompanyHours: () => appData.settings.companyHours || {openTime: '07:00', closeTime: '22:00'},
            getAdminPass: () => appData.settings.adminPass || '1320',
            getEmergencyContacts: () => appData.settings.emergencyContacts || {
                managerName: 'Kierownik', managerPhone: '---', ownerName: 'Właściciel', ownerPhone: '---'
            },

            // === SETTERY (ZAPIS DO FIREBASE) ===
            // Save functions now return Promises
            saveUser: (userId, userData) => {
                const db = firebaseDatabase || firebase.database();
                console.log(`[DB Write] Saving user ${userId}:`, JSON.parse(JSON.stringify(userData)));
                return db.ref(`users/${userId}`).set(userData).catch(error => {
                    console.error("Error saving user:", error);
                    throw error;
                });
            },
            saveShifts: (shifts) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref('shifts').set(shifts).catch(error => {
                    console.error("Error saving shifts:", error);
                    throw error;
                });
            },
            saveSchedule: (schedule) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref('schedule').set(schedule).catch(error => {
                    console.error("Error saving schedule:", error);
                    throw error;
                });
            },
            saveTimesheet: (timesheet) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref('timesheet').set(timesheet.reduce((obj, item) => ({...obj, [item.id]: item}), {})).catch(error => {
                    console.error("Error saving timesheet:", error);
                    throw error;
                });
            },
            saveLeaveRequests: (requests) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref('leaveRequests').set(requests.reduce((obj, item) => ({...obj, [item.id]: item}), {})).catch(error => {
                    console.error("Error saving leave requests:", error);
                    throw error;
                });
            },
            saveGeneralRequests: (requests) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref('generalRequests').set(requests.reduce((obj, item) => ({...obj, [item.id]: item}), {})).catch(error => {
                    console.error("Error saving general requests:", error);
                    throw error;
                });
            },
            saveEventLog: (log) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref('eventLog').set(log.reduce((obj, item) => ({...obj, [item.id]: item}), {})).catch(error => {
                    console.error("Error saving event log:", error);
                    throw error;
                });
            },
            saveAdvances: (advances) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref('advances').set(advances.reduce((obj, item) => ({...obj, [item.id]: item}), {})).catch(error => {
                    console.error("Error saving advances:", error);
                    throw error;
                });
            },
            saveCompanyHours: (hours) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref('settings/companyHours').set(hours).catch(error => {
                    console.error("Error saving company hours:", error);
                    throw error;
                });
            },
            saveAdminPass: (pass) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref('settings/adminPass').set(pass).catch(error => {
                    console.error("Error saving admin pass:", error);
                    throw error;
                });
            },
            saveEmergencyContacts: (contacts) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref('settings/emergencyContacts').set(contacts).catch(error => {
                    console.error("Error saving emergency contacts:", error);
                    throw error;
                });
            },

            // Firebase specific delete methods for items added with push()
            deleteUser: (id) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref(`users/${id}`).remove().catch(error => {
                    console.error("Error deleting user:", error);
                    throw error;
                });
            },
            deleteShift: (id) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref(`shifts/${id}`).remove().catch(error => {
                    console.error("Error deleting shift:", error);
                    throw error;
                });
            },
            deleteTimesheetEntry: (id) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref(`timesheet/${id}`).remove().catch(error => {
                    console.error("Error deleting timesheet entry:", error);
                    throw error;
                });
            },
            deleteLeaveRequest: (id) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref(`leaveRequests/${id}`).remove().catch(error => {
                    console.error("Error deleting leave request:", error);
                    throw error;
                });
            },
            deleteGeneralRequest: (id) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref(`generalRequests/${id}`).remove().catch(error => {
                    console.error("Error deleting general request:", error);
                    throw error;
                });
            },
            deleteAdvance: (id) => {
                const db = firebaseDatabase || firebase.database();
                return db.ref(`advances/${id}`).remove().catch(error => {
                    console.error("Error deleting advance:", error);
                    throw error;
                });
            },
        };

        const utils = {
            roundTime: (d, dir) => { const dt=new Date(d); const m=dt.getMinutes(); dt.setMinutes(dir==='up'?Math.ceil(m/15)*15:Math.floor(m/15)*15,0,0); return dt; },
            formatTime: (d) => d ? new Date(d).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : '---',
            formatDate: (d) => new Date(d).toLocaleDateString('pl-PL'),
            getISODate: (d) => d.toISOString().split('T')[0],
            generateUniquePin: () => { const p=new Set(db.getAllUsers().map(u=>u.pin)); let pin; do{pin=Math.floor(1000+Math.random()*9000).toString();}while(p.has(pin)); return pin; },
            minutesToHrsMins: (m) => { if(isNaN(m) || m<0) return '0h 00m'; const h = Math.floor(m/60); const min = Math.round(m % 60); return `${h}h ${String(min).padStart(2,'0')}m`; },
            getPeriodInfo: (viewMode, offset) => {
                const today = new Date();
                if (viewMode === 'monthly') {
                    today.setMonth(today.getMonth() + offset, 1); // Set to the 1st day of the target month
                    const year = today.getFullYear();
                    const month = today.getMonth();
                    const firstDay = new Date(year, month, 1);
                    const lastDay = new Date(year, month + 1, 0);
                    const days = [];
                    for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
                        days.push(new Date(d));
                    }
                    const label = today.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
                    return { days, label };
                } else { // weekly
                    const dayOfWeek = (today.getDay() || 7) - 1;
                    today.setDate(today.getDate() - dayOfWeek + offset * 7);
                    const firstDay = new Date(today);
                    const days = Array.from({length: 7}, (_, i) => new Date(new Date(firstDay).setDate(firstDay.getDate() + i)));
                    const label = `${utils.formatDate(days[0])} - ${utils.formatDate(days[6])}`;
                    return { days, label };
                }
            },
            getDateRangeForPreset: (preset) => {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                let startDate, endDate;

                switch (preset) {
                    case 'today':
                        startDate = new Date(today);
                        endDate = new Date(today);
                        break;
                    case 'yesterday':
                        startDate = new Date(today);
                        startDate.setDate(today.getDate() - 1);
                        endDate = new Date(startDate);
                        break;
                    case 'this_week':
                        startDate = new Date(today);
                        startDate.setDate(today.getDate() - (today.getDay() || 7) + 1);
                        endDate = new Date(startDate);
                        endDate.setDate(startDate.getDate() + 6);
                        break;
                    case 'last_week':
                        startDate = new Date(today);
                        startDate.setDate(today.getDate() - (today.getDay() || 7) + 1 - 7);
                        endDate = new Date(startDate);
                        endDate.setDate(startDate.getDate() + 6);
                        break;
                    case 'this_month':
                        startDate = new Date(today.getFullYear(), today.getMonth(), 1);
                        endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
                        break;
                    case 'last_month':
                        startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
                        endDate = new Date(today.getFullYear(), today.getMonth(), 0);
                        break;
                    default:
                        startDate = new Date(today.getFullYear(), today.getMonth(), 1);
                        endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
                }
                endDate.setHours(23, 59, 59, 999);
                return { startDate, endDate };
            },
        };
        
        const holidayUtils = {
            getHolidays: (year) => { const easter = holidayUtils.calculateEaster(year); const easterMonday = new Date(easter); easterMonday.setDate(easter.getDate() + 1); const corpusChristi = new Date(easter); corpusChristi.setDate(easter.getDate() + 60); const holidays = [ { date: `01-01`, name: "Nowy Rok" }, { date: `01-06`, name: "Trzech Króli" }, { date: `${String(easterMonday.getMonth() + 1).padStart(2, '0')}-${String(easterMonday.getDate()).padStart(2, '0')}`, name: "Pon. Wielkanocny" }, { date: `05-01`, name: "Święto Pracy" }, { date: `05-03`, name: "Święto Konstytucji" }, { date: `${String(corpusChristi.getMonth() + 1).padStart(2, '0')}-${String(corpusChristi.getDate()).padStart(2, '0')}`, name: "Boże Ciało" }, { date: `08-15`, name: "Wniebowzięcie NMP" }, { date: `11-01`, name: "Wszystkich Świętych" }, { date: `11-11`, name: "Święto Niepodległości" }, { date: `12-25`, name: "Boże Narodzenie" }, { date: `12-26`, name: "Drugi dzień świąt" }, ]; return holidays.map(h => ({ ...h, year: year, dateStr: `${year}-${h.date}` })); },
            calculateEaster: (year) => { const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1; return new Date(year, month - 1, day); },
            getLongWeekendInfo: (days) => {
                const extendedDays = Array.from({length: days.length + 14}, (_, i) => new Date(new Date(days[0]).setDate(days[0].getDate() - 7 + i)));
                const years = [...new Set(extendedDays.map(d => d.getFullYear()))];
                const allHolidays = years.flatMap(holidayUtils.getHolidays);
                const holidaySet = new Set(allHolidays.map(h => h.dateStr));
                
                const isNonWorkday = (date) => {
                    const day = date.getDay();
                    if (day === 0 || day === 6) return true;
                    if (holidaySet.has(utils.getISODate(date))) return true;
                    return false;
                };

                const dayInfo = {};
                
                for (const day of extendedDays) {
                    const dayOfWeek = day.getDay();
                    if(dayOfWeek === 4 && isNonWorkday(day)) {
                         const nextDay = new Date(day); nextDay.setDate(day.getDate() + 1);
                         if (nextDay.getDay() === 5) { dayInfo[utils.getISODate(nextDay)] = { isBridge: true }; }
                    }
                    if(dayOfWeek === 2 && isNonWorkday(day)) {
                        const prevDay = new Date(day); prevDay.setDate(day.getDate() - 1);
                        if (prevDay.getDay() === 1) { dayInfo[utils.getISODate(prevDay)] = { isBridge: true }; }
                    }
                }

                const processed = new Set();
                for (const day of extendedDays) {
                    const dateStr = utils.getISODate(day);
                    if (processed.has(dateStr)) continue;

                    if (isNonWorkday(day) || dayInfo[dateStr]?.isBridge) {
                        let currentBlock = [dateStr];
                        processed.add(dateStr);
                        
                        let nextDay = new Date(day);
                        while(true) {
                            nextDay.setDate(nextDay.getDate() + 1);
                            const nextDateStr = utils.getISODate(nextDay);
                            if(isNonWorkday(nextDay) || dayInfo[nextDateStr]?.isBridge) {
                                if(!currentBlock.includes(nextDateStr)) currentBlock.push(nextDateStr);
                                processed.add(nextDateStr);
                            } else break;
                        }
                        let prevDay = new Date(day);
                        while(true) {
                            prevDay.setDate(prevDay.getDate() - 1);
                            const prevDateStr = utils.getISODate(prevDay);
                            if(isNonWorkday(prevDay) || dayInfo[prevDateStr]?.isBridge) {
                                if(!currentBlock.includes(prevDateStr)) currentBlock.unshift(prevDateStr);
                                processed.add(prevDateStr);
                            } else break;
                        }
                        if (currentBlock.length >= 3) {
                            currentBlock.forEach(d => { dayInfo[d] = { ...(dayInfo[d] || {}), isLongWeekend: true }; });
                        }
                    }
                }
                
                // Post-processing to add pre-weekend labels
                const allDates = Object.keys(dayInfo).filter(d => dayInfo[d].isLongWeekend).sort();
                const longWeekendStarts = new Set();
                allDates.forEach(dateStr => {
                    const prevDate = new Date(new Date(dateStr).setDate(new Date(dateStr).getDate() - 1));
                    if (!dayInfo[utils.getISODate(prevDate)]?.isLongWeekend) {
                        longWeekendStarts.add(dateStr);
                    }
                });

                longWeekendStarts.forEach(startStr => {
                    const startDate = new Date(startStr);
                    
                    const deliveryDate = new Date(new Date(startDate).setDate(startDate.getDate() - 1));
                    const orderDate = new Date(new Date(startDate).setDate(startDate.getDate() - 2));

                    if (deliveryDate.getDay() > 0 && deliveryDate.getDay() < 6 && !isNonWorkday(deliveryDate)) {
                        dayInfo[utils.getISODate(deliveryDate)] = { ...(dayInfo[utils.getISODate(deliveryDate)] || {}), isPreLongWeekend1: true };
                    }
                    if (orderDate.getDay() > 0 && orderDate.getDay() < 6 && !isNonWorkday(orderDate)) {
                        dayInfo[utils.getISODate(orderDate)] = { ...(dayInfo[utils.getISODate(orderDate)] || {}), isPreLongWeekend2: true };
                    }
                });

                return { dayInfo };
            }
        };
        const eventLogger = {
            log: (type, message, details = {}) => {
                const newLog = {
                    id: Date.now(), // Use timestamp as ID
                    timestamp: new Date().toISOString(),
                    type, message, details
                };
                // Get current log from cache, add new, then save to Firebase
                const currentLog = Object.values(appData.eventLog || {});
                currentLog.unshift(newLog); // Add to the beginning
                const truncatedLog = currentLog.slice(0, 50); // Keep only the latest 50 entries

                // Convert array back to object for Firebase saving
                const logObject = truncatedLog.reduce((obj, item) => ({...obj, [item.id]: item}), {});
                database.ref('eventLog').set(logObject)
                    .then(() => { /* console.log("Event logged successfully."); */ })
                    .catch(error => console.error("Error saving event log:", error));
                // UI will be re-rendered by the onValue listener for 'eventLog'
            },
            icons: { CLOCK_IN: `<i class="fa-solid fa-right-to-bracket" style="color:var(--success-color)"></i>`, CLOCK_OUT: `<i class="fa-solid fa-right-from-bracket" style="color:var(--danger-color)"></i>`, SCHEDULE: `<i class="fa-solid fa-calendar-days" style="color:var(--primary-color)"></i>`, REQUEST: `<i class="fa-solid fa-file-pen" style="color:var(--warning-color)"></i>`, ADMIN: `<i class="fa-solid fa-user-shield" style="color:var(--text-secondary)"></i>`, LATE: `<i class="fa-solid fa-clock-rotate-left" style="color:var(--danger-color)"></i>` }
        };

        // --- Fullscreen API helpers (POPRAWNE MIEJSCE DEFINICJI) ---
        const fullscreenHelpers = {
            request: (element) => {
                if (element.requestFullscreen) {
                    element.requestFullscreen();
                } else if (element.webkitRequestFullscreen) { /* Safari */
                    element.webkitRequestFullscreen();
                } else if (element.mozRequestFullScreen) { /* Firefox */
                    element.mozRequestFullScreen();
                } else if (element.msRequestFullscreen) { /* IE11 */
                    element.msRequestFullscreen();
                }
            },
            exit: () => {
                if (document.exitFullscreen) {
                    document.exitFullscreen();
                } else if (document.webkitExitFullscreen) { /* Safari */
                    document.webkitExitFullscreen();
                } else if (document.mozCancelFullScreen) { /* Firefox */
                    document.mozCancelFullScreen();
                } else if (document.msExitFullscreen) { /* IE11 */
                    document.msExitFullscreen();
                }
            },
            isCurrentlyFullscreen: () => {
                return document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement;
            }
        };
        // --- Koniec Fullscreen API helpers ---

        const ui = {
            init: () => {
                db.init(); // Initialize Firebase listeners
                ui.attachEventListeners();
                setInterval(() => ui.renderDateHeader(), 1000); // Odświeżanie daty/czasu
                actions.autoClockOut();
                setInterval(() => actions.autoClockOut(), 300000); // Co 5 minut (300 000 ms)
            },
            toggleLogPanel: (show) => { const sidebar = document.getElementById('event-log-sidebar'); const backdrop = document.getElementById('sidebar-backdrop'); const body = document.body; if(show) { sidebar.classList.add('is-open'); backdrop.classList.add('is-active'); body.classList.add('sidebar-is-open'); } else { sidebar.classList.remove('is-open'); backdrop.classList.remove('is-active'); body.classList.remove('sidebar-is-open'); } },
            showAdminView: (show, role = 'admin') => {
                const viewSchedule = document.getElementById('view-schedule');
                const body = document.body;

                if (show) {
                    appState.currentUserRole = role;
                    appState.adminScheduleOffset = appState.scheduleOffset;
                    
                    const template = document.getElementById('schedule-admin-view-template');
                    if (template) {
                        viewSchedule.innerHTML = template.innerHTML;
                        body.classList.add('admin-view-is-active');

                        // Attach Back Button Listener
                        const backBtn = document.getElementById('back-to-dashboard-btn');
                        if (backBtn) backBtn.onclick = () => ui.showAdminView(false);

                        // === Event listenery dla przycisków nawigacji ===
                        const navButtons = document.querySelectorAll('.nexus-connect-subnav-btn');
                        console.log("DEBUG: Found nav buttons:", navButtons.length);
                        
                        navButtons.forEach(btn => {
                            btn.addEventListener('click', (e) => {
                                console.log("DEBUG: Button clicked:", btn.dataset.section);
                                const section = btn.dataset.section;
                                if (section) {
                                    // Usuń active ze wszystkich przycisków
                                    navButtons.forEach(b => b.classList.remove('active'));
                                    // Dodaj active do klikniętego
                                    btn.classList.add('active');
                                    // Nawiguj do sekcji
                                    actions.navigateToAdminSection(section);
                                }
                            });
                        });

                        const isAdmin = role === 'admin';
                        const usersBtn = document.querySelector('.nexus-connect-subnav-btn[data-section="users"]');
                        const toolsBtn = document.querySelector('.nexus-connect-subnav-btn[data-section="tools"]');

                        if (usersBtn) usersBtn.style.display = isAdmin ? 'inline-flex' : 'none';
                        if (toolsBtn) toolsBtn.style.display = isAdmin ? 'inline-flex' : 'none';

                        // Załaduj domyślną sekcję
                        if (!isAdmin) {
                            actions.navigateToAdminSection('requests');
                        } else {
                            actions.navigateToAdminSection('users');
                        }
                    } else {
                        console.error("Błąd krytyczny: Nie znaleziono szablonu #schedule-admin-view-template");
                    }

                } else {
                    appState.currentUserRole = 'employee';
                    body.classList.remove('admin-view-is-active');
                    
                    // Restore Main Dashboard View
                    const template = document.getElementById('schedule-view-template');
                    if (template) {
                        viewSchedule.innerHTML = template.innerHTML;
                        ui.renderMainDashboard();
                    }
                }
            },
            renderMainDashboard: () => { ui.renderDateHeader(); ui.renderScheduleView(); ui.renderEventLog(); },
            renderDateHeader: () => {
                const n = new Date();
                const dateEl = document.getElementById('live-date-header');
                const timeEl = document.getElementById('live-time-header');

                if (dateEl) dateEl.textContent = n.toLocaleDateString('pl-PL',{weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
                if (timeEl) timeEl.textContent = n.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

                const emergencyContacts = db.getEmergencyContacts();
                const contactsEl = document.getElementById('emergency-contacts-display');
                if (contactsEl) {
                    contactsEl.innerHTML = `
                        <span class="emergency-contact-item"><strong>Kierownik:</strong> ${emergencyContacts.managerName}: ${emergencyContacts.managerPhone}</span>
                        <span class="emergency-contact-item"><strong>Właściciel:</strong> ${emergencyContacts.ownerName}: ${emergencyContacts.ownerPhone}</span>
                    `;
                }
            },
            renderScheduleView: (isAdmin = false) => {
                const containerId = isAdmin ? 'admin-schedule-grid' : 'schedule-grid-container';
                const labelId = isAdmin ? 'admin-schedule-label' : 'schedule-period-label-main';
                const offset = isAdmin ? appState.adminScheduleOffset : appState.scheduleOffset;
                const viewMode = isAdmin ? 'weekly' : appState.viewMode;
                
                const { days, label } = utils.getPeriodInfo(viewMode, offset); 
                
                const labelEl = document.getElementById(labelId);
                if(labelEl) labelEl.textContent = label;
                
                const users = db.getUsers(true);
                const schedule = db.getSchedule();
                const shifts = db.getShifts();
                const leave = db.getLeaveRequests();
                const timesheet = db.getTimesheet();
                
                const { dayInfo } = holidayUtils.getLongWeekendInfo(days);
                
                const gridContainer = document.getElementById(containerId);
                if (!gridContainer) return;

                gridContainer.style.setProperty('--day-count', days.length);
                gridContainer.style.setProperty('--user-row-count', users.length > 0 ? users.length : 1);
                
                const todayISO = utils.getISODate(new Date());
                const now = new Date();

                let gridHtml = `<div class="schedule-grid"><div class="grid-name">Pracownik</div>${days.map(d => {
                    const dateStr = utils.getISODate(d);
                    const monthDay = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    const holiday = holidayUtils.getHolidays(d.getFullYear()).find(h => h.date === monthDay);
                    
                    let dayLabelHtml = '';
                    if (dayInfo[dateStr]?.isLongWeekend) {
                        dayLabelHtml = `<span class="day-label long-weekend-label">DŁUGI WEEKEND</span>`;
                    } else if (dayInfo[dateStr]?.isPreLongWeekend2) {
                        dayLabelHtml = `<span class="day-label orders-label">ZAMÓWIENIA</span>`;
                    } else if (dayInfo[dateStr]?.isPreLongWeekend1) {
                        dayLabelHtml = `<span class="day-label deliveries-label">DOSTAWY TOWARU!</span>`;
                    }

                    return `<div class="grid-header ${holiday ? 'is-holiday' : ''} ${[0,6].includes(d.getDay()) ? 'is-weekend' : ''} ${dateStr === todayISO ? 'is-today' : ''}">${dayLabelHtml}${d.toLocaleDateString('pl-PL', {weekday: 'short'})}<br>${d.getDate()}.${String(d.getMonth()+1).padStart(2,'0')} ${holiday ? `<span class="holiday-name">${holiday.name}</span>` : ''}</div>`;
                }).join('')}`;
                
                users.forEach(user => {
                    const isClockedInCurrently = timesheet.some(e => e.userId == user.id && !e.clockOut && utils.getISODate(new Date(e.clockIn)) === todayISO);
                    
                    gridHtml += `<div class="grid-name ${isClockedInCurrently ? 'is-clocked-in' : ''}" data-action="show-user-summary-modal" data-user-id="${user.id}">${user.name}</div>`;
                    
                    days.forEach(day => {
                        const dateStr = utils.getISODate(day);
                        let cellClass = '';
                        let content = 'Wolne';
                        let style = '';
                        let indicators = '';

                        if (dayInfo[dateStr]?.isLongWeekend) cellClass += ' is-long-weekend-day';
                        else if ([0,6].includes(day.getDay())) cellClass += ' is-weekend';

                        if (dateStr === todayISO) cellClass += ' is-today';

                        const userLeave = leave.find(l => l.userId == user.id && l.date === dateStr && l.status === 'approved');
                        if (userLeave) {
                            switch(userLeave.requestType) {
                                case 'vacation': cellClass += ' is-vacation'; content = 'URLOP'; break;
                                case 'l4': cellClass += ' is-l4'; content = 'L4'; break;
                                case 'on_demand': cellClass += ' is-on-demand'; content = 'UŻ'; break;
                            }
                        } else {
                            const userShiftId = schedule[dateStr]?.[user.id];
                            const shiftInfo = userShiftId ? shifts[userShiftId] : null;
                            const timesheetEntryForDay = timesheet.find(e => e.userId == user.id && e.clockIn?.startsWith(dateStr));

                            if (dateStr === todayISO) {
                                let scheduledStart = null;
                                let scheduledEnd = null;

                                if (shiftInfo) {
                                    const [startH, startM] = shiftInfo.time.split('-')[0].split(':').map(Number);
                                    const [endH, endM] = shiftInfo.time.split('-')[1].split(':').map(Number);
                                    scheduledStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), startH, startM);
                                    scheduledEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endH, endM);
                                }

                                if (timesheetEntryForDay && !timesheetEntryForDay.clockOut) {
                                    cellClass += ' status-in-progress';
                                    content = `W Pracy<br>(${utils.formatTime(timesheetEntryForDay.clockIn)})`;
                                    style = '';
                                } else if (shiftInfo && now > scheduledStart && now < scheduledEnd && !timesheetEntryForDay) {
                                    cellClass += ' status-expected';
                                    content = `Oczekiwany<br>(${shiftInfo.time})`;
                                    style = '';
                                } else if (timesheetEntryForDay && timesheetEntryForDay.clockIn && !timesheetEntryForDay.clockOut && now > scheduledEnd) {
                                    cellClass += ' status-overtime';
                                    content = `Nadgodziny<br>(${utils.formatTime(timesheetEntryForDay.clockIn)} - ?)`;
                                    style = '';
                                } else if (shiftInfo) {
                                    content = appState.scheduleDisplayMode === 'name' ? shiftInfo.name : shiftInfo.time;
                                    style = `background:${shiftInfo.color}; color:#fff;`;
                                }
                            } else {
                                if (shiftInfo) {
                                    content = appState.scheduleDisplayMode === 'name' ? shiftInfo.name : shiftInfo.time;
                                    style = `background:${shiftInfo.color}; color:#fff;`;
                                }
                            }
                        }
                        
                        const analysis = actions.getWorkdayAnalysis(user.id, dateStr);
                        if (analysis.isLate) indicators += `<span class="work-issue-indicator late">+${analysis.latenessMinutes}min</span>`;
                        if (analysis.leftEarly) indicators += `<span class="work-issue-indicator early">-${analysis.earlyDepartureMinutes}min</span>`;

                        gridHtml += `<div class="grid-cell ${cellClass} ${isAdmin ? 'is-editable' : ''}" ${isAdmin ? `data-action="edit-schedule-cell" data-user-id="${user.id}" data-date="${dateStr}"` : ''} style="${style}">${content}${indicators}</div>`;
                    });
                });
                if (users.length === 0) gridHtml += `<div class="grid-name"></div>` + `<div class="grid-cell"></div>`.repeat(days.length);
                gridHtml += `</div>`; gridContainer.innerHTML = gridHtml;
            },
            renderEventLog: ()=>{ const container = document.getElementById('event-log-container'); if(!container) return; const log = db.getEventLog(); container.innerHTML = log.length > 0 ? log.map(e => { let details = new Date(e.timestamp).toLocaleString('pl-PL'); if (e.type === 'LATE' && e.details.minutes) { details += ` (Spóźnienie: ${e.details.minutes} min)`; } return `<div class="event-log-item" style="display:flex; gap: 1rem; align-items:flex-start; padding: 0.75rem 0; border-bottom: 1px solid #f1f3f5;"><div class="event-icon">${eventLogger.icons[e.type] || eventLogger.icons.ADMIN}</div> <div><div class="event-message" style="font-weight:500;">${e.message}</div><div class="event-details" style="font-size:0.85rem; color: var(--text-secondary);">${details}</div></div></div>`}).join('') : '<p>Brak zdarzeń do wyświetlenia.</p>';},
            openModal:(id,html,options={})=>{ 
                const modalEl = document.getElementById(id); 
                if(!modalEl) return;
                const contentEl = modalEl.querySelector('.modal-content');
                if (!contentEl) return;

                contentEl.className = 'modal-content'; 
                if (options.class) contentEl.classList.add(options.class); 
                
                modalEl.style.zIndex = options.zIndex || 2000;

                contentEl.innerHTML = `<span class="modal-close" data-modal-id="${id}">×</span>` + html;

                modalEl.style.display='flex'; 
                document.body.style.overflow = 'hidden';
            },
            closeModal:(id)=>{ const el = document.getElementById(id); if(el) { el.style.display='none'; el.style.zIndex = ''; el.firstElementChild.className = 'modal-content'; document.body.style.overflow = ''; } },
            showInfoModal: (html, title = "Informacja") => {
                const modalId = 'notification-modal';
                const modalHtml = `<div class="modal-header"><h2>${title}</h2><span class="modal-close" data-modal-id="${modalId}">×</span></div>
                    <p style="text-align:center;font-size:1.1rem;margin:1.5rem 0 2rem;">${html}</p>
                    <div class="modal-footer" style="justify-content:center;"><button class="btn btn-gradient modal-ok-btn">OK</button></div>`;

                ui.openModal(modalId, modalHtml, { zIndex: 3000, class: 'pin-modal-content' });
            },
            showConfirmModal: (html, callback, title = "Potwierdzenie") => {
                const modalId = 'notification-modal';
                const modalHtml = `<div class="modal-header"><h2>${title}</h2><span class="modal-close" data-modal-id="${modalId}">×</span></div>
                    <p style="text-align:center;font-size:1.1rem;margin:1.5rem 0 2rem;">${html}</p>
                    <div class="modal-footer">
                        <button class="btn btn-secondary modal-cancel-btn">Anuluj</button>
                        <button class="btn btn-gradient modal-confirm-btn">Potwierdź</button>
                    </div>`;
                
                ui.openModal(modalId, modalHtml, { zIndex: 3000, class: 'pin-modal-content' });

                const confirmBtn = document.querySelector(`#${modalId} .modal-confirm-btn`);
                if (confirmBtn) {
                    confirmBtn.onclick = () => {
                        callback();
                        ui.closeModal(modalId);
                    };
                }
            },
            showPinModal: (title, subtitle, onPinSuccess) => {
                const html = `
                    <h2>${title}</h2>
                    <p class="modal-subtitle">${subtitle}</p>
                    <input type="text" id="pin-input" autocomplete="off" maxlength="4" inputmode="numeric" autofocus readonly>
                    
                    <div class="pin-numpad">
                        <button class="numpad-key" data-key="1">1</button>
                        <button class="numpad-key" data-key="2">2</button>
                        <button class="numpad-key" data-key="3">3</button>
                        <button class="numpad-key" data-key="4">4</button>
                        <button class="numpad-key" data-key="5">5</button>
                        <button class="numpad-key" data-key="6">6</button>
                        <button class="numpad-key" data-key="7">7</button>
                        <button class="numpad-key" data-key="8">8</button>
                        <button class="numpad-key" data-key="9">9</button>
                        <button class="numpad-key numpad-icon" data-key="clear"><i class="fa-solid fa-eraser"></i></button>
                        <button class="numpad-key numpad-zero" data-key="0">0</button>
                        <button class="numpad-key numpad-icon" data-key="backspace"><i class="fa-solid fa-delete-left"></i></button>
                    </div>

                    <div class="modal-footer" style="margin-top:0.5rem; max-width:280px; margin-left:auto; margin-right:auto;">
                        <button class="btn btn-gradient" id="pin-confirm-btn" style="width:100%;">Zatwierdź</button>
                    </div>
                    <p id="pin-error"></p>`;

                ui.openModal('main-modal', html, { class: 'pin-modal-content'});
                appState.onPinSuccess = onPinSuccess;
                
                currentMaskedPinValue = '';
                pinInputEl = document.getElementById('pin-input');
                const updateMaskedPinDisplay = () => {
                    if (pinInputEl) {
                        pinInputEl.value = '•'.repeat(currentMaskedPinValue.length);
                    }
                };
                updateMaskedPinDisplay();
                if (pinInputEl) {
                    pinInputEl.focus();
                }
            },
            showShiftAssignmentModal: (userId, dateStr) => {
                const user = db.getUsers().find(u => u.id == userId);
                const shifts = db.getShifts();
                const currentSchedule = db.getSchedule();
                const currentShiftId = currentSchedule[dateStr]?.[user.id];
                let shiftOptionsHtml = `<option value="null" ${!currentShiftId ? 'selected' : ''}>-- Dzień Wolny --</option>`;
                Object.entries(shifts).forEach(([id, shift]) => {
                    shiftOptionsHtml += `<option value="${id}" ${id === currentShiftId ? 'selected' : ''}>${shift.name} (${shift.time})</option>`;
                });
                shiftOptionsHtml += `<option value="leave_vacation" style="font-weight:bold; color: var(--vacation-color);">Urlop</option><option value="leave_on_demand" style="font-weight:bold; color: #c2410c;">Urlop na żądanie (UŻ)</option><option value="leave_l4" style="font-weight:bold; color: #0284c7;">Chorobowe (L4)</option>`;
                const html = `<div class="modal-header"><h2>Zarządzaj dniem dla: ${user.name}</h2><span class="modal-close" data-modal-id="main-modal">&times;</span></div><p>Data: <strong>${utils.formatDate(new Date(dateStr))}</strong></p><div class="form-group"><label for="assign-shift-select">Wybierz zmianę lub zdarzenie:</label><select id="assign-shift-select" class="form-control">${shiftOptionsHtml}</select></div><div class="modal-footer"><button class="btn btn-secondary modal-cancel-btn">Anuluj</button><button id="confirm-assign-shift-btn" class="btn btn-gradient" data-user-id="${userId}" data-date="${dateStr}">Zapisz</button></div>`;
                ui.openModal('main-modal', html, {zIndex: 2030});
            },
            showEmployeeCardModal: (userId) => { const user = db.getUsers().find(u => u.id == userId); if (!user) return; const cardContentId = `employee-card-content-${userId}`; const html = `<div id="employee-card-wrapper">
                    <div class="modal-header"><h2>Karta Pracownika</h2><span class="modal-close" data-modal-id="main-modal">&times;</span></div>
                    <div id="${cardContentId}" class="employee-card-modal-content" style="box-shadow: none; padding: 1rem 0;">
                        <div class="card-field"><strong>Imię i Nazwisko:</strong> <span>${user.name}</span></div>
                        <div class="card-field"><strong>Telefon:</strong> <span>${user.phone || 'Brak'}</span></div>
                        <div class="card-field"><strong>PIN:</strong> <span class="pin-display">${user.pin}</span></div>
                        <p style="font-size:0.8rem; color:var(--text-secondary); margin-top:1.5rem;">Prosimy o zachowanie tego numeru PIN w bezpiecznym miejscu. Jest on niezbędny do rejestracji czasu pracy.</p>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary no-print" data-action="print-content" data-selector="#employee-card-wrapper" data-title="Karta Pracownika - ${user.name}"><i class="fa-solid fa-print"></i> Drukuj Kartę</button>
                    <button class="btn btn-gradient modal-ok-btn">OK</button>
                </div>`; 
                ui.openModal('main-modal', html, { class: 'modal-content', zIndex: 2040 }); 
            },
            showArchivedUsersModal: () => {
                const html = `
                    <div class="modal-header"><h2>Archiwum Pracowników</h2><span class="modal-close" data-modal-id="main-modal">&times;</span></div>
                    <div class="modal-body-scrollable">
                        <input type="text" id="archive-search-input" class="form-control" placeholder="Szukaj pracownika...">
                        <div id="archived-users-list" style="margin-top: 1rem;"></div>
                    </div>
                    <div class="modal-footer"><button class="btn btn-secondary modal-ok-btn">Zamknij</button></div>`;
                ui.openModal('main-modal', html, { class: 'modal-lg' });
                ui.refreshArchivedUsersModalContent();

                document.getElementById('archive-search-input').addEventListener('input', (e) => {
                    const searchTerm = e.target.value.toLowerCase();
                    document.querySelectorAll('#archived-users-list .list-item').forEach(item => {
                        const name = item.querySelector('.user-name').textContent.toLowerCase();
                        item.style.display = name.includes(searchTerm) ? 'flex' : 'none';
                    });
                });
            },
            showShiftFormModal: (shiftId = null) => {
                let shiftToEdit = null;
                let modalTitle = "Dodaj Nową Zmianę";
                let formAction = "add-shift";

                if (shiftId) {
                    const shifts = db.getShifts();
                    shiftToEdit = shifts[shiftId];
                    if (!shiftToEdit) {
                        ui.showInfoModal("Nie znaleziono zmiany do edycji.");
                        return;
                    }
                    modalTitle = "Edytuj Zmianę";
                    formAction = "edit-shift";
                }

                const html = `
                    <div class="modal-header"><h2>${modalTitle}</h2><span class="modal-close" data-modal-id="main-modal">×</span></div>
                    <form id="shift-form-modal" data-action-type="${formAction}" ${shiftId ? `data-shift-id="${shiftId}"` : ''} style="margin-top:1rem;">
                        <div class="form-group"><label for="shift-name">Nazwa Zmiany (np. "Ranna", "Popołudniowa")</label><input id="shift-name" required class="form-control" value="${shiftToEdit ? shiftToEdit.name : ''}"></div>
                        <div class="form-group"><label for="shift-time">Godziny (np. "07:00-15:00")</label><input id="shift-time" required pattern="\\d{2}:\\d{2}-\\d{2}:\\d{2}" placeholder="HH:MM-HH:MM" class="form-control" value="${shiftToEdit ? shiftToEdit.time : ''}"></div>
                        <div class="form-group"><label for="shift-color">Kolor dla Zmiany</label><input type="color" id="shift-color" value="${shiftToEdit ? shiftToEdit.color : '#3b82f6'}" class="form-control" style="height:44px; padding:0.25rem;"></div>
                        <div class="modal-footer">
                            <button type="submit" class="btn btn-gradient">Zapisz Zmianę</button>
                        </div>
                    </form>
                `;
                ui.openModal('main-modal', html);
            },
            showAddShiftModal: () => { ui.showShiftFormModal(null); },
            showEditShiftModal: (shiftId) => { ui.showShiftFormModal(shiftId); },
            refreshArchivedUsersModalContent: () => {
                const container = document.getElementById('archived-users-list');
                if (!container) return;

                const archivedUsers = db.getAllUsers().filter(u => !u.active);
                if (archivedUsers.length > 0) {
                    container.innerHTML = archivedUsers.map(u => `
                        <div class="list-item">
                            <span class="user-name">${u.name}</span>
                            <button class="btn btn-sm btn-success" data-action="toggle-user-status" data-user-id="${u.id}" data-is-archived="true">
                                <i class="fa-solid fa-box-open"></i> Przywróć
                            </button>
                        </div>
                    `).join('');
                } else {
                    container.innerHTML = `<p style="text-align: center; padding: 1rem;">Archiwum jest puste.</p>`;
                }
            },
        };

        const actions = {
            processPinLogin: (pin) => { 
                if (appState.onPinSuccess && typeof appState.onPinSuccess === 'function') {
                    appState.onPinSuccess(pin);
                } else {
                    const user = db.getUsers().find(u => u.pin === pin && u.active);
                    if (user) {
                        appState.selectedUserId = user.id;
                        const lastEntry = db.getTimesheet().find(e=> e.userId == user.id && !e.clockOut);
                        appState.actionType = lastEntry ? 'out' : 'in';

                        ui.closeModal('main-modal');
                        ui.showConfirmModal(
                            `Czy na pewno chcesz ${appState.actionType === 'in' ? 'rozpocząć' : 'zakończyć'} pracę dla ${user.name}?`,
                            actions.confirmAction,
                            appState.actionType === 'in' ? 'Potwierdź Rozpoczęcie Pracy' : 'Potwierdź Zakończenie Pracy'
                        );
                    } else {
                        actions.showPinError();
                    }
                }
            },
            showPinError: () => {
                const e=document.getElementById('pin-error');
                if(e) e.textContent = 'Nieprawidłowy PIN!';
                if (pinInputEl) {
                    pinInputEl.style.borderColor = 'var(--danger-color)';
                    setTimeout(()=>{
                        currentMaskedPinValue = '';
                        pinInputEl.value = '';
                        pinInputEl.style.borderColor = 'var(--border-color)';
                        if(e) e.textContent='';
                        pinInputEl.focus();
                    }, 1000);
                }
            },            
            confirmAction: () => { if(appState.actionType === 'in') actions.clockIn(); else actions.clockOut(); },
            clockIn: () => {
                const user = db.getUsers().find(u => u.id == appState.selectedUserId);
                if(!user) return;
                const actualClockInTime = utils.roundTime(new Date(), 'up');
                const { latenessMinutes } = actions.getWorkdayAnalysis(user.id, utils.getISODate(actualClockInTime), actualClockInTime);
                if (latenessMinutes > 0) { eventLogger.log('LATE', `${user.name} spóźnił(a) się do pracy.`, { minutes: latenessMinutes }); }
                
                const ts = db.getTimesheet();
                const newEntry = {id: Date.now(), userId: appState.selectedUserId, clockIn: actualClockInTime.toISOString(), clockOut: null};
                
                const updatedTimesheet = [...ts, newEntry];
                db.saveTimesheet(updatedTimesheet)
                    .then(() => {
                        eventLogger.log('CLOCK_IN',`${user.name} rozpoczął/rozpoczęła pracę.`);
                        ui.renderMainDashboard(); // Rerender will happen via Firebase listener, but good to have a fallback
                    })
                    .catch(error => console.error("Error clocking in:", error));
            },
            clockOut: () => {
                const user = db.getUsers().find(u=>u.id==appState.selectedUserId);
                if(!user) return;
                const ts = db.getTimesheet();
                const entry = ts.find(e=> e.userId==appState.selectedUserId&&!e.clockOut);
                if(entry) {
                    entry.clockOut=utils.roundTime(new Date(),'down').toISOString();
                    const duration=utils.minutesToHrsMins((new Date(entry.clockOut)-new Date(entry.clockIn))/60000);
                    
                    db.saveTimesheet(ts) // Save the entire updated timesheet array
                        .then(() => {
                            eventLogger.log('CLOCK_OUT',`${user.name} zakończył(a) pracę. Czas: ${duration}.`);
                            ui.renderMainDashboard();
                        })
                        .catch(error => console.error("Error clocking out:", error));
                }
            },
            processAdminPinLogin: (pin) => {
                if (pin === db.getAdminPass()) {
                    ui.closeModal('main-modal');
                    ui.showAdminView(true, 'admin');
                    return;
                }
                const user = db.getUsers().find(u => u.pin === pin && u.active);
                if (user && user.role === 'manager') {
                    ui.closeModal('main-modal');
                    ui.showAdminView(true, 'manager');
                    return;
                }
                actions.showPinError();
            },
            autoClockOut: () => {
                const timesheet = db.getTimesheet();
                const users = db.getUsers(true);
                const companyHours = db.getCompanyHours();
                const now = new Date();
                const todayISO = utils.getISODate(now);

                const [closeH, closeM] = companyHours.closeTime.split(':').map(Number);
                const autoClockOutTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), closeH, closeM, 0, 0);

                if (now < autoClockOutTime) { return; }
                
                let changesMade = false;
                const updatedTimesheet = timesheet.map(entry => {
                    if (entry.clockIn && !entry.clockOut && utils.getISODate(new Date(entry.clockIn)) === todayISO) {
                        const user = users.find(u => u.id == entry.userId);
                        if (!user) return entry;
                        
                        // Only auto clock out if current time is past company close time
                        if (now > autoClockOutTime) {
                            entry.clockOut = autoClockOutTime.toISOString();
                            changesMade = true;
                            eventLogger.log('CLOCK_OUT', `Automatyczne zakończenie pracy dla ${user.name} o ${companyHours.closeTime}.`);
                        }
                    }
                    return entry;
                });

                if (changesMade) {
                    db.saveTimesheet(updatedTimesheet)
                        .then(() => ui.renderMainDashboard()) // Redundant due to listener, but safe
                        .catch(error => console.error("Error auto clocking out:", error));
                }
            },
            getWorkdayAnalysis: (userId, dateStr, clockInOverride = null) => { const schedule = db.getSchedule(); const shifts = db.getShifts(); const timesheet = db.getTimesheet(); const result = { isLate: false, latenessMinutes: 0, leftEarly: false, earlyDepartureMinutes: 0, overtimeMinutes: 0 }; const userShiftId = schedule[dateStr]?.[userId]; if (!userShiftId) return result; const shiftInfo = shifts[userShiftId]; if (!shiftInfo || !shiftInfo.time) return result; const [startStr, endStr] = shiftInfo.time.split('-'); const [startHour, startMinute] = startStr.split(':').map(Number); const [endHour, endMinute] = endStr.split(':').map(Number); const date = new Date(dateStr); const scheduledStartTime = new Date(date.getFullYear(), date.getMonth(), date.getDate(), startHour, startMinute); const scheduledEndTime = new Date(date.getFullYear(), date.getMonth(), date.getDate(), endHour, endMinute); const entry = timesheet.find(e => e.userId == userId && e.clockIn && e.clockIn.startsWith(dateStr)); const clockInTime = clockInOverride ? clockInOverride : (entry ? new Date(entry.clockIn) : null); if (clockInTime && clockInTime > scheduledStartTime) { const lateness = Math.round((clockInTime - scheduledStartTime) / 60000); if (lateness > 0) { result.isLate = true; result.latenessMinutes = lateness; } } if (entry && entry.clockOut) { const clockOutTime = new Date(entry.clockOut); if (clockOutTime < scheduledEndTime) { const earlyDeparture = Math.round((scheduledEndTime - clockOutTime) / 60000); if (earlyDeparture > 0) { result.leftEarly = true; result.earlyDepartureMinutes = earlyDeparture; } } const workedMinutes = (clockOutTime - clockInTime) / 60000; const scheduledMinutes = (scheduledEndTime - scheduledStartTime) / 60000; if (workedMinutes > scheduledMinutes) { result.overtimeMinutes = Math.round(workedMinutes - scheduledMinutes); } } return result; },
            renderAdminUsers: ()=>{ 
                const container = document.getElementById('admin-section-users');
                if (!container) {
                    console.error('Element admin-section-users nie został znaleziony!');
                    return;
                }
                try {
                    const activeUsers = db.getUsers(true);
                    let html = `<div class="admin-section-header"><h3>Zarządzanie Pracownikami</h3><div class="actions"><button class="btn btn-gradient" data-action="show-add-employee-modal"><i class="fa-solid fa-user-plus"></i> Dodaj</button><button class="btn btn-secondary" data-action="show-archive-modal"><i class="fa-solid fa-archive"></i> Archiwum</button></div></div><h4>Aktywni Pracownicy (${activeUsers.length})</h4>`;
                    if (activeUsers.length > 0) {
                        html += `<div style="overflow-x:auto;"><table><thead><tr><th>Imię i Nazwisko</th><th>Rola</th><th>Akcje</th></tr></thead><tbody>`;
                        activeUsers.forEach(u => { html += `<tr><td>${u.name}</td><td>${u.role === 'manager' ? 'Manager' : 'Pracownik'}</td><td>
                                    <button class="btn btn-sm btn-secondary" data-action="show-employee-card" data-user-id="${u.id}" title="Karta pracownika"><i class="fa-solid fa-id-card"></i></button>
                                    <button class="btn btn-sm btn-secondary" data-action="show-edit-employee-modal" data-user-id="${u.id}" title="Edytuj pracownika"><i class="fa-solid fa-pencil"></i></button>
                                    <button class="btn btn-sm btn-secondary" data-action="show-user-summary-admin" data-user-id="${u.id}" title="Pokaż podsumowanie"><i class="fa-solid fa-chart-pie"></i></button>
                                    <button class="btn btn-sm btn-secondary" data-action="show-print-user-schedule-modal" data-user-id="${u.id}" title="Drukuj grafik pracownika"><i class="fa-solid fa-print"></i></button>
                                    <button class="btn btn-sm btn-warning" data-action="toggle-user-status" data-user-id="${u.id}" title="Archiwizuj"><i class="fa-solid fa-archive"></i></button>
                                </td></tr>`; });
                        html += `</tbody></table></div>`;
                    } else { html += `<p>Brak aktywnych pracowników.</p>`; }
                    container.innerHTML = html;
                } catch (error) {
                    console.error('Błąd podczas renderowania użytkowników:', error);
                    container.innerHTML = `<div class="admin-section-header"><h3>Zarządzanie Pracownikami</h3></div><p style="color: var(--danger-color);">Błąd podczas ładowania danych: ${error.message}</p>`;
                }
            },
            showAddEmployeeModal: () => {
                const newPin = utils.generateUniquePin();
                const html = `
                    <div class="modal-header"><h2>Dodaj Nowego Pracownika</h2><span class="modal-close" data-modal-id="main-modal">×</span></div>
                    
                    <form id="add-employee-form-modal" class="modal-body-scrollable" style="flex-grow: 1; margin-top: 1rem;">
                        <div class="form-group"><label for="new-name">Imię i nazwisko</label><input id="new-name" required class="form-control"></div>
                        <div class="form-group"><label for="new-phone">Telefon (opcjonalnie)</label><input id="new-phone" type="tel" class="form-control"></div>
                        
                        ${appState.currentUserRole === 'admin' ? `
                        <div class="form-group">
                            <label for="new-rate">Stawka godzinowa netto (zł)</label>
                            <input id="new-rate" type="number" step="0.01" class="form-control" placeholder="0.00">
                        </div>` : ''}

                        <div class="form-group">
                            <label for="new-pin-modal">PIN (4 cyfry)</label>
                            <div style="display:flex; gap:1rem; align-items:center;">
                                <input id="new-pin-modal" required pattern="\\d{4}" maxlength="4" class="form-control" value="${newPin}">
                                <button type="button" class="btn btn-secondary" id="generate-pin-modal-btn" title="Generuj nowy PIN"><i class="fa-solid fa-sync"></i></button>
                            </div>
                        </div>
                    </form>

                    <div class="modal-footer">
                        <button type="submit" class="btn btn-gradient" form="add-employee-form-modal">Zapisz Pracownika</button>
                    </div>
                `;
                ui.openModal('main-modal', html);
            },
          addEmployee: (form) => {
    const name = form.querySelector('#new-name').value.trim();
    const phone = form.querySelector('#new-phone').value;
    const pin = form.querySelector('#new-pin-modal').value;
    const rateInput = form.querySelector('#new-rate');

    if (!name || !pin.match(/^\d{4}$/)) {
        ui.showInfoModal("Wprowadź poprawne imię i 4-cyfrowy PIN.");
        return;
    }
    
    const users = db.getAllUsers();
    if (users.some(u => u.pin === pin)) {
        ui.showInfoModal("Ten PIN jest już zajęty. Wygeneruj nowy.");
        return;
    }

    // *** KLUCZOWA ZMIANA: Wygeneruj ID za pomocą Firebase push().key ***
    // Tworzymy referencję do nowego "miejsca" w bazie, co generuje klucz
    const newUserRef = database.ref('users').push();
    const newUserId = newUserRef.key; // Pobierz unikalny klucz (string) wygenerowany przez Firebase

    const newUser = {
        id: newUserId, // Przypisz wygenerowany klucz jako ID w obiekcie użytkownika
        name: name,
        phone: phone,
        pin: pin,
        active: true,
        role: 'employee',
        hourlyRate: rateInput ? (parseFloat(rateInput.value) || 0) : 0,
        preferences: {}
    };

    console.log("Attempting to save new user:", newUser, "to path:", `users/${newUserId}`); // Dodatkowy log

    // Użyj .set() na referencji do nowo wygenerowanego miejsca
    newUserRef.set(newUser) // Zapisz obiekt użytkownika pod tym kluczem
        .then(() => {
            console.log("User saved successfully to Firebase!"); // Czy to się wyświetla?
            eventLogger.log('ADMIN', `Dodano nowego pracownika: ${name}.`);
            ui.closeModal('main-modal');
            // renderAdminUsers zostanie wywołane przez listener Firebase po aktualizacji cache'u
        })
        .catch(error => {
            console.error("Error saving user to Firebase:", error); // Sprawdź, czy teraz pojawia się błąd i jaki
            ui.showInfoModal(`Błąd podczas dodawania pracownika: ${error.message}`, "Błąd Zapisu");
        });
},

            addShift: (form) => {
                const name = form.querySelector('#shift-name').value.trim();
                const time = form.querySelector('#shift-time').value.trim();
                const color = form.querySelector('#shift-color').value;

                if (!name || !time) {
                    ui.showInfoModal("Wprowadź nazwę i godziny zmiany.");
                    return;
                }
                if (!time.match(/^\d{2}:\d{2}-\d{2}:\d{2}$/)) {
                    ui.showInfoModal("Nieprawidłowy format godzin. Użyj HH:MM-HH:MM (np. 07:00-15:00).", "Błąd Walidacji");
                    return;
                }

                const newShift = { name, time, color };
                const db = firebaseDatabase || firebase.database();
                // Use push() to let Firebase generate a unique ID
                db.ref('shifts').push(newShift)
                    .then(() => {
                        eventLogger.log('ADMIN', `Dodano nową zmianę: ${name} (${time}).`);
                        ui.closeModal('main-modal');
                        // renderAdminShifts will be triggered by Firebase onValue listener
                    })
                    .catch(error => {
                        console.error("Error adding shift:", error);
                        ui.showInfoModal(`Błąd podczas dodawania zmiany: ${error.message}`, "Błąd");
                    });
            },
            editShift: (form) => {
                const shiftId = form.dataset.shiftId;
                const name = form.querySelector('#shift-name').value.trim();
                const time = form.querySelector('#shift-time').value.trim();
                const color = form.querySelector('#shift-color').value;

                if (!shiftId || !name || !time) {
                    ui.showInfoModal("Błąd: Brak ID zmiany, nazwy lub godzin.");
                    return;
                }
                if (!time.match(/^\d{2}:\d{2}-\d{2}:\d{2}$/)) {
                    ui.showInfoModal("Nieprawidłowy format godzin. Użyj HH:MM-HH:MM (np. 07:00-15:00).", "Błąd Walidacji");
                    return;
                }

                const updatedShift = { name, time, color };
                const db = firebaseDatabase || firebase.database();
                db.ref(`shifts/${shiftId}`).update(updatedShift)
                    .then(() => {
                        eventLogger.log('ADMIN', `Edytowano zmianę ID: ${shiftId} na ${name} (${time}).`);
                        ui.closeModal('main-modal');
                        // renderAdminShifts will be triggered by Firebase onValue listener
                    })
                    .catch(error => {
                        console.error("Error editing shift:", error);
                        ui.showInfoModal(`Błąd podczas edycji zmiany: ${error.message}`, "Błąd");
                    });
            },
         toggleUserStatus: (userId, isArchivedContext = false) => {
    // userId z HTML jest już stringiem, jeśli jest z dataset.
    // Jeśli userId jest intem z bazy danych, musisz je przekonwertować na string: userId.toString()
    const db = firebaseDatabase || firebase.database();
    const userRef = db.ref(`users/${userId}`); // userId powinien być tutaj stringiem
    userRef.once('value', (snapshot) => {
        const user = snapshot.val();
        if (user) {
            userRef.update({ active: !user.active }) // Update bezpośrednio na Firebase
                .then(() => {
                    eventLogger.log('ADMIN', `Zmieniono status pracownika ${user.name} na ${!user.active ? 'aktywny' : 'archiwalny'}.`);
                })
                .catch(error => {
                    console.error("Error toggling user status:", error);
                    ui.showInfoModal(`Błąd podczas zmiany statusu pracownika: ${error.message}`, "Błąd");
                });
        }
    });
},
            renderAdminShifts: ()=>{
                const container = document.getElementById('admin-section-shifts');
                if (!container) {
                    console.error('Element admin-section-shifts nie został znaleziony!');
                    return;
                }
                try {
                    const shifts = db.getShifts();
                    let html = `<div class="admin-section-header"><h3>Zdefiniowane Zmiany</h3><div class="actions"><button class="btn btn-gradient" data-action="show-add-shift-modal"><i class="fa-solid fa-plus"></i> Dodaj Zmianę</button></div></div><div style="overflow-x:auto;"><table><thead><tr><th>Nazwa</th><th>Godziny</th><th>Kolor</th><th>Akcje</th></tr></thead><tbody>`;

                    Object.entries(shifts).forEach(([id, s]) => {
                        html += `<tr>
                            <td>${s.name}</td>
                            <td>${s.time}</td>
                            <td><div style="width:50px;height:25px;background-color:${s.color};border-radius:5px; border: 1px solid var(--border-color);"></div></td>
                            <td>
                                <button class="btn btn-sm btn-secondary" data-action="show-edit-shift-modal" data-shift-id="${id}" title="Edytuj zmianę"><i class="fa-solid fa-pencil"></i> Edytuj</button>
                                <button class="btn btn-sm btn-danger" data-action="delete-shift" data-shift-id="${id}" title="Usuń zmianę"><i class="fa-solid fa-trash-alt"></i> Usuń</button>
                            </td>
                        </tr>`;
                    });

                    html += `</tbody></table></div>`;
                    container.innerHTML = html;
                } catch (error) {
                    console.error('Błąd podczas renderowania zmian:', error);
                    container.innerHTML = `<div class="admin-section-header"><h3>Zdefiniowane Zmiany</h3></div><p style="color: var(--danger-color);">Błąd podczas ładowania danych: ${error.message}</p>`;
                }
            },            
            deleteShift: (shiftId) => {
                ui.showConfirmModal("Czy na pewno chcesz usunąć tę zmianę?", () => {
                    const db = firebaseDatabase || firebase.database();
                    const shifts = db.getShifts();
                    const shiftName = shifts[shiftId]?.name || 'Nieznana';
                    db.ref(`shifts/${shiftId}`).remove()
                        .then(() => {
                            eventLogger.log('ADMIN', `Usunięto zmianę: ${shiftName}.`);
                            // renderAdminShifts will be triggered by Firebase listener
                        })
                        .catch(error => {
                            console.error("Error deleting shift:", error);
                            ui.showInfoModal(`Błąd podczas usuwania zmiany: ${error.message}`, "Błąd");
                        });
                });
            },
            renderAdminRequestsAndSchedule: () => {
                const container = document.getElementById('admin-section-requests');
                if (!container) {
                    console.error('Element admin-section-requests nie został znaleziony!');
                    return;
                }
                try {
                    const pendingRequests = db.getLeaveRequests().filter(r => r.status === 'pending');
                    const pendingCount = pendingRequests.length;
                    const requestsBtnHtml = pendingCount > 0
                        ? `<button class="btn btn-danger requests-indicator" data-action="show-pending-requests-modal"><i class="fa-solid fa-bell"></i>Oczekujące Wnioski<span class="badge">${pendingCount}</span></button>`
                        : `<button class="btn btn-success" data-action="show-pending-requests-modal"><i class="fa-solid fa-check-circle"></i>Brak wniosków</button>`;
                    
                    const pendingGeneralCount = db.getGeneralRequests().filter(r => r.status === 'pending').length;
                    const generalRequestsBtnHtml = pendingGeneralCount > 0
                        ? `<button class="btn btn-warning requests-indicator" data-action="show-general-requests-modal"><i class="fa-solid fa-file-pen"></i> Prośby Grafikowe<span class="badge">${pendingGeneralCount}</span></button>`
                        : ``;

                    let html = `<div class="schedule-actions-panel">
                    ${requestsBtnHtml}
                    ${generalRequestsBtnHtml}
                    <button class="btn btn-secondary" data-action="show-schedule-generator-modal"><i class="fa-solid fa-cogs"></i> Generator grafiku</button>
                    <button class="btn btn-vacation" data-action="show-add-leave-modal" data-leave-type="vacation"><i class="fa-solid fa-plane-departure"></i> Urlop</button>
                    <button class="btn btn-on-demand" data-action="show-add-leave-modal" data-leave-type="on_demand"><i class="fa-solid fa-phone"></i> Urlop na żądanie</button>
                    <button class="btn btn-l4" data-action="show-add-leave-modal" data-leave-type="l4"><i class="fa-solid fa-stethoscope"></i> Chorobowe</button>
                    <button class="btn btn-warning" data-action="show-add-advance-modal"><i class="fa-solid fa-hand-holding-dollar"></i> Zaliczka</button>
                    <button class="btn btn-secondary" data-action="show-schedule-preview-modal"><i class="fa-solid fa-print"></i> Podgląd i Druk</button>
                </div>
                <div id="admin-editor-wrapper">
                    <div class="schedule-controls">
                        <button id="admin-schedule-prev" class="btn btn-secondary"><i class="fa-solid fa-chevron-left"></i></button>
                        <h4 class="schedule-period-label" id="admin-schedule-label"></h4>
                        <button id="admin-schedule-next" class="btn btn-secondary"><i class="fa-solid fa-chevron-right"></i></button>
                    </div>
                    <div id="admin-schedule-grid"></div>
                </div>`;
                    container.innerHTML = html;
                    ui.renderScheduleView(true);
                } catch (error) {
                    console.error('Błąd podczas renderowania wniosków i grafiku:', error);
                    container.innerHTML = `<div class="admin-section-header"><h3>Wnioski i Grafik</h3></div><p style="color: var(--danger-color);">Błąd podczas ładowania danych: ${error.message}</p>`;
                }
            },
            approveRequest: (reqId, callback) => {
                const requestRef = database.ref(`leaveRequests/${reqId}`);
                requestRef.once('value', (snapshot) => {
                    const request = snapshot.val();
                    if (request) {
                        requestRef.update({ status: 'approved' })
                            .then(() => {
                                const userName = db.getUsers().find(u=>u.id==request.userId)?.name || "Pracownika";
                                eventLogger.log('ADMIN', `Zatwierdzono wniosek dla ${userName}.`);
                                if (callback) callback(); else { actions.showPendingRequestsModal(); }
                            })
                            .catch(error => console.error("Error approving request:", error));
                    }
                });
            },
            rejectRequest: (reqId, callback) => {
                const requestRef = database.ref(`leaveRequests/${reqId}`);
                requestRef.once('value', (snapshot) => {
                    const request = snapshot.val();
                    if (request) {
                        requestRef.update({ status: 'rejected' })
                            .then(() => {
                                const userName = db.getUsers().find(u=>u.id==request.userId)?.name || "Pracownika";
                                eventLogger.log('ADMIN', `Odrzucono wniosek dla ${userName}.`);
                                if (callback) callback(); else { actions.showPendingRequestsModal(); }
                            })
                            .catch(error => console.error("Error rejecting request:", error));
                    }
                });
            },
            assignShiftOrLeave: (userId, dateStr, value) => {
                const schedule = db.getSchedule(); // Get current schedule from cache
                if (!schedule[dateStr]) schedule[dateStr] = {};

                if (value.startsWith('leave_')) {
                    const leaveType = value.split('_')[1];
                    actions.addLeaveRequestForCell(userId, dateStr, leaveType);
                    // Also clear any existing shift for this date/user in schedule
                    if (schedule[dateStr]) { delete schedule[dateStr][userId]; }
                } else {
                    if (value === 'null') {
                        delete schedule[dateStr][userId];
                    } else {
                        schedule[dateStr][userId] = value;
                    }
                }
                
                // Save the modified schedule object back to Firebase
                database.ref('schedule').set(schedule)
                    .then(() => {
                        const userName = db.getUsers().find(u => u.id == userId)?.name || "Pracownika";
                        const shiftName = value === 'null' ? 'Dzień wolny' : db.getShifts()[value]?.name || "Nieznana";
                        eventLogger.log('SCHEDULE', `Zmieniono grafik dla ${userName} (${utils.formatDate(new Date(dateStr))}): ${shiftName}`);
                        ui.closeModal('main-modal');
                        // renderAdminRequestsAndSchedule will be triggered by Firebase listener
                    })
                    .catch(error => console.error("Error assigning shift/leave:", error));
            },
            addLeaveRequestForCell: (userId, dateStr, leaveType) => {
                const newRequest = { id: Date.now(), userId: parseInt(userId), date: dateStr, requestType: leaveType, status: 'approved' };
                const db = firebaseDatabase || firebase.database();
                // Use update() to set/override a specific leave request directly by its ID
                db.ref(`leaveRequests/${newRequest.id}`).set(newRequest)
                    .then(() => {
                        // Also clear any existing shift for this date/user in schedule
                        const schedule = db.getSchedule();
                        if (schedule[dateStr]) { delete schedule[dateStr][userId]; }
                        db.saveSchedule(schedule); // Save updated schedule
                        eventLogger.log('ADMIN', `Dodano zdarzenie '${leaveType}' dla pracownika.`);
                    })
                    .catch(error => console.error("Error adding leave for cell:", error));
            },
       renderAdminTools: () => {
    const companyHours = db.getCompanyHours();
    const emergencyContacts = db.getEmergencyContacts();
    const adminPass = db.getAdminPass();

    const html = `
        <div class="admin-section-header"><h3>Narzędzia Administracyjne</h3></div>
        <div>
            <h4>Kopia Zapasowa</h4>
            <p>Pobierz plik zawierający wszystkie dane aplikacji (pracownicy, grafiki, ewidencja czasu pracy, itp.). Przechowuj go w bezpiecznym miejscu.</p>
            <button id="backup-btn" class="btn btn-gradient" style="margin-top: 1rem;"><i class="fa-solid fa-download"></i> Pobierz Kopię Zapasową</button>
        </div>
        <div class="section-divider">
            <h4>Ustawienia Godzin Firmy</h4>
            <p>Ustal godziny otwarcia i zamknięcia firmy. Czas pracy poza tymi godzinami nie będzie wliczany do wynagrodzenia.</p>
            <form id="company-hours-form" style="margin-top: 1rem;">
                <div class="form-group">
                    <label for="company-open-time">Godzina otwarcia (np. 07:00)</label>
                    <input type="time" id="company-open-time" class="form-control" value="${companyHours.openTime}" required>
                </div>
                <div class="form-group">
                    <label for="company-close-time">Godzina zamknięcia (np. 22:00)</label>
                    <input type="time" id="company-close-time" class="form-control" value="${companyHours.closeTime}" required>
                </div>
                <button type="submit" class="btn btn-gradient"><i class="fa-solid fa-save"></i> Zapisz Godziny</button>
            </form>
        </div>
        <div class="section-divider">
            <h4>Ustawienia Kontaktu Awaryjnego</h4>
            <p>Ustal numery telefonów do kierownika i właściciela, które będą widoczne na pulpicie głównym.</p>
            <form id="emergency-contacts-form" style="margin-top: 1rem;">
                <div class="form-group">
                    <label for="emergency-manager-name">Imię i Nazwisko Kierownika:</label>
                    <input type="text" id="emergency-manager-name" class="form-control" value="${emergencyContacts.managerName}" required>
                </div>
                <div class="form-group">
                    <label for="emergency-manager-phone">Numer telefonu Kierownika:</label>
                    <input type="tel" id="emergency-manager-phone" class="form-control" value="${emergencyContacts.managerPhone}" required>
                </div>
                <div class="form-group">
                    <label for="emergency-owner-name">Imię i Nazwisko Właściciela:</label>
                    <input type="text" id="emergency-owner-name" class="form-control" value="${emergencyContacts.ownerName}" required>
                </div>
                <div class="form-group">
                    <label for="emergency-owner-phone">Numer telefonu Właściciela:</label>
                    <input type="tel" id="emergency-owner-phone" class="form-control" value="${emergencyContacts.ownerPhone}" required>
                </div>
                <button type="submit" class="btn btn-gradient"><i class="fa-solid fa-save"></i> Zapisz Kontakty</button>
            </form>
        </div>
        <div class="section-divider">
            <h4>Reset PINu Administratora</h4>
            <p>Obecny PIN: <strong style="letter-spacing: 0.1em;">${adminPass}</strong></p>
            <form id="admin-pin-reset-form" style="margin-top: 1rem;">
                <div class="form-group">
                    <label for="new-admin-pin">Nowy PIN Administratora (4 cyfry)</label>
                    <input type="text" id="new-admin-pin" pattern="\\d{4}" maxlength="4" class="form-control" required>
                </div>
                <button type="submit" class="btn btn-warning"><i class="fa-solid fa-key"></i> Zmień PIN</button>
            </form>
        </div>
        <div class="section-divider">
            <h4>Przywracanie Danych</h4>
            <p style="color: var(--danger-color); font-weight: 600;">UWAGA: Przywrócenie danych z pliku spowoduje nieodwracalne nadpisanie wszystkich obecnych informacji w aplikacji. Używaj tej funkcji z rozwaga.</p>
            <div class="form-group" style="margin-top: 1rem;">
                <label for="restore-file-input">Wybierz plik kopii zapasowej (.json)</label>
                <input type="file" id="restore-file-input" accept=".json" class="form-control">
            </div>
            <button id="restore-btn" class="btn btn-warning" style="margin-top: 1rem;"><i class="fa-solid fa-upload"></i> Wgraj i Przywróć Dane</button>
        </div>`;

    const toolsSection = document.getElementById('admin-section-tools');
    if (toolsSection) {
        toolsSection.innerHTML = html;
        // Upewnij się, że sekcja ma odpowiednią klasę
        if (!toolsSection.classList.contains('admin-section')) {
            toolsSection.classList.add('admin-section');
        }
    } else {
        console.error('Element admin-section-tools nie został znaleziony!');
    }
},
            saveCompanyHoursSetting: (form) => {
                const openTime = form.querySelector('#company-open-time').value;
                const closeTime = form.querySelector('#company-close-time').value;

                if (!openTime || !closeTime) {
                    ui.showInfoModal("Proszę podać obie godziny: otwarcia i zamknięcia.");
                    return;
                }

                const openDate = new Date(`2000-01-01T${openTime}`);
                const closeDate = new Date(`2000-01-01T${closeTime}`);

                if (closeDate <= openDate) {
                    ui.showInfoModal("Godzina zamknięcia musi być późniejsza niż godzina otwarcia dla tego samego dnia.", "Błąd Walidacji");
                    return;
                }
                
                db.saveCompanyHours({ openTime, closeTime })
                    .then(() => {
                        eventLogger.log('ADMIN', `Zaktualizowano godziny otwarcia firmy na ${openTime}-${closeTime}.`);
                        ui.showInfoModal("Godziny firmy zostały pomyślnie zapisane.", "Sukces");
                        // renderAdminTools will be triggered by Firebase listener
                    })
                    .catch(error => console.error("Error saving company hours:", error));
            },
            saveAdminPass: (newPin) => {
                if (!newPin.match(/^\d{4}$/)) {
                    ui.showInfoModal("PIN musi składać się z 4 cyfr.");
                    return;
                }
                db.saveAdminPass(newPin)
                    .then(() => {
                        eventLogger.log('ADMIN', `Zmieniono PIN administratora.`);
                        ui.showInfoModal("PIN administratora został zmieniony.", "Sukces");
                        // renderAdminTools will be triggered by Firebase listener
                    })
                    .catch(error => console.error("Error saving admin pass:", error));
            },
            backupData: () => {
                const db = firebaseDatabase || firebase.database();
                db.ref().once('value')
                    .then(snapshot => {
                        const dataToBackup = snapshot.val();
                        const jsonString = JSON.stringify(dataToBackup, null, 2);
                        const blob = new Blob([jsonString], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `backup_sklep_${new Date().toISOString().split('T')[0]}.json`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        ui.showInfoModal("Kopia zapasowa została pomyślnie pobrana.", "Sukces");
                    })
                    .catch(error => {
                        console.error("Error backing up data:", error);
                        ui.showInfoModal(`Błąd podczas tworzenia kopii zapasowej: ${error.message}`, "Błąd");
                    });
            },
            restoreData: (file) => {
                if (!file) { ui.showInfoModal("Proszę najpierw wybrać plik.", "Błąd"); return; }
                const reader = new FileReader();
                reader.onload = (event) => {
                    try {
                        const data = JSON.parse(event.target.result);
                        if (data.users && data.schedule && data.shifts) {
                            ui.showConfirmModal("Czy na pewno chcesz przywrócić dane z tego pliku? **Wszystkie obecne dane zostaną nadpisane!** Tej operacji nie można cofnąć.", () => {
                                const db = firebaseDatabase || firebase.database();
                                db.ref().set(data)
                                    .then(() => {
                                        ui.showInfoModal("Dane zostały pomyślnie przywrócone. Aplikacja zostanie teraz odświeżona.", "Przywrócono");
                                        setTimeout(() => location.reload(), 2000);
                                    })
                                    .catch(error => {
                                        console.error("Error restoring data to Firebase:", error);
                                        ui.showInfoModal(`Błąd podczas przywracania danych: ${error.message}`, "Błąd");
                                    });
                            }, "OSTATECZNE POTWIERDZENIE");
                        } else { ui.showInfoModal("Wybrany plik wydaje się być nieprawidłowy lub uszkodzony.", "Błąd Walidacji"); }
                    } catch (error) { ui.showInfoModal("Nie udało się odczytać pliku. Upewnij się, że jest to prawidłowy plik JSON z kopią zapasową.", "Błąd Odczytu Pliku"); }
                };
                reader.readAsText(file);
            },
            generateSeedData: () => {
                const initialData = {
                    users: {
                        '1': { id: 1, name: 'Anna Kowalska', pin: '1234', phone: '111222333', active: true, role: 'manager', hourlyRate: 35.00, preferences: { avoidsClopening: true } }, 
                        '2': { id: 2, name: 'Jan Nowak', pin: '5678', phone: '444555666', active: true, role: 'employee', hourlyRate: 28.50, preferences: { avoidsClopening: false } }, 
                        '3': { id: 3, name: 'Zofia Wiśniewska', pin: '1111', phone: '777888999', active: true, role: 'employee', hourlyRate: 29.00, preferences: { avoidsClopening: true } }, 
                        '4': { id: 4, name: 'Piotr Zając (Archiwalny)', pin: '0000', phone: '123123123', active: false, role: 'employee', hourlyRate: 0, preferences: {} } 
                    },
                    shifts: { 
                        's1': { name: 'Ranna', time: '07:00-14:00', color: '#3b82f6' }, 
                        's2': { name: 'Popołudniowa', time: '14:00-22:00', color: '#8b5cf6' }
                    },
                    timesheet: {},
                    leaveRequests: {},
                    generalRequests: {},
                    eventLog: {},
                    advances: {},
                    schedule: {},
                    settings: {
                        adminPass: '1320',
                        companyHours: {openTime: '07:00', closeTime: '22:00'},
                        emergencyContacts: {
                            managerName: 'Anna Kowalska (Kierownik)', managerPhone: '111-222-333',
                            ownerName: 'Jan Nowak (Właściciel)', ownerPhone: '444-555-666'
                        }
                    }
                };
                database.ref().set(initialData)
                    .then(() => console.log("Seed data generated and saved to Firebase."))
                    .catch(error => console.error("Error generating seed data:", error));
            },
            renderTimesheetManagementPanel: () => {
                const userId = document.getElementById('timesheet-user-select')?.value;
                const month = parseInt(document.getElementById('timesheet-month-select')?.value, 10);
                const year = parseInt(document.getElementById('timesheet-year-select')?.value, 10);

                const container = document.getElementById('timesheet-management-tbody');
                if (!container || !userId || isNaN(month) || isNaN(year)) {
                    if (container) container.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:1rem;">Wybierz pracownika i zakres dat.</td></tr>';
                    return;
                }

                const user = db.getUsers().find(u => u.id == userId);
                if (!user) {
                    container.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:1rem;">Nie znaleziono pracownika.</td></tr>';
                    return;
                }

                const startDate = new Date(year, month, 1);
                const endDate = new Date(year, month + 1, 0); // Ostatni dzień miesiąca
                endDate.setHours(23, 59, 59, 999); // Upewnij się, że endDate zawiera cały dzień

                const timesheet = db.getTimesheet().filter(e =>
                    e.userId == userId && e.clockIn &&
                    new Date(e.clockIn) >= startDate &&
                    new Date(e.clockIn) <= endDate
                ).sort((a, b) => new Date(a.clockIn) - new Date(b.clockIn)); // Sortowanie rosnąco po dacie

            const toInputTimeFormat = (isoDateString) => {
                if (!isoDateString) return '';
                const d = new Date(isoDateString);
                const hours = String(d.getHours()).padStart(2, '0');
                const minutes = String(d.getMinutes()).padStart(2, '0');
                return `${hours}:${minutes}`;
            };
                let tableRows = '';
                for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                    const dateStr = utils.getISODate(d);
                    const entryForDay = timesheet.find(e => utils.getISODate(new Date(e.clockIn)) === dateStr);

                    let clockInDisplay = entryForDay ? utils.formatTime(entryForDay.clockIn) : '---';
                    let clockOutDisplay = entryForDay && entryForDay.clockOut ? utils.formatTime(entryForDay.clockOut) : '---';
                    let workedMinutes = 0;
                    if (entryForDay && entryForDay.clockIn && entryForDay.clockOut) {
                        workedMinutes = actions.getEffectiveWorkedMinutes(entryForDay.clockIn, entryForDay.clockOut, dateStr);
                    }

                    if (appState.timesheetDisplayMode === 'view') {
                        tableRows += `
                            <tr data-entry-id="${entryForDay ? entryForDay.id : ''}" data-date="${dateStr}" style="border-bottom: 1px solid var(--border-color);">
                                <td style="padding: 0.75rem;">${utils.formatDate(d)}</td>
                                <td style="padding: 0.75rem;">${d.toLocaleDateString('pl-PL', { weekday: 'long' })}</td>
                                <td style="padding: 0.75rem;">${clockInDisplay}</td>
                                <td style="padding: 0.75rem;">${clockOutDisplay}</td>
                                <td style="padding: 0.75rem; font-weight: 600;">${utils.minutesToHrsMins(workedMinutes)}</td>
                                <td style="padding: 0.75rem;"></td>
                            </tr>
                        `;
                    } else { // 'edit' mode
                        tableRows += `
                            <tr data-entry-id="${entryForDay ? entryForDay.id : ''}" data-date="${dateStr}" style="border-bottom: 1px solid var(--border-color);">
                                <td style="padding: 0.75rem;">${utils.formatDate(d)}</td>
                                <td style="padding: 0.75rem;">${d.toLocaleDateString('pl-PL', { weekday: 'long' })}</td>
                                <td style="padding: 0.75rem;"><input type="time" class="form-control editable-clock-in" value="${entryForDay ? toInputTimeFormat(entryForDay.clockIn) : ''}" style="width: 100%; padding: 0.5rem; border: 1px solid var(--border-color); border-radius: 6px;"></td>
                                <td style="padding: 0.75rem;"><input type="time" class="form-control editable-clock-out" value="${entryForDay && entryForDay.clockOut ? toInputTimeFormat(entryForDay.clockOut) : ''}" style="width: 100%; padding: 0.5rem; border: 1px solid var(--border-color); border-radius: 6px;"></td>
                                <td style="padding: 0.75rem; font-weight: 600;">${utils.minutesToHrsMins(workedMinutes)}</td>
                                <td style="padding: 0.75rem;">
                                    <div style="display: flex; gap: 0.5rem; align-items: center;">
                                        <button class="btn btn-sm btn-success" data-action="save-timesheet-entry-admin" title="Zapisz" type="button" style="padding: 0.4rem 0.6rem;">
                                            <i class="fa-solid fa-save"></i>
                                        </button>
                                        <button class="btn btn-sm btn-danger" data-action="delete-timesheet-entry-admin" title="Usuń" type="button" style="padding: 0.4rem 0.6rem;">
                                            <i class="fa-solid fa-trash"></i>
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        `;
                    }
                }
                container.innerHTML = tableRows;
            },
            navigateToAdminSection: (section) => {
                console.log("DEBUG: navigateToAdminSection called with section:", section);
                
                // Ukryj wszystkie sekcje
                document.querySelectorAll('.nexus-connect-subview').forEach(sec => {
                    sec.classList.remove('active-subview');
                });
                
                // Pokaż wybraną sekcję
                const sectionEl = document.getElementById(`admin-section-${section}`);
                if (sectionEl) {
                    console.log("DEBUG: Section element found:", sectionEl);
                    sectionEl.classList.add('active-subview');
                    
                    // Wyrenderuj odpowiednią treść
                    console.log("DEBUG: Rendering content for section:", section);
                    switch(section) {
                        case 'users': 
                            actions.renderAdminUsers(); 
                            break;
                        case 'shifts': 
                            actions.renderAdminShifts(); 
                            break;
                        case 'requests': 
                            actions.renderAdminRequestsAndSchedule(); 
                            break;
                        case 'timesheet': 
                            actions.renderAdminTimesheet(); 
                            break;
                        case 'tools': 
                            actions.renderAdminTools(); 
                            break;
                    }
                } else {
                    console.error("DEBUG: Section element NOT found for:", section);
                }
            },
            saveEmergencyContactsSetting: (form) => {
                const managerName = form.querySelector('#emergency-manager-name').value;
                const managerPhone = form.querySelector('#emergency-manager-phone').value;
                const ownerName = form.querySelector('#emergency-owner-name').value;
                const ownerPhone = form.querySelector('#emergency-owner-phone').value;

                if (!managerPhone || !ownerPhone) {
                    ui.showInfoModal("Proszę podać numery telefonów dla kierownika i właściciela.", "Błąd Walidacji");
                    return;
                }

                db.saveEmergencyContacts({ managerName, managerPhone, ownerName, ownerPhone })
                    .then(() => {
                        eventLogger.log('ADMIN', `Zaktualizowano kontakty awaryjne.`);
                        ui.showInfoModal("Kontakty awaryjne zostały pomyślnie zapisane.", "Sukces");
                        ui.renderDateHeader(); // Odśwież nagłówek na stronie głównej
                        // renderAdminTools will be triggered by Firebase listener
                    })
                    .catch(error => console.error("Error saving emergency contacts:", error));
            },
            showPendingRequestsModal: () => {
                const requests = db.getLeaveRequests().filter(r => r.status === 'pending');
                const users = db.getUsers();
                let content = `<div class="modal-header"><h2>Oczekujące wnioski</h2><span class="modal-close" data-modal-id="main-modal">&times;</span></div>`;
                if (requests.length === 0) {
                    content += '<p style="text-align:center; padding: 2rem 0;">Brak wniosków do rozpatrzenia.</p>';
                } else {
                    content += '<table><thead><tr><th>Pracownik</th><th>Data</th><th>Typ</th><th>Akcje</th></tr></thead><tbody>';
                    requests.forEach(req => {
                        const userName = users.find(u => u.id == req.userId)?.name || 'Nieznany';
                        content += `<tr><td>${userName}</td><td>${utils.formatDate(new Date(req.date))}</td><td>${req.requestType}</td>
                            <td><button class="btn btn-sm btn-success" data-action="approve-request" data-req-id="${req.id}"><i class="fa-solid fa-check"></i></button>
                            <button class="btn btn-sm btn-danger" data-action="reject-request" data-req-id="${req.id}"><i class="fa-solid fa-times"></i></button></td></tr>`;
                    });
                    content += '</tbody></table>';
                }
                ui.openModal('main-modal', content, { class: 'modal-lg' });
            },
            showScheduleGeneratorModal: () => {
                const html = `<div class="modal-header"><h2>Generator Grafiku</h2><span class="modal-close" data-modal-id="main-modal">&times;</span></div>
                <form id="schedule-generator-form" style="margin-top:1rem;">
                    <div class="form-group"><label for="gen-start-date">Data od:</label><input type="date" id="gen-start-date" required class="form-control"></div>
                    <div class="form-group"><label for="gen-end-date">Data do:</label><input type="date" id="gen-end-date" required class="form-control"></div>
                    <div class="form-group"><label for="gen-strategy">Strategia:</label><select id="gen-strategy" class="form-control"><option value="rotation">Rotacja zmian</option></select></div>
                    <div class="modal-footer"><button type="submit" class="btn btn-gradient">Generuj Grafik</button></div>
                </form>`;
                ui.openModal('main-modal', html);
            },
            generateSchedule: (form) => {
                const startDateStr = form.querySelector('#gen-start-date').value;
                const endDateStr = form.querySelector('#gen-end-date').value;
                ui.showConfirmModal(`Czy na pewno wygenerować nowy grafik od ${startDateStr} do ${endDateStr}? Spowoduje to nadpisanie obecnego grafiku w tym okresie.`, () => {
                    const startDate = new Date(startDateStr); const endDate = new Date(endDateStr);
                    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || startDate > endDate) { ui.showInfoModal("Proszę wybrać prawidłowy zakres dat."); return; }
                    const schedule = db.getSchedule(); const users = db.getUsers(true); const shiftIds = Object.keys(db.getShifts());
                    if (users.length === 0 || shiftIds.length === 0) { ui.showInfoModal("Brak pracowników lub zdefiniowanych zmian."); return; }
                    let userShiftIndex = 0;
                    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                        const dateStr = utils.getISODate(d);
                        if (!schedule[dateStr]) schedule[dateStr] = {};
                        users.forEach((user, index) => {
                            const shiftIndex = (userShiftIndex + index) % shiftIds.length;
                            schedule[dateStr][user.id] = shiftIds[shiftIndex];
                        });
                        userShiftIndex = (userShiftIndex + 1) % shiftIds.length;
                    }
                    db.saveSchedule(schedule)
                        .then(() => {
                            eventLogger.log('SCHEDULE', `Wygenerowano nowy grafik.`);
                            ui.showInfoModal("Grafik został pomyślnie wygenerowany!");
                            ui.closeModal('main-modal');
                            // renderAdminRequestsAndSchedule will be triggered by Firebase listener
                        })
                        .catch(error => console.error("Error generating schedule:", error));
                });
            },
            showAddLeaveModal: (leaveType, preselectedUserId = null) => {
                const titles = { vacation: 'Dodaj Urlop', on_demand: 'Dodaj Urlop na Żądanie', l4: 'Dodaj Chorobowe' };
                const users = db.getUsers(true);
                const userOptions = users.map(u => `<option value="${u.id}" ${preselectedUserId == u.id ? 'selected' : ''}>${u.name}</option>`).join('');
                const dateInputHtml = leaveType === 'on_demand'
                    ? `<div class="form-group"><label for="leave-date">Data:</label><input type="date" id="leave-date" class="form-control" required value="${utils.getISODate(new Date())}"></div>`
                    : `<div class="form-group"><label for="leave-from-date">Data od:</label><input type="date" id="leave-from-date" class="form-control" required value="${utils.getISODate(new Date())}"></div>
                       <div class="form-group"><label for="leave-to-date">Data do:</label><input type="date" id="leave-to-date" class="form-control" ${leaveType === 'vacation' ? 'required' : ''}></div>`;

                const html = `<div class="modal-header"><h2>${titles[leaveType]}</h2><span class="modal-close" data-modal-id="main-modal">×</span></div>
                <form id="add-leave-form" data-leave-type="${leaveType}" style="margin-top:1rem;">
                    <div class="form-group"><label for="leave-user">Pracownik:</label><select id="leave-user" class="form-control" required ${preselectedUserId ? 'disabled' : ''}>${userOptions}</select></div>
                    ${dateInputHtml}
                    <div class="modal-footer"><button type="submit" class="btn btn-gradient">Zatwierdź</button></div>
                </form>`;
                ui.openModal('main-modal', html, { zIndex: 2070 });
            },
            showScheduleRequestModal: (userId) => {
                const user = db.getUsers().find(u => u.id == userId);
                if (!user) return;

                const html = `
                    <div class="modal-header"><h2>Zgłoś Prośbę Grafikową - ${user.name}</h2><span class="modal-close" data-modal-id="main-modal">×</span></div>
                    <form id="general-request-form" data-user-id="${userId}" style="margin-top:1rem;">
                        <div class="form-group">
                            <label for="req-date">Data, której dotyczy prośba (opcjonalnie)</label>
                            <input type="date" id="req-date" class="form-control">
                        </div>
                        <div class="form-group">
                            <label for="req-type">Typ prośby</label>
                            <select id="req-type" class="form-control" required>
                                <option value="">-- Wybierz --</option>
                                <option value="preference">Zmiana preferencji</option>
                                <option value="shift_change">Prośba o zmianę/wolne</option>
                                <option value="other">Inna prośba</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="req-details">Szczegóły prośby</label>
                            <textarea id="req-details" rows="5" class="form-control" required style="resize:vertical;"></textarea>
                        </div>
                        <div class="modal-footer">
                            <button type="submit" class="btn btn-gradient">Wyślij Prośbę</button>
                        </div>
                    </form>
                `;
                ui.openModal('main-modal', html, { zIndex: 2070 });
            },
            addLeave: (form) => {
                const userId = form.querySelector('#leave-user').value;
                const leaveType = form.dataset.leaveType;
                let startDate, endDate;

                if (leaveType === 'on_demand') {
                    const onDemandDate = form.querySelector('#leave-date').value;
                    const year = new Date(onDemandDate).getFullYear();
                    const onDemandDaysUsed = db.getLeaveRequests().filter(r => r.userId == userId && r.requestType === 'on_demand' && new Date(r.date).getFullYear() === year && r.status === 'approved').length;
                    if (onDemandDaysUsed >= 4) {
                        ui.showInfoModal(`Pracownik wykorzystał już limit 4 dni urlopu na żądanie w tym roku.`);
                        return;
                    }
                    startDate = new Date(onDemandDate); endDate = new Date(onDemandDate);
                } else {
                    startDate = new Date(form.querySelector('#leave-from-date').value);
                    const toDateValue = form.querySelector('#leave-to-date').value;
                    endDate = toDateValue ? new Date(toDateValue) : new Date(startDate);
                }
                if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || startDate > endDate) { ui.showInfoModal("Proszę wybrać prawidłowy zakres dat."); return; }

                const leaveRequestsToSave = [];
                for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                    const dateStr = utils.getISODate(d);
                    const existingRequests = db.getLeaveRequests().filter(r => !(r.userId == userId && r.date === dateStr)); // Filter out existing for this day
                    
                    const newRequest = { id: Date.now() + d.getTime(), userId: parseInt(userId), date: dateStr, requestType: leaveType, status: 'approved' };
                    leaveRequestsToSave.push(newRequest);
                }

                // First, remove existing leaves for the dates being added
                // This requires iterating and removing each individually or fetching all, filtering, and saving
                // For simplicity, we'll just set them directly (overwriting if ID matches, or adding new)
                Promise.all(leaveRequestsToSave.map(req => database.ref(`leaveRequests/${req.id}`).set(req)))
                    .then(() => {
                        // Clear existing shifts for these dates in schedule
                        const schedule = db.getSchedule();
                        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                            const dateStr = utils.getISODate(d);
                            if (schedule[dateStr]) { delete schedule[dateStr][userId]; }
                        }
                        return db.saveSchedule(schedule);
                    })
                    .then(() => {
                        ui.closeModal('main-modal');
                        const summary = appState.currentUserSummary;
                        if (summary.userId) {
                            setTimeout(() => actions.showUserSummaryModal(summary.userId), 150); // Re-open summary if applicable
                        } else {
                            // actions.renderAdminRequestsAndSchedule(); // Triggered by listener
                        }
                        eventLogger.log('ADMIN', `Dodano zdarzenie '${leaveType}' dla pracownika.`);
                    })
                    .catch(error => console.error("Error adding leave:", error));
            },
            showEditEmployeeModal: (userId) => {
                const user = db.getAllUsers().find(u => u.id == userId);
                if (!user) return;
                const roles = { employee: 'Pracownik', manager: 'Manager' };
                const roleOptions = Object.entries(roles).map(([key, value]) =>
                    `<option value="${key}" ${user.role === key ? 'selected' : ''}>${value}</option>`
                ).join('');

                const html = `
                <div class="modal-header"><h2>Edytuj Pracownika</h2><span class="modal-close" data-modal-id="main-modal">×</span></div>
                
                <form id="edit-employee-form" data-user-id="${user.id}" class="modal-body-scrollable" style="flex-grow: 1; margin-top: 1rem;">
                    <div class="form-group"><label>Imię i nazwisko</label><input id="edit-name" required class="form-control" value="${user.name}"></div>
                    <div class="form-group"><label>Telefon (opcjonalnie)</label><input id="edit-phone" type="tel" class="form-control" value="${user.phone || ''}"></div>
                    <div class="form-group"><label>PIN (4 cyfry)</label><input id="edit-pin" required pattern="\\d{4}" maxlength="4" class="form-control" value="${user.pin}"></div>
                    
                    ${appState.currentUserRole === 'admin' ? `
                    <div class="form-group">
                        <label>Stawka godzinowa netto (zł)</label>
                        <input id="edit-rate" type="number" step="0.01" class="form-control" value="${user.hourlyRate || 0}">
                    </div>` : ''}

                    <div class="form-group"><label>Rola</label><select id="edit-role" class="form-control">${roleOptions}</select></div>
                </form>
                
                <div class="modal-footer">
                    <button type="submit" class="btn btn-gradient" form="edit-employee-form">Zapisz Zmiany</button>
                </div>`;
                ui.openModal('main-modal', html);
            },
            editEmployee: (form) => {
                const userId = form.dataset.userId;
                const newName = form.querySelector('#edit-name').value;
                const newPhone = form.querySelector('#edit-phone').value;
                const newPin = form.querySelector('#edit-pin').value;
                const newRole = form.querySelector('#edit-role').value;
                const rateInput = form.querySelector('#edit-rate');

                if (!newName || !newPin.match(/^\d{4}$/)) { ui.showInfoModal("Wprowadź poprawne imię i 4-cyfrowy PIN."); return; }
                
                const users = db.getAllUsers();
                const pinExists = users.some(u => u.pin === newPin && u.id != userId);
                if (pinExists) { ui.showInfoModal("Ten PIN jest już zajęty przez innego pracownika."); return; }

                 const userRef = database.ref(`users/${userId}`); // userId powinien być stringiem
    userRef.once('value', (snapshot) => {
        const user = snapshot.val();
        if (user) {
            const updatedUser = {
                ...user, // Zachowaj istniejące dane, tylko nadpisz zmienione
                name: newName,
                phone: newPhone,
                pin: newPin,
                role: newRole,
                hourlyRate: rateInput ? (parseFloat(rateInput.value) || 0) : user.hourlyRate // Keep old rate if input not present/modified
            };
            userRef.set(updatedUser) // Użyj set, aby nadpisać cały obiekt na tej ścieżce
                .then(() => {
                    eventLogger.log('ADMIN', `Zaktualizowano dane pracownika: ${newName}.`);
                    ui.closeModal('main-modal');
                })
                .catch(error => console.error("Error editing employee:", error));
        }
    });
},
            showUserSummaryModal: (userId) => {
                const user = db.getUsers().find(u => u.id == userId);
                if (!user) return;

                const initialPreset = 'this_month';
                const { startDate: initialStartDate, endDate: initialEndDate } = utils.getDateRangeForPreset(initialPreset);

                const modalHtml = `
                    <div class="modal-header">
                  <h2>Podsumowanie - ${user.name} <span class="user-summary-phone">${user.phone ? `(${user.phone})` : ''}</span></h2>
                        <span class="modal-close" data-modal-id="main-modal">×</span>
                    </div>
                    <div class="modal-body-scrollable">
                        <div class="date-range-selector" data-user-id="${userId}">
                            <button class="btn btn-sm active" data-preset="this_month">Ten miesiąc</button>
                            <button class="btn btn-sm" data-preset="last_month">Zeszły miesiąc</button>
                            <button class="btn btn-sm" data-preset="this_week">Ten tydzień</button>
                            <button class="btn btn-sm" data-preset="last_week">Zeszły tydzień</button>
                            <button class="btn btn-sm" data-preset="custom">Wybierz zakres</button>
                        </div>
                        <div id="custom-date-range-fields" style="display:none; display:flex; gap: 1rem; margin-bottom: 1rem;">
                            <div class="form-group" style="flex:1;"><label>Data od:</label><input type="date" id="summary-from-date" class="form-control" value="${utils.getISODate(initialStartDate)}"></div>
                            <div class="form-group" style="flex:1;"><label>Data do:</label><input type="date" id="summary-to-date" class="form-control" value="${utils.getISODate(initialEndDate)}"></div>
                        </div>
                        <div id="user-summary-content">
                            <p style="text-align:center; padding: 2rem;">Ładowanie danych...</p>
                        </div>
                    </div>
                    <div class="modal-footer" style="justify-content: space-between; align-items: center;">
                        <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                            <button class="btn btn-sm btn-vacation" data-action="show-add-leave-modal-from-summary" data-leave-type="vacation" data-user-id="${userId}"><i class="fa-solid fa-plane-departure"></i> Urlop</button>
                            <button class="btn btn-sm btn-on-demand" data-action="show-add-leave-modal-from-summary" data-leave-type="on_demand" data-user-id="${userId}"><i class="fa-solid fa-phone"></i> UŻ</button>
                            <button class="btn btn-sm btn-l4" data-action="show-add-leave-modal-from-summary" data-leave-type="l4" data-user-id="${userId}"><i class="fa-solid fa-stethoscope"></i> L4</button>
                            <button class="btn btn-sm btn-warning" data-action="show-add-advance-modal-from-summary" data-user-id="${userId}"><i class="fa-solid fa-hand-holding-dollar"></i> Zaliczka</button>
                        </div>
                        <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                            <button class="btn btn-sm btn-secondary" data-action="show-edit-timesheet-modal" data-user-id="${userId}"><i class="fa-solid fa-user-clock"></i> Edytuj Ewidencję</button>
                            <button class="btn btn-sm btn-gradient" data-action="show-comprehensive-report-modal" data-user-id="${userId}"><i class="fa-solid fa-file-invoice"></i> Generuj Raport</button>
                        </div>
                    </div>
                `;
                
                ui.openModal('main-modal', modalHtml, { class: 'modal-lg', zIndex: 2050 });
                
                const modalContent = document.querySelector('#main-modal .modal-content');
                const dateSelector = modalContent.querySelector('.date-range-selector');
                const customFields = modalContent.querySelector('#custom-date-range-fields');
                const fromDateEl = modalContent.querySelector('#summary-from-date');
                const toDateEl = modalContent.querySelector('#summary-to-date');

                const updateSummaryView = () => {
                    const startDate = new Date(fromDateEl.value);
                    const endDate = new Date(toDateEl.value);
                    endDate.setHours(23, 59, 59, 999);
                    appState.currentUserSummary = { userId, startDate, endDate }; // Save current summary context
                    actions.renderUserSummaryData(userId, startDate, endDate);
                };

                dateSelector.addEventListener('click', (e) => {
                    if (e.target.tagName !== 'BUTTON') return;
                    
                    const preset = e.target.dataset.preset;
                    
                    dateSelector.querySelectorAll('button').forEach(btn => btn.classList.remove('active'));
                    e.target.classList.add('active');

                    if (preset === 'custom') {
                        customFields.style.display = 'flex';
                    } else {
                        customFields.style.display = 'none';
                        const { startDate, endDate } = utils.getDateRangeForPreset(preset);
                        fromDateEl.value = utils.getISODate(startDate);
                        toDateEl.value = utils.getISODate(endDate);
                        updateSummaryView();
                    }
                });

                fromDateEl.addEventListener('change', updateSummaryView);
                toDateEl.addEventListener('change', updateSummaryView);

                updateSummaryView();
            },
            getEffectiveWorkedMinutes: (clockInISO, clockOutISO, dateStr) => {
                const companyHours = db.getCompanyHours();
                const [openH, openM] = companyHours.openTime.split(':').map(Number);
                const [closeH, closeM] = companyHours.closeTime.split(':').map(Number);

                let effectiveClockIn = new Date(clockInISO);
                let effectiveClockOut = new Date(clockOutISO);

                const day = new Date(dateStr);
                const companyOpenTime = new Date(day.getFullYear(), day.getMonth(), day.getDate(), openH, openM);
                const companyCloseTime = new Date(day.getFullYear(), day.getMonth(), day.getDate(), closeH, closeM);

                if (effectiveClockIn < companyOpenTime) {
                    effectiveClockIn = companyOpenTime;
                }
                if (effectiveClockOut > companyCloseTime) {
                    effectiveClockOut = companyCloseTime;
                }

                if (effectiveClockIn >= effectiveClockOut) {
                    return 0;
                }

                return (effectiveClockOut - effectiveClockIn) / 60000;
            },
            showEmployeeViewModal: (userId) => {
                const user = db.getUsers().find(u => u.id == userId);
                if (!user) return;

                const { startDate, endDate } = utils.getDateRangeForPreset('this_month');
                let totalWorkedMinutes = 0;
                let totalAdvanceAmount = 0;
                let latenessCount = 0;

                for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                    const dateStr = utils.getISODate(d);
                    const entry = db.getTimesheet().find(e => e.userId == userId && e.clockIn?.startsWith(dateStr));
                    if (entry && entry.clockOut) {
                        totalWorkedMinutes += actions.getEffectiveWorkedMinutes(entry.clockIn, entry.clockOut, dateStr);
                    }
                    const analysis = actions.getWorkdayAnalysis(userId, dateStr);
                    if (analysis.isLate) {
                        latenessCount++;
                    }
                }
                const advances = db.getAdvances().filter(a => a.userId == userId && new Date(a.date) >= startDate && new Date(a.date) <= endDate);
                advances.forEach(a => totalAdvanceAmount += parseFloat(a.amount));
                const year = new Date().getFullYear();
                const onDemandUsed = db.getLeaveRequests().filter(r => r.userId == userId && r.requestType === 'on_demand' && r.status === 'approved' && new Date(r.date).getFullYear() === year).length;
                const vacationUsed = db.getLeaveRequests().filter(r => r.userId == userId && r.requestType === 'vacation' && r.status === 'approved' && new Date(r.date).getFullYear() === year).length;

                const html = `
                    <div class="modal-header">
                        <h2>Panel Pracownika - ${user.name}</h2>
                        <span class="modal-close" data-modal-id="main-modal">×</span>
                    </div>
                    <div class="modal-body-scrollable">
                        <div id="employee-summary-layout" style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem 2.5rem;">
                            <!-- Lewa Kolumna: Podsumowanie miesięczne -->
                            <div>
                                <table class="summary-table">
                                    <tr><td colspan="2" class="summary-section-header">Podsumowanie z bieżącego miesiąca</td></tr>
                                    <tr><td><strong>Przepracowane godziny:</strong></td><td style="text-align:right;">${utils.minutesToHrsMins(totalWorkedMinutes)}</td></tr>
                                    <tr><td><strong>Pobrane zaliczki:</strong></td><td style="text-align:right;">${totalAdvanceAmount.toFixed(2)} zł</td></tr>
                                    <tr><td><strong>Liczba spóźnień:</strong></td><td style="text-align:right;">${latenessCount}</td></tr>
                                </table>
                            </div>
                            <!-- Prawa Kolumna: Limity roczne -->
                            <div>
                                <table class="summary-table">
                                    <tr><td colspan="2" class="summary-section-header">Limity roczne (rok ${year})</td></tr>
                                    <tr><td><strong>Wykorzystany urlop wypoczynkowy:</strong></td><td style="text-align:right;">${vacationUsed} dni</td></tr>
                                    <tr><td><strong>Wykorzystany urlop na żądanie:</strong></td><td style="text-align:right;">${onDemandUsed} z 4 dni</td></tr>
                                </table>
                            </div>
                        </div>
                        
                        <div class="section-divider" style="margin: 1.5rem 0;"></div>

                        <h4 style="font-weight: 600; margin-bottom: 1rem;">Twoje akcje</h4>
                        <div style="display: flex; flex-wrap: wrap; gap: 0.75rem;">
                            <button class="btn btn-vacation" data-action="show-add-leave-modal-from-summary" data-leave-type="vacation" data-user-id="${user.id}">
                                <i class="fa-solid fa-plane-departure"></i> Wniosek o Urlop
                            </button>
                            <button class="btn btn-secondary" data-action="show-schedule-request-modal" data-user-id="${user.id}">
                                <i class="fa-solid fa-file-pen"></i> Inna Prośba
                            </button>
                            <button class="btn btn-secondary" data-action="show-print-user-schedule-modal" data-user-id="${user.id}">
                                <i class="fa-solid fa-print"></i> Drukuj Grafik
                            </button>
                        </div>
                    </div>
                    <div class="modal-footer" style="justify-content: flex-end;">
                        <button class="btn btn-gradient modal-ok-btn">Zamknij</button>
                    </div>
                `;

                ui.openModal('main-modal', html, { class: 'modal-lg' });
            },
            renderUserSummaryData: (userId, startDate, endDate) => {
                let totalWorkedMinutes = 0, overtimeMinutes = 0, latenessCount = 0, totalLatenessMinutes = 0, earlyDepartureCount = 0, totalEarlyDepartureMinutes = 0;
                let vacationDays = 0, onDemandDays = 0, sickDays = 0;
                let totalAdvanceAmount = 0;

                const user = db.getUsers().find(u => u.id == userId);
                if (!user) {
                    document.getElementById('user-summary-content').innerHTML = '<p>Nie znaleziono użytkownika.</p>';
                    return;
                }

                for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                    const dateStr = utils.getISODate(d);
                    const entry = db.getTimesheet().find(e => e.userId == userId && e.clockIn?.startsWith(dateStr));
                    if (entry && entry.clockOut) {
                        const workedMinutes = actions.getEffectiveWorkedMinutes(entry.clockIn, entry.clockOut, dateStr);
                        totalWorkedMinutes += workedMinutes;
                    }
                    const analysis = actions.getWorkdayAnalysis(userId, dateStr);
                    if (analysis.isLate) { latenessCount++; totalLatenessMinutes += analysis.latenessMinutes; }
                    if (analysis.leftEarly) { earlyDepartureCount++; totalEarlyDepartureMinutes += analysis.earlyDepartureMinutes; }
                    if (analysis.overtimeMinutes > 0) { overtimeMinutes += analysis.overtimeMinutes; }

                    const leave = db.getLeaveRequests().find(r => r.userId == userId && r.date === dateStr && r.status === 'approved');
                    if (leave) {
                        if (leave.requestType === 'vacation') vacationDays++;
                        if (leave.requestType === 'on_demand') onDemandDays++;
                        if (leave.requestType === 'l4') sickDays++;
                    }
                }
                const advances = db.getAdvances().filter(a => a.userId == userId && new Date(a.date) >= startDate && new Date(a.date) <= endDate);
                advances.forEach(a => totalAdvanceAmount += parseFloat(a.amount), 0);
                
                const hourlyRate = user.hourlyRate || 0;
                const totalSalary = (totalWorkedMinutes / 60) * hourlyRate;
                const payout = totalSalary - totalAdvanceAmount;

                const pendingRequests = db.getLeaveRequests().filter(r => r.userId == userId && r.status === 'pending' && new Date(r.date) >= startDate && new Date(r.date) <= endDate);
                let requestsHtml = '';
                if (pendingRequests.length > 0) {
                    requestsHtml = `<div style="grid-column: 1 / -1; margin-top: 1rem;">
                        <h4 class="summary-section-header" style="margin-bottom: 0.5rem;">Oczekujące wnioski w wybranym okresie</h4>
                        <table class="summary-table"><tbody>`;
                    pendingRequests.forEach(req => {
                        const leaveTypes = { vacation: 'Urlop', l4: 'Chorobowe', on_demand: 'UŻ' };
                        requestsHtml += `<tr>
                            <td>${utils.formatDate(new Date(req.date))} - ${leaveTypes[req.requestType] || req.requestType}</td>
                            <td style="text-align:right;">
                                <button class="btn btn-sm btn-success" data-action="approve-request-summary" data-req-id="${req.id}"><i class="fa-solid fa-check"></i></button>
                                <button class="btn btn-sm btn-danger" data-action="reject-request-summary" data-req-id="${req.id}"><i class="fa-solid fa-times"></i></button>
                            </td>
                        </tr>`;
                    });
                    requestsHtml += `</tbody></table></div>`;
                }

                const contentEl = document.getElementById('user-summary-content');
                if (!contentEl) return;
                
                contentEl.innerHTML = `
                    <div id="user-summary-layout">
                        <!-- Kolumna 1: Czas pracy -->
                        <div>
                            <table class="summary-table">
                            <tr><td colspan="2" class="summary-section-header">Czas pracy</td></tr>
                            <tr><td><strong>Całkowity czas pracy:</strong></td><td style="text-align:right;">${utils.minutesToHrsMins(totalWorkedMinutes)}</td></tr>
                            <tr><td><strong>Nadgodziny:</strong></td><td style="text-align:right;">${utils.minutesToHrsMins(overtimeMinutes)}</td></tr>
                            <tr><td><strong>Spóźnienia:</strong></td><td style="text-align:right;">${latenessCount} (${totalLatenessMinutes} min)</td></tr>
                            <tr><td><strong>Wcześniejsze wyjścia:</strong></td><td style="text-align:right;">${earlyDepartureCount} (${totalEarlyDepartureMinutes} min)</td></tr>
                            </table>
                        </div>
                        <!-- Kolumna 2: Absencje -->
                        <div>
                            <table class="summary-table">
                                <tr><td colspan="2" class="summary-section-header">Absencje</td></tr>
                                <tr><td>Urlop wypoczynkowy:</td><td style="text-align:right;">${vacationDays} dni</td></tr>
                                <tr><td>Urlop na żądanie (UŻ):</td><td style="text-align:right;">${onDemandDays} dni</td></tr>
                                <tr><td>Zwolnienie lekarskie:</td><td style="text-align:right;">${sickDays} dni</td></tr>
                            </table>
                        </div>
                        <!-- Kolumna 3: Podsumowanie Finansowe -->
                        <div>
                            <div class="summary-financial" style="background: #f5f3ff; border-radius: 12px; padding: 1rem 1.5rem; border: 1px solid var(--primary-color);">
                                <h4 class="summary-section-header" style="padding:0; border:0; margin-bottom: 0.75rem;">Podsumowanie Finansowe</h4>
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                                    <span style="font-size: 0.9rem; font-weight: 500;">Zaliczki:</span>
                                    <span style="font-size: 0.9rem; font-weight: 500;">${totalAdvanceAmount.toFixed(2)} zł</span>
                                </div>
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                                    <span style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 500;">Suma wynagrodzenia (brutto):</span>
                                    <span style="font-weight: 700; font-size: 1.2rem; color: var(--text-primary);"> ${totalSalary.toFixed(2)} zł</span>
                                </div>
                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                    <span style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 500;">Do wypłaty (po zaliczkach):</span>
                                    <span style="font-weight: 700; font-size: 1.2rem; color: var(--success-color);"> ${payout.toFixed(2)} zł</span>
                                </div>
                            </div>
                        </div>
                        ${requestsHtml}
                    </div>
                `;

                const userSummaryLayoutEl = document.getElementById('user-summary-layout');
                if(userSummaryLayoutEl) {
                    userSummaryLayoutEl.style.display = 'grid';
                    userSummaryLayoutEl.style.gridTemplateColumns = '1.2fr 1fr 1fr';
                    userSummaryLayoutEl.style.gap = '0.5rem 2.5rem';
                }
            },
            showAddAdvanceModal: (preselectedUserId = null) => {
                const users = db.getUsers(true);
                const userOptions = users.map(u => `<option value="${u.id}" ${preselectedUserId == u.id ? 'selected' : ''}>${u.name}</option>`).join('');
                const html = `<div class="modal-header"><h2>Dodaj Zaliczkę</h2><span class="modal-close" data-modal-id="main-modal">&times;</span></div>
                <form id="add-advance-form" style="margin-top:1rem;">
                    <div class="form-group"><label for="adv-user">Pracownik:</label><select id="adv-user" class="form-control" required ${preselectedUserId ? 'disabled' : ''}>${userOptions}</select></div>
                    <div class="form-group"><label for="adv-date">Data:</label><input type="date" id="adv-date" value="${utils.getISODate(new Date())}" class="form-control" required></div>
                    <div class="form-group"><label for="adv-amount">Kwota (zł):</label><input type="number" id="adv-amount" step="0.01" class="form-control" required></div>
                    <div class="modal-footer"><button type="submit" class="btn btn-gradient">Dodaj Zaliczkę</button></div>
                </form>`;
                ui.openModal('main-modal', html, { zIndex: 2070 });
            },
            addAdvance: (form) => {
                const userId = form.querySelector('#adv-user').value;
                const date = form.querySelector('#adv-date').value;
                const amount = form.querySelector('#adv-amount').value;
                if(!amount || parseFloat(amount) <= 0) { ui.showInfoModal("Proszę wpisać prawidłową kwotę zaliczki."); return; }
                
                const newAdvance = { id: Date.now(), userId: parseInt(userId), date, amount: parseFloat(amount) };
                database.ref(`advances/${newAdvance.id}`).set(newAdvance)
                    .then(() => {
                        const userName = db.getUsers().find(u => u.id == userId)?.name || "Pracownika";
                        eventLogger.log('ADMIN', `Dodano zaliczkę ${amount} zł dla ${userName}.`);
                        ui.closeModal('main-modal');
                        const summary = appState.currentUserSummary;
                        if (summary.userId) {
                            setTimeout(() => { actions.renderUserSummaryData(summary.userId, summary.startDate, summary.endDate) }, 150);
                        }
                    })
                    .catch(error => console.error("Error adding advance:", error));
            },
            showEditTimesheetModal: (userId) => {
                const user = db.getUsers().find(u => u.id == userId);
                if (!user) return;
            
                const { startDate, endDate } = appState.currentUserSummary;
                const timesheet = db.getTimesheet().filter(e => 
                    e.userId == userId && e.clockIn &&
                    new Date(e.clockIn) >= startDate && 
                    new Date(e.clockIn) <= endDate
                ).sort((a,b) => new Date(b.clockIn) - new Date(a.clockIn));

                const toInputFormat = (iso) => {
                    if (!iso) return '';
                    const d = new Date(iso);
                    // Adjust to local timezone for the datetime-local input
                    const offset = d.getTimezoneOffset() * 60000; // offset in milliseconds
                    const localDate = new Date(d.getTime() - offset);
                    return localDate.toISOString().slice(0, 16);
                };

                let tableRows = timesheet.map(entry => `
                    <tr data-entry-id="${entry.id}">
                        <td><input type="datetime-local" class="form-control" value="${toInputFormat(entry.clockIn)}"></td>
                        <td><input type="datetime-local" class="form-control" value="${toInputFormat(entry.clockOut)}"></td>
                        <td>
                            <button class="btn btn-sm btn-success" data-action="save-timesheet-entry" data-entry-id="${entry.id}"><i class="fa-solid fa-save"></i></button>
                            <button class="btn btn-sm btn-danger" data-action="delete-timesheet-entry" data-entry-id="${entry.id}"><i class="fa-solid fa-trash"></i></button>
                        </td>
                    </tr>
                `).join('');

                const html = `
                    <div class="modal-header"><h2>Edycja ewidencji - ${user.name}</h2><span class="modal-close" data-modal-id="main-modal">&times;</span></div>
                    <div class="modal-body-scrollable">
                        <p>Okres: ${utils.formatDate(startDate)} - ${utils.formatDate(endDate)}</p>
                        <div style="overflow-x:auto;">
                            <table style="min-width: 600px;">
                                <thead><tr><th>Wejście</th><th>Wyjście</th><th>Akcje</th></tr></thead>
                                <tbody id="timesheet-edit-tbody">${tableRows}</tbody>
                            </table>
                        </div>
                        <h4 style="margin-top: 2rem;">Dodaj nowy wpis</h4>
                        <div id="add-new-entry-form" style="display:flex; gap: 1rem; align-items: flex-end;">
                            <div class="form-group" style="flex:1;"><label>Wejście</label><input type="datetime-local" id="new-entry-clock-in" class="form-control"></div>
                            <div class="form-group" style="flex:1;"><label>Wyjście</label><input type="datetime-local" id="new-entry-clock-out" class="form-control"></div>
                            <button class="btn btn-gradient" style="margin-bottom: 1rem;" data-action="add-new-timesheet-entry" data-user-id="${userId}">Dodaj</button>
                        </div>
                    </div>
                    <div class="modal-footer"><button class="btn btn-secondary modal-ok-btn">Gotowe</button></div>
                `;

                ui.openModal('main-modal', html, { class: 'modal-lg', zIndex: 2060 });
            },
            saveTimesheetEntry: (entryId, clockInValue, clockOutValue) => {
                const db = firebaseDatabase || firebase.database();
                const timesheetRef = db.ref(`timesheet/${entryId}`);
                if (clockInValue && clockOutValue) {
                    // Update existing entry
                    timesheetRef.update({
                        clockIn: new Date(clockInValue).toISOString(),
                        clockOut: new Date(clockOutValue).toISOString()
                    })
                    .then(() => {
                        eventLogger.log('ADMIN', `Zmieniono wpis w ewidencji ID: ${entryId}.`);
                        // Re-render will be handled by Firebase listener
                        // Re-fetch data for summary if modal is open
                        if (appState.currentUserSummary.userId) {
                            actions.renderUserSummaryData(appState.currentUserSummary.userId, appState.currentUserSummary.startDate, appState.currentUserSummary.endDate);
                        }
                    })
                    .catch(error => console.error("Error saving timesheet entry:", error));
                } else {
                    // If clockIn/clockOut are cleared, consider it a deletion or invalid state
                    // This could be improved to handle partial updates or explicitly nulling fields
                    ui.showInfoModal("Wpisy czasu pracy muszą mieć obie daty wejścia i wyjścia, lub możesz usunąć wpis.", "Błąd");
                }
            },
            deleteTimesheetEntry: (entryId) => {
                ui.showConfirmModal("Czy na pewno usunąć ten wpis z ewidencji?", () => {
                    const userId = db.getTimesheet().find(e => e.id == entryId)?.userId; // Get userId before deleting from cache
                    const db = firebaseDatabase || firebase.database();
                    db.ref(`timesheet/${entryId}`).remove()
                        .then(() => {
                            eventLogger.log('ADMIN', `Usunięto wpis w ewidencji ID: ${entryId}.`);
                            if (userId) { // Re-open modal if context exists
                                actions.showEditTimesheetModal(userId);
                            }
                            // Re-fetch data for summary if modal is open
                            if (appState.currentUserSummary.userId) {
                                actions.renderUserSummaryData(appState.currentUserSummary.userId, appState.currentUserSummary.startDate, appState.currentUserSummary.endDate);
                            }
                        })
                        .catch(error => console.error("Error deleting timesheet entry:", error));
                });
            },
            addNewTimesheetEntry: (userId, clockInValue, clockOutValue) => {
                if (!clockInValue || !clockOutValue) {
                    ui.showInfoModal("Proszę wypełnić obie daty: wejścia i wyjścia.", "Błąd");
                    return;
                }
                const clockIn = new Date(clockInValue);
                const clockOut = new Date(clockOutValue);
                if (clockIn >= clockOut) {
                    ui.showInfoModal("Data wejścia musi być wcześniejsza niż data wyjścia.", "Błąd");
                    return;
                }
                const newEntry = {
                    id: Date.now(), // Client-side ID, might be overwritten by Firebase push key if using push()
                    userId: parseInt(userId),
                    clockIn: clockIn.toISOString(),
                    clockOut: clockOut.toISOString()
                };
                const db = firebaseDatabase || firebase.database();
                db.ref(`timesheet/${newEntry.id}`).set(newEntry) // Use set with a client-generated ID
                    .then(() => {
                        eventLogger.log('ADMIN', `Dodano nowy wpis w ewidencji dla pracownika ID: ${userId}.`);
                        actions.showEditTimesheetModal(userId); // Re-open modal to refresh
                        // Re-fetch data for summary if modal is open
                        if (appState.currentUserSummary.userId) {
                            actions.renderUserSummaryData(appState.currentUserSummary.userId, appState.currentUserSummary.startDate, appState.currentUserSummary.endDate);
                        }
                    })
                    .catch(error => console.error("Error adding new timesheet entry:", error));
            },
            saveTimesheetEntryAdmin: (entryId, userId, dateStr, clockInTimeStr, clockOutTimeStr) => {
                const db = firebaseDatabase || firebase.database();
                const parsedUserId = parseInt(userId, 10);
                const timesheetRef = db.ref('timesheet');

                // If clockInTimeStr is empty, we assume the user wants to remove the entry for this day
                if (!clockInTimeStr) {
                    const entryToDelete = db.getTimesheet().find(e => e.userId === parsedUserId && utils.getISODate(new Date(e.clockIn)) === dateStr);
                    if (entryToDelete) {
                        db.ref(`timesheet/${entryToDelete.id}`).remove()
                            .then(() => {
                                eventLogger.log('ADMIN', `Usunięto wpis w ewidencji dla pracownika ${db.getUsers().find(u=>u.id===parsedUserId)?.name || 'ID: ' + parsedUserId} (${utils.formatDate(new Date(dateStr))}).`);
                                actions.renderTimesheetManagementPanel(); // Trigger re-render
                            })
                            .catch(error => console.error("Error deleting timesheet entry (admin):", error));
                    }
                    return; // Exit after processing deletion or no-op
                }

                const fullClockInDate = new Date(`${dateStr}T${clockInTimeStr}`);
                let fullClockOutDate = null;

                if (clockOutTimeStr) {
                    fullClockOutDate = new Date(`${dateStr}T${clockOutTimeStr}`);
                    if (fullClockOutDate <= fullClockInDate) {
                        ui.showInfoModal("Godzina wyjścia musi być późniejsza niż godzina wejścia.", "Błąd");
                        actions.renderTimesheetManagementPanel();
                        return;
                    }
                }
                
                if (isNaN(fullClockInDate.getTime()) || (fullClockOutDate !== null && isNaN(fullClockOutDate.getTime()))) {
                    ui.showInfoModal("Nieprawidłowy format czasu. Użyj HH:MM.", "Błąd (parsowanie daty)");
                    actions.renderTimesheetManagementPanel();
                    return;
                }

                const existingEntry = db.getTimesheet().find(e => e.userId === parsedUserId && utils.getISODate(new Date(e.clockIn)) === dateStr);
                
                const entryData = {
                    userId: parsedUserId,
                    clockIn: fullClockInDate.toISOString(),
                    clockOut: fullClockOutDate ? fullClockOutDate.toISOString() : null
                };

                let firebasePromise;
                if (existingEntry) {
                    entryData.id = existingEntry.id; // Keep original client-side ID for update
                    firebasePromise = db.ref(`timesheet/${existingEntry.id}`).set(entryData);
                    eventLogger.log('ADMIN', `Zmieniono wpis w ewidencji dla pracownika ${db.getUsers().find(u=>u.id===parsedUserId)?.name || 'ID: ' + parsedUserId} (${utils.formatDate(new Date(dateStr))}).`);
                } else {
                    entryData.id = Date.now(); // Generate new client-side ID for new entry
                    firebasePromise = db.ref(`timesheet/${entryData.id}`).set(entryData);
                    eventLogger.log('ADMIN', `Dodano nowy wpis w ewidencji dla pracownika ${db.getUsers().find(u=>u.id===parsedUserId)?.name || 'ID: ' + parsedUserId} (${utils.formatDate(new Date(dateStr))}).`);
                }

                firebasePromise
                    .then(() => {
                        actions.renderTimesheetManagementPanel(); // Trigger re-render
                    })
                    .catch(error => console.error("Error saving timesheet entry (admin):", error));
            },
            deleteTimesheetEntryAdmin: (entryId, userId) => {
                if (!entryId) {
                    actions.renderTimesheetManagementPanel();
                    return;
                }
                ui.showConfirmModal("Czy na pewno usunąć ten wpis z ewidencji?", () => {
                    const db = firebaseDatabase || firebase.database();
                    db.ref(`timesheet/${entryId}`).remove()
                        .then(() => {
                            eventLogger.log('ADMIN', `Usunięto wpis w ewidencji ID: ${entryId}.`);
                            actions.renderTimesheetManagementPanel();
                        })
                        .catch(error => console.error("Error deleting timesheet entry (admin):", error));
                });
            },
            addNewTimesheetEntryAdmin: (form) => {
                const userId = form.querySelector('#modal-timesheet-user-select').value;
                const date = form.querySelector('#modal-new-entry-date').value;
                const clockIn = form.querySelector('#modal-new-entry-clock-in').value;
                const clockOut = form.querySelector('#modal-new-entry-clock-out').value;

                actions.saveTimesheetEntryAdmin(null, userId, date, clockIn, clockOut);
                ui.closeModal('main-modal');
            },
            showAddTimesheetEntryModal: () => {
                const users = db.getUsers(true);
                const userOptions = users.length > 0 
                    ? users.map(user => `<option value="${user.id}">${user.name}</option>`).join('') 
                    : '<option value="">Brak pracowników</option>';
                
                const selectedUserId = document.getElementById('timesheet-user-select')?.value || (users.length > 0 ? users[0].id : '');
                const today = new Date();
                const todayStr = today.toISOString().split('T')[0];
                
                const html = `
                    <div class="modal-header">
                        <h2>Dodaj nowy wpis w ewidencji</h2>
                        <span class="modal-close" data-modal-id="main-modal">×</span>
                    </div>
                    <form id="add-timesheet-entry-modal-form">
                        <div class="form-group">
                            <label for="modal-timesheet-user-select">Pracownik:</label>
                            <select id="modal-timesheet-user-select" class="form-control" required>
                                ${userOptions}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="modal-new-entry-date">Data:</label>
                            <input type="date" id="modal-new-entry-date" class="form-control" value="${todayStr}" required>
                        </div>
                        <div class="form-group">
                            <label for="modal-new-entry-clock-in">Godzina wejścia:</label>
                            <input type="time" id="modal-new-entry-clock-in" class="form-control" required>
                        </div>
                        <div class="form-group">
                            <label for="modal-new-entry-clock-out">Godzina wyjścia:</label>
                            <input type="time" id="modal-new-entry-clock-out" class="form-control" required>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-action="close-modal">Anuluj</button>
                            <button type="submit" class="btn btn-gradient">
                                <i class="fa-solid fa-save"></i> Zapisz
                            </button>
                        </div>
                    </form>
                `;
                
                ui.openModal('main-modal', html, { class: 'modal-lg', zIndex: 2060 });
                
                if (selectedUserId) {
                    const selectEl = document.getElementById('modal-timesheet-user-select');
                    if (selectEl) selectEl.value = selectedUserId;
                }
            },
            renderAdminTimesheet: () => {
                const container = document.getElementById('admin-section-timesheet');
                if (!container) {
                    console.error('Element admin-section-timesheet nie został znaleziony!');
                    return;
                }
                try {
                    const users = db.getUsers(true);
                    const userOptions = users.length > 0 ? users.map(user => `<option value="${user.id}">${user.name}</option>`).join('') : '<option value="">Brak pracowników</option>';

                    const now = new Date();
                    const currentMonth = now.getMonth();
                    const currentYear = now.getFullYear();
                    const monthNames = ["Styczeń", "Luty", "Marzec", "Kwiecień", "Maj", "Czerwiec", "Lipiec", "Sierpień", "Wrzesień", "Październik", "Listopad", "Grudzień"];

                    const monthOptions = monthNames.map((name, index) =>
                        `<option value="${index}" ${index === currentMonth ? 'selected' : ''}>${name}</option>`
                    ).join('');

                    const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i)
                        .map(year => `<option value="${year}" ${year === currentYear ? 'selected' : ''}>${year}</option>`)
                        .join('');

                    const html = `
                    <div class="timesheet-filters-and-add-button">
                        <div class="form-group"><label for="timesheet-user-select">Pracownik:</label>
                            <select id="timesheet-user-select" class="form-control">${userOptions}</select>
                        </div>
                        <div class="form-group"><label for="timesheet-month-select">Miesiąc:</label>
                            <select id="timesheet-month-select" class="form-control">${monthOptions}</select>
                        </div>
                        <div class="form-group"><label for="timesheet-year-select">Rok:</label>
                            <select id="timesheet-year-select" class="form-control">${yearOptions}</select>
                        </div>
                        <button class="btn btn-gradient" data-action="show-add-timesheet-entry-modal" type="button">
                            <i class="fa-solid fa-plus"></i> Dodaj wpis
                        </button>
                    </div>

                    <div class="timesheet-mode-toggle">
                        <button class="btn btn-sm ${appState.timesheetDisplayMode === 'view' ? 'active' : ''}" data-action="set-timesheet-display-mode" data-mode="view">
                            <i class="fa-solid fa-eye"></i> Widok
                        </button>
                        <button class="btn btn-sm ${appState.timesheetDisplayMode === 'edit' ? 'active' : ''}" data-action="set-timesheet-display-mode" data-mode="edit">
                            <i class="fa-solid fa-pen-to-square"></i> Edycja
                        </button>
                    </div>

                    <div style="overflow-x:auto; border: 1px solid var(--border-color); border-radius: var(--border-radius); background: var(--surface-color);">
                        <table style="min-width: 800px; width: 100%; border-collapse: collapse;">
                            <thead>
                                <tr style="background-color: var(--bg-accent-light);">
                                    <th style="width: 100px; padding: 1rem; text-align: left; font-weight: 600; border-bottom: 2px solid var(--border-color);">Data</th>
                                    <th style="width: 120px; padding: 1rem; text-align: left; font-weight: 600; border-bottom: 2px solid var(--border-color);">Dzień tygodnia</th>
                                    <th style="width: 150px; padding: 1rem; text-align: left; font-weight: 600; border-bottom: 2px solid var(--border-color);">Wejście</th>
                                    <th style="width: 150px; padding: 1rem; text-align: left; font-weight: 600; border-bottom: 2px solid var(--border-color);">Wyjście</th>
                                    <th style="width: 120px; padding: 1rem; text-align: left; font-weight: 600; border-bottom: 2px solid var(--border-color);">Przepracowano</th>
                                    <th style="padding: 1rem; text-align: left; font-weight: 600; border-bottom: 2px solid var(--border-color);">Akcje</th>
                                </tr>
                            </thead>
                            <tbody id="timesheet-management-tbody">
                            </tbody>
                        </table>
                    </div>
                `;
                    container.innerHTML = html;

                    if (users.length > 0) {
                        const selectEl = document.getElementById('timesheet-user-select');
                        if (selectEl) selectEl.value = users[0].id;
                    }
                    actions.renderTimesheetManagementPanel();
                } catch (error) {
                    console.error('Błąd podczas renderowania ewidencji czasu pracy:', error);
                    container.innerHTML = `<div class="admin-section-header"><h3>Ewidencja Czasu Pracy</h3></div><p style="color: var(--danger-color);">Błąd podczas ładowania danych: ${error.message}</p>`;
                }
            },
            showPrintUserScheduleModal: (userId) => {
                const user = db.getUsers().find(u => u.id == userId);
                if (!user) return;
                
                const now = new Date();
                const currentYear = now.getFullYear();
                const currentMonth = now.getMonth();

                const monthNames = ["Styczeń", "Luty", "Marzec", "Kwiecień", "Maj", "Czerwiec", "Lipiec", "Sierpień", "Wrzesień", "Październik", "Listopad", "Grudzień"];
                
                const monthOptions = monthNames.map((name, index) => 
                    `<option value="${index}" ${index === currentMonth ? 'selected' : ''}>${name}</option>`
                ).join('');

                const yearOptions = [currentYear - 1, currentYear, currentYear + 1].map(year => 
                    `<option value="${year}" ${year === currentYear ? 'selected' : ''}>${year}</option>`
                ).join('');

                const html = `
                    <div class="modal-header"><h2>Drukuj grafik dla ${user.name}</h2><span class="modal-close" data-modal-id="main-modal">×</span></div>
                    <div class="form-group" style="margin-top:1rem; display: flex; gap: 1rem;">
                        <div style="flex: 2;">
                            <label for="print-month-select">Miesiąc:</label>
                            <select id="print-month-select" class="form-control">${monthOptions}</select>
                        </div>
                        <div style="flex: 1;">
                            <label for="print-year-select">Rok:</label>
                            <select id="print-year-select" class="form-control">${yearOptions}</select>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-gradient" data-action="print-user-schedule" data-user-id="${userId}">Drukuj</button>
                    </div>`;
                ui.openModal('main-modal', html, { zIndex: 2040 });
            },
            addGeneralRequest: (form) => {
                const userId = parseInt(form.dataset.userId, 10);
                const newRequest = {
                    id: Date.now(),
                    userId: userId,
                    date: form.querySelector('#req-date').value || null, // Optional date
                    requestType: form.querySelector('#req-type').value,
                    details: form.querySelector('#req-details').value,
                    status: 'pending',
                    submittedAt: new Date().toISOString()
                };

                database.ref(`generalRequests/${newRequest.id}`).set(newRequest)
                    .then(() => {
                        eventLogger.log('REQUEST', `Pracownik (ID: ${userId}) złożył nową prośbę grafikową.`);
                        ui.closeModal('main-modal');
                        ui.showInfoModal("Twoja prośba została wysłana do przełożonego.", "Wysłano!");
                        // actions.renderAdminRequestsAndSchedule will be triggered by Firebase listener
                    })
                    .catch(error => console.error("Error adding general request:", error));
            },
            printUserSchedule: (userId, startDate, endDate) => {
                const user = db.getUsers().find(u => u.id == userId);
                if (!user || !startDate || !endDate) return;

                const daysInRange = [];
                for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                    daysInRange.push(new Date(d));
                }
                const { dayInfo } = holidayUtils.getLongWeekendInfo(daysInRange);
                const publicHolidays = holidayUtils.getHolidays(startDate.getFullYear());

                let tableRows = '';
                for (const d of daysInRange) {
                    const dateStr = utils.getISODate(d);
                    let shiftInfo = '<span>Wolne</span>';
                    let hoursInfo = '---';

                    const dayOfWeek = d.getDay();
                    let rowClass = '';
                    let eventText = '';

                    if (dayOfWeek === 0 || dayOfWeek === 6) {
                        rowClass = 'weekend-row';
                    }

                    const holiday = publicHolidays.find(h => `${h.year}-${h.date}` === dateStr);
                    if (holiday) {
                        rowClass = 'holiday-row';
                        eventText = `<strong>${holiday.name}</strong>`;
                    }

                    const userLeave = db.getLeaveRequests().find(l => l.userId == user.id && l.date === dateStr && l.status === 'approved');
                    if (userLeave) {
                        rowClass = 'holiday-row';
                        const leaveTypes = { vacation: 'Urlop Wypoczynkowy', l4: 'Zwolnienie L4', on_demand: 'Urlop na Żądanie' };
                        eventText = `<em>${leaveTypes[userLeave.requestType] || userLeave.requestType}</em>`;
                    }
                    
                    if (!eventText) {
                        const userShiftId = db.getSchedule()[dateStr]?.[user.id];
                        if (userShiftId) {
                            const shift = db.getShifts()[userShiftId];
                            if(shift) {
                                shiftInfo = `${shift.name} (${shift.time})`;
                            }
                        }
                    } else {
                        shiftInfo = eventText;
                    }
                    
                    const entry = db.getTimesheet().find(e => e.userId == userId && e.clockIn?.startsWith(dateStr));
                    if (entry && entry.clockOut) {
                        hoursInfo = `${utils.formatTime(entry.clockIn)} - ${utils.formatTime(entry.clockOut)}`;
                    }

                    if (dayInfo[dateStr]?.isLongWeekend && (holiday || dayOfWeek === 0 || dayOfWeek === 6)) {
                        shiftInfo += ` <small class="long-weekend-marker">(długi weekend)</small>`;
                    }

                    tableRows += `<tr class="${rowClass}">
                        <td>${utils.formatDate(d)}</td>
                        <td>${d.toLocaleDateString('pl-PL', {weekday: 'long'})}</td>
                        <td>${shiftInfo}</td>
                        <td>${hoursInfo}</td>
                    </tr>`;
                }
                
                const printStyles = `
                    <style>
            body { zoom: 0.6; } /* Adjusted zoom for print */

                        @page { 
                            size: A4 portrait; 
                            margin: 1.5cm 1cm;
                        }
                        body { 
                            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; 
                            font-size: 8.5pt; 
                            color: #333;
                        }
                        .print-header { text-align: center; margin-bottom: 1.5rem; }
                        .print-header h1 { 
                            font-size: 16pt; 
                            margin: 0; 
                            font-weight: 600;
                        }
                        .print-header h2 { 
                            font-size: 11pt; 
                            margin: 5px 0 0 0; 
                            font-weight: 400; 
                            color: #555;
                        }
                        table { 
                            width: 100%; 
                            border-collapse: collapse; 
                            margin-top: 1rem;
                        }
                        th, td { 
                            padding: 4px 6px; 
                            text-align: left; 
                            border: 1px solid #ddd; 
                            vertical-align: middle;
                            line-height: 1.3;
                        }
                        thead tr { 
                            background-color: #e9ecef; 
                            font-weight: 600;
                            color: #000;
                        }
                        thead th {
                            border-color: #adb5bd;
                        }
                        .weekend-row { background-color: #f1f3f5; }
                        .holiday-row { background-color: #e9ecef; font-style: italic; }
                        .holiday-row strong { font-style: normal; font-weight: 600; }
                        .long-weekend-marker { color: #888; font-style: italic; }
                        @media print {
                            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                            .no-print { display: none; }
                        }
        .modal-body-scrollable {
            flex: 1;
            overflow-y: auto;
            padding-right: 10px;
            margin-top: 1rem;
            min-height: 0;
        }
        .summary-section-header { font-weight: 600 !important; color: var(--primary-color); font-size: 0.95rem !important; padding: 0.5rem 0.5rem 0.3rem !important; }                </style>
                `;
                
                const printContent = `
    <!DOCTYPE html><html lang="pl"><head><meta charset="UTF-8"><title>Grafik Pracy - ${user.name}</title>${printStyles}</head>
    <body>
        <div class="print-container"> {/* DODANA KLASA */}
            <h1>Grafik Pracy</h1>
            <h2>${user.name} | ${utils.formatDate(startDate)} - ${utils.formatDate(endDate)}</h2>
            <table>
                <thead>
                    <tr>
                        <th style="width: 15%;">Data</th>
                        <th style="width: 20%;">Dzień tygodnia</th>
                        <th style="width: 45%;">Zmiana / Zdarzenie</th> {/* Ustawienie szerokości */}
                        <th style="width: 20%;">Godziny pracy</th> {/* Ustawienie szerokości */}
                    </tr>
                </thead>
                <tbody>${tableRows}</tbody>
            </table>
            <button class="no-print" onclick="window.print()" style="margin-top:2rem; padding: 10px 20px;">Drukuj</button>
        </div>
    </body></html>
`;
                
                const printWindow = window.open('', '_blank');
                printWindow.document.write(printContent);
                printWindow.document.close();
            },
            generateComprehensiveReport: (userId, startDateStr, endDateStr) => {
                const user = db.getUsers().find(u => u.id == userId);
                if (!user || !startDateStr || !endDateStr) return;
                const startDate = new Date(startDateStr);
                const endDate = new Date(endDateStr);

                const leaveTypes = { 
                    vacation: { text: 'Urlop Wypoczynkowy', color: '#b91c1c' }, 
                    l4: { text: 'Zwolnienie lekarskie (L4)', color: '#0284c7' }, 
                    on_demand: { text: 'Urlop na żądanie (UŻ)', color: '#c2410c' }
                };
                
                let tableRows = '';
                let totalWorkedMinutes = 0, totalOvertimeMinutes = 0, totalLatenessMinutes = 0;
                let vacationDays = 0, onDemandDays = 0, sickDays = 0;

                for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                    const dateStr = utils.getISODate(d);
                    let scheduleInfo = '<span style="color: #888;">Wolne</span>';
                    let rcpInfo = '---';
                    let workedTimeInfo = '---';
                    let overtimeInfo = '---';
                    let comments = [];

                    const userLeave = db.getLeaveRequests().find(l => l.userId == user.id && l.date === dateStr && l.status === 'approved');
                    const userShiftId = db.getSchedule()[dateStr]?.[user.id];
                    const shift = userShiftId ? db.getShifts()[userShiftId] : null;
                    const entry = db.getTimesheet().find(e => e.userId == user.id && e.clockIn?.startsWith(dateStr));
                    const analysis = actions.getWorkdayAnalysis(userId, dateStr);

                    if (userLeave) {
                        const type = leaveTypes[userLeave.requestType] || { text: userLeave.requestType, color: '#64748b' };
                        scheduleInfo = `<strong style="color: ${type.color};">${type.text}</strong>`;
                        if (userLeave.requestType === 'vacation') vacationDays++;
                        if (userLeave.requestType === 'on_demand') onDemandDays++;
                        if (userLeave.requestType === 'l4') sickDays++;
                    } else if (shift) {
                        scheduleInfo = `${shift.name} (${shift.time})`;
                    }

                    if (entry && entry.clockOut) {
                        const workedMinutes = actions.getEffectiveWorkedMinutes(entry.clockIn, entry.clockOut, dateStr);
                        totalWorkedMinutes += workedMinutes;
                        rcpInfo = `${utils.formatTime(entry.clockIn)} - ${utils.formatTime(entry.clockOut)}`;
                        workedTimeInfo = utils.minutesToHrsMins(workedMinutes);
                    }

                    if (analysis.isLate) {
                        comments.push(`Spóźnienie: ${analysis.latenessMinutes} min`);
                        totalLatenessMinutes += analysis.latenessMinutes;
                    }
                    if (analysis.leftEarly) {
                        comments.push(`Wcześniejsze wyjście: ${analysis.earlyDepartureMinutes} min`);
                    }
                    if (analysis.overtimeMinutes > 0) {
                        overtimeInfo = utils.minutesToHrsMins(analysis.overtimeMinutes);
                        totalOvertimeMinutes += analysis.overtimeMinutes;
                    }

                    const dayClass = ([0, 6].includes(d.getDay()) || userLeave) ? 'non-work-day' : '';

                    tableRows += `<tr class="${dayClass}">
                        <td>${utils.formatDate(d)}</td>
                        <td>${d.toLocaleDateString('pl-PL', {weekday: 'long'})}</td>
                        <td>${scheduleInfo}</td>
                        <td>${rcpInfo}</td>
                        <td>${workedTimeInfo}</td>
                        <td>${overtimeInfo}</td>
                        <td>${comments.join(', ')}</td>
                    </tr>`;
                }

                const advances = db.getAdvances().filter(a => a.userId == userId && new Date(a.date) >= startDate && new Date(a.date) <= endDate);
                const totalAdvanceAmount = advances.reduce((sum, a) => sum + parseFloat(a.amount), 0);
                
                const printStyles = `
                    <style>
                        @page { size: A4 portrait; margin: 1.5cm; }
                        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: 9pt; }
                        .report-container { width: 100%; margin: auto; }
                        h1, h2, h3 { color: #333; border-bottom: 2px solid #eee; padding-bottom: 5px; margin-bottom: 1rem;}
                        h1 { font-size: 16pt; } h2 { font-size: 13pt; }
                        table { width: 100%; border-collapse: collapse; margin-top: 1rem;}
                        th, td { padding: 4px 5px; text-align: left; border: 1px solid #ddd; vertical-align: top; }
                        thead tr { background-color: #f2f2f2; font-weight: bold; }
                        .non-work-day { background-color: #f9f9f9; color: #777; }
                        .summary-section { margin-top: 2rem; display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; border-top: 2px solid #ccc; padding-top: 1rem; page-break-inside: avoid; }
                        .summary-box { padding: 0.8rem; background: #f8f8f8; border-radius: 8px; }
                        .summary-box strong { display: block; margin-bottom: 0.5rem; color: #555; font-size: 9pt; }
                        .summary-box span { font-size: 1.1em; font-weight: bold; color: #000; }
                        @media print {
                            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                            .no-print { display: none; }
                        }
                    </style>
                `;
                
               const printContent = `
    <!DOCTYPE html><html lang="pl"><head><meta charset="UTF-8"><title>Ewidencja Czasu Pracy - ${user.name}</title>${printStyles}</head>
    <body>
        <div class="report-container"> {/* DODANA KLASA */}
            <h3>Pracownik: ${user.name}</h3>
            <h3>Okres: ${utils.formatDate(startDate)} - ${utils.formatDate(endDate)}</h3>
            <table>
                <thead>
                    <tr>
                        <th>Data</th><th>Dzień</th><th>Grafik</th>
                        <th>RCP</th><th>Czas pracy</th><th>Nadgodziny</th><th>Uwagi</th>
                    </tr>
                </thead>
                <tbody>${tableRows}</tbody>
            </table>
            <div class="summary-section">
                <div class="summary-box"><strong>Łączny czas pracy</strong><span>${utils.minutesToHrsMins(totalWorkedMinutes)}</span></div>
                <div class="summary-box"><strong>Łączne nadgodziny</strong><span>${utils.minutesToHrsMins(totalOvertimeMinutes)}</span></div>
                <div class="summary-box"><strong>Absencje</strong>
                    <span>Urlop: ${vacationDays} dni<br>UŻ: ${onDemandDays} dni<br>L4: ${sickDays} dni</span>
                </div>
                <div class="summary-box"><strong>Zaliczki w okresie</strong><span>${totalAdvanceAmount.toFixed(2)} zł</span></div>
            </div>
        </div>
        <button class="no-print" onclick="window.print()" style="margin-top:2rem; padding: 10px 20px;">Drukuj</button>
    </body></html>`;

                const printWindow = window.open('', '_blank');
                printWindow.document.write(printContent);
                printWindow.document.close();
            },
            showComprehensiveReportModal: (userId) => {
                const user = db.getUsers().find(u => u.id == userId);
                if (!user) return;

                const now = new Date();
                let monthButtonsHtml = '';
                
                for (let i = 0; i < 4; i++) {
                    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
                    const monthName = date.toLocaleDateString('pl-PL', { month: 'long' });
                    const year = date.getFullYear();
                    const monthValue = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
                    monthButtonsHtml += `<button class="btn btn-sm ${i === 0 ? 'active' : ''}" data-preset-month="${monthValue}">${monthName} ${year}</button>`;
                }
                monthButtonsHtml += `<button class="btn btn-sm" data-preset-month="custom">Własny zakres</button>`;

                const { startDate, endDate } = utils.getDateRangeForPreset('this_month');

                const html = `
                    <div class="modal-header"><h2>Generuj Ewidencję dla ${user.name}</h2><span class="modal-close" data-modal-id="main-modal">×</span></div>
                    <p>Wybierz okres do wygenerowania raportu.</p>
                    <div class="report-presets" style="display:flex; flex-wrap:wrap; gap:0.5rem; margin: 1rem 0;">
                        ${monthButtonsHtml}
                    </div>
                    <div class="report-custom-range" style="display:none; gap: 1rem; margin-bottom: 1rem;">
                        <div class="form-group" style="flex:1;"><label>Data od:</label><input type="date" id="report-from-date" class="form-control" value="${utils.getISODate(startDate)}" required></div>
                        <div class="form-group" style="flex:1;"><label>Data do:</label><input type="date" id="report-to-date" class="form-control" value="${utils.getISODate(endDate)}" required></div>
                    </div>
                    <div class="modal-footer"><button class="btn btn-gradient" data-action="generate-comprehensive-report" data-user-id="${userId}">Generuj</button></div>
                `;
                ui.openModal('main-modal', html, { zIndex: 2080 });

                const modalContent = document.querySelector('#main-modal .modal-content');
                const presetsContainer = modalContent.querySelector('.report-presets');
                const customRangeContainer = modalContent.querySelector('.report-custom-range');
                const fromDateEl = modalContent.querySelector('#report-from-date');
                const toDateEl = modalContent.querySelector('#report-to-date');

                presetsContainer.addEventListener('click', e => {
                    if (e.target.tagName !== 'BUTTON') return;

                    presetsContainer.querySelectorAll('button').forEach(btn => btn.classList.remove('active'));
                    e.target.classList.add('active');

                    const presetMonth = e.target.dataset.presetMonth;

                    if (presetMonth === 'custom') {
                        customRangeContainer.style.display = 'flex';
                    } else {
                        customRangeContainer.style.display = 'none';
                        const [year, month] = presetMonth.split('-').map(Number);
                        const firstDay = new Date(year, month - 1, 1);
                        const lastDay = new Date(year, month, 0);
                        fromDateEl.value = utils.getISODate(firstDay);
                        toDateEl.value = utils.getISODate(lastDay);
                    }
                });
            },
            showSchedulePreviewModal: () => {
                const { startDate, endDate } = utils.getDateRangeForPreset('this_month');
                const html = `<div class="modal-header"><h2>Drukuj Grafik Zbiorczy</h2><span class="modal-close" data-modal-id="main-modal">&times;</span></div>
                <p>Wybierz zakres dat do wydruku.</p>
                <div class="form-group" style="margin-top:1rem;"><label for="print-full-from-date">Data od:</label><input type="date" id="print-full-from-date" class="form-control" value="${utils.getISODate(startDate)}" required></div>
                <div class="form-group"><label for="print-full-to-date">Data do:</label><input type="date" id="print-full-to-date" class="form-control" value="${utils.getISODate(endDate)}" required></div>
                <div class="modal-footer"><button class="btn btn-gradient" data-action="print-full-schedule">Drukuj</button></div>`;
                ui.openModal('main-modal', html, { zIndex: 2040 });
            },
            printFullSchedule: (startDateStr, endDateStr) => {
                if (!startDateStr || !endDateStr) return;
                const startDate = new Date(startDateStr);
                const endDate = new Date(endDateStr);
                const users = db.getUsers(true);
                const shifts = db.getShifts();
                const leaveRequests = db.getLeaveRequests();
                const schedule = db.getSchedule();

                let dates = [];
                for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
                    dates.push(new Date(d));
                }

                const headerRow = dates.map(d => `<th>${d.getDate()}<br><span class="day-name">${d.toLocaleDateString('pl-PL', { weekday: 'short' })}</span></th>`).join('');
                
                const bodyRows = users.map(user => {
                    const cells = dates.map(d => {
                        const dateStr = utils.getISODate(d);
                        const dayOfWeek = d.getDay();
                        let content = '';
                        let cellClass = (dayOfWeek === 0 || dayOfWeek === 6) ? 'weekend-cell' : '';
                        
                        const leave = leaveRequests.find(r => r.userId == user.id && r.date === dateStr && r.status === 'approved');
                        if (leave) {
                            cellClass += ` leave-cell ${leave.requestType}`;
                            const leaveTypes = { vacation: 'U', on_demand: 'UŻ', l4: 'L4' };
                            content = `<strong>${leaveTypes[leave.requestType] || '?'}</strong>`;
                        } else {
                            const shiftId = schedule[dateStr]?.[user.id];
                            if (shiftId && shifts[shiftId]) {
                                content = `<div class="shift-name" style="background-color: ${shifts[shiftId].color};">${shifts[shiftId].name}</div>`;
                                const analysis = actions.getWorkdayAnalysis(user.id, dateStr);
                                if (analysis.isLate) content += '<div class="indicator late" title="Spóźnienie"></div>';
                                if (analysis.leftEarly) content += '<div class="indicator early" title="Wcześniejsze wyjście"></div>';
                                if (analysis.overtimeMinutes > 0) content += '<div class="indicator overtime" title="Nadgodziny"></div>';
                            }
                        }
                        return `<td class="${cellClass}">${content}</td>`;
                    }).join('');
                    return `<tr><td class="user-name-cell">${user.name}</td>${cells}</tr>`;
                }).join('');

                const printStyles = `
                    <style>
                        @page { size: A4 landscape; margin: 1cm; }
                        body { font-family: sans-serif; font-size: 8pt; }
                        .print-container { width: 100%; }
                        h1 { text-align: center; font-size: 14pt; margin-bottom: 5px; }
                        h2 { text-align: center; font-size: 11pt; font-weight: normal; margin-top: 0; margin-bottom: 15px; }
                        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
                        th, td { border: 1px solid #ccc; text-align: center; padding: 2px; height: 40px; vertical-align: middle; }
                        th { background-color: #f2f2f2; font-size: 7pt; }
                        th .day-name { font-weight: normal; }
                        .user-name-cell { text-align: left; font-weight: bold; padding-left: 5px; width: 120px; font-size: 9pt;}
                        .weekend-cell { background-color: #f8f8f8; }
                        .leave-cell.vacation { background-color: #fee2e2; }
                        .leave-cell.l4 { background-color: #e0f2fe; }
                        .leave-cell.on_demand { background-color: #ffedd5; }
                        .shift-name { color: white; border-radius: 4px; padding: 3px 0; font-size: 8pt; font-weight: bold; line-height: 1.2; }
                        .indicator { width: 8px; height: 8px; border-radius: 50%; display: inline-block; margin: 1px; border: 1px solid #fff; }
                        .indicator.late { background-color: #dc2626; } /* Red */
                        .indicator.early { background-color: #f59e0b; } /* Amber */
                        .indicator.overtime { background-color: #16a34a; } /* Green */
                        @media print { .no-print { display: none; } }
                    </style>`;

               const printContent = `
    <!DOCTYPE html><html lang="pl"><head><meta charset="UTF-8"><title>Grafik Zbiorczy</title>${printStyles}</head>
    <body>
        <div class="print-container full-schedule"> {/* DODANA KLASA */}
            <h1>Grafik Pracy</h1>
            <h2>Okres: ${utils.formatDate(startDate)} - ${utils.formatDate(endDate)}</h2>
            <table>
                <thead><tr><th class="user-name-cell">Pracownik</th>${headerRow}</tr></thead>
                <tbody>${bodyRows}</tbody>
            </table>
        </div>
        <button class="no-print" onclick="window.print()" style="position:fixed; top:10px; right:10px; padding:8px 12px;">Drukuj</button>
    </body></html>`;
                
                const printWindow = window.open('', '_blank');
                printWindow.document.write(printContent);
                printWindow.document.close();
            }
        };

        ui.attachEventListeners = () => {
            const fullscreenBtn = document.getElementById('fullscreen-btn');
            const fullscreenIcon = fullscreenBtn.querySelector('i');

            const updateFullscreenIcon = () => {
                if (fullscreenHelpers.isCurrentlyFullscreen()) {
                    fullscreenIcon.classList.remove('fa-expand');
                    fullscreenIcon.classList.add('fa-compress');
                    fullscreenBtn.title = 'Wyjdź z pełnego ekranu';
                } else {
                    fullscreenIcon.classList.remove('fa-compress');
                    fullscreenIcon.classList.add('fa-expand');
                    fullscreenBtn.title = 'Pełny ekran';
                }
            };

            fullscreenBtn.addEventListener('click', () => {
                if (!fullscreenHelpers.isCurrentlyFullscreen()) {
                    fullscreenHelpers.request(document.documentElement);
                } else {
                    fullscreenHelpers.exit();
                }
            });

            document.addEventListener('fullscreenchange', updateFullscreenIcon);
            document.addEventListener('webkitfullscreenchange', updateFullscreenIcon);
            document.addEventListener('mozfullscreenchange', updateFullscreenIcon);
            document.addEventListener('MSFullscreenChange', updateFullscreenIcon);

            updateFullscreenIcon();

            document.body.addEventListener('click', e => {
                const numpadKey = e.target.closest('.numpad-key');
                if (numpadKey) {
                    const key = numpadKey.dataset.key;
                    if (!pinInputEl) return;

                    const errorEl = document.getElementById('pin-error');
                    if (errorEl) errorEl.textContent = '';
                    pinInputEl.style.borderColor = 'var(--border-color)';

                    const updateMaskedPinDisplay = () => {
                        pinInputEl.value = '•'.repeat(currentMaskedPinValue.length);
                    };

                    switch (key) {
                        case 'clear':
                            currentMaskedPinValue = '';
                            break;
                        case 'backspace':
                            currentMaskedPinValue = currentMaskedPinValue.slice(0, -1);
                            break;
                        default:
                            if (currentMaskedPinValue.length < 4) {
                                currentMaskedPinValue += key;
                            }
                            break;
                    }
                    updateMaskedPinDisplay();

                    if (currentMaskedPinValue.length === 4) {
                        document.getElementById('pin-confirm-btn')?.click();
                    }
                }
                const target = e.target.closest('[data-action], [data-modal-id], #pin-confirm-btn, [data-section], .modal-ok-btn, .modal-cancel-btn, #clock-in-out-main-btn, #admin-panel-btn, #schedule-prev, #schedule-next, #admin-schedule-prev, #admin-schedule-next, #generate-pin-modal-btn, #toggle-log-panel-btn, #close-log-panel-btn, #sidebar-backdrop, #back-to-dashboard-btn, #backup-btn, #restore-btn, #confirm-assign-shift-btn');
                if (!target) return;
                
                const modalContent = e.target.closest('.modal-content');
                if (e.target.closest('.modal') && !modalContent) {
                    return;
                }
                if (modalContent && !modalContent.contains(e.target)) {
                    e.stopPropagation();
                }

                if (target.dataset.modalId) { ui.closeModal(target.dataset.modalId); }
                if (target.matches('.modal-ok-btn, .modal-cancel-btn')) {
                    const parentModal = target.closest('.modal');
                    if (parentModal) {
                        ui.closeModal(parentModal.id);
                    }
                }
                if (target.id === 'pin-confirm-btn') { actions.processPinLogin(currentMaskedPinValue); }
                if (target.id === 'clock-in-out-main-btn') { ui.showPinModal("Zarejestruj Czas Pracy", "Wprowadź swój PIN", null); }
                if (target.id === 'toggle-log-panel-btn') { ui.toggleLogPanel(true); }
                if (target.id === 'close-log-panel-btn' || target.id === 'sidebar-backdrop') { ui.toggleLogPanel(false); }
                if (target.id === 'schedule-prev') { appState.scheduleOffset--; ui.renderMainDashboard(); }
                if (target.id === 'schedule-next') { appState.scheduleOffset++; ui.renderMainDashboard(); }
                if (target.id === 'admin-panel-btn') { ui.showPinModal("Dostęp Administracyjny", "Wprowadź PIN administratora lub managera", actions.processAdminPinLogin); }
                if (target.id === 'back-to-dashboard-btn') { ui.showAdminView(false); }
                if (target.id === 'generate-pin-modal-btn') { const pinInput = document.getElementById('new-pin-modal'); if(pinInput) pinInput.value = utils.generateUniquePin(); }
                if (target.id === 'confirm-assign-shift-btn') { const userId = target.dataset.userId; const dateStr = target.dataset.date; const value = document.getElementById('assign-shift-select').value; actions.assignShiftOrLeave(userId, dateStr, value); }
                
                if(document.body.classList.contains('admin-view-is-active')) {
                    const section = target.dataset.section; if(section) actions.navigateToAdminSection(section);
                    if (target.id === 'admin-schedule-prev') { appState.adminScheduleOffset--; actions.renderAdminRequestsAndSchedule(); }
                    if (target.id === 'admin-schedule-next') { appState.adminScheduleOffset++; actions.renderAdminRequestsAndSchedule(); }
                    if (target.id === 'backup-btn') { actions.backupData(); }
                    if (target.id === 'restore-btn') { const fileInput = document.getElementById('restore-file-input'); actions.restoreData(fileInput.files[0]); }
                }
                
                const action = target.dataset.action; if (!action) return;
                switch (action) {

                    case 'show-add-timesheet-entry-modal':
                        actions.showAddTimesheetEntryModal();
                        break;
                    case 'set-timesheet-display-mode':
                        appState.timesheetDisplayMode = target.dataset.mode;
                        document.querySelectorAll('.timesheet-mode-toggle .btn').forEach(btn => btn.classList.remove('active'));
                        target.classList.add('active');
                        actions.renderTimesheetManagementPanel();
                        break;

                    case 'set-view-mode':
                        appState.viewMode = target.dataset.mode;
                        document.querySelectorAll('[data-action="set-view-mode"]').forEach(b => b.classList.remove('active'));
                        target.classList.add('active');
                        ui.renderMainDashboard();
                        break;
                    case 'set-display-mode':
                        appState.scheduleDisplayMode = target.dataset.mode;
                        document.querySelectorAll('[data-action="set-display-mode"]').forEach(b => b.classList.remove('active'));
                        target.classList.add('active');
                        ui.renderMainDashboard();
                        break;
                    case 'show-user-summary-modal': {
                        const clickedUserId = parseInt(target.dataset.userId, 10);
                        if (!clickedUserId) break;

                        const onPinVerified = (pin) => {
                            const adminPin = db.getAdminPass();
                            const pinOwner = db.getAllUsers().find(u => u.pin === pin && u.active);

                            if (pin === adminPin || (pinOwner && pinOwner.role === 'manager')) {
                                ui.closeModal('main-modal');
                                setTimeout(() => actions.showUserSummaryModal(clickedUserId), 100);
                                return;
                            }
                            
                            if (pinOwner && pinOwner.id === clickedUserId) {
                                ui.closeModal('main-modal');
                                setTimeout(() => actions.showEmployeeViewModal(clickedUserId), 100);
                                return;
                            }
                            
                            actions.showPinError();
                        };

                        ui.showPinModal("Weryfikacja Tożsamości", "Wprowadź swój PIN, aby kontynuować", onPinVerified);
                        break;
                    }
                    case 'show-schedule-request-modal':
                        actions.showScheduleRequestModal(target.dataset.userId);
                        break;
                    case 'print-content': {
                        const selector = target.dataset.selector;
                        const title = target.dataset.title || 'Wydruk';
                        const contentToPrint = document.querySelector(selector)?.innerHTML;
                        if (contentToPrint) {
                            const printWindow = window.open('', '_blank');
                            printWindow.document.write(`
                                <!DOCTYPE html><html lang="pl"><head><meta charset="UTF-8"><title>${title}</title>
                                <style> body { font-family: sans-serif; } .no-print, .modal-footer { display: none; } </style>
                                </head><body>${contentToPrint}
                                <script>window.onload = () => { window.print(); window.close(); }<\/script>
                                </body></html>`);
                            printWindow.document.close();
                        }
                        break;
                    }
                    case 'show-edit-timesheet-modal':
                        actions.showEditTimesheetModal(target.dataset.userId);
                        break;
                    case 'show-add-shift-modal':
                        ui.showAddShiftModal();
                        break;

                    case 'show-edit-shift-modal':
                        ui.showEditShiftModal(target.dataset.shiftId);
                        break;

                    case 'save-timesheet-entry-admin': {
                        const row = target.closest('tr');
                        const entryId = row.dataset.entryId;
                        const date = row.dataset.date;
                        const clockIn = row.querySelector('.editable-clock-in').value;
                        const clockOut = row.querySelector('.editable-clock-out').value;
                        const userId = document.getElementById('timesheet-user-select').value;
                        
                        actions.saveTimesheetEntryAdmin(entryId ? parseInt(entryId) : null, userId, date, clockIn, clockOut);
                        break;
                    }
                    case 'delete-timesheet-entry-admin': {
                        const row = target.closest('tr');
                        const entryId = row.dataset.entryId;
                        const userId = document.getElementById('timesheet-user-select').value;
                        
                        if (entryId) {
                            actions.deleteTimesheetEntryAdmin(parseInt(entryId), userId);
                        } else {
                            row.querySelector('.editable-clock-in').value = '';
                            row.querySelector('.editable-clock-out').value = '';
                        }
                        break;
                    }

                    case 'save-timesheet-entry': {
                        const entryRow = target.closest('tr');
                        const entryId = entryRow.dataset.entryId;
                        const clockIn = entryRow.querySelector('input[type="datetime-local"]:first-child').value;
                        const clockOut = entryRow.querySelector('input[type="datetime-local"]:last-child').value;
                        actions.saveTimesheetEntry(entryId, clockIn, clockOut);
                        break;
                    }
                    case 'delete-timesheet-entry':
                        actions.deleteTimesheetEntry(target.dataset.entryId);
                        break;
                    case 'add-new-timesheet-entry': {
                        const userId = target.dataset.userId;
                        const clockIn = document.getElementById('new-entry-clock-in').value;
                        const clockOut = document.getElementById('new-entry-clock-out').value;
                        actions.addNewTimesheetEntry(userId, clockIn, clockOut);
                        break;
                    }
                    case 'show-user-summary-admin':
                        actions.showUserSummaryModal(target.dataset.userId);
                        break;
                    case 'show-add-advance-modal-from-summary':
                        actions.showAddAdvanceModal(target.dataset.userId);
                        break;
                    case 'show-add-leave-modal-from-summary':
                        actions.showAddLeaveModal(target.dataset.leaveType, target.dataset.userId);
                        break;
                    case 'show-comprehensive-report-modal':
                        actions.showComprehensiveReportModal(target.dataset.userId);
                        break;
                    case 'generate-comprehensive-report': {
                        const userId = target.dataset.userId;
                        const fromDate = document.getElementById('report-from-date').value;
                        const toDate = document.getElementById('report-to-date').value;
                        ui.closeModal('main-modal');
                        setTimeout(() => actions.generateComprehensiveReport(userId, fromDate, toDate), 150);
                        break;
                    }
                    case 'show-print-user-schedule-modal':
                        actions.showPrintUserScheduleModal(target.dataset.userId);
                        break;
                    case 'print-user-schedule': {
                        const userId = target.dataset.userId;
                        const month = parseInt(document.getElementById('print-month-select').value, 10);
                        const year = parseInt(document.getElementById('print-year-select').value, 10);
                        
                        if (isNaN(month) || isNaN(year)) break;

                        const startDate = new Date(year, month, 1);
                        const endDate = new Date(year, month + 1, 0);

                        ui.closeModal('main-modal');
                        actions.printUserSchedule(userId, startDate, endDate);
                        break;
                    }
                    case 'approve-request-summary': {
                        const refreshCallback = () => actions.renderUserSummaryData(appState.currentUserSummary.userId, appState.currentUserSummary.startDate, appState.currentUserSummary.endDate);
                        actions.approveRequest(target.dataset.reqId, refreshCallback);
                        break;
                    }
                    case 'reject-request-summary': {
                        const refreshCallback = () => actions.renderUserSummaryData(appState.currentUserSummary.userId, appState.currentUserSummary.startDate, appState.currentUserSummary.endDate);
                        actions.rejectRequest(target.dataset.reqId, refreshCallback);
                        break;
                    }
                    case 'show-employee-card':
                        ui.showEmployeeCardModal(target.dataset.userId);
                        break;
                    case 'show-edit-employee-modal':
                        actions.showEditEmployeeModal(target.dataset.userId);
                        break;
                    case 'toggle-user-status':
                        actions.toggleUserStatus(target.dataset.userId, target.dataset.isArchived === 'true');
                        break;
                    case 'delete-shift':
                        actions.deleteShift(target.dataset.shiftId);
                        break;
                    case 'edit-schedule-cell':
                        ui.showShiftAssignmentModal(target.dataset.userId, target.dataset.date);
                        break;
                    case 'show-add-employee-modal':
                        actions.showAddEmployeeModal();
                        break;
                    case 'show-archive-modal':
                        ui.showArchivedUsersModal();
                        break;
                    case 'show-pending-requests-modal':
                        actions.showPendingRequestsModal();
                        break;
                    case 'show-schedule-generator-modal':
                        actions.showScheduleGeneratorModal();
                        break;
                    case 'show-add-leave-modal':
                        actions.showAddLeaveModal(target.dataset.leaveType);
                        break;
                    case 'show-add-advance-modal':
                        actions.showAddAdvanceModal();
                        break;
                    case 'show-schedule-preview-modal':
                        actions.showSchedulePreviewModal();
                        break;
                    case 'print-full-schedule': {
                        const fromDate = document.getElementById('print-full-from-date').value;
                        const toDate = document.getElementById('print-full-to-date').value;
                        ui.closeModal('main-modal');
                        setTimeout(() => actions.printFullSchedule(fromDate, toDate), 150);
                        break;
                    }
                }
            });

            document.body.addEventListener('change', e => { 
                if (e.target.id === 'timesheet-user-select' || e.target.id === 'timesheet-month-select' || e.target.id === 'timesheet-year-select') {
                    actions.renderTimesheetManagementPanel();
                }
                if (e.target.id === 'summary-from-date' || e.target.id === 'summary-to-date') {
                    const modal = e.target.closest('.modal-content');
                    if (!modal) return;

                    const fromDateEl = modal.querySelector('#summary-from-date');
                    const toDateEl = modal.querySelector('#summary-to-date');
                    const userId = modal.querySelector('.date-range-selector')?.dataset.userId;

                    if (fromDateEl && toDateEl && fromDateEl.value && toDateEl.value && userId) {
                        actions.renderUserSummaryData(userId, new Date(fromDateEl.value), new Date(toDateEl.value));
                    }
                }
            });

            document.body.addEventListener('submit', e => { 
                e.preventDefault(); 
            
                if (e.target.id === 'add-employee-form-modal') { actions.addEmployee(e.target); }
                if (e.target.id === 'edit-employee-form') { actions.editEmployee(e.target); }
                if (e.target.id === 'shift-form-modal') {
                    const actionType = e.target.dataset.actionType;
                    if (actionType === 'add-shift') {
                        actions.addShift(e.target);
                    } else if (actionType === 'edit-shift') {
                        actions.editShift(e.target);
                    }
                }
                if (e.target.id === 'schedule-generator-form') { actions.generateSchedule(e.target); } 
                if (e.target.id === 'add-leave-form') { actions.addLeave(e.target); }
                if (e.target.id === 'general-request-form') { actions.addGeneralRequest(e.target); }
                if (e.target.id === 'add-advance-form') { actions.addAdvance(e.target); }
                if (e.target.id === 'company-hours-form') { actions.saveCompanyHoursSetting(e.target); }
                if (e.target.id === 'add-timesheet-entry-modal-form') {
                    actions.addNewTimesheetEntryAdmin(e.target);
                }
                if (e.target.id === 'emergency-contacts-form') { actions.saveEmergencyContactsSetting(e.target); }
                if (e.target.id === 'admin-pin-reset-form') {
                    const newPin = e.target.querySelector('#new-admin-pin').value;
                    actions.saveAdminPass(newPin);
                }
            });
            
            document.body.addEventListener('keydown', e => {
                if (e.key === 'Enter') {
                    const activeModal = document.querySelector('.modal[style*="display: flex"]');
                    if (!activeModal) return;

                    const pinConfirmBtn = activeModal.querySelector('#pin-confirm-btn');
                    if (pinConfirmBtn) pinConfirmBtn.click();
                }
            });
        };
        
        ui.init();
        window.app = {db, ui, utils, actions, appState};
    });document.addEventListener('DOMContentLoaded', () => {
    console.warn("UWAGA: Automatyczne odświeżanie strony jest WŁĄCZONE (TYLKO DLA DEWELOPERKI). Pamiętaj, aby to usunąć przed wdrożeniem produkcyjnym!");

    const refreshIntervalMinutes = 10; // Co ile minut strona ma się odświeżać
    const refreshIntervalMilliseconds = refreshIntervalMinutes * 60 * 1000; // Konwersja na milisekundy

    setInterval(() => {
        console.log(`Automatyczne odświeżanie strony za ${refreshIntervalMinutes} minut...`);
        // location.reload(true) wymusza pobranie strony z serwera, omijając cache
        location.reload(true);
    }, refreshIntervalMilliseconds);
});

