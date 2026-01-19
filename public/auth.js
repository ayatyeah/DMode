// DMode Authentication
class DModeAuth {
    constructor() {
        this.isLoading = false;
        this.init();
    }

    init() {
        this.elements = {
            loginForm: document.getElementById('login-form'),
            registerForm: document.getElementById('register-form'),
            emailInput: document.getElementById('email'),
            passwordInput: document.getElementById('password'),
            confirmPasswordInput: document.getElementById('confirm-password'),
            loginButton: document.getElementById('login-button'),
            registerButton: document.getElementById('register-button'),
            errorMessage: document.getElementById('error-message'),
            guestButton: document.getElementById('guest-button')
        };

        this.setupEventListeners();
        this.checkAutoLogin();
    }

    setupEventListeners() {
        // Форма входа
        if (this.elements.loginForm) {
            this.elements.loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleLogin();
            });
        }

        // Форма регистрации
        if (this.elements.registerForm) {
            this.elements.registerForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleRegister();
            });
        }

        // Гостевой режим
        if (this.elements.guestButton) {
            this.elements.guestButton.addEventListener('click', () => {
                this.handleGuestMode();
            });
        }
    }

    async handleLogin() {
        const email = this.elements.emailInput?.value.trim();
        const password = this.elements.passwordInput?.value;

        if (!email || !password) {
            this.showError('Введите email и пароль');
            return;
        }

        if (!DModeUtils.validateEmail(email)) {
            this.showError('Введите корректный email');
            return;
        }

        this.setLoading(true);

        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Ошибка входа');
            }

            // Сохранение токена
            localStorage.setItem('dmode-token', data.token);
            localStorage.setItem('dmode-user', JSON.stringify({
                id: data.userId,
                email: data.email
            }));

            // Сохранение данных
            if (data.data) {
                DModeUtils.setEncrypted('dmode-data', data.data);
            }

            // Редирект на главную
            window.location.href = '/';

        } catch (error) {
            this.showError(error.message);
        } finally {
            this.setLoading(false);
        }
    }

    async handleRegister() {
        const email = this.elements.emailInput?.value.trim();
        const password = this.elements.passwordInput?.value;
        const confirmPassword = this.elements.confirmPasswordInput?.value;

        if (!email || !password) {
            this.showError('Введите email и пароль');
            return;
        }

        if (!DModeUtils.validateEmail(email)) {
            this.showError('Введите корректный email');
            return;
        }

        if (password.length < 6) {
            this.showError('Пароль должен быть не менее 6 символов');
            return;
        }

        if (password !== confirmPassword) {
            this.showError('Пароли не совпадают');
            return;
        }

        this.setLoading(true);

        try {
            const response = await fetch('/api/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Ошибка регистрации');
            }

            // Сохранение токена
            localStorage.setItem('dmode-token', data.token);
            localStorage.setItem('dmode-user', JSON.stringify({
                id: data.userId,
                email: data.email
            }));

            // Сохранение данных
            if (data.data) {
                DModeUtils.setEncrypted('dmode-data', data.data);
            }

            // Редирект на главную
            window.location.href = '/';

        } catch (error) {
            this.showError(error.message);
        } finally {
            this.setLoading(false);
        }
    }

    handleGuestMode() {
        // Создание гостевых данных
        const guestData = {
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
            createdAt: new Date().toISOString(),
            lastSync: Date.now()
        };

        // Сохранение гостевых данных
        DModeUtils.setEncrypted('dmode-data', guestData);
        localStorage.removeItem('dmode-token');
        localStorage.removeItem('dmode-user');

        // Редирект на главную
        window.location.href = '/';
    }

    checkAutoLogin() {
        const token = localStorage.getItem('dmode-token');
        const user = localStorage.getItem('dmode-user');

        if (token && user) {
            try {
                const userData = JSON.parse(user);
                if (userData.id) {
                    // Если пользователь уже авторизован и находится на странице входа/регистрации
                    if (window.location.pathname.includes('/login') ||
                        window.location.pathname.includes('/register')) {
                        window.location.href = '/';
                    }
                }
            } catch (error) {
                // Невалидные данные, продолжаем
            }
        }
    }

    showError(message) {
        if (this.elements.errorMessage) {
            this.elements.errorMessage.textContent = message;
            this.elements.errorMessage.style.display = 'block';

            setTimeout(() => {
                this.elements.errorMessage.style.display = 'none';
            }, 5000);
        } else {
            alert(message);
        }
    }

    setLoading(loading) {
        this.isLoading = loading;

        const buttons = [
            this.elements.loginButton,
            this.elements.registerButton
        ];

        buttons.forEach(button => {
            if (button) {
                button.disabled = loading;
                if (loading) {
                    button.dataset.originalText = button.textContent;
                    button.innerHTML = '<span class="loading"></span>';
                } else {
                    button.textContent = button.dataset.originalText || button.textContent;
                }
            }
        });
    }

    static logout() {
        const token = localStorage.getItem('dmode-token');

        if (token) {
            fetch('/api/logout', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            }).catch(() => {});
        }

        localStorage.removeItem('dmode-token');
        localStorage.removeItem('dmode-user');

        window.location.href = '/login';
    }
}

// Инициализация
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('login-form') || document.getElementById('register-form')) {
        window.dmodeAuth = new DModeAuth();
    }
});