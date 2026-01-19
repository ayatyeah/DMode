const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const compression = require("compression");
const helmet = require("helmet");

const app = express();
const PORT = process.env.PORT || 3000;

// Конфигурация
const SESSIONS_FILE = path.join(__dirname, "data", "sessions.json");
const USERS_DIR = path.join(__dirname, "data", "users");
const SESSION_DURATION = 30 * 24 * 60 * 60 * 1000; // 30 дней

// Инициализация файлов
if (!fs.existsSync(path.dirname(SESSIONS_FILE))) {
  fs.mkdirSync(path.dirname(SESSIONS_FILE), { recursive: true });
}
if (!fs.existsSync(SESSIONS_FILE)) {
  fs.writeFileSync(SESSIONS_FILE, "{}");
}
if (!fs.existsSync(USERS_DIR)) {
  fs.mkdirSync(USERS_DIR, { recursive: true });
}

// Миддлвары
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public"), {
  maxAge: "1d",
  etag: true
}));

// Утилиты
function hashPassword(password) {
  return crypto.createHash('sha256').update(password + 'dmode-salt').digest('hex');
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function getSessions() {
  try {
    return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveSessions(sessions) {
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
}

function getUserFile(userId) {
  return path.join(USERS_DIR, `${userId}.json`);
}

function getUserData(userId) {
  try {
    const file = getUserFile(userId);
    if (fs.existsSync(file)) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));

      // Гарантируем наличие обязательных полей
      return {
        prefs: {
          aLimit: 2,
          defaultDur: 60,
          dayStart: "06:00",
          dayEnd: "22:00",
          vibe: true,
          particles: true,
          ...(data.prefs || {})
        },
        weeklyTemplate: data.weeklyTemplate || {
          "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": []
        },
        log: data.log || [],
        createdAt: data.createdAt || new Date().toISOString(),
        lastSync: data.lastSync || Date.now()
      };
    }
  } catch (e) {
    console.error("Error reading user data:", e);
  }
  return null;
}

function saveUserData(userId, data) {
  const file = getUserFile(userId);
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// Middleware проверки авторизации
function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');

  if (!token) {
    return res.status(401).json({ error: 'Требуется авторизация' });
  }

  const sessions = getSessions();
  const session = sessions[token];

  if (!session || session.expires < Date.now()) {
    return res.status(401).json({ error: 'Сессия истекла' });
  }

  req.userId = session.userId;
  req.userEmail = session.email;
  next();
}

// API: Регистрация
app.post("/api/register", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password || password.length < 6) {
      return res.status(400).json({ error: 'Неверные данные' });
    }

    // Проверка существующего пользователя
    const usersFile = path.join(USERS_DIR, 'index.json');
    let users = {};

    if (fs.existsSync(usersFile)) {
      users = JSON.parse(fs.readFileSync(usersFile, 'utf8'));
    }

    if (users[email]) {
      return res.status(409).json({ error: 'Пользователь уже существует' });
    }

    // Создание пользователя
    const userId = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password);

    users[email] = {
      id: userId,
      passwordHash,
      createdAt: new Date().toISOString()
    };

    fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));

    // Создание данных пользователя по умолчанию
    const defaultData = {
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
            id: "default-1",
            title: "Утренняя рутина",
            startTime: "06:00",
            duration: 60,
            type: "P",
            tag: "утро"
          },
          {
            id: "default-2",
            title: "Работа над проектом",
            startTime: "09:00",
            duration: 60,
            type: "P",
            tag: "работа"
          }
        ],
        "2": [],
        "3": [],
        "4": [],
        "5": [],
        "6": []
      },
      log: [],
      createdAt: new Date().toISOString(),
      lastSync: Date.now()
    };

    saveUserData(userId, defaultData);

    // Создание сессии
    const token = generateToken();
    const sessions = getSessions();

    sessions[token] = {
      userId,
      email,
      createdAt: Date.now(),
      expires: Date.now() + SESSION_DURATION
    };

    saveSessions(sessions);

    res.json({
      token,
      userId,
      email,
      data: defaultData
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// API: Вход
app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Неверные данные' });
    }

    // Загрузка пользователей
    const usersFile = path.join(USERS_DIR, 'index.json');
    if (!fs.existsSync(usersFile)) {
      return res.status(401).json({ error: 'Пользователь не найден' });
    }

    const users = JSON.parse(fs.readFileSync(usersFile, 'utf8'));
    const user = users[email];

    if (!user || user.passwordHash !== hashPassword(password)) {
      return res.status(401).json({ error: 'Неверный email или пароль' });
    }

    // Создание сессии
    const token = generateToken();
    const sessions = getSessions();

    sessions[token] = {
      userId: user.id,
      email,
      createdAt: Date.now(),
      expires: Date.now() + SESSION_DURATION
    };

    saveSessions(sessions);

    // Загрузка данных пользователя
    const userData = getUserData(user.id);

    res.json({
      token,
      userId: user.id,
      email,
      data: userData
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// API: Выход
app.post("/api/logout", requireAuth, (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const sessions = getSessions();

    delete sessions[token];
    saveSessions(sessions);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// API: Получение данных
app.get("/api/data", requireAuth, (req, res) => {
  try {
    const userData = getUserData(req.userId);
    res.json(userData);
  } catch (error) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// API: Сохранение данных
app.post("/api/data", requireAuth, (req, res) => {
  try {
    const data = req.body;
    data.lastSync = Date.now();
    saveUserData(req.userId, data);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// API: Синхронизация
app.post("/api/sync", requireAuth, (req, res) => {
  try {
    const { lastSync, data } = req.body;
    const serverData = getUserData(req.userId);

    // Простая стратегия: клиент всегда побеждает при конфликте
    if (data && data.lastSync > (serverData?.lastSync || 0)) {
      saveUserData(req.userId, data);
      res.json({ success: true, data });
    } else if (serverData) {
      res.json({ success: true, data: serverData });
    } else {
      res.status(404).json({ error: 'Данные не найдены' });
    }
  } catch (error) {
    console.error('Sync error:', error);
    res.status(500).json({ error: 'Ошибка синхронизации' });
  }
});

// API: Проверка здоровья
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Статические страницы
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "login.html"));
});

app.get("/register", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "register.html"));
});

app.get("/schedule", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "schedule.html"));
});

app.get("/analytics", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "analytics.html"));
});

// Fallback для PWA
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Запуск
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 DMode запущен на http://localhost:${PORT}`);
  console.log(`📱 PWA готов к установке`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('Получен SIGTERM, останавливаем сервер...');
  server.close(() => {
    console.log('Сервер остановлен');
    process.exit(0);
  });
});