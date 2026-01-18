import express from "express";
import path from "path";
import fs from "fs";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

const STORE_PATH = path.join(__dirname, "data", "store.txt");
const DEVICE_TTL_DAYS = 6;
const INACTIVITY_DAYS = 4;

const nowMs = () => Date.now();
const daysMs = (d) => d * 24 * 60 * 60 * 1000;
const clampInt = (v, min, max, fb) => {
  const n = Number(String(v).replace(/[^\d]/g, ""));
  if (!Number.isFinite(n)) return fb;
  return Math.max(min, Math.min(max, n));
};
const safeUser = (u) => ({ id: u.id, username: u.username, createdAt: u.createdAt });

function loadStore() {
  if (!fs.existsSync(STORE_PATH)) fs.writeFileSync(STORE_PATH, `{"users":{},"sessions":{}}`, "utf8");
  const raw = fs.readFileSync(STORE_PATH, "utf8").trim();
  try {
    const data = JSON.parse(raw || "{}");
    if (!data.users) data.users = {};
    if (!data.sessions) data.sessions = {};
    return data;
  } catch {
    return { users: {}, sessions: {} };
  }
}

function saveStoreAtomic(store) {
  const tmp = STORE_PATH + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(store), "utf8");
  fs.renameSync(tmp, STORE_PATH);
}

let store = loadStore();

function defaultSettings() {
  return { startHour: 9, endHour: 22, slotMin: 60, autoNow: true };
}

function buildSlots(startHour, endHour, slotMin) {
  const slots = [];
  const totalMin = Math.max(0, (endHour - startHour) * 60);
  const count = Math.max(0, Math.floor(totalMin / slotMin));
  for (let i = 0; i < count; i++) {
    const minFromStart = i * slotMin;
    const hh = startHour + Math.floor(minFromStart / 60);
    const mm = minFromStart % 60;
    const t = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    slots.push({ time: t, primary: "", alt: "", tag: "" });
  }
  return slots;
}

function buildWeekTemplate(settings) {
  const week = [];
  for (let d = 0; d < 7; d++) week.push(buildSlots(settings.startHour, settings.endHour, settings.slotMin));
  return week;
}

function ensureWeekShape(user) {
  const s = user.settings;
  const target = buildSlots(s.startHour, s.endHour, s.slotMin);
  if (!Array.isArray(user.weekTemplate) || user.weekTemplate.length !== 7) user.weekTemplate = buildWeekTemplate(s);

  for (let d = 0; d < 7; d++) {
    const cur = Array.isArray(user.weekTemplate[d]) ? user.weekTemplate[d] : [];
    const map = new Map(cur.map((x) => [x.time, x]));
    user.weekTemplate[d] = target.map((t) => {
      const old = map.get(t.time);
      return old ? { ...t, ...old } : { ...t };
    });
  }
}

function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function dowIndexFromISO(iso) {
  const d = new Date(iso + "T00:00:00");
  const js = d.getDay();
  return js === 0 ? 6 : js - 1;
}

function dayKey(iso) {
  return `day:${iso}`;
}

function getDayPlan(user, iso) {
  if (!user.dayOverrides) user.dayOverrides = {};
  const key = dayKey(iso);
  const existing = user.dayOverrides[key];
  if (existing && Array.isArray(existing.slots)) return existing;

  const dow = dowIndexFromISO(iso);
  const base = user.weekTemplate[dow] || [];
  user.dayOverrides[key] = {
    slots: base.map((x) => ({ ...x, done: null, skipped: false }))
  };
  return user.dayOverrides[key];
}

function percentForDay(user, iso) {
  const day = getDayPlan(user, iso);
  const active = day.slots.filter((s) => ((s.primary || s.alt) || "").trim().length > 0);
  if (active.length === 0) return 0;
  const done = active.filter((s) => s.done).length;
  return Math.round((done / active.length) * 100);
}

function percentAllTime(user) {
  const d = user.dayOverrides || {};
  let active = 0, done = 0;
  for (const k of Object.keys(d)) {
    for (const s of d[k].slots || []) {
      if (((s.primary || s.alt) || "").trim().length > 0) {
        active++;
        if (s.done) done++;
      }
    }
  }
  if (active === 0) return 0;
  return Math.round((done / active) * 100);
}

function updateStreak(user, iso) {
  if (!user.history) user.history = { streak: 0, lastDoneISO: "" };
  const last = user.history.lastDoneISO || "";
  if (!last) {
    user.history.streak = 1;
    user.history.lastDoneISO = iso;
    return;
  }
  if (last === iso) return;

  const a = new Date(last + "T00:00:00");
  const b = new Date(iso + "T00:00:00");
  const diff = Math.round((b - a) / 86400000);
  user.history.streak = diff === 1 ? (user.history.streak || 0) + 1 : 1;
  user.history.lastDoneISO = iso;
}

