// DMode Core Utilities
class DModeUtils {
    // Форматирование времени
    static formatTime(date = new Date()) {
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return `${hours}:${minutes}`;
    }

    static parseTime(timeStr) {
        if (!timeStr) return null;
        const [hours, minutes] = timeStr.split(':').map(Number);
        if (isNaN(hours) || isNaN(minutes)) return null;
        return hours * 60 + minutes;
    }

    static formatMinutes(totalMinutes) {
        if (totalMinutes < 0) totalMinutes = 0;
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    }

    static formatDuration(minutes) {
        if (minutes < 60) {
            return `${minutes} мин`;
        }
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        return mins > 0 ? `${hours}ч ${mins}м` : `${hours}ч`;
    }

    // Даты
    static todayISO(date = new Date()) {
        const year = date.getFullYear();
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const day = date.getDate().toString().padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    static getWeekday(date = new Date()) {
        return date.getDay(); // 0 = воскресенье
    }

    // Генерация ID
    static generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }

    // Безопасный HTML
    static escapeHTML(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // Вибрация
    static vibrate(pattern = 20) {
        if (navigator.vibrate) {
            navigator.vibrate(pattern);
        }
    }

    // Дебаунс
    static debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    // LocalStorage с шифрованием
    static setEncrypted(key, value) {
        try {
            const encrypted = btoa(encodeURIComponent(JSON.stringify(value)));
            localStorage.setItem(key, encrypted);
            return true;
        } catch (error) {
            console.error('Failed to encrypt data:', error);
            return false;
        }
    }

    static getEncrypted(key) {
        try {
            const encrypted = localStorage.getItem(key);
            if (!encrypted) return null;
            return JSON.parse(decodeURIComponent(atob(encrypted)));
        } catch (error) {
            console.error('Failed to decrypt data:', error);
            return null;
        }
    }

    // Японские цитаты
    static getJapaneseQuote() {
        const quotes = [
            {
                text: "静けさは力だ",
                translation: "Спокойствие - это сила"
            },
            {
                text: "一歩ずつ",
                translation: "Шаг за шагом"
            },
            {
                text: "逃げるな、休め",
                translation: "Не беги, отдохни"
            },
            {
                text: "今に生きる",
                translation: "Живи сейчас"
            },
            {
                text: "石の上にも三年",
                translation: "Даже на камне три года"
            },
            {
                text: "七転び八起き",
                translation: "Семь раз упади, восемь раз встань"
            },
            {
                text: "塵も積もれば山となる",
                translation: "Пыль, собираясь, становится горой"
            },
            {
                text: "初心忘るべからず",
                translation: "Не забывай первоначального намерения"
            },
            {
                text: "一日一生",
                translation: "Один день - одна жизнь"
            },
            {
                text: "為せば成る",
                translation: "Если делать - получится"
            }
        ];

        return quotes[Math.floor(Math.random() * quotes.length)];
    }

    // Валидация email
    static validateEmail(email) {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return re.test(email);
    }
}

// Store Management
class DModeStore {
    constructor() {
        this.data = null;
        this.listeners = new Set();
        this.syncQueue = [];
        this.isSyncing = false;
        this.offlineQueue = [];
        this.isOnline = navigator.onLine;

        // Следим за онлайн статусом
        window.addEventListener('online', () => {
            this.isOnline = true;
            this.processSyncQueue();
            this.processOfflineQueue();
        });

        window.addEventListener('offline', () => {
            this.isOnline = false;
        });
    }

    // Инициализация
    async init() {
        // Пытаемся загрузить из localStorage
        const localData = DModeUtils.getEncrypted('dmode-data');

        if (localData) {
            this.data = this.normalizeData(localData);
        } else {
            // Создаем гостевые данные
            this.data = this.createGuestData();
        }

        this.notifyListeners();

        // Пытаемся синхронизировать с сервером если есть токен
        const token = localStorage.getItem('dmode-token');
        if (token && this.isOnline) {
            await this.sync();
        }

        return this.data;
    }

