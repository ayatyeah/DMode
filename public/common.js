// API Client
const API = {
    baseURL: '',

    async request(endpoint, options = {}) {
        const url = this.baseURL + endpoint;
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        const config = {
            ...options,
            headers
        };

        try {
            const response = await fetch(url, config);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || `HTTP ${response.status}`);
            }

            return data;
        } catch (error) {
            console.error('API Error:', error);
            throw error;
        }
    },

    async getStore() {
        return this.request('/api/store');
    },

    async saveStore(store) {
        return this.request('/api/store', {
            method: 'POST',
            body: JSON.stringify(store)
        });
    },

    async getWeekTemplate(dow) {
        return this.request(`/api/week-template/${dow}`);
    },

    async saveSlot(dow, time, data) {
        return this.request(`/api/week-template/${dow}/${encodeURIComponent(time)}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
    },

    async deleteSlot(dow, time) {
        return this.request(`/api/week-template/${dow}/${encodeURIComponent(time)}`, {
            method: 'DELETE'
        });
    }
};

// Утилиты
const U = {
    pad2(num) {
        return String(num).padStart(2, '0');
    },

    todayISO(date = new Date()) {
        return `${date.getFullYear()}-${this.pad2(date.getMonth() + 1)}-${this.pad2(date.getDate())}`;
    },

    nowHM(date = new Date()) {
        return `${this.pad2(date.getHours())}:${this.pad2(date.getMinutes())}`;
    },

    parseHM(timeStr) {
        if (!timeStr) return null;
        const match = timeStr.match(/^(\d{1,2}):(\d{2})$/);
        if (!match) return null;

        const hours = parseInt(match[1], 10);
        const minutes = parseInt(match[2], 10);

        if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
            return null;
        }

        return hours * 60 + minutes;
    },

    formatHM(totalMinutes) {
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return `${this.pad2(hours)}:${this.pad2(minutes)}`;
    },

    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    },

    escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    },

    vibrate(pattern = 20) {
        if (navigator.vibrate) {
            navigator.vibrate(pattern);
        }
    },

    debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },

    formatDuration(minutes) {
        if (minutes < 60) {
            return `${minutes} мин`;
        }
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        return mins > 0 ? `${hours}ч ${mins}м` : `${hours}ч`;
    }
};

// Store Management
const Store = (() => {
    let store = null;
    let listeners = new Set();

    async function load() {
        try {
            store = await API.getStore();
            notifyListeners();
            return store;
        } catch (error) {
            console.error('Failed to load store:', error);
            // Fallback to default store
            store = {
                prefs: {
                    aLimit: 2,
                    defaultDur: 60,
                    dayStart: '06:00',
                    dayEnd: '22:00',
                    vibe: true
                },
                weeklyTemplate: {
                    '0': [], '1': [], '2': [], '3': [], '4': [], '5': [], '6': []
                },
                log: []
            };
            notifyListeners();
            return store;
        }
    }

    function get() {
        return store;
    }

    function subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    }

    function notifyListeners() {
        listeners.forEach(listener => listener(store));
    }

    async function update(updater) {
        if (typeof updater === 'function') {
            store = updater(store);
        } else {
            store = { ...store, ...updater };
        }

        notifyListeners();

        // Save to server in background
        setTimeout(async () => {
            try {
                await API.saveStore(store);
            } catch (error) {
                console.error('Failed to save store:', error);
            }
        }, 1000);
    }

    // Helper methods
    function getDaySlots(dateISO) {
        const date = new Date(dateISO + 'T00:00:00');
        const dayOfWeek = date.getDay().toString();
        return store.weeklyTemplate[dayOfWeek] || [];
    }

    function getCurrentTask(dateISO = U.todayISO()) {
        const now = U.parseHM(U.nowHM());
        const slots = getDaySlots(dateISO);

        // Find active slot
        for (const slot of slots) {
            const start = U.parseHM(slot.time);
            const end = start + (slot.dur || 60);

            if (now >= start && now < end) {
                return {
                    ...slot,
                    type: 'primary',
                    startTime: slot.time,
                    endTime: U.formatHM(end)
                };
            }
        }

        return null;
    }

    function getNextTask(dateISO = U.todayISO()) {
        const now = U.parseHM(U.nowHM());
        const slots = getDaySlots(dateISO);

        // Find next slot
        for (const slot of slots) {
            const start = U.parseHM(slot.time);
            if (start > now) {
                return {
                    ...slot,
                    startTime: slot.time,
                    endTime: U.formatHM(start + (slot.dur || 60))
                };
            }
        }

        return null;
    }

    function getProgress(dateISO = U.todayISO()) {
        const slots = getDaySlots(dateISO);
        const completed = store.log.filter(
            entry => entry.date === dateISO && entry.action === 'done'
        ).length;

        const total = slots.length;
        return total > 0 ? Math.round((completed / total) * 100) : 0;
    }

    function getStreak() {
        const dates = new Set(
            store.log
                .filter(entry => entry.action === 'done')
                .map(entry => entry.date)
        );

        if (dates.size === 0) return 0;

        const today = U.todayISO();
        let streak = 0;
        let currentDate = new Date(today + 'T00:00:00');

        while (true) {
            const dateStr = U.todayISO(currentDate);
            if (!dates.has(dateStr)) break;

            streak++;
            currentDate.setDate(currentDate.getDate() - 1);
        }

        return streak;
    }

    function getADoneCount(dateISO = U.todayISO()) {
        return store.log.filter(
            entry => entry.date === dateISO &&
                entry.action === 'done' &&
                entry.type === 'A'
        ).length;
    }

    function logAction(slot, action) {
        const entry = {
            id: U.generateId(),
            date: U.todayISO(),
            slotId: slot.id,
            time: slot.time,
            type: slot.type || 'P',
            action: action,
            title: slot.primary || slot.title || '',
            duration: slot.dur || 60,
            timestamp: Date.now()
        };

        update(current => ({
            ...current,
            log: [entry, ...current.log.slice(0, 4999)]
        }));

        return entry;
    }

    return {
        load,
        get,
        subscribe,
        update,
        getDaySlots,
        getCurrentTask,
        getNextTask,
        getProgress,
        getStreak,
        getADoneCount,
        logAction
    };
})();

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    // Load store on page load
    Store.load().catch(console.error);

    // Register service worker
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js')
                .then(reg => console.log('SW registered:', reg))
                .catch(err => console.log('SW registration failed:', err));
        });
    }

    // Handle install prompt
    let deferredPrompt;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;

        // Show install button
        const installBtn = document.getElementById('installBtn');
        if (installBtn) {
            installBtn.style.display = 'block';
            installBtn.onclick = async () => {
                if (!deferredPrompt) return;
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') {
                    console.log('PWA installed');
                }
                deferredPrompt = null;
                installBtn.style.display = 'none';
            };
        }
    });
});

// Export for use in other modules
if (typeof module !== 'undefined') {
    module.exports = { API, U, Store };
}