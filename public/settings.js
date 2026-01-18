class SettingsPage {
    constructor() {
        this.init();
    }

    async init() {
        await Store.load();

        this.elements = {
            // Основные настройки
            aLimit: document.getElementById('aLimit'),
            aLimitValue: document.getElementById('aLimitValue'),
            defaultDuration: document.getElementById('defaultDuration'),
            dayStart: document.getElementById('dayStart'),
            dayEnd: document.getElementById('dayEnd'),

            // Внешний вид
            vibrationToggle: document.getElementById('vibrationToggle'),
            themeSelect: document.getElementById('themeSelect'),

            // Управление данными
            exportDataBtn: document.getElementById('exportDataBtn'),
            importDataBtn: document.getElementById('importDataBtn'),
            importFile: document.getElementById('importFile'),
            clearDataBtn: document.getElementById('clearDataBtn'),
            resetSettingsBtn: document.getElementById('resetSettingsBtn'),

            // О программе
            appVersion: document.getElementById('appVersion'),
            buildDate: document.getElementById('buildDate'),
            feedbackBtn: document.getElementById('feedbackBtn'),
            updateBtn: document.getElementById('updateBtn'),

            // PWA
            pwaInstallSection: document.getElementById('pwaInstallSection'),
            installPwaBtn: document.getElementById('installPwaBtn')
        };

        this.setupEvents();
        this.loadCurrentSettings();
        this.checkPWAInstallation();
    }

    loadCurrentSettings() {
        const store = Store.get();
        const prefs = store.prefs;

        // Основные настройки
        this.elements.aLimit.value = prefs.aLimit || 2;
        this.elements.aLimitValue.textContent = prefs.aLimit || 2;
        this.elements.defaultDuration.value = prefs.defaultDur || 60;
        this.elements.dayStart.value = prefs.dayStart || '06:00';
        this.elements.dayEnd.value = prefs.dayEnd || '22:00';

        // Внешний вид
        this.elements.vibrationToggle.checked = prefs.vibe !== false;

        // Тема
        const savedTheme = localStorage.getItem('hardplan-theme') || 'dark';
        this.elements.themeSelect.value = savedTheme;
        this.applyTheme(savedTheme);

        // Версия
        this.elements.appVersion.textContent = '4.0.0';
        this.elements.buildDate.textContent = new Date().toLocaleDateString();
    }

    setupEvents() {
        // Основные настройки
        this.elements.aLimit.addEventListener('input', (e) => {
            const value = e.target.value;
            this.elements.aLimitValue.textContent = value;
            this.saveSetting('aLimit', parseInt(value));
        });

        this.elements.defaultDuration.addEventListener('change', (e) => {
            const value = Math.max(15, Math.min(240, parseInt(e.target.value) || 60));
            this.saveSetting('defaultDur', value);
        });

        this.elements.dayStart.addEventListener('change', (e) => {
            this.saveSetting('dayStart', e.target.value);
        });

        this.elements.dayEnd.addEventListener('change', (e) => {
            this.saveSetting('dayEnd', e.target.value);
        });

        // Внешний вид
        this.elements.vibrationToggle.addEventListener('change', (e) => {
            this.saveSetting('vibe', e.target.checked);
        });

        this.elements.themeSelect.addEventListener('change', (e) => {
            const theme = e.target.value;
            this.applyTheme(theme);
            localStorage.setItem('hardplan-theme', theme);
        });

        // Управление данными
        this.elements.exportDataBtn.addEventListener('click', () => {
            this.exportData();
        });

        this.elements.importDataBtn.addEventListener('click', () => {
            this.elements.importFile.click();
        });

        this.elements.importFile.addEventListener('change', (e) => {
            this.importData(e.target.files[0]);
        });

        this.elements.clearDataBtn.addEventListener('click', () => {
            this.clearData();
        });

        this.elements.resetSettingsBtn.addEventListener('click', () => {
            this.resetSettings();
        });

        // О программе
        this.elements.feedbackBtn.addEventListener('click', () => {
            this.sendFeedback();
        });

        this.elements.updateBtn.addEventListener('click', () => {
            this.checkForUpdates();
        });

        // PWA
        if (this.elements.installPwaBtn) {
            this.elements.installPwaBtn.addEventListener('click', () => {
                this.installPWA();
            });
        }
    }

    async saveSetting(key, value) {
        await Store.update(current => ({
            ...current,
            prefs: {
                ...current.prefs,
                [key]: value
            }
        }));

        // Вибрация при сохранении
        if (key !== 'vibe' && Store.get().prefs.vibe) {
            U.vibrate(10);
        }
    }

    applyTheme(theme) {
        if (theme === 'light') {
            document.documentElement.style.setProperty('--bg0', '#f5f7fa');
            document.documentElement.style.setProperty('--bg1', '#eef1f5');
            document.documentElement.style.setProperty('--text', '#1a1a1a');
            document.documentElement.style.setProperty('--text-muted', '#666');
            document.documentElement.style.setProperty('--border', 'rgba(0,0,0,0.1)');
        } else if (theme === 'dark') {
            document.documentElement.style.setProperty('--bg0', '#070a14');
            document.documentElement.style.setProperty('--bg1', '#0b1020');
            document.documentElement.style.setProperty('--text', 'rgba(255,255,255,0.95)');
            document.documentElement.style.setProperty('--text-muted', 'rgba(255,255,255,0.65)');
            document.documentElement.style.setProperty('--border', 'rgba(255,255,255,0.12)');
        } else {
            // Авто - следовать системной теме
            if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
                this.applyTheme('dark');
            } else {
                this.applyTheme('light');
            }
        }
    }

    exportData() {
        const store = Store.get();
        const exportData = {
            version: '4.0.0',
            exportDate: new Date().toISOString(),
            data: store
        };

        const blob = new Blob([JSON.stringify(exportData, null, 2)], {
            type: 'application/json'
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `hardplan-backup-${U.todayISO()}.json`;
        a.click();

        URL.revokeObjectURL(url);

        alert('Данные экспортированы успешно!');
    }

    async importData(file) {
        if (!file) return;

        if (!confirm('Импорт заменит все текущие данные. Продолжить?')) {
            return;
        }

        try {
            const text = await file.text();
            const importData = JSON.parse(text);

            // Проверка версии
            if (!importData.data || !importData.data.prefs) {
                throw new Error('Неверный формат файла');
            }

            await Store.update(() => importData.data);
            alert('Данные успешно импортированы!');

            // Перезагружаем страницу
            setTimeout(() => location.reload(), 1000);

        } catch (error) {
            console.error('Import error:', error);
            alert('Ошибка при импорте данных: ' + error.message);
        }
    }

    async clearData() {
        if (!confirm('Вы уверены? Это удалит ВСЕ данные: задачи, историю, настройки.')) {
            return;
        }

        if (!confirm('Действительно уверены? Это действие нельзя отменить.')) {
            return;
        }

        try {
            const defaultStore = {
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

            await Store.update(() => defaultStore);
            alert('Все данные очищены!');

            // Перезагружаем страницу
            setTimeout(() => location.reload(), 1000);

        } catch (error) {
            console.error('Clear data error:', error);
            alert('Ошибка при очистке данных');
        }
    }

    async resetSettings() {
        if (!confirm('Сбросить все настройки к значениям по умолчанию?')) {
            return;
        }

        const currentStore = Store.get();

        await Store.update(current => ({
            ...current,
            prefs: {
                aLimit: 2,
                defaultDur: 60,
                dayStart: '06:00',
                dayEnd: '22:00',
                vibe: true
            }
        }));

        alert('Настройки сброшены!');
        this.loadCurrentSettings();
    }

    sendFeedback() {
        const email = 'feedback@hardplan.app';
        const subject = 'Отзыв о HardPlan V4';
        const body = `\n\n---\nВерсия: 4.0.0\nБраузер: ${navigator.userAgent}`;

        window.open(`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
    }

    checkForUpdates() {
        const currentVersion = '4.0.0';

        // В реальном приложении здесь был бы запрос к API
        alert(`У вас установлена последняя версия: ${currentVersion}`);
    }

    checkPWAInstallation() {
        // Показываем секцию установки PWA, если приложение не установлено
        if (window.matchMedia('(display-mode: standalone)').matches) {
            // Приложение уже установлено
            this.elements.pwaInstallSection.style.display = 'none';
        } else {
            // Проверяем, поддерживается ли установка
            let deferredPrompt;

            window.addEventListener('beforeinstallprompt', (e) => {
                e.preventDefault();
                deferredPrompt = e;
                this.elements.pwaInstallSection.style.display = 'block';
            });

            if (this.elements.installPwaBtn) {
                this.elements.installPwaBtn.addEventListener('click', async () => {
                    if (!deferredPrompt) return;

                    deferredPrompt.prompt();
                    const { outcome } = await deferredPrompt.userChoice;

                    if (outcome === 'accepted') {
                        this.elements.pwaInstallSection.style.display = 'none';
                        alert('Приложение установлено!');
                    }

                    deferredPrompt = null;
                });
            }
        }
    }

    installPWA() {
        if (window.deferredInstallPrompt) {
            window.deferredInstallPrompt.prompt();
        }
    }
}

// Запуск страницы настроек
document.addEventListener('DOMContentLoaded', () => {
    new SettingsPage();
});