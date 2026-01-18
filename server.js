const express = require("express");
const path = require("path");
const fs = require("fs");
const compression = require("compression");
const helmet = require("helmet");

const app = express();
const PORT = process.env.PORT || 3000;

// Оптимизации
app.use(helmet({
  contentSecurityPolicy: false, // Отключаем для гибкости PWA
  crossOriginEmbedderPolicy: false
}));
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public"), {
  maxAge: "1d",
  etag: true,
  lastModified: true
}));

const STORE_PATH = path.join(__dirname, "data", "store.json");

function ensureStore() {
  if (!fs.existsSync(path.dirname(STORE_PATH))) {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const init = {
      prefs: {
        aLimit: 2,
        defaultDur: 60,
        dayStart: "06:00",
        dayEnd: "22:00",
        vibe: true
      },
      weeklyTemplate: {
        "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": []
      },
      log: []
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(init, null, 2), "utf-8");
  }
}

function readStore() {
  ensureStore();
  const raw = fs.readFileSync(STORE_PATH, "utf-8");
  try {
    return JSON.parse(raw);
  } catch(e) {
    console.error("Store parse error:", e);
    return null;
  }
}

function writeStore(data) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf-8");
}

// API
app.get("/api/store", (req, res) => {
  const s = readStore();
  if (!s) return res.status(500).json({ error: "store read failed" });
  res.json(s);
});

app.post("/api/store", (req, res) => {
  const body = req.body;
  if (!body || typeof body !== "object") {
    return res.status(400).json({ error: "invalid body" });
  }

  const current = readStore() || {};
  const next = {
    prefs: { ...current.prefs, ...(body.prefs || {}) },
    weeklyTemplate: body.weeklyTemplate || current.weeklyTemplate || { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] },
    log: Array.isArray(body.log) ? body.log.slice(0, 5000) : (current.log || [])
  };

  writeStore(next);
  res.json({ ok: true });
});

app.get("/api/week-template/:dow", (req, res) => {
  const dow = req.params.dow;
  const s = readStore();
  const template = s?.weeklyTemplate?.[dow] || [];
  res.json({ dow, template });
});

app.put("/api/week-template/:dow/:time", (req, res) => {
  const { dow, time } = req.params;
  const { primary, alt, tag, dur } = req.body;

  const s = readStore();
  if (!s) return res.status(500).json({ error: "store read failed" });

  const slots = s.weeklyTemplate[dow] || [];
  const index = slots.findIndex(slot => slot.time === time);

  if (index === -1) {
    slots.push({
      time,
      primary: primary || "",
      alt: alt || "",
      tag: tag || "",
      dur: dur || 60,
      id: Date.now().toString(36) + Math.random().toString(36).slice(2)
    });
  } else {
    slots[index] = {
      ...slots[index],
      primary: primary || "",
      alt: alt || "",
      tag: tag || "",
      dur: dur || slots[index].dur || 60
    };
  }

  s.weeklyTemplate[dow] = slots;
  writeStore(s);
  res.json({ ok: true });
});

app.delete("/api/week-template/:dow/:time", (req, res) => {
  const { dow, time } = req.params;
  const s = readStore();
  if (!s) return res.status(500).json({ error: "store read failed" });

  s.weeklyTemplate[dow] = (s.weeklyTemplate[dow] || []).filter(slot => slot.time !== time);
  writeStore(s);
  res.json({ ok: true });
});

// Статические страницы
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.get("/schedule", (req, res) => res.sendFile(path.join(__dirname, "public", "schedule.html")));
app.get("/analytics", (req, res) => res.sendFile(path.join(__dirname, "public", "analytics.html")));
app.get("/slots", (req, res) => res.sendFile(path.join(__dirname, "public", "slots.html")));
app.get("/settings", (req, res) => res.sendFile(path.join(__dirname, "public", "settings.html")));

// Fallback для SPA
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Оптимизированный слушатель
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 HardPlan V4 запущен на http://localhost:${PORT}`);
  console.log(`📱 PWA готов к установке`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  server.close(() => {
    console.log('Сервер остановлен');
    process.exit(0);
  });
});