function createSession(userId) {
  const token = nanoid(32);
  const createdAt = nowMs();
  store.sessions[token] = { userId, createdAt, lastActive: createdAt };
  saveStoreAtomic(store);
  return token;
}

function destroySession(token) {
  if (token && store.sessions[token]) {
    delete store.sessions[token];
    saveStoreAtomic(store);
  }
}

function authMiddleware(req, res, next) {
  const token = req.cookies.sid;
  if (!token) return res.status(401).json({ error: "Unauthorized" });

  const sess = store.sessions[token];
  if (!sess) return res.status(401).json({ error: "Unauthorized" });

  const age = nowMs() - sess.createdAt;
  if (age > daysMs(DEVICE_TTL_DAYS)) {
    destroySession(token);
    res.clearCookie("sid");
    return res.status(401).json({ error: "Session expired" });
  }

  const inactive = nowMs() - sess.lastActive;
  if (inactive > daysMs(INACTIVITY_DAYS)) {
    destroySession(token);
    res.clearCookie("sid");
    return res.status(401).json({ error: "Logged out due to inactivity" });
  }

  sess.lastActive = nowMs();
  store.sessions[token] = sess;

  const user = store.users[sess.userId];
  if (!user) {
    destroySession(token);
    res.clearCookie("sid");
    return res.status(401).json({ error: "Unauthorized" });
  }

  ensureWeekShape(user);
  store.users[user.id] = user;

  saveStoreAtomic(store);

  req.user = user;
  req.sessionToken = token;
  next();
}

app.post("/api/register", (req, res) => {
  const username = String(req.body.username || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (username.length < 3 || username.length > 20) return res.status(400).json({ error: "Username 3-20 chars" });
  if (!/^[a-z0-9_]+$/.test(username)) return res.status(400).json({ error: "Username: a-z 0-9 _" });
  if (password.length < 6 || password.length > 72) return res.status(400).json({ error: "Password 6-72 chars" });

  const exists = Object.values(store.users).some((u) => u.username === username);
  if (exists) return res.status(409).json({ error: "Username already taken" });

  const id = nanoid(12);
  const passHash = bcrypt.hashSync(password, 10);
  const settings = defaultSettings();

  store.users[id] = {
    id,
    username,
    passHash,
    createdAt: nowMs(),
    settings,
    weekTemplate: buildWeekTemplate(settings),
    dayOverrides: {},
    history: { streak: 0, lastDoneISO: "" }
  };
  saveStoreAtomic(store);

  const token = createSession(id);
  res.cookie("sid", token, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: daysMs(DEVICE_TTL_DAYS)
  });

  res.json({ ok: true, user: safeUser(store.users[id]) });
});

app.post("/api/login", (req, res) => {
  const username = String(req.body.username || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  const user = Object.values(store.users).find((u) => u.username === username);
  if (!user) return res.status(401).json({ error: "Invalid credentials" });

  const ok = bcrypt.compareSync(password, user.passHash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });

  const token = createSession(user.id);
  res.cookie("sid", token, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: daysMs(DEVICE_TTL_DAYS)
  });

  res.json({ ok: true, user: safeUser(user) });
});

app.post("/api/logout", authMiddleware, (req, res) => {
  destroySession(req.sessionToken);
  res.clearCookie("sid");
  res.json({ ok: true });
});

app.get("/api/me", authMiddleware, (req, res) => {
  const u = req.user;
  res.json({
    user: safeUser(u),
    stats: {
      allTime: percentAllTime(u),
      streak: (u.history?.streak || 0)
    }
  });
});

app.get("/api/settings", authMiddleware, (req, res) => {
  res.json({ settings: req.user.settings });
});

app.put("/api/settings", authMiddleware, (req, res) => {
  const u = req.user;
  const startHour = clampInt(req.body.startHour, 0, 23, u.settings.startHour);
  const endHourRaw = clampInt(req.body.endHour, 1, 24, u.settings.endHour);
  const slotMin = clampInt(req.body.slotMin, 15, 180, u.settings.slotMin);
  const autoNow = String(req.body.autoNow) === "false" ? false : !!req.body.autoNow;

  const endHour = Math.max(startHour + 1, endHourRaw);

  u.settings = { startHour, endHour, slotMin, autoNow };
  ensureWeekShape(u);

  store.users[u.id] = u;
  saveStoreAtomic(store);

  res.json({ ok: true, settings: u.settings });
});

app.get("/api/week-template", authMiddleware, (req, res) => {
  res.json({ weekTemplate: req.user.weekTemplate });
});

