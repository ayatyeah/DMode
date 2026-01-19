// DMode Schedule Editor
class DModeSchedule {
    constructor() {
        this.currentDay = new Date().getDay();
        this.editingSlot = null;
        this.isInitialized = false;

        this.init();
    }

    async init() {
        await Store.init();

        this.elements = {
            // Навигация
            daySelector: document.getElementById('day-selector'),
            dayButtons: document.querySelectorAll('.day-button'),

            // Список слотов
            slotsList: document.getElementById('slots-list'),
            addSlotButton: document.getElementById('add-slot-button'),

            // Bottom Sheet
            bottomSheet: document.getElementById('bottom-sheet'),
            sheetTitle: document.getElementById('sheet-title'),
            sheetClose: document.getElementById('sheet-close'),
            slotForm: document.getElementById('slot-form'),

            // Поля формы
            slotTitle: document.getElementById('slot-title'),
            slotStart: document.getElementById('slot-start'),
            slotDuration: document.getElementById('slot-duration'),
            slotType: document.getElementById('slot-type'),
            slotTag: document.getElementById('slot-tag'),

            // Кнопки действий
            deleteSlotButton: document.getElementById('delete-slot-button'),
            saveSlotButton: document.getElementById('save-slot-button'),
            cancelButton: document.getElementById('cancel-button'),

            // Настройки времени дня
            dayStart: document.getElementById('day-start'),
            dayEnd: document.getElementById('day-end'),
            applyTimeButton: document.getElementById('apply-time-button')
        };

        this.setupEventListeners();
        this.loadDay(this.currentDay);
        this.isInitialized = true;

        // Подписка на изменения Store
        Store.subscribe(() => {
            if (this.isInitialized) {
                this.loadDay(this.currentDay);
            }
        });
    }

    setupEventListeners() {
        // Выбор дня
        this.elements.dayButtons?.forEach(button => {
            button.addEventListener('click', () => {
                const day = parseInt(button.dataset.day);
                this.loadDay(day);
            });
        });

        // Добавление слота
        this.elements.addSlotButton?.addEventListener('click', () => {
            this.openSlotEditor();
        });

        // Закрытие Bottom Sheet
        this.elements.sheetClose?.addEventListener('click', () => {
            this.closeSlotEditor();
        });

        this.elements.cancelButton?.addEventListener('click', () => {
            this.closeSlotEditor();
        });

        this.elements.bottomSheet?.addEventListener('click', (e) => {
            if (e.target === this.elements.bottomSheet) {
                this.closeSlotEditor();
            }
        });

        // Сохранение слота
        this.elements.saveSlotButton?.addEventListener('click', (e) => {
            e.preventDefault();
            this.saveSlot();
        });

        // Удаление слота
        this.elements.deleteSlotButton?.addEventListener('click', () => {
            this.deleteSlot();
        });

        // Применение времени дня
        this.elements.applyTimeButton?.addEventListener('click', () => {
            this.applyDayTime();
        });
    }

    loadDay(day) {
        this.currentDay = day;

        // Обновление активной кнопки дня
        this.elements.dayButtons?.forEach(button => {
            const buttonDay = parseInt(button.dataset.day);
            button.classList.toggle('active', buttonDay === day);
        });

        // Загрузка слотов дня
        const data = Store.get();
        const dayKey = day.toString();
        const daySlots = data?.weeklyTemplate?.[dayKey] || [];

        // Загрузка настроек времени дня
        if (this.elements.dayStart && data?.prefs?.dayStart) {
            this.elements.dayStart.value = data.prefs.dayStart;
        }

        if (this.elements.dayEnd && data?.prefs?.dayEnd) {
            this.elements.dayEnd.value = data.prefs.dayEnd;
        }

        this.renderSlots(daySlots);
    }

