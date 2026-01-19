// DMode Analytics
class DModeAnalytics {
    constructor() {
        this.chart = null;
        this.isInitialized = false;

        this.init();
    }

    async init() {
        await Store.init();

        this.elements = {
            periodSelect: document.getElementById('period-select'),
            progressChart: document.getElementById('progress-chart'),
            streakValue: document.getElementById('streak-value'),
            totalTasksValue: document.getElementById('total-tasks-value'),
            avgProgressValue: document.getElementById('avg-progress-value'),
            pTasksValue: document.getElementById('p-tasks-value'),
            aTasksValue: document.getElementById('a-tasks-value'),
            skippedValue: document.getElementById('skipped-value'),
            historyList: document.getElementById('history-list'),
            exportButton: document.getElementById('export-button')
        };

        this.setupEventListeners();
        this.render();
        this.isInitialized = true;

        // Подписка на изменения Store
        Store.subscribe(() => {
            if (this.isInitialized) {
                this.render();
            }
        });
    }

    setupEventListeners() {
        // Изменение периода
        if (this.elements.periodSelect) {
            this.elements.periodSelect.addEventListener('change', () => {
                this.render();
            });
        }

        // Экспорт данных
        if (this.elements.exportButton) {
            this.elements.exportButton.addEventListener('click', () => {
                this.exportData();
            });
        }
    }

    render() {
        this.renderStats();
        this.renderChart();
        this.renderHistory();
    }

    renderStats() {
        const data = Store.get();
        if (!data) return;

        // Стрик
        const streak = Store.getStreak();
        if (this.elements.streakValue) {
            this.elements.streakValue.textContent = streak;
        }

        // Всего задач
        const totalTasks = data.log?.length || 0;
        if (this.elements.totalTasksValue) {
            this.elements.totalTasksValue.textContent = totalTasks;
        }

        // Средний прогресс
        const avgProgress = this.calculateAverageProgress();
        if (this.elements.avgProgressValue) {
            this.elements.avgProgressValue.textContent = `${avgProgress}%`;
        }

        // Статистика по типам задач
        const pTasks = data.log?.filter(l => l.type === 'P').length || 0;
        const aTasks = data.log?.filter(l => l.type === 'A').length || 0;
        const skipped = data.log?.filter(l => l.action === 'skip').length || 0;

        if (this.elements.pTasksValue) {
            this.elements.pTasksValue.textContent = pTasks;
        }

        if (this.elements.aTasksValue) {
            this.elements.aTasksValue.textContent = aTasks;
        }

        if (this.elements.skippedValue) {
            this.elements.skippedValue.textContent = skipped;
        }
    }

