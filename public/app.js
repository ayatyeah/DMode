const $ = (s) => document.querySelector(s);

const LS = "hardplan_v2";

const state = {
  route: "home",
  drawerOpen: false,
  editing: { weekday: 1, slotId: null },
  prefs: { vibe: true, aLimit: 2, defaultDur: 60, dayStart: "06:00" },
  weeklyTemplate: { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] },
  log: [] // {date, slotId, type:'P'|'A', action:'done'|'skip', minutes, title, at}
};

function vib(ms=12){ if(state.prefs.vibe && navigator.vibrate) navigator.vibrate(ms); }

function save(){
  localStorage.setItem(LS, JSON.stringify({
    route: state.route,
    prefs: state.prefs,
    weeklyTemplate: state.weeklyTemplate,
    log: state.log
  }));
}
function load(){
  const raw = localStorage.getItem(LS);
  if(!raw) return false;
  try{
    const x = JSON.parse(raw);
    if(!x) return false;
    state.route = x.route || "home";
    state.prefs = x.prefs || state.prefs;
    state.weeklyTemplate = x.weeklyTemplate || state.weeklyTemplate;
    state.log = x.log || [];
    return true;
  }catch(e){ return false; }
}

function uid(){ return Math.random().toString(16).slice(2) + Date.now().toString(16); }

function pad2(n){ return String(n).padStart(2,"0"); }
function todayISO(d=new Date()){
  return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
}
function nowHM(d=new Date()){
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function parseHM(hm){
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm).trim());
  if(!m) return null;
  const h = Math.max(0, Math.min(23, Number(m[1])));
  const mm = Math.max(0, Math.min(59, Number(m[2])));
  return h*60 + mm;
}
function fmtHM(totalMin){
  const h = Math.floor(totalMin/60);
  const m = totalMin%60;
  return `${pad2(h)}:${pad2(m)}`;
}

function weekday(d=new Date()){ return d.getDay(); }

function seed(){
  const any = Object.values(state.weeklyTemplate).some(arr => arr.length);
  if(any) return;

  state.weeklyTemplate["1"] = [
    { id: uid(), start:"09:00", dur:60, type:"P", title:"Учёба: DAA (1 слот)", tag:"универ" },
    { id: uid(), start:"10:00", dur:60, type:"P", title:"Проект: backend/api (1 слот)", tag:"код" },
    { id: uid(), start:"11:00", dur:30, type:"A", title:"Мелкие хвосты/почта", tag:"рутина" }
  ];
  state.weeklyTemplate["2"] = [
    { id: uid(), start:"09:00", dur:60, type:"P", title:"Учёба: конспект + задачи", tag:"универ" },
    { id: uid(), start:"10:00", dur:60, type:"P", title:"Проект: UI/верстка", tag:"код" }
  ];
  save();
}

function daySlots(dateISO){
  const d = new Date(dateISO + "T00:00:00");
  const wd = String(d.getDay());
  const base = (state.weeklyTemplate[wd] || []).slice()
      .map(s => ({...s}))
      .sort((a,b) => (parseHM(a.start)||0) - (parseHM(b.start)||0));

  const doneOrSkipIds = new Set(
      state.log.filter(x => x.date===dateISO && (x.action==="done" || x.action==="skip"))
          .map(x => x.slotId)
  );

  return base.filter(s => !doneOrSkipIds.has(s.id));
}

function pickCurrentAndNext(dateISO){
  const slots = daySlots(dateISO);
  const nowMin = parseHM(nowHM());
  if(nowMin == null) return { current:null, next: slots[0]||null };

  let current = null;
  for(const s of slots){
    const st = parseHM(s.start);
    if(st == null) continue;
    const end = st + (Number(s.dur)||0);
    if(nowMin >= st && nowMin < end){ current = s; break; }
  }

  if(current){
    const idx = slots.findIndex(x => x.id===current.id);
    const next = slots[idx+1] || null;
    return { current, next };
  }

  const upcoming = slots.find(s => (parseHM(s.start)||99999) > nowMin) || null;
  return { current: upcoming, next: null }; // если сейчас “между”, показываем ближайшую будущую как текущую
}

