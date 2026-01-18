const $ = (s)=>document.querySelector(s);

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

let state = {
  dow: 0,
  template: null,
  dirty: new Set()
};

function esc(s){
  return String(s||"")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

function setStatus(t, bad=false){
  const el=$("#status");
  el.textContent=t||"";
  el.style.color = bad ? "rgba(255,190,190,.9)" : "rgba(255,255,255,.65)";
}

function rowHTML(slot){
  const time = slot.time;
  const p = slot.primary || "";
  const a = slot.alt || "";
  const tag = (slot.tag || "").replace(/^#/, "");

  return `
    <div class="slotCard" data-time="${esc(time)}">
      <div class="slotHead">
        <div class="slotTime">${esc(time)}</div>
        <div class="slotActions">
          <button class="miniBtn" data-act="up" title="Вверх">↑</button>
          <button class="miniBtn" data-act="down" title="Вниз">↓</button>
          <button class="miniBtn red" data-act="clear" title="Очистить">✕</button>
        </div>
      </div>

      <div class="slotBody">
        <label class="label" style="gap:6px">
          <span>Primary</span>
          <input class="input slotInput" data-field="primary" value="${esc(p)}" maxlength="90" placeholder="Что делать в этот час" />
        </label>

        <label class="label" style="gap:6px">
          <span>Alternative</span>
          <input class="input slotInput" data-field="alt" value="${esc(a)}" maxlength="90" placeholder="Если primary не идёт" />
        </label>

        <label class="label" style="gap:6px">
          <span>Tag</span>
          <input class="input slotInput" data-field="tag" value="${esc(tag)}" maxlength="20" placeholder="code / uni / gym" />
        </label>

        <button class="btn glass green smallBtn slotSave" data-act="save">Save</button>
      </div>
    </div>
  `;
}

function render(){
  const box=$("#slots");
  box.innerHTML = "";
  if(!state.template?.slots?.length){
    box.innerHTML = `<div class="emptySub">Пусто. Проверь настройки слотов.</div>`;
    return;
  }
  box.innerHTML = state.template.slots.map(rowHTML).join("");
}

function findSlot(time){
  return state.template.slots.find(s => s.time === time);
}

async function load(){
  setStatus("");
  const dow = Number($("#dow").value);
  state.dow = dow;

  const t = await api(`/api/week-template/${dow}`);
  state.template = t.template;
  state.dirty.clear();
  render();
}

async function saveOne(time){
  const slot = findSlot(time);
  if(!slot) return;

  await api(`/api/week-template/${state.dow}/${encodeURIComponent(time)}`, "PUT", {
    primary: slot.primary || "",
    alt: slot.alt || "",
    tag: slot.tag || ""
  });

  state.dirty.delete(time);
  setStatus(`Сохранено: ${time}`);
}

async function saveAll(){
  if(state.dirty.size===0){
    setStatus("Нет изменений.");
    return;
  }
  const times = Array.from(state.dirty);
  for(const time of times){
    await saveOne(time);
  }
  setStatus("Сохранено всё.");
}

function swap(i,j){
  const arr = state.template.slots;
  if(i<0 || j<0 || i>=arr.length || j>=arr.length) return;
  const tmp = arr[i]; arr[i]=arr[j]; arr[j]=tmp;
  render();
}

$("#slots").addEventListener("input", (e)=>{
  const card = e.target.closest(".slotCard");
  const input = e.target.closest(".slotInput");
  if(!card || !input) return;

  const time = card.dataset.time;
  const field = input.dataset.field;
  const slot = findSlot(time);
  if(!slot) return;

  if(field==="primary") slot.primary = input.value;
  if(field==="alt") slot.alt = input.value;
  if(field==="tag") slot.tag = input.value.replace(/^#/, "");

  state.dirty.add(time);
  setStatus(`Изменено (не сохранено): ${time}`);
});

$("#slots").addEventListener("click", async (e)=>{
  const card = e.target.closest(".slotCard");
  const btn = e.target.closest("[data-act]");
  if(!card || !btn) return;

  const time = card.dataset.time;
  const act = btn.dataset.act;

  try{
    if(act==="save"){
      await saveOne(time);
      return;
    }
    if(act==="clear"){
      const slot=findSlot(time);
      slot.primary=""; slot.alt=""; slot.tag="";
      state.dirty.add(time);
      render();
      setStatus(`Очищено (не сохранено): ${time}`);
      return;
    }

    const idx = state.template.slots.findIndex(s=>s.time===time);
    if(act==="up") swap(idx, idx-1);
    if(act==="down") swap(idx, idx+1);
  }catch(err){
    setStatus(err.message, true);
  }
});

$("#reload").onclick = ()=> load().catch(e=>setStatus(e.message,true));
$("#saveAll").onclick = ()=> saveAll().catch(e=>setStatus(e.message,true));

$("#back").onclick = ()=> location.href="/app.html";

$("#logout").onclick = async ()=>{
  try{ await api("/api/logout","POST"); }catch{}
  location.href="/";
};

(async ()=>{
  try{
    await api("/api/me"); // проверка сессии
    await load();
  }catch{
    location.href="/";
  }
})();
