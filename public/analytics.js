class AnalyticsPage {
    constructor() {
        this.charts = {};
        this.data = {
            progress: [],
            taskTypes: {},
            recentActivity: []
        };

        this.init();
    }

    async init() {
        await Store.load();

        this.elements = {
            currentStreak: document.getElementById('currentStreak'),
            totalDone: document.getElementById('totalDone'),
            avgProgress: document.getElementById('avgProgress'),
            periodSelect: document.getElementById('periodSelect'),
            progressChart: document.getElementById('progressChart'),
            typeChart: document.getElementById('typeChart'),
            recentActivity: document.getElementById('recentActivity'),
            exportBtn: document.getElementById('exportBtn')
        };

        this.setupCharts();
        this.setupEvents();
        this.updateData();
    }

    setupCharts() {
        // Прогресс по дням
        this.charts.progress = new Chart(this.elements.progressChart.getContext('2d'), {
            type: 'bar',
            data: {
                labels: [],
                datasets: [{
                    label: 'Прогресс (%)',
                    data: [],
                    backgroundColor: '#7c5cff',
                    borderColor: '#6347e0',
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        ticks: {
                            callback: value => value + '%'
                        }
                    }
                }
            }
        });

        // Распределение по типам задач
        this.charts.typeChart = new Chart(this.elements.typeChart.getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: ['Primary (P)', 'Alternative (A)', 'Пропущено'],
                datasets: [{
                    data: [0, 0, 0],
                    backgroundColor: ['#2ee6a6', '#ffcf5a', '#ff5d7a']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    }
                }
            }
        });
    }

    setupEvents() {
        // Изменение периода
        this.elements.periodSelect.addEventListener('change', () => {
            this.updateData();
        });

        // Экспорт данных
        this.elements.exportBtn.addEventListener('click', () => {
            this.exportData();
        });
    }

    updateData() {
        const store = Store.get();
        const period = parseInt(this.elements.periodSelect.value);

        // Общая статистика
        this.elements.currentStreak.textContent = Store.getStreak();

        const totalDone = store.log.filter(entry => entry.action === 'done').length;
        this.elements.totalDone.textContent = totalDone;

        // Средний прогресс за период
        const avgProgress = this.calculateAverageProgress(period);
        this.elements.avgProgress.textContent = `${avgProgress}%`;

        // Прогресс по дням
        this.updateProgressChart(period);

        // Распределение по типам
        this.updateTypeDistribution();

        // Последняя активность
        this.updateRecentActivity();
    }

    calculateAverageProgress(days) {
        let totalProgress = 0;
        let daysWithData = 0;

        for (let i = 0; i < days; i++) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateISO = U.todayISO(date);
            const progress = Store.getProgress(dateISO);

            totalProgress += progress;
            daysWithData++;
        }

        return daysWithData > 0 ? Math.round(totalProgress / daysWithData) : 0;
    }

    updateProgressChart(days) {
        const labels = [];
        const data = [];

        for (let i = days - 1; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);

            const dayLabel = this.formatDateLabel(date);
            labels.push(dayLabel);

            const dateISO = U.todayISO(date);
            const progress = Store.getProgress(dateISO);
            data.push(progress);
        }

        this.charts.progress.data.labels = labels;
        this.charts.progress.data.datasets[0].data = data;
        this.charts.progress.update();
    }

    updateTypeDistribution() {
        const store = Store.get();
        const last30Days = store.log.filter(entry => {
            const entryDate = new Date(entry.date);
            const daysAgo = (Date.now() - entryDate.getTime()) / (1000 * 60 * 60 * 24);
            return daysAgo <= 30;
        });

        const counts = {
            primary: 0,
            alternative: 0,
            skipped: 0
        };

        last30Days.forEach(entry => {
            if (entry.action === 'skip') {
                counts.skipped++;
            } else if (entry.action === 'done') {
                if (entry.type === 'P') {
                    counts.primary++;
                } else if (entry.type === 'A') {
                    counts.alternative++;
                }
            }
        });

        this.charts.typeChart.data.datasets[0].data = [
            counts.primary,
            counts.alternative,
            counts.skipped
        ];
        this.charts.typeChart.update();
    }

    updateRecentActivity() {
        const store = Store.get();
        const recentLogs = store.log.slice(0, 10);

        if (recentLogs.length === 0) {
            this.elements.recentActivity.innerHTML = `
                <div class="emptyState">
                    <div class="emptyIcon">📝</div>
                    <div class="emptyTitle">Нет активности</div>
                    <div class="emptySubtitle">Выполните первую задачу</div>
                </div>
            `;
            return;
        }

        let html = '<div class="activityList">';

        recentLogs.forEach(entry => {
            const date = new Date(entry.timestamp || Date.now());
            const timeStr = date.toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit'
            });

            const actionIcon = entry.action === 'done' ? '✅' : '⏭️';
            const typeBadge = entry.type === 'A' ? 'A' : 'P';
            const duration = entry.duration ? `${entry.duration}м` : '';

            html += `
                <div class="activityItem">
                    <div class="activityTime">${timeStr}</div>
                    <div class="activityContent">
                        <span class="activityIcon">${actionIcon}</span>
                        <span class="activityTitle">${U.escapeHTML(entry.title)}</span>
                        <span class="activityMeta">
                            <span class="badge">${typeBadge}</span>
                            <span class="badge">${duration}</span>
                        </span>
                    </div>
                </div>
            `;
        });

        html += '</div>';
        this.elements.recentActivity.innerHTML = html;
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
        const store = Store.get();
        const data = {
            exportDate: new Date().toISOString(),
            statistics: {
                streak: Store.getStreak(),
                totalTasksDone: store.log.filter(e => e.action === 'done').length,
                aTasksDone: store.log.filter(e => e.action === 'done' && e.type === 'A').length,
                averageProgress: this.calculateAverageProgress(30)
            },
            recentLogs: store.log.slice(0, 50),
            weeklyTemplate: store.weeklyTemplate,
            preferences: store.prefs
        };

        const blob = new Blob([JSON.stringify(data, null, 2)], {
            type: 'application/json'
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `hardplan-export-${U.todayISO()}.json`;
        a.click();

        URL.revokeObjectURL(url);

        alert('Данные экспортированы');
    }
}

// Запуск страницы аналитики
document.addEventListener('DOMContentLoaded', () => {
    new AnalyticsPage();
});