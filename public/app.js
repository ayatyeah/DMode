// DMode Home Page
class DModeHome {
  constructor() {
    this.currentTask = null;
    this.nextTask = null;
    this.interval = null;
    this.isMenuOpen = false;
    this.updateInterval = null;

    this.init();
  }

  async init() {
    // Инициализация Store
    await Store.init();

    // Элементы
    this.elements = {
      // Верхняя панель
      currentTime: document.getElementById('current-time'),
      menuButton: document.getElementById('menu-button'),

      // Текущая задача
      taskTitle: document.getElementById('task-title'),
      taskTime: document.getElementById('task-time'),
      taskType: document.getElementById('task-type'),
      taskDuration: document.getElementById('task-duration'),
      taskTag: document.getElementById('task-tag'),

      // Кнопки действий
      skipButton: document.getElementById('skip-button'),
      donePButton: document.getElementById('done-p-button'),
      doneAButton: document.getElementById('done-a-button'),

      // Статистика
      progressValue: document.getElementById('progress-value'),
      streakValue: document.getElementById('streak-value'),
      aDoneValue: document.getElementById('a-done-value'),

      // Следующая задача
      nextTaskTitle: document.getElementById('next-task-title'),
      nextTaskTime: document.getElementById('next-task-time'),

      // Меню
      menuDrawer: document.getElementById('menu-drawer'),
      menuContent: document.getElementById('menu-content'),
      menuClose: document.getElementById('menu-close'),
      logoutButton: document.getElementById('logout-button'),

      // Японская цитата
      japaneseQuote: document.getElementById('japanese-quote'),
      japaneseText: document.getElementById('japanese-text'),
      quoteTranslation: document.getElementById('quote-translation')
    };

    this.setupEventListeners();
    this.startClock();
    this.startAutoUpdate();
    this.update();

    // Подписка на изменения Store
    Store.subscribe(() => this.update());

    // Проверка установки PWA
    this.checkPWAInstallation();
  }

  setupEventListeners() {
    // Меню
    this.elements.menuButton?.addEventListener('click', () => this.toggleMenu(true));
    this.elements.menuClose?.addEventListener('click', () => this.toggleMenu(false));
    this.elements.menuDrawer?.addEventListener('click', (e) => {
      if (e.target === this.elements.menuDrawer) {
        this.toggleMenu(false);
      }
    });

    // Кнопки действий
    this.elements.skipButton?.addEventListener('click', () => this.handleAction('skip'));
    this.elements.donePButton?.addEventListener('click', () => this.handleAction('done', 'P'));
    this.elements.doneAButton?.addEventListener('click', () => this.handleAction('done', 'A'));

    // Выход
    this.elements.logoutButton?.addEventListener('click', () => {
      if (confirm('Выйти из аккаунта?')) {
        this.logout();
      }
    });

    // Закрытие меню при клике на ссылку
    document.querySelectorAll('.menu-item').forEach(item => {
      item.addEventListener('click', () => this.toggleMenu(false));
    });

    // Закрытие японской цитаты
    this.elements.japaneseQuote?.addEventListener('click', () => {
      this.elements.japaneseQuote.classList.remove('show');
    });
  }

  startClock() {
    const updateClock = () => {
      if (this.elements.currentTime) {
        this.elements.currentTime.textContent = DModeUtils.formatTime();
      }
    };

    updateClock();
    this.interval = setInterval(updateClock, 1000);
  }

  startAutoUpdate() {
    // Обновляем каждые 30 секунд
    this.updateInterval = setInterval(() => {
      this.update();
    }, 30000);
  }

  update() {
    this.updateCurrentTask();
    this.updateStats();
    this.updateNextTask();
  }

  updateCurrentTask() {
    this.currentTask = Store.getCurrentTask();

    if (!this.currentTask) {
      // Нет задач
      if (this.elements.taskTitle) {
        this.elements.taskTitle.textContent = 'Нет задач';
        this.elements.taskTime.textContent = '--:-- – --:--';
        this.elements.taskType.textContent = '--';
        this.elements.taskDuration.textContent = '--';
        this.elements.taskTag.textContent = '--';
      }

      if (this.elements.skipButton) this.elements.skipButton.disabled = true;
      if (this.elements.donePButton) this.elements.donePButton.disabled = true;
      if (this.elements.doneAButton) this.elements.doneAButton.disabled = true;

      return;
    }

    // Обновление информации о задаче
    if (this.elements.taskTitle) {
      this.elements.taskTitle.textContent = this.currentTask.title || 'Задача';
      this.elements.taskTime.textContent = `${this.currentTask.startTime} – ${this.currentTask.endTime}`;
      this.elements.taskType.textContent = this.currentTask.type || 'P';
      this.elements.taskDuration.textContent = DModeUtils.formatDuration(this.currentTask.duration || 60);
      this.elements.taskTag.textContent = this.currentTask.tag || 'без тега';
    }

    // Включение/выключение кнопок
    if (this.elements.skipButton) this.elements.skipButton.disabled = false;
    if (this.elements.donePButton) this.elements.donePButton.disabled = false;

    // Проверка лимита для A-задач
    const aDoneToday = Store.getADoneToday();
    const aLimit = Store.getALimit();
    const isATask = this.currentTask.type === 'A';

    if (this.elements.doneAButton) {
      const limitReached = aDoneToday >= aLimit;
      this.elements.doneAButton.disabled = !isATask || limitReached;

      if (limitReached && isATask) {
        this.elements.doneAButton.title = `Лимит A-задач достигнут (${aDoneToday}/${aLimit})`;
      } else {
        this.elements.doneAButton.title = '';
      }
    }

    // Обновление классов для типа задачи
    const taskTypeElement = this.elements.taskType;
    if (taskTypeElement) {
      taskTypeElement.className = 'task-type';
      taskTypeElement.classList.add(this.currentTask.type || 'P');
    }
  }