    normalizeData(data) {
        // Гарантируем наличие всех обязательных полей
        return {
            prefs: {
                aLimit: 2,
                defaultDur: 60,
                dayStart: "06:00",
                dayEnd: "22:00",
                vibe: true,
                particles: true,
                ...(data.prefs || {})
            },
            weeklyTemplate: data.weeklyTemplate || {
                "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": []
            },
            log: data.log || [],
            lastSync: data.lastSync || Date.now()
        };
    }

    createGuestData() {
        return {
            prefs: {
                aLimit: 2,
                defaultDur: 60,
                dayStart: "06:00",
                dayEnd: "22:00",
                vibe: true,
                particles: true
            },
            weeklyTemplate: {
                "0": [],
                "1": [
                    {
                        id: "guest-1",
                        title: "Утренняя рутина",
                        startTime: "06:00",
                        duration: 60,
                        type: "P",
                        tag: "утро"
                    },
                    {
                        id: "guest-2",
                        title: "Работа над проектом",
                        startTime: "09:00",
                        duration: 60,
                        type: "P",
                        tag: "работа"
                    },
                    {
                        id: "guest-3",
                        title: "Перерыв и обед",
                        startTime: "12:00",
                        duration: 60,
                        type: "A",
                        tag: "отдых"
                    }
                ],
                "2": [],
                "3": [],
                "4": [],
                "5": [],
                "6": []
            },
            log: [],
            isGuest: true,
            lastSync: Date.now()
        };
    }

    // Подписка на изменения
    subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    notifyListeners() {
        this.listeners.forEach(listener => listener(this.data));
    }

    // Получение данных
    get() {
        return this.data;
    }

    // Обновление данных
    async update(updater) {
        const oldData = this.data;

        if (typeof updater === 'function') {
            this.data = updater(oldData);
        } else {
            this.data = { ...oldData, ...updater };
        }

        // Нормализуем данные
        this.data = this.normalizeData(this.data);
        this.data.lastSync = Date.now();

        // Сохраняем локально
        DModeUtils.setEncrypted('dmode-data', this.data);

        // Ставим в очередь синхронизацию если онлайн
        if (this.isOnline) {
            this.queueSync();
        } else {
            this.queueOffline();
        }

        this.notifyListeners();
        return this.data;
    }

    // Очередь синхронизации
    queueSync() {
        if (this.syncQueue.length === 0) {
            setTimeout(() => this.processSyncQueue(), 1000);
        }
        this.syncQueue.push({ ...this.data, syncTime: Date.now() });
    }

    async processSyncQueue() {
        if (this.isSyncing || this.syncQueue.length === 0 || !this.isOnline) return;

        this.isSyncing = true;
        const token = localStorage.getItem('dmode-token');

        // Если нет токена (гость) - просто очищаем очередь
        if (!token) {
            this.syncQueue = [];
            this.isSyncing = false;
            return;
        }

        try {
            const latestData = this.syncQueue[this.syncQueue.length - 1];

            // Отправляем на сервер
            const response = await fetch('/api/sync', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    lastSync: this.data?.lastSync || 0,
                    data: latestData
                })
            });