function doneACount(dateISO){
  return state.log.filter(x => x.date===dateISO && x.action==="done" && x.type==="A").length;
}

function progressPercent(dateISO){
  const d = new Date(dateISO + "T00:00:00");
  const wd = String(d.getDay());
  const total = (state.weeklyTemplate[wd] || []).length || 0;
  if(total===0) return 0;
  const done = state.log.filter(x => x.date===dateISO && x.action==="done").length;
  return Math.max(0, Math.min(100, Math.round(done*100/total)));
}

function streak(){
  const days = new Set(state.log.filter(x => x.action==="done").map(x => x.date));
  if(days.size===0) return 0;
  const today = todayISO();
  let k = 0;
  let d = new Date(today + "T00:00:00");
  while(true){
    const iso = todayISO(d);
    if(!days.has(iso)) break;
    k++;
    d = new Date(d.getTime() - 86400000);
  }
  return k;
}

function logAction(slot, action){
  const date = todayISO();
  state.log.unshift({
    date,
    slotId: slot.id,
    type: slot.type,
    action,
    minutes: Number(slot.dur)||0,
    title: slot.title,
    at: Date.now()
  });
  save();
}

function setRoute(r){
  state.route = r;
  document.querySelectorAll(".page").forEach(p => p.hidden = true);
  $(`#page-${r}`).hidden = false;

  document.querySelectorAll(".navBtn").forEach(b => b.classList.toggle("active", b.dataset.route===r));
  $("#titleSub").textContent = r==="home" ? "Текущая задача" : r==="schedule" ? "Редактор расписания" : r==="analytics" ? "Аналитика" : "Настройки";
  save();

  if(r==="schedule") renderSchedule();
  if(r==="analytics") renderAnalytics();
  if(r==="settings") renderSettings();
  if(r==="home") renderHome();
}

function toggleDrawer(open){
  state.drawerOpen = open;
  $("#drawer").classList.toggle("open", open);
  $("#drawer").setAttribute("aria-hidden", open ? "false" : "true");
}

function escapeHtml(s){
  return String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;");
}

