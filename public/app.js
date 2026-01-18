const $ = (s)=>document.querySelector(s);

const MOTIVATION = [
  { jp:"七転び八起き", romaji:"nanakorobi yaoki", ru:"Семь раз упал, восемь раз поднялся.", meaning:"Упорство важнее идеальных дней. Возвращайся в работу." },
  { jp:"継続は力なり", romaji:"keizoku wa chikara nari", ru:"Постоянство — это сила.", meaning:"Маленькие шаги каждый день сильнее редких рывков." },
  { jp:"石の上にも三年", romaji:"ishi no ue ni mo sannen", ru:"Даже на камне сидя — три года.", meaning:"Терпение и время делают невозможное возможным." },
  { jp:"急がば回れ", romaji:"isogaba maware", ru:"Хочешь быстрее — иди в обход.", meaning:"Спокойно и правильно. Это быстрее, чем паника." },
  { jp:"千里の道も一歩から", romaji:"senri no michi mo ippo kara", ru:"Путь в тысячу ли начинается с одного шага.", meaning:"Сделай следующий шаг на 10–20 минут." },
  { jp:"雨降って地固まる", romaji:"ame futte ji katamaru", ru:"После дождя земля крепче.", meaning:"Срыв не проблема, если ты продолжаешь." }
];
function pickMotivation(){ return MOTIVATION[Math.floor(Math.random()*MOTIVATION.length)]; }