app.get("/api/week-template/:dow", authMiddleware, (req, res) => {
  const dow = clampInt(req.params.dow, 0, 6, 0);
  res.json({ dow, slots: req.user.weekTemplate[dow] || [] });
});

app.put("/api/week-template/:dow/:time", authMiddleware, (req, res) => {
  const u = req.user;
  const dow = clampInt(req.params.dow, 0, 6, 0);
  const time = String(req.params.time || "").trim();

  const slots = u.weekTemplate[dow] || [];
  const s = slots.find((x) => x.time === time);
  if (!s) return res.status(404).json({ error: "Slot not found" });

  s.primary = String(req.body.primary || "").trim();
  s.alt = String(req.body.alt || "").trim();
  s.tag = String(req.body.tag || "").trim().replace(/^#/, "");

  store.users[u.id] = u;
  saveStoreAtomic(store);

  res.json({ ok: true });
});

app.post("/api/week-template/:dow/move", authMiddleware, (req, res) => {
  const u = req.user;
  const dow = clampInt(req.params.dow, 0, 6, 0);
  const from = clampInt(req.body.from, 0, 9999, 0);
  const to = clampInt(req.body.to, 0, 9999, 0);

  const slots = u.weekTemplate[dow] || [];
  if (from < 0 || from >= slots.length || to < 0 || to >= slots.length) return res.status(400).json({ error: "Bad indexes" });

  const [item] = slots.splice(from, 1);
  slots.splice(to, 0, item);

  u.weekTemplate[dow] = slots;

  store.users[u.id] = u;
  saveStoreAtomic(store);

  res.json({ ok: true });
});

app.get("/api/day/:iso", authMiddleware, (req, res) => {
  const iso = String(req.params.iso || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return res.status(400).json({ error: "Bad date" });

  const u = req.user;
  const plan = getDayPlan(u, iso);

  res.json({
    iso,
    percent: percentForDay(u, iso),
    slots: plan.slots
  });
});

app.post("/api/day/:iso/done", authMiddleware, (req, res) => {
  const iso = String(req.params.iso || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return res.status(400).json({ error: "Bad date" });

  const time = String(req.body.time || "").trim();
  const choice = String(req.body.choice || "primary");
  const u = req.user;

  const plan = getDayPlan(u, iso);
  const slot = plan.slots.find((s) => s.time === time);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  const chosen = (choice === "alt" ? slot.alt : slot.primary) || "";
  if (!String(chosen).trim()) return res.status(400).json({ error: "Nothing to complete" });

  slot.done = { choice, title: String(chosen).trim(), at: nowMs() };
  slot.skipped = false;

  if (choice === "alt") {
    const altTitle = String(chosen).trim();
    const target = plan.slots.find((s) => s.time !== time && !s.done && (String(s.primary || "").trim() === altTitle));
    if (target) {
      const tmp = slot.primary;
      slot.primary = target.primary;
      target.primary = tmp;
    }
  }

  updateStreak(u, iso);

  store.users[u.id] = u;
  saveStoreAtomic(store);

  res.json({ ok: true, percent: percentForDay(u, iso) });
});

app.post("/api/day/:iso/skip", authMiddleware, (req, res) => {
  const iso = String(req.params.iso || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return res.status(400).json({ error: "Bad date" });

  const time = String(req.body.time || "").trim();
  const u = req.user;

  const plan = getDayPlan(u, iso);
  const slot = plan.slots.find((s) => s.time === time);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  slot.skipped = true;

  store.users[u.id] = u;
  saveStoreAtomic(store);

  res.json({ ok: true, percent: percentForDay(u, iso) });
});

app.put("/api/day/:iso/slot", authMiddleware, (req, res) => {
  const iso = String(req.params.iso || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return res.status(400).json({ error: "Bad date" });

  const time = String(req.body.time || "").trim();
  const primary = String(req.body.primary || "").trim();
  const alt = String(req.body.alt || "").trim();
  const tag = String(req.body.tag || "").trim().replace(/^#/, "");

  const u = req.user;
  const plan = getDayPlan(u, iso);
  const slot = plan.slots.find((s) => s.time === time);
  if (!slot) return res.status(404).json({ error: "Slot not found" });

  slot.primary = primary;
  slot.alt = alt;
  slot.tag = tag;

  store.users[u.id] = u;
  saveStoreAtomic(store);

  res.json({ ok: true });
});

app.get("/api/history", authMiddleware, (req, res) => {
  const u = req.user;
  const keys = Object.keys(u.dayOverrides || {}).sort();
  const last = keys.slice(-14).map((k) => {
    const iso = k.replace("day:", "");
    return { iso, percent: percentForDay(u, iso) };
  });
  res.json({ last14: last, allTime: percentAllTime(u), streak: u.history?.streak || 0 });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`DMode running on http://localhost:${PORT}`);
});