  updateStats() {
    const progress = Store.getDayProgress();
    const streak = Store.getStreak();
    const aDoneToday = Store.getADoneToday();
    const aLimit = Store.getALimit();

    if (this.elements.progressValue) {
      this.elements.progressValue.textContent = `${progress}%`;
    }

    if (this.elements.streakValue) {
      this.elements.streakValue.textContent = streak;
    }

    if (this.elements.aDoneValue) {
      this.elements.aDoneValue.textContent = `${aDoneToday}/${aLimit}`;
    }
  }

  updateNextTask() {
    this.nextTask = Store.getNextTask();

    if (!this.nextTask) {
      if (this.elements.nextTaskTitle) {
        this.elements.nextTaskTitle.textContent = 'Нет следующих задач';
        this.elements.nextTaskTime.textContent = '--:--';
      }
      return;
    }

    if (this.elements.nextTaskTitle) {
      this.elements.nextTaskTitle.textContent = this.nextTask.title || 'Задача';
      this.elements.nextTaskTime.textContent = this.nextTask.startTime;
    }
  }

  async handleAction(action, type = 'P') {
    if (!this.currentTask) {
      console.warn('Нет текущей задачи для действия');
      return;
    }

    // Вибрация
    if (Store.getVibeEnabled()) {
      DModeUtils.vibrate(20);
    }

    // Проверка лимита для A-задач
    if (action === 'done' && type === 'A') {
      const aDoneToday = Store.getADoneToday();
      const aLimit = Store.getALimit();

      if (aDoneToday >= aLimit) {
        alert(`Достигнут лимит A-задач: ${aDoneToday}/${aLimit}`);
        return;
      }

      if (this.currentTask.type !== 'A') {
        alert('Эта задача не является A-задачей');
        return;
      }
    }

    // Логирование действия
    Store.logAction(this.currentTask, action === 'skip' ? 'skip' : 'done');

    // Показать японскую цитату при пропуске
    if (action === 'skip') {
      this.showJapaneseQuote();
    }

    // Обновление интерфейса
    this.update();

    // Автообновление через секунду для плавного перехода
    setTimeout(() => this.update(), 1000);
  }

  showJapaneseQuote() {
    const quote = DModeUtils.getJapaneseQuote();

    if (this.elements.japaneseText) {
      this.elements.japaneseText.textContent = quote.text;
    }

    if (this.elements.quoteTranslation) {
      this.elements.quoteTranslation.textContent = quote.translation;
    }

    if (this.elements.japaneseQuote) {
      this.elements.japaneseQuote.classList.add('show');

      // Автоматическое скрытие через 4 секунды
      setTimeout(() => {
        this.elements.japaneseQuote.classList.remove('show');
      }, 4000);
    }
  }

  toggleMenu(open) {
    this.isMenuOpen = open;

    if (this.elements.menuDrawer) {
      if (open) {
        this.elements.menuDrawer.classList.add('open');
      } else {
        this.elements.menuDrawer.classList.remove('open');
      }
    }
  }

  checkPWAInstallation() {
    // Проверяем, установлено ли приложение
    if (window.matchMedia('(display-mode: standalone)').matches) {
      console.log('DMode установлен как PWA');
    }
  }

  async logout() {
    try {
      const token = localStorage.getItem('dmode-token');
      if (token) {
        await fetch('/api/logout', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` }
        });
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('dmode-token');
      localStorage.removeItem('dmode-user');

      // Перенаправляем на логин
      window.location.href = '/login';
    }
  }

  destroy() {
    if (this.interval) {
      clearInterval(this.interval);
    }
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }
  }
}

// Инициализация при загрузке
document.addEventListener('DOMContentLoaded', () => {
  window.dmodeHome = new DModeHome();
});