    renderChart() {
        const ctx = this.elements.progressChart?.getContext('2d');
        if (!ctx) return;

        // Очистка предыдущего графика
        if (this.chart) {
            this.chart.destroy();
        }

        const period = parseInt(this.elements.periodSelect?.value || '7');
        const chartData = this.getChartData(period);

        this.chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: chartData.labels,
                datasets: [{
                    label: 'Прогресс (%)',
                    data: chartData.values,
                    backgroundColor: 'rgba(124, 92, 255, 0.3)',
                    borderColor: 'rgba(124, 92, 255, 0.8)',
                    borderWidth: 1,
                    borderRadius: 4,
                    borderSkipped: false
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                        },
                        ticks: {
                            color: 'rgba(255, 255, 255, 0.7)',
                            callback: value => value + '%'
                        }
                    },
                    x: {
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                        },
                        ticks: {
                            color: 'rgba(255, 255, 255, 0.7)'
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        backgroundColor: 'rgba(12, 16, 30, 0.9)',
                        titleColor: 'rgba(255, 255, 255, 0.9)',
                        bodyColor: 'rgba(255, 255, 255, 0.7)',
                        borderColor: 'rgba(255, 255, 255, 0.1)',
                        borderWidth: 1
                    }
                }
            }
        });
    }

    renderHistory() {
        const data = Store.get();
        const logs = data?.log || [];

        if (!this.elements.historyList) return;

        if (logs.length === 0) {
            this.elements.historyList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📝</div>
                    <div class="empty-title">Нет истории</div>
                    <div class="empty-subtitle">Выполните первую задачу</div>
                </div>
            `;
            return;
        }

        // Ограничиваем показ последними 50 записями
        const recentLogs = logs.slice(0, 50);

        let html = '';

        recentLogs.forEach(log => {
            const date = new Date(log.timestamp);
            const timeStr = date.toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit'
            });

            const actionIcon = log.action === 'done' ? '✅' : '⏭️';
            const actionColor = log.action === 'done'
                ? (log.type === 'P' ? '#2ee6a6' : '#ffcf5a')
                : '#ff5d7a';

            html += `
                <div class="history-item">
                    <div class="history-time">${timeStr}</div>
                    <div class="history-content">
                        <div class="history-title">${DModeUtils.escapeHTML(log.slotTitle)}</div>
                        <div class="history-meta">
                            <span style="color: ${actionColor}">${actionIcon} ${log.action === 'done' ? 'Выполнено' : 'Пропущено'}</span>
                            <span>${log.duration} мин</span>
                            <span class="slot-type ${log.type}">${log.type}</span>
                        </div>
                    </div>
                </div>
            `;
        });

        this.elements.historyList.innerHTML = html;
    }

    getChartData(days) {
        const data = Store.get();
        const logs = data?.log || [];

        const result = {
            labels: [],
            values: []
        };

        // Подготавливаем данные за последние N дней
        for (let i = days - 1; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = DModeUtils.todayISO(date);

            // Добавляем метку (короткое название дня)
            const dayLabel = this.formatDateLabel(date);
            result.labels.push(dayLabel);

            // Считаем прогресс за день
            const dayLogs = logs.filter(l => l.date === dateStr);
            const completed = dayLogs.filter(l => l.action === 'done').length;

            // Получаем общее количество слотов за этот день недели
            const weekday = date.getDay().toString();
            const daySlots = data?.weeklyTemplate?.[weekday] || [];
            const total = daySlots.length;

            const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
            result.values.push(progress);
        }

        return result;
    }

    calculateAverageProgress() {
        const data = Store.get();
        const logs = data?.log || [];

        let totalProgress = 0;
        let daysWithData = 0;

        // Берем последние 30 дней
        for (let i = 0; i < 30; i++) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = DModeUtils.todayISO(date);

            const dayLogs = logs.filter(l => l.date === dateStr);
            const completed = dayLogs.filter(l => l.action === 'done').length;

            const weekday = date.getDay().toString();
            const daySlots = data?.weeklyTemplate?.[weekday] || [];
            const total = daySlots.length;

            if (total > 0) {
                totalProgress += Math.round((completed / total) * 100);
                daysWithData++;
            }
        }

        return daysWithData > 0 ? Math.round(totalProgress / daysWithData) : 0;
    }

    formatDateLabel(date) {
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        if (date.toDateString() === today.toDateString()) {
            return 'Сегодня';
        } else if (date.toDateString() === yesterday.toDateString()) {
            return 'Вчера';
        } else {
            const days = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
            return days[date.getDay()];
        }
    }

    exportData() {
        const data = Store.get();
        const exportData = {
            exportDate: new Date().toISOString(),
            version: '1.0.0',
            statistics: {
                streak: Store.getStreak(),
                totalTasks: data?.log?.length || 0,
                pTasks: data?.log?.filter(l => l.type === 'P').length || 0,
                aTasks: data?.log?.filter(l => l.type === 'A').length || 0,
                skipped: data?.log?.filter(l => l.action === 'skip').length || 0,
                averageProgress: this.calculateAverageProgress()
            },
            recentLogs: data?.log?.slice(0, 100) || [],
            weeklyTemplate: data?.weeklyTemplate || {},
            preferences: data?.prefs || {}
        };

        const blob = new Blob([JSON.stringify(exportData, null, 2)], {
            type: 'application/json'
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `dmode-export-${DModeUtils.todayISO()}.json`;
        a.click();

        URL.revokeObjectURL(url);

        alert('Данные экспортированы');
    }
}

// Инициализация
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('progress-chart')) {
        window.dmodeAnalytics = new DModeAnalytics();
    }
});