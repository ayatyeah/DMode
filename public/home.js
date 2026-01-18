// Главная страница приложения
class HomePage {
    constructor() {
        this.currentTask = null;
        this.nextTask = null;
        this.store = null;
        this.aDoneLimit = 2;

        this.init();
    }

    async init() {
        // Загружаем данные
        await Store.load();
        this.store = Store.get();
        this.aDoneLimit = this.store.prefs.aLimit || 2;

        // Инициализируем элементы
        this.elements = {
            currentTime: document.getElementById('currentTime'),
            taskTitle: document.getElementById('taskTitle'),
            taskTime: document.getElementById('taskTime'),
            taskType: document.getElementById('taskType'),
            taskDuration: document.getElementById('taskDuration'),
            taskTag: document.getElementById('taskTag'),

            skipBtn: document.getElementById('skipBtn'),
            donePBtn: document.getElementById('donePBtn'),
            doneABtn: document.getElementById('doneABtn'),

            progressValue: document.getElementById('progressValue'),
            streakValue: document.getElementById('streakValue'),
            aDoneValue: document.getElementById('aDoneValue'),

            nextTaskTitle: document.getElementById('nextTaskTitle'),
            nextTaskTime: document.getElementById('nextTaskTime'),
            nextTaskDuration: document.getElementById('nextTaskDuration'),
            nextTaskType: document.getElementById('nextTaskType'),

            menuBtn: document.getElementById('menuBtn'),
            refreshBtn: document.getElementById('refreshBtn'),
            drawer: document.getElementById('drawer')
        };

        // Настройка событий
        this.setupEvents();

        // Обновление каждую минуту
        this.update();
        setInterval(() => this.update(), 60000);

        // Подписка на изменения store
        Store.subscribe(() => {
            this.store = Store.get();
            this.update();
        });
    }

    setupEvents() {
        // Кнопки действий
        this.elements.skipBtn.addEventListener('click', () => this.handleAction('skip'));
        this.elements.donePBtn.addEventListener('click', () => this.handleAction('done', 'P'));
        this.elements.doneABtn.addEventListener('click', () => this.handleAction('done', 'A'));

        // Меню
        this.elements.menuBtn.addEventListener('click', () => {
            this.elements.drawer.classList.add('open');
        });

        this.elements.drawer.addEventListener('click', (e) => {
            if (e.target === this.elements.drawer) {
                this.elements.drawer.classList.remove('open');
            }
        });

        // Обновление
        this.elements.refreshBtn.addEventListener('click', () => {
            this.update(true);
            U.vibrate(20);
        });

        // Закрытие меню при клике на ссылку
        document.querySelectorAll('.drawerItem').forEach(item => {
            item.addEventListener('click', () => {
                this.elements.drawer.classList.remove('open');
            });
        });
    }

    async update(force = false) {
        try {
            // Обновляем время
            const now = new Date();
            this.elements.currentTime.textContent = U.nowHM(now);

            // Получаем текущую задачу
            this.currentTask = Store.getCurrentTask();
            this.nextTask = Store.getNextTask();

            // Обновляем интерфейс
            this.updateTaskDisplay();
            this.updateStats();

            // Проверяем, нужно ли перезагрузить данные
            if (force) {
                await Store.load();
                this.store = Store.get();
            }
        } catch (error) {
            console.error('Update error:', error);
        }
    }

    updateTaskDisplay() {
        if (this.currentTask) {
            // Текущая задача
            this.elements.taskTitle.textContent = this.currentTask.primary || this.currentTask.title || 'Задача';
            this.elements.taskTime.textContent = `${this.currentTask.startTime} – ${this.currentTask.endTime}`;
            this.elements.taskType.textContent = this.currentTask.type === 'A' ? 'A' : 'P';
            this.elements.taskDuration.textContent = U.formatDuration(this.currentTask.dur || 60);
            this.elements.taskTag.textContent = this.currentTask.tag || 'без тега';

            // Включаем кнопки
            this.elements.skipBtn.disabled = false;
            this.elements.donePBtn.disabled = false;

            // Проверяем лимит для A
            const aDoneCount = Store.getADoneCount();
            const isATask = this.currentTask.type === 'A';
            const aLimitReached = aDoneCount >= this.aDoneLimit;

            this.elements.doneABtn.disabled = !isATask || aLimitReached;

            if (aLimitReached && isATask) {
                this.elements.doneABtn.title = `Лимит A-задач достигнут (${aDoneCount}/${this.aDoneLimit})`;
            } else {
                this.elements.doneABtn.title = '';
            }
        } else {
            // Нет активной задачи
            this.elements.taskTitle.textContent = 'Нет активной задачи';
            this.elements.taskTime.textContent = '--:-- – --:--';
            this.elements.taskType.textContent = '--';
            this.elements.taskDuration.textContent = '--';
            this.elements.taskTag.textContent = '--';

            // Отключаем кнопки
            this.elements.skipBtn.disabled = true;
            this.elements.donePBtn.disabled = true;
            this.elements.doneABtn.disabled = true;
        }

        // Следующая задача
        if (this.nextTask) {
            this.elements.nextTaskTitle.textContent = this.nextTask.primary || this.nextTask.title || 'Задача';
            this.elements.nextTaskTime.textContent = this.nextTask.startTime;
            this.elements.nextTaskDuration.textContent = U.formatDuration(this.nextTask.dur || 60);
            this.elements.nextTaskType.textContent = this.nextTask.type === 'A' ? 'A' : 'P';
        } else {
            this.elements.nextTaskTitle.textContent = 'Нет следующих задач';
            this.elements.nextTaskTime.textContent = '--:--';
            this.elements.nextTaskDuration.textContent = '--';
            this.elements.nextTaskType.textContent = '--';
        }
    }

    updateStats() {
        const progress = Store.getProgress();
        const streak = Store.getStreak();
        const aDone = Store.getADoneCount();

        this.elements.progressValue.textContent = `${progress}%`;
        this.elements.streakValue.textContent = streak;
        this.elements.aDoneValue.textContent = `${aDone}/${this.aDoneLimit}`;
    }

    async handleAction(action, type = 'P') {
        if (!this.currentTask) return;

        // Вибрация
        if (this.store.prefs.vibe) {
            U.vibrate(20);
        }

        // Проверка лимита для A-задач
        if (action === 'done' && type === 'A') {
            const aDoneCount = Store.getADoneCount();
            if (aDoneCount >= this.aDoneLimit) {
                alert(`Достигнут лимит A-задач: ${aDoneCount}/${this.aDoneLimit}`);
                return;
            }

            if (this.currentTask.type !== 'A') {
                alert('Эта задача не является A-задачей');
                return;
            }
        }

        try {
            // Логируем действие
            Store.logAction(this.currentTask, action);

            // Обновляем отображение
            this.update();

            // Показываем следующую задачу через 1 секунду
            setTimeout(() => {
                this.update();
            }, 1000);

        } catch (error) {
            console.error('Action error:', error);
            alert('Ошибка при сохранении действия');
        }
    }
}

// Запуск при загрузке страницы
document.addEventListener('DOMContentLoaded', () => {
    new HomePage();
});