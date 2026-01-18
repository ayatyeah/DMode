class SlotsEditor {
  constructor() {
    this.currentDay = new Date().getDay();
    this.timeSlots = [];
    this.init();
  }

  async init() {
    await Store.load();

    this.elements = {
      slotDaySelect: document.getElementById('slotDaySelect'),
      slotStartTime: document.getElementById('slotStartTime'),
      slotEndTime: document.getElementById('slotEndTime'),
      generateTimeSlotsBtn: document.getElementById('generateTimeSlotsBtn'),
      timeSlotsContainer: document.getElementById('timeSlotsContainer'),
      addTimeSlotBtn: document.getElementById('addTimeSlotBtn'),
      applyToWeekBtn: document.getElementById('applyToWeekBtn'),
      saveAllBtn: document.getElementById('saveAllBtn')
    };

    this.setupEvents();
    this.loadDay(this.currentDay);
  }

  setupEvents() {
    // Выбор дня
    this.elements.slotDaySelect.value = this.currentDay;
    this.elements.slotDaySelect.addEventListener('change', (e) => {
      this.loadDay(parseInt(e.target.value));
    });

    // Генерация слотов
    this.elements.generateTimeSlotsBtn.addEventListener('click', () => {
      this.generateTimeSlots();
    });

    // Добавить слот
    this.elements.addTimeSlotBtn.addEventListener('click', () => {
      this.addTimeSlot();
    });

    // Применить ко всей неделе
    this.elements.applyToWeekBtn.addEventListener('click', () => {
      this.applyToWholeWeek();
    });

    // Сохранить всё
    this.elements.saveAllBtn.addEventListener('click', async () => {
      await this.saveAll();
      alert('Все слоты сохранены!');
    });
  }

  async loadDay(day) {
    this.currentDay = day;
    const store = Store.get();

    // Загружаем существующие слоты
    this.timeSlots = store.weeklyTemplate[day.toString()] || [];

    // Загружаем время дня
    const prefs = store.prefs;
    this.elements.slotStartTime.value = prefs.dayStart || '06:00';
    this.elements.slotEndTime.value = prefs.dayEnd || '22:00';

    this.renderTimeSlots();
  }

  renderTimeSlots() {
    if (this.timeSlots.length === 0) {
      this.elements.timeSlotsContainer.innerHTML = `
                <div class="emptyState">
                    <div class="emptyIcon">⏰</div>
                    <div class="emptyTitle">Нет слотов</div>
                    <div class="emptySubtitle">Создайте временные слоты</div>
                </div>
            `;
      return;
    }

    // Сортируем по времени
    const sortedSlots = [...this.timeSlots].sort((a, b) => {
      return U.parseHM(a.time) - U.parseHM(b.time);
    });

    let html = '';

    sortedSlots.forEach((slot, index) => {
      html += this.createSlotHTML(slot, index);
    });

    this.elements.timeSlotsContainer.innerHTML = html;

    // Добавляем обработчики событий
    this.attachSlotEventListeners();
  }

  createSlotHTML(slot, index) {
    return `
            <div class="timeSlot" data-index="${index}">
                <input type="time" class="input timeInput" value="${slot.time}" data-field="time">
                <input type="text" class="input taskInput" 
                       placeholder="Основная задача" 
                       value="${U.escapeHTML(slot.primary || '')}"
                       data-field="primary">
                <input type="text" class="input taskInput" 
                       placeholder="Альтернатива (A)" 
                       value="${U.escapeHTML(slot.alt || '')}"
                       data-field="alt">
                <input type="number" class="input durationInput" 
                       min="15" max="240" value="${slot.dur || 60}"
                       data-field="dur">
                <select class="select typeSelect" data-field="type">
                    <option value="P" ${slot.type === 'A' ? '' : 'selected'}>P</option>
                    <option value="A" ${slot.type === 'A' ? 'selected' : ''}>A</option>
                </select>
                <input type="text" class="input" 
                       placeholder="Тег" 
                       value="${U.escapeHTML(slot.tag || '')}"
                       data-field="tag"
                       style="width: 80px;">
                <div class="slotActions">
                    <button class="btn btn-ghost deleteSlotBtn" data-index="${index}">🗑️</button>
                    <button class="btn btn-ghost moveUpBtn" data-index="${index}">↑</button>
                    <button class="btn btn-ghost moveDownBtn" data-index="${index}">↓</button>
                </div>
            </div>
        `;
  }

  attachSlotEventListeners() {
    // Удаление слотов
    document.querySelectorAll('.deleteSlotBtn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.closest('.timeSlot').dataset.index);
        this.deleteSlot(index);
      });
    });

    // Перемещение вверх/вниз
    document.querySelectorAll('.moveUpBtn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.closest('.timeSlot').dataset.index);
        this.moveSlot(index, -1);
      });
    });

    document.querySelectorAll('.moveDownBtn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.closest('.timeSlot').dataset.index);
        this.moveSlot(index, 1);
      });
    });

    // Изменение полей
    document.querySelectorAll('.timeSlot input, .timeSlot select').forEach(input => {
      input.addEventListener('change', (e) => {
        const slotElement = e.target.closest('.timeSlot');
        const index = parseInt(slotElement.dataset.index);
        const field = e.target.dataset.field;
        const value = e.target.value;

        this.updateSlotField(index, field, value);
      });
    });
  }

  generateTimeSlots() {
    const startTime = U.parseHM(this.elements.slotStartTime.value);
    const endTime = U.parseHM(this.elements.slotEndTime.value);
    const defaultDuration = Store.get().prefs.defaultDur || 60;

    if (startTime === null || endTime === null || startTime >= endTime) {
      alert('Некорректное время начала/окончания дня');
      return;
    }

    this.timeSlots = [];
    let currentTime = startTime;

    while (currentTime < endTime) {
      const slot = {
        id: U.generateId(),
        time: U.formatHM(currentTime),
        dur: defaultDuration,
        primary: '',
        alt: '',
        tag: '',
        type: 'P'
      };

      this.timeSlots.push(slot);
      currentTime += defaultDuration;

      // Добавляем перерыв
      if (currentTime < endTime) {
        currentTime += 5;
      }
    }

    this.renderTimeSlots();
    alert(`Создано ${this.timeSlots.length} слотов`);
  }

  addTimeSlot() {
    const newSlot = {
      id: U.generateId(),
      time: '09:00',
      dur: 60,
      primary: '',
      alt: '',
      tag: '',
      type: 'P'
    };

    this.timeSlots.push(newSlot);
    this.renderTimeSlots();

    // Прокручиваем к последнему слоту
    const lastSlot = this.elements.timeSlotsContainer.lastElementChild;
    if (lastSlot) {
      lastSlot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  deleteSlot(index) {
    if (confirm('Удалить этот слот?')) {
      this.timeSlots.splice(index, 1);
      this.renderTimeSlots();
    }
  }

  moveSlot(index, direction) {
    if (direction < 0 && index > 0) {
      // Вверх
      [this.timeSlots[index], this.timeSlots[index - 1]] =
          [this.timeSlots[index - 1], this.timeSlots[index]];
      this.renderTimeSlots();
    } else if (direction > 0 && index < this.timeSlots.length - 1) {
      // Вниз
      [this.timeSlots[index], this.timeSlots[index + 1]] =
          [this.timeSlots[index + 1], this.timeSlots[index]];
      this.renderTimeSlots();
    }
  }

  updateSlotField(index, field, value) {
    if (index >= 0 && index < this.timeSlots.length) {
      this.timeSlots[index][field] = value;

      // Автосохранение при изменении времени
      if (field === 'time' && value) {
        const isValid = U.parseHM(value) !== null;
        if (isValid) {
          setTimeout(() => this.saveDay(), 1000);
        }
      }
    }
  }

  async saveDay() {
    // Сортируем по времени перед сохранением
    const sortedSlots = [...this.timeSlots].sort((a, b) => {
      return U.parseHM(a.time) - U.parseHM(b.time);
    });

    await Store.update(current => ({
      ...current,
      weeklyTemplate: {
        ...current.weeklyTemplate,
        [this.currentDay]: sortedSlots
      }
    }));
  }

  async saveAll() {
    await this.saveDay();
  }

  async applyToWholeWeek() {
    if (!confirm('Это заменит слоты для ВСЕХ дней недели. Продолжить?')) {
      return;
    }

    // Сортируем текущие слоты
    const sortedSlots = [...this.timeSlots].sort((a, b) => {
      return U.parseHM(a.time) - U.parseHM(b.time);
    });

    // Применяем ко всем дням
    const weeklyTemplate = {};
    for (let i = 0; i < 7; i++) {
      weeklyTemplate[i.toString()] = sortedSlots.map(slot => ({
        ...slot,
        id: U.generateId() // Новый ID для каждого дня
      }));
    }

    await Store.update(current => ({
      ...current,
      weeklyTemplate
    }));

    alert('Слоты применены ко всей неделе!');
  }
}

// Запуск редактора слотов
document.addEventListener('DOMContentLoaded', () => {
  new SlotsEditor();
});