function renderHome(){
  const date = todayISO();
  const { current, next } = pickCurrentAndNext(date);

  $("#nowClock").textContent = nowHM();
  $("#miniProgress").textContent = `${progressPercent(date)}%`;
  $("#miniStreak").textContent = String(streak());
  const aDone = doneACount(date);
  $("#miniADone").textContent = `${aDone}/${state.prefs.aLimit}`;

  const nowBox = $("#nowTask");
  const meta = $("#slotMeta");
  const nextMeta = $("#nextMeta");
  const nextBox = $("#nextTask");

  const btnP = $("#btnDoneP");
  const btnA = $("#btnDoneA");
  const btnSkip = $("#btnSkip");

  if(!current){
    meta.textContent = "—";
    nowBox.innerHTML = `<div class="emptyTitle">Нет задачи</div><div class="emptySub">Добавь слоты в расписание.</div>`;
    btnP.disabled = true;
    btnA.disabled = true;
    btnSkip.disabled = true;
  }else{
    const st = parseHM(current.start) ?? 0;
    meta.textContent = `${current.start} · ${current.dur}м · ${current.type}${current.tag ? ` · #${current.tag}` : ""}`;
    nowBox.innerHTML = `
      <div class="taskTitle">${escapeHtml(current.title)}</div>
      <div class="taskMeta">
        <span class="badge">${current.type}</span>
        <span class="badge">${escapeHtml(current.start)}–${fmtHM(st + Number(current.dur||0))}</span>
        <span class="badge">${current.dur}m</span>
        ${current.tag ? `<span class="badge">#${escapeHtml(current.tag)}</span>` : ``}
      </div>
    `;
    btnP.disabled = false;
    btnSkip.disabled = false;

    const limitHit = aDone >= state.prefs.aLimit;
    btnA.disabled = limitHit || current.type!=="A";
  }

  if(next){
    nextMeta.textContent = `${next.start} · ${next.dur}м · ${next.type}${next.tag ? ` · #${next.tag}` : ""}`;
    nextBox.textContent = next.title;
  }else{
    nextMeta.textContent = "—";
    nextBox.textContent = "—";
  }

  btnP.onclick = () => {
    if(!current) return;
    vib(20);
    logAction(current, "done");
    renderHome(); // сразу следующая
  };
  btnA.onclick = () => {
    if(!current) return;
    const aDoneNow = doneACount(todayISO());
    if(aDoneNow >= state.prefs.aLimit) return;
    if(current.type !== "A") return;
    vib(20);
    logAction(current, "done");
    renderHome();
  };
  btnSkip.onclick = () => {
    if(!current) return;
    vib(12);
    logAction(current, "skip");
    renderHome();
  };
}

function renderSchedule(){
  $("#inpDayStart").value = state.prefs.dayStart;
  $("#selWeekday").value = String(state.editing.weekday);

  const wd = String(state.editing.weekday);
  const slots = (state.weeklyTemplate[wd] || []).slice()
      .sort((a,b) => (parseHM(a.start)||0) - (parseHM(b.start)||0));

  const list = $("#slotsList");
  if(!slots.length){
    list.innerHTML = `<div class="slot"><div><div class="slotTitle">Пусто</div><div class="slotMeta">Нажми “+ Слот”.</div></div></div>`;
    return;
  }

  list.innerHTML = slots.map(s => `
    <div class="slot" data-slot="${s.id}">
      <div>
        <div class="slotTitle">${escapeHtml(s.title)}</div>
        <div class="slotMeta">
          <span class="badge">${escapeHtml(s.start)}</span>
          <span class="badge">${s.dur}m</span>
          <span class="badge">${s.type}</span>
          ${s.tag ? `<span class="badge">#${escapeHtml(s.tag)}</span>` : ``}
        </div>
      </div>
      <button class="btn ghost small" data-edit="${s.id}">Edit</button>
    </div>
  `).join("");

  list.onclick = (e) => {
    const b = e.target.closest("[data-edit]");
    if(!b) return;
    const id = b.getAttribute("data-edit");
    openSlotSheet(id);
  };
}

function openSlotSheet(slotId){
  const wd = String(state.editing.weekday);
  const slots = state.weeklyTemplate[wd] || [];
  const slot = slots.find(x => x.id===slotId) || null;

  state.editing.slotId = slotId;

  $("#sheetTitle").textContent = slot ? "Редактировать слот" : "Новый слот";
  $("#slotTitle").value = slot ? slot.title : "";
  $("#slotStart").value = slot ? slot.start : state.prefs.dayStart;
  $("#slotDur").value = String(slot ? slot.dur : state.prefs.defaultDur);
  $("#slotType").value = slot ? slot.type : "P";
  $("#slotTag").value = slot ? (slot.tag||"") : "";

  $("#btnDeleteSlot").style.display = slot ? "block" : "none";

  $("#sheetSlot").showModal();

  $("#btnDeleteSlot").onclick = () => {
    const i = slots.findIndex(x => x.id===slotId);
    if(i>=0) slots.splice(i,1);
    state.weeklyTemplate[wd] = slots;
    save();
    $("#sheetSlot").close();
    renderSchedule();
    vib(15);
  };
}

function saveSlotFromSheet(){
  const wd = String(state.editing.weekday);
  const slots = state.weeklyTemplate[wd] || [];

  const title = $("#slotTitle").value.trim();
  const start = $("#slotStart").value.trim();
  const dur = Number(String($("#slotDur").value).replace(/[^\d]/g,"")) || state.prefs.defaultDur;
  const type = $("#slotType").value;
  const tag = $("#slotTag").value.trim().replace(/^#/,"");

  const st = parseHM(start);
  if(!title || st==null) return;

  const id = state.editing.slotId || uid();
  const existing = slots.find(x => x.id===id);

  const payload = { id, title, start: fmtHM(st), dur: Math.max(5, Math.min(240, dur)), type, tag };

  if(existing){
    Object.assign(existing, payload);
  }else{
    slots.push(payload);
  }

  state.weeklyTemplate[wd] = slots;
  save();
  $("#sheetSlot").close();
  renderSchedule();
  vib(20);
}

function renderSettings(){
  $("#inpALimit").value = String(state.prefs.aLimit);
  $("#inpDefaultDur").value = String(state.prefs.defaultDur);
  $("#togVibe").checked = !!state.prefs.vibe;
}

function renderAnalytics(){
  const date = todayISO();
  $("#anaSub").textContent = `Сегодня: ${progressPercent(date)}% · стрик ${streak()}`;

  const ctx = $("#chart").getContext("2d");
  const days = [];
  for(let i=6;i>=0;i--){
    const d = new Date(Date.now() - i*86400000);
    const iso = todayISO(d);
    const pct = progressPercent(iso);
    days.push({iso, pct});
  }

  ctx.clearRect(0,0,600,280);
  ctx.fillStyle = "rgba(255,255,255,.08)";
  ctx.fillRect(0,0,600,280);

  // simple bars (без библиотек, без жирных лагов)
  const barW = 600 / 7;
  for(let i=0;i<7;i++){
    const h = Math.round((days[i].pct/100)*220);
    const x = i*barW + 10;
    const y = 260 - h;
    ctx.fillStyle = "rgba(124,92,255,.65)";
    ctx.fillRect(x, y, barW-20, h);
    ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.font = "12px system-ui";
    ctx.fillText(String(days[i].pct)+"%", x, y-6);
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.fillText(days[i].iso.slice(5), x, 275);
  }

  const list = $("#historyList");
  const items = state.log.slice(0, 30);
  if(!items.length){
    list.innerHTML = `<div class="slot"><div><div class="slotTitle">История пустая</div><div class="slotMeta">Сделай хоть что-то.</div></div></div>`;
    return;
  }

  list.innerHTML = items.map(x => `
    <div class="slot">
      <div>
        <div class="slotTitle">${escapeHtml(x.title)}</div>
        <div class="slotMeta">
          <span class="badge">${x.date}</span>
          <span class="badge">${x.action}</span>
          <span class="badge">${x.type}</span>
          <span class="badge">${x.minutes}m</span>
        </div>
      </div>
    </div>
  `).join("");
}

function wire(){
  $("#btnMenu").onclick = () => { vib(10); toggleDrawer(true); };
  $("#btnCloseDrawer").onclick = () => toggleDrawer(false);
  $("#drawer").onclick = (e) => { if(e.target.id==="drawer") toggleDrawer(false); };

  document.querySelectorAll(".drawerLink").forEach(b => {
    b.onclick = () => { vib(10); toggleDrawer(false); setRoute(b.dataset.route); };
  });

  document.querySelectorAll(".navBtn").forEach(b => {
    b.onclick = () => { vib(10); setRoute(b.dataset.route); };
  });

  $("#selWeekday").onchange = () => {
    state.editing.weekday = Number($("#selWeekday").value);
    save();
    renderSchedule();
  };

  $("#inpDayStart").onchange = () => {
    const hm = $("#inpDayStart").value.trim();
    const m = parseHM(hm);
    if(m==null) return;
    state.prefs.dayStart = fmtHM(m);
    save();
    renderSchedule();
  };

  $("#btnAddSlot").onclick = () => {
    state.editing.slotId = null;
    openSlotSheet(null);
  };

  $("#formSlot").addEventListener("submit", (e) => {
    e.preventDefault();
    saveSlotFromSheet();
  });

  $("#btnSaveSettings").onclick = () => {
    state.prefs.aLimit = Math.max(0, Math.min(10, Number(String($("#inpALimit").value).replace(/[^\d]/g,"")) || 2));
    state.prefs.defaultDur = Math.max(5, Math.min(240, Number(String($("#inpDefaultDur").value).replace(/[^\d]/g,"")) || 60));
    state.prefs.vibe = $("#togVibe").checked;
    save();
    vib(20);
    setRoute("home");
  };

  // лёгкий “тик” только для часов на хедере и автоподхвата текущего слота
  setInterval(() => {
    if(state.route==="home") renderHome();
    $("#nowClock").textContent = nowHM();
  }, 15000);

  if("serviceWorker" in navigator){
    navigator.serviceWorker.register("sw.js").catch(()=>{});
  }
}

function boot(){
  load();
  seed();
  wire();
  setRoute(state.route || "home");
  $("#nowClock").textContent = nowHM();
}
boot();