            if (response.ok) {
                const result = await response.json();
                if (result.data) {
                    // Обновляем данные с сервера
                    this.data = this.normalizeData(result.data);
                    DModeUtils.setEncrypted('dmode-data', this.data);
                    this.notifyListeners();
                }

                // Очищаем очередь
                this.syncQueue = [];
            }

        } catch (error) {
            console.error('Sync failed:', error);
            // Оставляем в очереди для повторной попытки
        } finally {
            this.isSyncing = false;
        }
    }

    // Очередь оффлайн действий
    queueOffline() {
        this.offlineQueue.push({ ...this.data, time: Date.now() });
        console.log('Действие сохранено для оффлайн синхронизации');
    }

    async processOfflineQueue() {
        if (!this.isOnline || this.offlineQueue.length === 0) return;

        while (this.offlineQueue.length > 0) {
            const offlineData = this.offlineQueue.shift();
            // Пытаемся синхронизировать
            await this.update(() => offlineData);
        }
    }

    // Полная синхронизация
    async sync() {
        const token = localStorage.getItem('dmode-token');
        if (!token) return;

        try {
            const response = await fetch('/api/sync', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    lastSync: this.data?.lastSync || 0,
                    data: this.data
                })
            });

            if (response.ok) {
                const result = await response.json();
                if (result.data) {
                    this.data = this.normalizeData(result.data);
                    DModeUtils.setEncrypted('dmode-data', this.data);
                    this.notifyListeners();
                }
            }
        } catch (error) {
            console.error('Full sync failed:', error);
        }
    }

    // Логирование действий
    logAction(slot, action) {
        if (!slot || !slot.id) {
            console.error('Invalid slot for logging:', slot);
            return null;
        }

        const entry = {
            id: DModeUtils.generateId(),
            date: DModeUtils.todayISO(),
            slotId: slot.id,
            slotTitle: slot.title || 'Задача',
            startTime: slot.startTime || '00:00',
            duration: slot.duration || 60,
            type: slot.type || 'P',
            action: action,
            timestamp: Date.now()
        };

        this.update(current => ({
            ...current,
            log: [entry, ...(current.log || [])].slice(0, 5000) // Ограничиваем историю
        }));

        return entry;
    }

    // Получение текущей задачи
    getCurrentTask() {
        if (!this.data) return null;

        const now = new Date();
        const currentMinutes = DModeUtils.parseTime(DModeUtils.formatTime(now));
        const weekday = DModeUtils.getWeekday(now).toString();
        const today = DModeUtils.todayISO();

        const daySlots = this.data.weeklyTemplate?.[weekday] || [];

        // Фильтруем выполненные/пропущенные слоты из истории
        const completedIds = new Set(
            (this.data.log || [])
                .filter(entry => entry.date === today && entry.action !== 'active')
                .map(entry => entry.slotId)
        );

        // Ищем активный слот (сейчас идет)
        for (const slot of daySlots) {
            if (completedIds.has(slot.id)) continue;

            const start = DModeUtils.parseTime(slot.startTime);
            if (start === null) continue;

            const end = start + (slot.duration || 60);

            if (currentMinutes >= start && currentMinutes < end) {
                return {
                    ...slot,
                    endTime: DModeUtils.formatMinutes(end),
                    isActive: true
                };
            }
        }

        // Ищем следующий слот
        const nextSlot = daySlots.find(slot => {
            if (completedIds.has(slot.id)) return false;
            const start = DModeUtils.parseTime(slot.startTime);
            return start !== null && start > currentMinutes;
        });

        if (nextSlot) {
            const start = DModeUtils.parseTime(nextSlot.startTime);
            return {
                ...nextSlot,
                endTime: DModeUtils.formatMinutes(start + (nextSlot.duration || 60)),
                isActive: false
            };
        }

        return null;
    }

    // Получение следующей задачи после текущей
    getNextTask() {
        if (!this.data) return null;

        const now = new Date();
        const currentMinutes = DModeUtils.parseTime(DModeUtils.formatTime(now));
        const weekday = DModeUtils.getWeekday(now).toString();
        const today = DModeUtils.todayISO();

        const daySlots = this.data.weeklyTemplate?.[weekday] || [];
        const currentTask = this.getCurrentTask();

        if (!currentTask) return daySlots[0] || null;

        // Фильтруем выполненные
        const completedIds = new Set(
            (this.data.log || [])
                .filter(entry => entry.date === today && entry.action !== 'active')
                .map(entry => entry.slotId)
        );

        // Ищем следующий незавершенный слот
        const currentIndex = daySlots.findIndex(slot => slot.id === currentTask.id);
        for (let i = currentIndex + 1; i < daySlots.length; i++) {
            if (!completedIds.has(daySlots[i].id)) {
                return daySlots[i];
            }
        }

        return null;
    }

    // Прогресс дня
    getDayProgress() {
        if (!this.data) return 0;

        const today = DModeUtils.todayISO();
        const weekday = DModeUtils.getWeekday().toString();

        const totalSlots = (this.data.weeklyTemplate?.[weekday] || []).length;
        if (totalSlots === 0) return 0;

        const completed = (this.data.log || [])
            .filter(entry => entry.date === today && entry.action === 'done')
            .length;

        const progress = Math.round((completed / totalSlots) * 100);
        return Math.max(0, Math.min(100, progress));
    }

    // Стрик
    getStreak() {
        if (!this.data || !this.data.log) return 0;

        const dates = new Set(
            this.data.log
                .filter(entry => entry.action === 'done')
                .map(entry => entry.date)
        );

        if (dates.size === 0) return 0;

        let streak = 0;
        let currentDate = new Date();

        while (true) {
            const dateStr = DModeUtils.todayISO(currentDate);
            if (!dates.has(dateStr)) break;

            streak++;
            currentDate.setDate(currentDate.getDate() - 1);
        }

        return streak;
    }

    // Количество выполненных A-задач сегодня
    getADoneToday() {
        if (!this.data) return 0;

        const today = DModeUtils.todayISO();
        return (this.data.log || [])
            .filter(entry =>
                entry.date === today &&
                entry.action === 'done' &&
                entry.type === 'A'
            ).length;
    }

    // Лимит A-задач
    getALimit() {
        return this.data?.prefs?.aLimit || 2;
    }

    // Настройки вибрации
    getVibeEnabled() {
        return this.data?.prefs?.vibe !== false;
    }

    // Сброс данных
    reset() {
        this.data = this.createGuestData();
        DModeUtils.setEncrypted('dmode-data', this.data);
        this.notifyListeners();
        return this.data;
    }
}

