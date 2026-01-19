// Частицы для фона
class Particles {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.particles = [];
        this.mouse = { x: 0, y: 0, radius: 100 };
        this.settings = {
            density: 30,
            particleSize: 2,
            lineDistance: 100,
            speed: 0.5,
            color: 'rgba(124, 92, 255, 0.3)',
            lineColor: 'rgba(124, 92, 255, 0.1)'
        };

        this.init();
        this.animate();

        // Ресайз
        window.addEventListener('resize', () => this.resize());

        // Движение мыши
        window.addEventListener('mousemove', (e) => {
            this.mouse.x = e.clientX;
            this.mouse.y = e.clientY;
        });

        // Касания на мобильных
        window.addEventListener('touchmove', (e) => {
            this.mouse.x = e.touches[0].clientX;
            this.mouse.y = e.touches[0].clientY;
            e.preventDefault();
        }, { passive: false });

        // Отслеживание настроек
        this.checkSettings();
    }

    init() {
        this.resize();
        this.createParticles();
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.createParticles();
    }

    createParticles() {
        this.particles = [];
        const particleCount = Math.floor((this.canvas.width * this.canvas.height) / 10000 * this.settings.density);

        for (let i = 0; i < particleCount; i++) {
            this.particles.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                size: Math.random() * this.settings.particleSize + 1,
                speedX: (Math.random() - 0.5) * this.settings.speed,
                speedY: (Math.random() - 0.5) * this.settings.speed,
                color: this.settings.color
            });
        }
    }

    drawParticles() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Рисуем линии между частицами
        for (let i = 0; i < this.particles.length; i++) {
            for (let j = i + 1; j < this.particles.length; j++) {
                const dx = this.particles[i].x - this.particles[j].x;
                const dy = this.particles[i].y - this.particles[j].y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < this.settings.lineDistance) {
                    this.ctx.beginPath();
                    this.ctx.strokeStyle = this.settings.lineColor;
                    this.ctx.lineWidth = 1 - (distance / this.settings.lineDistance);
                    this.ctx.moveTo(this.particles[i].x, this.particles[i].y);
                    this.ctx.lineTo(this.particles[j].x, this.particles[j].y);
                    this.ctx.stroke();
                }
            }
        }

        // Рисуем частицы
        this.particles.forEach(particle => {
            this.ctx.beginPath();
            this.ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            this.ctx.fillStyle = particle.color;
            this.ctx.fill();

            // Взаимодействие с мышью
            const dx = this.mouse.x - particle.x;
            const dy = this.mouse.y - particle.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < this.mouse.radius) {
                const angle = Math.atan2(dy, dx);
                const force = (this.mouse.radius - distance) / this.mouse.radius;

                particle.x -= Math.cos(angle) * force * 2;
                particle.y -= Math.sin(angle) * force * 2;
            }

            // Движение
            particle.x += particle.speedX;
            particle.y += particle.speedY;

            // Отскок от краёв
            if (particle.x < 0 || particle.x > this.canvas.width) particle.speedX *= -1;
            if (particle.y < 0 || particle.y > this.canvas.height) particle.speedY *= -1;

            // Ограничение
            particle.x = Math.max(0, Math.min(this.canvas.width, particle.x));
            particle.y = Math.max(0, Math.min(this.canvas.height, particle.y));
        });
    }

    animate() {
        this.drawParticles();
        requestAnimationFrame(() => this.animate());
    }

    updateSettings(settings) {
        this.settings = { ...this.settings, ...settings };
        this.createParticles();
    }

    checkSettings() {
        // Проверка настроек каждые 5 секунд
        setInterval(() => {
            const data = window.DModeStore?.get();
            if (data && data.prefs && data.prefs.particles === false) {
                this.canvas.style.display = 'none';
            } else {
                this.canvas.style.display = 'block';
            }
        }, 5000);
    }
}

// Инициализация при загрузке
document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('particles');
    if (canvas) {
        window.particles = new Particles(canvas);
    }
});