    renderSlots(slots) {
        if (!this.elements.slotsList) return;

        if (slots.length === 0) {
            this.elements.slotsList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📅</div>
                    <div class="empty-title">Нет слотов</div>
                    <div class="empty-subtitle">Нажмите "+" чтобы добавить</div>
                </div>
            `;
            return;
        }

        // Сортировка по времени
        const sortedSlots = [...slots].sort((a, b) => {
            const timeA = DModeUtils.parseTime(a.startTime) || 0;
            const timeB = DModeUtils.parseTime(b.startTime) || 0;
            return timeA - timeB;
        });

        let html = '';

        sortedSlots.forEach((slot, index) => {
            const start = DModeUtils.parseTime(slot.startTime) || 0;
            const endTime = DModeUtils.formatMinutes(start + (slot.duration || 60));

            html += `
                <div class="slot-item" data-index="${index}" data-id="${slot.id}">
                    <div class="slot-time">
                        ${slot.startTime}<br>
                        <small>${endTime}</small>
                    </div>
                    <div class="slot-content">
                        <div class="slot-title">${DModeUtils.escapeHTML(slot.title || '')}</div>
                        <div class="slot-meta">
                            <span class="slot-duration">${slot.duration || 60} мин</span>
                            <span class="slot-type ${slot.type || 'P'}">${slot.type || 'P'}</span>
                            ${slot.tag ? `<span class="slot-tag">#${DModeUtils.escapeHTML(slot.tag)}</span>` : ''}
                        </div>
                    </div>
                    <div class="slot-actions">
                        <button class="edit-slot" data-id="${slot.id}" title="Редактировать">✏️</button>
                        <button class="move-up" data-index="${index}" ${index === 0 ? 'disabled' : ''} title="Подвинуть вверх">↑</button>
                        <button class="move-down" data-index="${index}" ${index === sortedSlots.length - 1 ? 'disabled' : ''} title="Подвинуть вниз">↓</button>
                    </div>
                </div>
            `;
        });

        this.elements.slotsList.innerHTML = html;

        // Обработчики для кнопок
        this.attachSlotEventListeners();
    }

    attachSlotEventListeners() {
        // Редактирование
        document.querySelectorAll('.edit-slot').forEach(button => {
            button.addEventListener('click', (e) => {
                const slotId = e.target.dataset.id;
                this.openSlotEditor(slotId);
            });
        });

        // Перемещение вверх
        document.querySelectorAll('.move-up').forEach(button => {
            button.addEventListener('click', (e) => {
                const index = parseInt(e.target.dataset.index);
                this.moveSlot(index, -1);
            });
        });

        // Перемещение вниз
        document.querySelectorAll('.move-down').forEach(button => {
            button.addEventListener('click', (e) => {
                const index = parseInt(e.target.dataset.index);
                this.moveSlot(index, 1);
            });
        });
    }

    openSlotEditor(slotId = null) {
        this.editingSlot = slotId;

        const data = Store.get();
        const dayKey = this.currentDay.toString();
        const daySlots = data?.weeklyTemplate?.[dayKey] || [];

        if (slotId) {
            // Редактирование существующего слота
            const slot = daySlots.find(s => s.id === slotId);

            if (slot) {
                this.elements.sheetTitle.textContent = 'Редактировать слот';
                this.elements.slotTitle.value = slot.title || '';
                this.elements.slotStart.value = slot.startTime || '09:00';
                this.elements.slotDuration.value = slot.duration || 60;
                this.elements.slotType.value = slot.type || 'P';
                this.elements.slotTag.value = slot.tag || '';

                this.elements.deleteSlotButton.style.display = 'block';
            }
        } else {
            // Создание нового слота
            this.elements.sheetTitle.textContent = 'Новый слот';
            this.elements.slotTitle.value = '';
            this.elements.slotStart.value = data?.prefs?.dayStart || '06:00';
            this.elements.slotDuration.value = data?.prefs?.defaultDur || 60;
            this.elements.slotType.value = 'P';
            this.elements.slotTag.value = '';

            this.elements.deleteSlotButton.style.display = 'none';
        }

        // Открытие Bottom Sheet
        this.elements.bottomSheet.classList.add('open');
        setTimeout(() => {
            this.elements.slotTitle.focus();
        }, 300);
    }

    closeSlotEditor() {
        this.elements.bottomSheet.classList.remove('open');
        this.elements.slotForm.reset();
        this.editingSlot = null;
    }

    async saveSlot() {
        const title = this.elements.slotTitle.value.trim();
        const startTime = this.elements.slotStart.value;
        const duration = parseInt(this.elements.slotDuration.value);
        const type = this.elements.slotType.value;
        const tag = this.elements.slotTag.value.trim();

        // Валидация
        if (!title) {
            alert('Введите название задачи');
            return;
        }

        if (!startTime) {
            alert('Укажите время начала');
            return;
        }

        if (isNaN(duration) || duration < 15 || duration > 240) {
            alert('Длительность должна быть от 15 до 240 минут');
            return;
        }

        try {
            // Обновление данных
            await Store.update(current => {
                const dayKey = this.currentDay.toString();
                const daySlots = current.weeklyTemplate?.[dayKey] || [];
                let newSlots = [...daySlots];

                if (this.editingSlot) {
                    // Обновление существующего слота
                    const index = newSlots.findIndex(s => s.id === this.editingSlot);
                    if (index !== -1) {
                        newSlots[index] = {
                            ...newSlots[index],
                            title,
                            startTime,
                            duration,
                            type,
                            tag: tag || ''
                        };
                    }
                } else {
                    // Добавление нового слота
                    newSlots.push({
                        id: DModeUtils.generateId(),
                        title,
                        startTime,
                        duration,
                        type,
                        tag: tag || ''
                    });
                }

                // Сортировка по времени
                newSlots.sort((a, b) => {
                    const timeA = DModeUtils.parseTime(a.startTime) || 0;
                    const timeB = DModeUtils.parseTime(b.startTime) || 0;
                    return timeA - timeB;
                });

                return {
                    ...current,
                    weeklyTemplate: {
                        ...current.weeklyTemplate,
                        [dayKey]: newSlots
                    }
                };
            });

            this.closeSlotEditor();

            // Вибрация
            if (Store.getVibeEnabled()) {
                DModeUtils.vibrate(20);
            }

        } catch (error) {
            console.error('Error saving slot:', error);
            alert('Ошибка при сохранении слота');
        }
    }

    async deleteSlot() {
        if (!this.editingSlot) return;

        if (!confirm('Удалить этот слот?')) return;

        try {
            await Store.update(current => {
                const dayKey = this.currentDay.toString();
                const daySlots = current.weeklyTemplate?.[dayKey] || [];
                const newSlots = daySlots.filter(s => s.id !== this.editingSlot);

                return {
                    ...current,
                    weeklyTemplate: {
                        ...current.weeklyTemplate,
                        [dayKey]: newSlots
                    }
                };
            });

            this.closeSlotEditor();

            // Вибрация
            if (Store.getVibeEnabled()) {
                DModeUtils.vibrate(20);
            }

        } catch (error) {
            console.error('Error deleting slot:', error);
            alert('Ошибка при удалении слота');
        }
    }

    async moveSlot(index, direction) {
        if (direction !== -1 && direction !== 1) return;

        try {
            await Store.update(current => {
                const dayKey = this.currentDay.toString();
                const daySlots = current.weeklyTemplate?.[dayKey] || [];

                if (index < 0 || index >= daySlots.length) return current;

                const newIndex = index + direction;
                if (newIndex < 0 || newIndex >= daySlots.length) return current;

                const newSlots = [...daySlots];
                [newSlots[index], newSlots[newIndex]] = [newSlots[newIndex], newSlots[index]];

                // Обновляем время при перемещении (опционально)
                // Можно добавить логику автоматического расчета времени

                return {
                    ...current,
                    weeklyTemplate: {
                        ...current.weeklyTemplate,
                        [dayKey]: newSlots
                    }
                };
            });

            // Вибрация
            if (Store.getVibeEnabled()) {
                DModeUtils.vibrate(10);
            }

        } catch (error) {
            console.error('Error moving slot:', error);
        }
    }

    async applyDayTime() {
        const dayStart = this.elements.dayStart.value;
        const dayEnd = this.elements.dayEnd.value;

        if (!dayStart || !dayEnd) {
            alert('Укажите время начала и окончания дня');
            return;
        }

        const startMinutes = DModeUtils.parseTime(dayStart);
        const endMinutes = DModeUtils.parseTime(dayEnd);

        if (startMinutes === null || endMinutes === null) {
            alert('Некорректный формат времени');
            return;
        }

        if (startMinutes >= endMinutes) {
            alert('Время начала должно быть раньше времени окончания');
            return;
        }

        try {
            // Обновление настроек
            await Store.update(current => ({
                ...current,
                prefs: {
                    ...current.prefs,
                    dayStart,
                    dayEnd
                }
            }));

            alert('Время дня обновлено');

            // Вибрация
            if (Store.getVibeEnabled()) {
                DModeUtils.vibrate(20);
            }

        } catch (error) {
            console.error('Error updating day time:', error);
            alert('Ошибка при обновлении времени дня');
        }
    }
}

// Инициализация
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('day-selector')) {
        window.dmodeSchedule = new DModeSchedule();
    }
});