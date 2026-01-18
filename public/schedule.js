class SchedulePage {
    constructor() {
        this.currentDay = new Date().getDay();
        this.slots = [];
        this.editingSlot = null;

        this.init();
    }

    async init() {
        await Store.load();

        this.elements = {
            daySelect: document.getElementById('daySelect'),
            dayStart: document.getElementById('dayStart'),
            dayEnd: document.getElementById('dayEnd'),
            applyTimeBtn: document.getElementById('applyTimeBtn'),
            generateSlotsBtn: document.getElementById('generateSlotsBtn'),
            addSlotBtn: document.getElementById('addSlotBtn'),
            slotsList: document.getElementById('slotsList'),
            slotModal: document.getElementById('slotModal'),
            closeModalBtn: document.getElementById('closeModalBtn'),
            slotForm: document.getElementById('slotForm'),
            modalTitle: document.getElementById('modalTitle'),
            slotTime: document.getElementById('slotTime'),
            slotDuration: document.getElementById('slotDuration'),
            slotPrimary: document.getElementById('slotPrimary'),
            slotAlt: document.getElementById('slotAlt'),
            slotTag: document.getElementById('slotTag'),
            deleteSlotBtn: document.getElementById('deleteSlotBtn')
        };

        this.setupEvents();
        this.loadDay(this.currentDay);
    }

    setupEvents() {
        // Выбор дня
        this.elements.daySelect.value = this.currentDay;
        this.elements.daySelect.addEventListener('change', (e) => {
            this.loadDay(parseInt(e.target.value));
        });

        // Применить время
        this.elements.applyTimeBtn.addEventListener('click', () => {
            this.applyTimeToAllSlots();
        });

        // Генерация слотов
        this.elements.generateSlotsBtn.addEventListener('click', () => {
            this.generateSlots();
        });

        // Добавить слот
        this.elements.addSlotBtn.addEventListener('click', () => {
            this.openSlotModal();
        });

        // Закрыть модалку
        this.elements.closeModalBtn.addEventListener('click', () => {
            this.closeSlotModal();
        });

        // Удалить слот
        this.elements.deleteSlotBtn.addEventListener('click', () => {
            this.deleteSlot();
        });

        // Сохранить слот
        this.elements.slotForm.addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveSlot();
        });

        // Клик по фону модалки
        this.elements.slotModal.addEventListener('click', (e) => {
            if (e.target === this.elements.slotModal) {
                this.closeSlotModal();
            }
        });
    }

    async loadDay(day) {
        this.currentDay = day;

        // Загружаем слоты для выбранного дня
        const store = Store.get();
        this.slots = store.weeklyTemplate[day.toString()] || [];

        // Загружаем настройки времени
        const prefs = store.prefs;
        this.elements.dayStart.value = prefs.dayStart || '06:00';
        this.elements.dayEnd.value = prefs.dayEnd || '22:00';

        this.renderSlots();
    }

    renderSlots() {
        if (this.slots.length === 0) {
            this.elements.slotsList.innerHTML = `
                <div class="emptyState">
                    <div class="emptyIcon">📅</div>
                    <div class="emptyTitle">Нет слотов</div>
                    <div class="emptySubtitle">Нажмите "Сгенерировать слоты" или "Добавить слот"</div>
                </div>
            `;
            return;
        }

        // Сортируем слоты по времени
        const sortedSlots = [...this.slots].sort((a, b) => {
            return U.parseHM(a.time) - U.parseHM(b.time);
        });

        let html = '';

        sortedSlots.forEach((slot, index) => {
            const startTime = U.parseHM(slot.time);
            const endTime = startTime + (slot.dur || 60);
            const duration = slot.dur || 60;

            html += `
                <div class="slotItem" data-index="${index}">
                    <div class="slotTime">
                        <strong>${slot.time}</strong>
                        <span>– ${U.formatHM(endTime)}</span>
                        <span class="slotDuration">(${duration} мин)</span>
                    </div>
                    <div class="slotContent">
                        <div class="slotPrimary">${U.escapeHTML(slot.primary || '')}</div>
                        ${slot.alt ? `<div class="slotAlt">A: ${U.escapeHTML(slot.alt)}</div>` : ''}
                        ${slot.tag ? `<div class="slotTag">#${U.escapeHTML(slot.tag)}</div>` : ''}
                    </div>
                    <div class="slotActions">
                        <button class="btn btn-ghost editSlotBtn" data-index="${index}">✏️</button>
                        <button class="btn btn-ghost deleteSlotBtn" data-index="${index}">🗑️</button>
                    </div>
                </div>
            `;
        });

        this.elements.slotsList.innerHTML = html;

        // Добавляем обработчики для кнопок редактирования/удаления
        document.querySelectorAll('.editSlotBtn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const index = parseInt(e.target.closest('.slotItem').dataset.index);
                this.openSlotModal(index);
            });
        });

        document.querySelectorAll('.deleteSlotBtn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const index = parseInt(e.target.closest('.slotItem').dataset.index);
                const slot = this.slots[index];

                if (confirm(`Удалить слот ${slot.time}?`)) {
                    await this.deleteSlotByIndex(index);
                    this.loadDay(this.currentDay);
                }
            });
        });
    }

    async generateSlots() {
        const startTime = U.parseHM(this.elements.dayStart.value);
        const endTime = U.parseHM(this.elements.dayEnd.value);
        const defaultDuration = Store.get().prefs.defaultDur || 60;

        if (startTime === null || endTime === null || startTime >= endTime) {
            alert('Некорректное время начала/окончания дня');
            return;
        }

        const newSlots = [];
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

            newSlots.push(slot);
            currentTime += defaultDuration;

            // Добавляем 5-минутный перерыв
            if (currentTime < endTime) {
                currentTime += 5;
            }
        }

        // Сохраняем слоты
        await Store.update(current => ({
            ...current,
            weeklyTemplate: {
                ...current.weeklyTemplate,
                [this.currentDay]: newSlots
            }
        }));

        this.loadDay(this.currentDay);
        alert(`Сгенерировано ${newSlots.length} слотов`);
    }

    async applyTimeToAllSlots() {
        const startTime = U.parseHM(this.elements.dayStart.value);
        const endTime = U.parseHM(this.elements.dayEnd.value);

        if (startTime === null || endTime === null) {
            alert('Некорректное время');
            return;
        }

        // Обновляем настройки
        await Store.update(current => ({
            ...current,
            prefs: {
                ...current.prefs,
                dayStart: this.elements.dayStart.value,
                dayEnd: this.elements.dayEnd.value
            }
        }));

        alert('Время дня обновлено');
    }

    openSlotModal(index = null) {
        this.editingSlot = index !== null ? this.slots[index] : null;

        if (this.editingSlot) {
            this.elements.modalTitle.textContent = 'Редактировать слот';
            this.elements.slotTime.value = this.editingSlot.time;
            this.elements.slotDuration.value = this.editingSlot.dur || 60;
            this.elements.slotPrimary.value = this.editingSlot.primary || '';
            this.elements.slotAlt.value = this.editingSlot.alt || '';
            this.elements.slotTag.value = this.editingSlot.tag || '';

            // Устанавливаем тип
            document.querySelector(`input[name="slotType"][value="${this.editingSlot.type || 'P'}"]`).checked = true;

            this.elements.deleteSlotBtn.style.display = 'block';
        } else {
            this.elements.modalTitle.textContent = 'Добавить слот';
            this.elements.slotTime.value = '';
            this.elements.slotDuration.value = Store.get().prefs.defaultDur || 60;
            this.elements.slotPrimary.value = '';
            this.elements.slotAlt.value = '';
            this.elements.slotTag.value = '';

            document.querySelector('input[name="slotType"][value="P"]').checked = true;
            this.elements.deleteSlotBtn.style.display = 'none';
        }

        this.elements.slotModal.style.display = 'flex';
        this.elements.slotTime.focus();
    }

    closeSlotModal() {
        this.elements.slotModal.style.display = 'none';
        this.editingSlot = null;
        this.elements.slotForm.reset();
    }

    async saveSlot() {
        const time = this.elements.slotTime.value;
        const duration = parseInt(this.elements.slotDuration.value);
        const primary = this.elements.slotPrimary.value.trim();
        const alt = this.elements.slotAlt.value.trim();
        const tag = this.elements.slotTag.value.trim();
        const type = document.querySelector('input[name="slotType"]:checked').value;

        if (!time) {
            alert('Укажите время');
            return;
        }

        if (duration < 15 || duration > 240) {
            alert('Длительность должна быть от 15 до 240 минут');
            return;
        }

        const slot = {
            id: this.editingSlot?.id || U.generateId(),
            time,
            dur: duration,
            primary,
            alt,
            tag,
            type
        };

        // Обновляем или добавляем слот
        const newSlots = this.editingSlot
            ? this.slots.map(s => s.id === this.editingSlot.id ? slot : s)
            : [...this.slots, slot];

        // Сортируем по времени
        newSlots.sort((a, b) => U.parseHM(a.time) - U.parseHM(b.time));

        await Store.update(current => ({
            ...current,
            weeklyTemplate: {
                ...current.weeklyTemplate,
                [this.currentDay]: newSlots
            }
        }));

        this.closeSlotModal();
        this.loadDay(this.currentDay);
    }

    async deleteSlot() {
        if (!this.editingSlot) return;

        if (confirm('Удалить этот слот?')) {
            const newSlots = this.slots.filter(s => s.id !== this.editingSlot.id);

            await Store.update(current => ({
                ...current,
                weeklyTemplate: {
                    ...current.weeklyTemplate,
                    [this.currentDay]: newSlots
                }
            }));

            this.closeSlotModal();
            this.loadDay(this.currentDay);
        }
    }

    async deleteSlotByIndex(index) {
        const newSlots = [...this.slots];
        newSlots.splice(index, 1);

        await Store.update(current => ({
            ...current,
            weeklyTemplate: {
                ...current.weeklyTemplate,
                [this.currentDay]: newSlots
            }
        }));
    }
}

// Запуск страницы расписания
document.addEventListener('DOMContentLoaded', () => {
    new SchedulePage();
});