let toastTimer=null;
function showToast(reason){
  const m=pickMotivation();
  $("#tReason").textContent = reason || "";
  $("#tJp").textContent = m.jp;
  $("#tRomaji").textContent = m.romaji;
  $("#tRu").textContent = m.ru;
  $("#tMeaning").textContent = m.meaning;
  $("#toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$("#toast").classList.remove("show"), 6500);
}
$("#tX").onclick = ()=>$("#toast").classList.remove("show");

async function api(url, method="GET", body){
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type":"application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(()=> ({}));
  if(!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function isoDate(d){
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,"0");
  const dd=String(d.getDate()).padStart(2,"0");
  return `${y}-${m}-${dd}`;
}
function parseISO(iso){ return new Date(iso+"T00:00:00"); }
function addDays(iso, delta){
  const d=parseISO(iso);
  d.setDate(d.getDate()+delta);
  return isoDate(d);
}
const DOW=["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
function dowIndex(d){
  const js=d.getDay();
  return js===0?6:js-1;
}
function fmtDateLine(iso){
  const d=parseISO(iso);
  const dd=String(d.getDate()).padStart(2,"0");
  const mm=String(d.getMonth()+1).padStart(2,"0");
  const yy=d.getFullYear();
  return `${DOW[dowIndex(d)]} · ${dd}.${mm}.${yy}`;
}
function endTime(start, slotMin){
  const [h,m]=start.split(":").map(Number);
  const total=h*60+m+slotMin;
  const hh=Math.floor(total/60)%24;
  const mm=total%60;
  return `${String(hh).padStart(2,"0")}:${String(mm).padStart(2,"0")}`;
}
function esc(s){
  return String(s||"")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

const state = {
  me: null,
  settings: null,
  iso: isoDate(new Date()),
  day: null,
  lastObservedSlotTime: null,
  currentView: "Today",
  editing: { time: null }
};

function getNowSlot(){
  if(!state.day || !state.settings?.autoNow) return null;
  const now=new Date();
  const curMin=now.getHours()*60+now.getMinutes();
  const slotMin=Number(state.settings.slotMin||60);
  for(const s of state.day.slots){
    const [h,m]=s.time.split(":").map(Number);
    const start=h*60+m;
    const end=start + slotMin;
    if(curMin>=start && curMin<end) return s;
  }
  return null;
}

function renderHeader(){
  $("#sub").textContent = state.me ? `@${state.me.user.username} · ${fmtDateLine(state.iso)}` : "—";
  $("#dateLine").textContent = fmtDateLine(state.iso);
}
function renderStats(){
  $("#pAll").textContent = state.me ? `${state.me.stats.allTime}%` : "0%";
  $("#streak").textContent = state.me ? String(state.me.stats.streak||0) : "0";
  $("#pToday").textContent = state.day ? `${state.day.percent}%` : "0%";
}

function renderNow(){
  const slot=getNowSlot();
  if(!slot){
    $("#nowTime").textContent="—";
    $("#nowBody").innerHTML = `
      <div class="emptyBig">Нет активного слота</div>
      <div class="emptySub">Либо время вне расписания, либо выключено авто “сейчас”.</div>
    `;
    $("#nowBtns").hidden=true;
    return;
  }

  const p=(slot.primary||"").trim();
  const a=(slot.alt||"").trim();
  const tag=(slot.tag||"").trim();
  const done = slot.done ? `Done: ${slot.done.title}` : (slot.skipped ? "Skipped" : "");
  const slotMin=Number(state.settings.slotMin||60);

  $("#nowTime").textContent = `${slot.time}–${endTime(slot.time, slotMin)}`;
  $("#nowBody").innerHTML = `
    <div class="taskTitle">${esc(p||"—")}</div>
    <div class="meta">
      ${tag ? `<span class="badge">#${esc(tag)}</span>` : ``}
      <span class="badge">${a ? `Alt: ${esc(a)}` : `Alt: —`}</span>
      ${done ? `<span class="badge">${esc(done)}</span>` : ``}
    </div>
    <div class="emptySub">Alt = замена: если сделал альтернативу, приложение попытается свапнуть задачи в этом дне.</div>
  `;

  $("#nowBtns").hidden=false;
  $("#donePrimary").onclick = ()=> markDone(slot.time, "primary");
  $("#doneAlt").onclick = ()=> markDone(slot.time, "alt");
  $("#skipSlot").onclick = ()=> skip(slot.time);
  $("#editNow").onclick = ()=> openEdit(slot.time);
}

function renderList(){
  const list=$("#list");
  list.innerHTML="";
  if(!state.day){
    list.innerHTML = `<div class="emptySub">Нет данных дня.</div>`;
    return;
  }

  const now = getNowSlot();
  for(const s of state.day.slots){
    const p=(s.primary||"").trim();
    const a=(s.alt||"").trim();
    const tag=(s.tag||"").trim();
    const isNow = now && now.time===s.time;

    let status = "";
    if(s.done) status = `✅ ${s.done.title}`;
    else if(s.skipped) status = "⏭ skipped";

    const row=document.createElement("div");
    row.className = "slotRow" + (isNow ? " now" : "");
    row.dataset.time = s.time;

    row.innerHTML = `
      <div class="left">
        <div class="time">${esc(s.time)}</div>
        <div class="p">${esc(p||"—")}</div>
        <div class="a">${esc(a ? `Alt: ${a}` : `Alt: —`)}</div>
        <div class="meta">
          ${tag ? `<span class="badge">#${esc(tag)}</span>` : ``}
          ${status ? `<span class="badge">${esc(status)}</span>` : ``}
        </div>
      </div>
      <div class="right">
        <button class="miniBtn green" data-act="p">P</button>
        <button class="miniBtn blue" data-act="a">A</button>
        <button class="miniBtn red" data-act="s">S</button>
      </div>
    `;
    list.appendChild(row);
  }

  list.onclick = (e)=>{
    const row = e.target.closest(".slotRow");
    const actBtn = e.target.closest("[data-act]");
    if(!row) return;

    const time = row.dataset.time;

    if(!actBtn){
      openEdit(time);
      return;
    }

    const act = actBtn.dataset.act;
    if(act==="p") markDone(time,"primary");
    if(act==="a") markDone(time,"alt");
    if(act==="s") skip(time);
  };
}

function setView(v){
  state.currentView=v;
  $("#viewToday").hidden = v!=="Today";
  $("#viewWeek").hidden = v!=="Week";
  $("#viewAnalytics").hidden = v!=="Analytics";
  $("#viewSettings").hidden = v!=="Settings";

  document.querySelectorAll(".navBtn").forEach(b=>{
    b.classList.toggle("active", b.dataset.view===v);
  });
}

async function loadAll(){
  $("#msg").textContent = "";
  state.me = await api("/api/me");
  state.settings = (await api("/api/settings")).settings;
  state.day = await api(`/api/day/${state.iso}`);

  renderHeader();
  renderStats();
  renderNow();
  renderList();

  await renderWeek();
  await renderAnalytics();
  renderSettingsFields();
}

async function reloadDay(){
  state.day = await api(`/api/day/${state.iso}`);
  renderStats();
  renderNow();
  renderList();
}

async function refreshMeStats(){
  state.me = await api("/api/me");
  renderStats();
}

async function markDone(time, choice){
  try{
    const r = await api(`/api/day/${state.iso}/done`, "POST", { time, choice });
    state.day.percent = r.percent;
    await refreshMeStats();
    await reloadDay();
    showToast(choice==="alt" ? "Alt done. Норм. Дальше не ной." : "Done. Так и надо.");
  }catch(e){
    $("#msg").textContent = e.message;
  }
}

async function skip(time){
  try{
    const r = await api(`/api/day/${state.iso}/skip`, "POST", { time });
    state.day.percent = r.percent;
    await reloadDay();
    showToast("Слот скипнут. Следующий делай.");
  }catch(e){
    $("#msg").textContent = e.message;
  }
}

function monitorMiss(){
  if(!state.settings?.autoNow) return;
  const nowSlot = getNowSlot();
  const currentTime = nowSlot ? nowSlot.time : null;

  if(state.lastObservedSlotTime === null){
    state.lastObservedSlotTime = currentTime;
    return;
  }

  if(currentTime !== state.lastObservedSlotTime){
    const prev = (state.day?.slots||[]).find(s => s.time === state.lastObservedSlotTime);
    if(prev){
      const hasTask = ((prev.primary||prev.alt)||"").trim().length > 0;
      const missed = hasTask && !prev.done && !prev.skipped;
      if(missed){
        showToast(`Слот ${prev.time} прошёл без выполнения. Не геройствуй, просто делай следующий.`);
      }
    }
    state.lastObservedSlotTime = currentTime;
  }
}

/* ===== Edit modal ===== */
function fillTimeOptions(){
  const sel=$("#editTime");
  sel.innerHTML="";
  for(const s of (state.day?.slots||[])){
    const opt=document.createElement("option");
    opt.value=s.time;
    opt.textContent=s.time;
    sel.appendChild(opt);
  }
}
function openEdit(time){
  fillTimeOptions();
  state.editing.time = time;

  const slot = (state.day?.slots||[]).find(s=>s.time===time) || null;

  $("#editTitle").textContent = `Task @ ${time}`;
  $("#editTime").value = time;

  $("#editPrimary").value = slot ? (slot.primary||"") : "";
  $("#editAlt").value = slot ? (slot.alt||"") : "";
  $("#editTag").value = slot ? (slot.tag||"") : "";

  $("#editApply").value = "day";

  $("#modalEdit").showModal();
}

async function saveEdit(){
  const time = $("#editTime").value;
  const apply = $("#editApply").value;
  const primary = $("#editPrimary").value;
  const alt = $("#editAlt").value;
  const tag = $("#editTag").value;

  try{
    if(apply==="day"){
      await api(`/api/day/${state.iso}/slot`, "PUT", { time, primary, alt, tag });
      showToast("Сохранено для этой даты.");
    }else{
      const d = parseISO(state.iso);
      const dow = dowIndex(d);
      await api(`/api/week-template/${dow}/${encodeURIComponent(time)}`, "PUT", { primary, alt, tag });
      showToast("Сохранено в шаблон недели.");
    }

    $("#modalEdit").close();
    await reloadDay();
  }catch(e){
    $("#msg").textContent = e.message;
  }
}

async function clearEdit(){
  $("#editPrimary").value="";
  $("#editAlt").value="";
  $("#editTag").value="";
  await saveEdit();
}

/* ===== Week & Analytics ===== */
async function renderWeek(){
  const base=parseISO(state.iso);
  const curDow=dowIndex(base);
  const monday=new Date(base);
  monday.setDate(base.getDate()-curDow);

  const grid=$("#weekGrid");
  grid.innerHTML="";

  for(let i=0;i<7;i++){
    const d=new Date(monday);
    d.setDate(monday.getDate()+i);
    const iso=isoDate(d);
    let percent=0;
    try{
      const day = await api(`/api/day/${iso}`);
      percent = day.percent || 0;
    }catch{}

    const box=document.createElement("button");
    box.className="weekCard";
    box.innerHTML = `<div class="wkTop"><b>${DOW[i]}</b><span>${fmtDateLine(iso).split("·")[1].trim()}</span></div>
                     <div class="wkP">${percent}%</div>`;
    box.onclick = async ()=>{
      state.iso = iso;
      state.lastObservedSlotTime=null;
      await loadAll();
      setView("Today");
    };
    grid.appendChild(box);
  }
}

async function renderAnalytics(){
  const h = await api("/api/history");
  const lines = (h.last14||[]).slice().reverse().map(x =>
    `<div class="histRow"><span>${esc(x.iso)}</span><b>${esc(x.percent)}%</b></div>`
  ).join("");
  $("#historyBoxInline").innerHTML = `
    <div class="small">Последние 14 дней</div>
    <div class="histBox">${lines || `<div class="emptySub">Пока пусто. Начни делать.</div>`}</div>
    <div class="divider"></div>
    <div class="small">All time: <b>${esc(h.allTime)}%</b> · Streak: <b>${esc(h.streak)}</b></div>
  `;
}

function renderSettingsFields(){
  if(!state.settings) return;
  $("#setStart2").value = String(state.settings.startHour);
  $("#setEnd2").value = String(state.settings.endHour);
  $("#setSlotMin2").value = String(state.settings.slotMin);
  $("#setAutoNow2").value = String(!!state.settings.autoNow);
}

async function saveSettings2(){
  try{
    await api("/api/settings","PUT",{
      startHour: $("#setStart2").value,
      endHour: $("#setEnd2").value,
      slotMin: $("#setSlotMin2").value,
      autoNow: $("#setAutoNow2").value === "true"
    });
    showToast("Настройки сохранены. Сетка слотов обновлена.");
    state.settings = (await api("/api/settings")).settings;
    state.lastObservedSlotTime = null;
    await loadAll();
  }catch(e){
    $("#msg").textContent = e.message;
  }
}

/* ===== UI hooks ===== */
$("#btnToday").onclick = async ()=>{
  state.iso = isoDate(new Date());
  state.lastObservedSlotTime = null;
  await loadAll().catch(()=>location.href="/");
};
$("#btnPrev").onclick = async ()=>{
  state.iso = addDays(state.iso, -1);
  state.lastObservedSlotTime = null;
  await loadAll().catch(()=>location.href="/");
};
$("#btnNext").onclick = async ()=>{
  state.iso = addDays(state.iso, +1);
  state.lastObservedSlotTime = null;
  await loadAll().catch(()=>location.href="/");
};

$("#openSlots").onclick = ()=> location.href="/slots.html";
$("#openSettings").onclick = ()=> setView("Settings");

$("#openHistory").onclick = ()=> setView("Analytics");

$("#logout").onclick = async ()=>{
  try{ await api("/api/logout","POST"); }catch{}
  location.href="/";
};

$("#fabAdd").onclick = ()=>{
  const now = getNowSlot();
  const t = now ? now.time : (state.day?.slots?.[0]?.time || "09:00");
  openEdit(t);
};

document.querySelectorAll(".navBtn").forEach(b=>{
  b.onclick = ()=> setView(b.dataset.view);
});

$("#saveTask").onclick = (e)=>{ e.preventDefault(); saveEdit(); };
$("#clearTask").onclick = (e)=>{ e.preventDefault(); clearEdit(); };

$("#saveSettings2").onclick = (e)=>{ e.preventDefault(); saveSettings2(); };

(async ()=>{
  try{
    await loadAll();
    setView("Today");

    setInterval(async ()=>{
      try{
        await reloadDay();
        monitorMiss();
      }catch{
        location.href="/";
      }
    }, 30000);
  }catch{
    location.href="/";
  }
})();