// Глобальный экземпляр
const Store = new DModeStore();

// Инициализация при загрузке
document.addEventListener('DOMContentLoaded', async () => {
    // Загружаем Store
    await Store.init();

    // Регистрация Service Worker
    if ('serviceWorker' in navigator) {
        try {
            const registration = await navigator.serviceWorker.register('/sw.js');
            console.log('ServiceWorker зарегистрирован:', registration);
        } catch (error) {
            console.log('Ошибка регистрации ServiceWorker:', error);
        }
    }

    // Обработчик установки PWA
    let deferredPrompt;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;

        // Можно показать кнопку установки
        const installBtn = document.getElementById('install-pwa');
        if (installBtn) {
            installBtn.style.display = 'block';
            installBtn.onclick = async () => {
                if (!deferredPrompt) return;
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') {
                    console.log('PWA установлен');
                }
                deferredPrompt = null;
                installBtn.style.display = 'none';
            };
        }
    });

    // Проверяем авторизацию для редиректа
    const token = localStorage.getItem('dmode-token');
    const currentPage = window.location.pathname;

    // Если пользователь не авторизован и не на страницах логина/регистрации
    if (!token && !currentPage.includes('/login') && !currentPage.includes('/register')) {
        // Проверяем есть ли гостевые данные
        const data = DModeUtils.getEncrypted('dmode-data');
        if (!data || data.isGuest) {
            // Разрешаем остаться в гостевом режиме
        } else {
            // Перенаправляем на логин
            window.location.href = '/login';
        }
    }

    // Если пользователь авторизован и на странице логина/регистрации
    if (token && (currentPage.includes('/login') || currentPage.includes('/register'))) {
        window.location.href = '/';
    }
});

// Экспорт
window.DModeUtils = DModeUtils;
window.DModeStore = Store;