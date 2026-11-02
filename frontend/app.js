/* =========================================================
   تخرج فين — frontend logic (vanilla JS, no build step)
   ========================================================= */
const API = (location.protocol === "file:" ? "http://127.0.0.1:8000" : "") + "/api";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 1 });
const egp = (v) => `${num(Math.round(v))} ج`;

const WANTS = { activity: "🎡 فسحة", culture: "🏛️ ثقافة", walk: "🚶 مشي وطبيعة", fun: "🎬 ترفيه", food: "🍽️ أكل", coffee: "☕ كافيه" };
const MODES = { ride: ["🚕", "أوبر / كريم"], car: ["🚗", "عربيتك"], public: ["🚇", "مواصلات"], walk: ["🚶", "مشي"] };
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]; // JS getDay() order
const DAY_AR = { sat: "السبت", sun: "الأحد", mon: "الاثنين", tue: "الثلاثاء", wed: "الأربعاء", thu: "الخميس", fri: "الجمعة" };
const PREFS_KEY = "ekhrog:prefs";

const state = {
  areas: [], cats: [], gps: null,
  wants: ["activity", "food"],
  cat: "", view: "grid", items: [], reqId: 0,
  planMap: null, placesMap: null, placesLayer: null,
  sgLoc: null,
};

/* ---------------------------------------------------------- utils */
async function api(path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    headers: { ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) },
  });
  if (!res.ok) {
    let msg = `خطأ ${res.status}`;
    try {
      const j = await res.json();
      msg = typeof j.detail === "string" ? j.detail : "في بيانات مش مظبوطة، راجعها تاني";
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  return res.json();
}

let toastTimer;
function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
}

const tint = (slug) => `t-${["restaurant", "cafe", "park", "museum", "historical", "entertainment", "cinema", "mall", "nile"].includes(slug) ? slug : "default"}`;
const costOf = (p) => p.avg_cost_per_person ?? p.entry_fee;
const priceText = (p) => { const v = costOf(p); return v == null ? "السعر غير معروف" : v === 0 ? "مجاني" : `${egp(v)} للفرد`; };
const openPill = (open) => open === true ? '<span class="pill open">● مفتوح</span>'
  : open === false ? '<span class="pill closed">● مقفول</span>' : '<span class="pill unk">🕒 مواعيد غير مؤكدة</span>';
const mapsLink = (p) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
const dirLink = (from, to) => `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}`;

function hoursText(h) {
  const whole = Math.floor(h), half = h % 1 !== 0;
  let s = whole === 0 ? "" : whole === 1 ? "ساعة" : whole === 2 ? "ساعتين" : whole <= 10 ? `${whole} ساعات` : `${whole} ساعة`;
  if (half) s = s ? `${s} ونص` : "نص ساعة";
  return s;
}
const durText = (min) => { const h = Math.floor(min / 60), m = min % 60; return [h ? `${h}س` : "", m ? `${m}د` : ""].filter(Boolean).join(" ") || "0د"; };

function hoursLabel(oh) {
  if (!oh) return null;
  const r = oh[DAY_KEYS[new Date().getDay()]] || oh.default;
  if (!r) return null;
  if (r[0] === "00:00" && (r[1] === "23:59" || r[1] === "24:00")) return "مفتوح ٢٤ ساعة";
  return `${r[0]} – ${r[1]}`;
}

function paintRange(el) {
  const p = ((el.value - el.min) / (el.max - el.min)) * 100;
  el.style.setProperty("--p", `${p}%`);
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("المتصفح مش بيدعم تحديد الموقع"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(new Error("مقدرناش نحدد موقعك — اختار منطقتك من القايمة")),
      { timeout: 10000, enableHighAccuracy: true, maximumAge: 120000 });
  });
}

async function ensureGps() {
  if (state.gps) return state.gps;
  state.gps = await getPosition();
  addGpsOption();
  return state.gps;
}

function addGpsOption() {
  const sel = $("#f-area");
  if (!sel.querySelector('option[value="gps"]')) sel.insertAdjacentHTML("afterbegin", '<option value="gps">📡 موقعي الحالي</option>');
}

/** Where the user is: GPS if chosen, otherwise the selected area's centre. */
function getOrigin() {
  const v = $("#f-area").value;
  if (v === "gps" && state.gps) return { ...state.gps, label: "موقعك" };
  const a = state.areas.find((x) => String(x.id) === v);
  return a && a.lat != null ? { lat: a.lat, lng: a.lng, label: a.name_ar } : null;
}

/* ---------------------------------------------------------- maps */
const hasMaps = () => typeof window.L !== "undefined";

function makeMap(el) {
  const map = L.map(el, { scrollWheelZoom: false, attributionControl: true }).setView([30.04, 31.24], 11);
  L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>',
    subdomains: "abcd", maxZoom: 19,
  }).addTo(map);
  map.on("click", () => map.scrollWheelZoom.enable());
  map.on("mouseout", () => map.scrollWheelZoom.disable());
  return map;
}

const pinIcon = (slug, inner, numbered = false) => L.divIcon({
  className: "", iconSize: [40, 40], iconAnchor: [20, 40], popupAnchor: [0, -38],
  html: `<div class="pin ${tint(slug)} ${numbered ? "num" : ""}"><span>${inner}</span></div>`,
});
const meIcon = () => L.divIcon({ className: "", iconSize: [20, 20], iconAnchor: [10, 10], html: '<div class="pin-me"></div>' });

const popupHtml = (p) => `<b>${esc(p.category.icon)} ${esc(p.name_ar)}</b><br>
  <span style="color:#98a2bf">${esc(p.area?.name_ar ?? "")} · ⭐ ${p.rating ?? "—"} · ${esc(priceText(p))}</span><br>
  <a class="pop-link" data-id="${p.id}">التفاصيل ←</a>`;

document.addEventListener("click", (e) => {
  const link = e.target.closest(".pop-link[data-id]");
  if (link) openPlace(link.dataset.id);
});

/* ---------------------------------------------------------- init */
async function init() {
  setupNav();
  setupReveal();
  setupPlannerControls();
  setupPlacesControls();
  setupSuggest();

  const [govs, cats] = await Promise.all([api("/governorates"), api("/categories")]);
  state.cats = cats;
  const active = govs.filter((g) => g.is_active);
  state.areas = active.flatMap((g) => g.areas.map((a) => ({ ...a, gov: g.name_ar })));

  $("#f-area").innerHTML = active.map((g) => `<optgroup label="${esc(g.name_ar)}">${
    g.areas.map((a) => `<option value="${a.id}">${esc(a.name_ar)}</option>`).join("")}</optgroup>`).join("");

  const soon = govs.filter((g) => !g.is_active).map((g) => g.name_ar);
  if (soon.length) $("#f-loc-hint").textContent = `قريباً: ${soon.join("، ")} 👀`;

  $("#cat-rail").insertAdjacentHTML("beforeend",
    cats.map((c) => `<button class="cat" data-cat="${esc(c.slug)}" id="cat-${esc(c.slug)}">${c.icon} ${esc(c.name_ar)}</button>`).join(""));
  $("#sg-cat").insertAdjacentHTML("beforeend",
    cats.map((c) => `<option value="${esc(c.slug)}">${c.icon} ${esc(c.name_ar)}</option>`).join(""));

  loadPrefs();
  loadPlaces();
  loadHeroStats(cats.length);
}

async function loadHeroStats(catCount) {
  try {
    const data = await api("/places?limit=1");
    countUp($("#st-places"), data.total);
  } catch { /* ignore */ }
  countUp($("#st-areas"), state.areas.length);
  countUp($("#st-cats"), catCount);
}

function countUp(el, to) {
  const start = performance.now(), dur = 1200;
  const tick = (t) => {
    const k = Math.min(1, (t - start) / dur);
    el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(tick); else el.textContent = `${to}+`;
  };
  requestAnimationFrame(tick);
}

/* ---------------------------------------------------------- nav + reveal */
function setupNav() {
  const nav = $("#nav"), burger = $("#burger"), links = $("#nav-links");
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 10);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  burger.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    burger.setAttribute("aria-expanded", open);
  });
  links.addEventListener("click", (e) => {
    if (e.target.tagName === "A") { links.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); }
  });

  const map = new Map($$(".nav-links a").map((a) => [a.getAttribute("href").slice(1), a]));
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) {
        $$(".nav-links a").forEach((a) => a.classList.remove("active"));
        map.get(en.target.id)?.classList.add("active");
      }
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  ["how", "planner", "places", "suggest"].forEach((id) => io.observe(document.getElementById(id)));
}

function setupReveal() {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
  }, { threshold: .12 });
  $$(".reveal").forEach((el, i) => { el.style.transitionDelay = `${(i % 3) * 90}ms`; io.observe(el); });
}

/* ---------------------------------------------------------- planner controls */
function setupPlannerControls() {
  // day select
  const today = DAY_KEYS[new Date().getDay()];
  $("#f-day").innerHTML = `<option value="">النهارده (${DAY_AR[today]})</option>` +
    ["sat", "sun", "mon", "tue", "wed", "thu", "fri"].filter((d) => d !== today)
      .map((d) => `<option value="${d}">${DAY_AR[d]}</option>`).join("");

  // ranges
  const budget = $("#f-budget"), hours = $("#f-hours"), radius = $("#f-radius");
  const syncBudget = () => {
    paintRange(budget);
    $("#f-budget-out").textContent = egp(budget.value);
    $$("#budget-presets button").forEach((b) => b.classList.toggle("on", b.dataset.v === budget.value));
  };
  const syncHours = () => { paintRange(hours); $("#f-hours-out").textContent = hoursText(+hours.value); };
  const syncRadius = () => { paintRange(radius); $("#f-radius-out").textContent = `${radius.value} كم`; };
  budget.addEventListener("input", syncBudget);
  hours.addEventListener("input", syncHours);
  radius.addEventListener("input", syncRadius);
  $("#budget-presets").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    budget.value = b.dataset.v; syncBudget();
  });
  state.syncRanges = () => { syncBudget(); syncHours(); syncRadius(); };
  state.syncRanges();

  // stepper
  $$(".stepper .step").forEach((btn) => btn.addEventListener("click", () => {
    const input = $("#f-people");
    input.value = Math.min(30, Math.max(1, (+input.value || 1) + +btn.dataset.step));
  }));
  $("#f-people").addEventListener("change", (e) => { e.target.value = Math.min(30, Math.max(1, Math.round(+e.target.value || 1))); });

  // wants (ordered)
  $("#wants").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip"); if (!chip) return;
    const w = chip.dataset.want;
    const i = state.wants.indexOf(w);
    if (i >= 0) state.wants.splice(i, 1); else if (state.wants.length < 5) state.wants.push(w);
    else return toast("كفاية ٥ محطات في الخروجة الواحدة 😅");
    renderWants();
  });
  renderWants();

  // GPS
  $("#f-gps").addEventListener("click", async () => {
    const btn = $("#f-gps"), hint = $("#f-loc-hint");
    btn.disabled = true; hint.textContent = "بنحدد موقعك…";
    try {
      await ensureGps();
      $("#f-area").value = "gps";
      btn.classList.add("active");
      hint.textContent = "✔ تم تحديد موقعك";
    } catch (err) { hint.textContent = err.message; toast(err.message); }
    finally { btn.disabled = false; }
  });
  $("#f-area").addEventListener("change", (e) => {
    $("#f-gps").classList.toggle("active", e.target.value === "gps");
  });

  $("#plan-form").addEventListener("submit", onPlanSubmit);
}

function renderWants() {
  $$("#wants .chip").forEach((c) => {
    const i = state.wants.indexOf(c.dataset.want);
    c.classList.toggle("on", i >= 0);
    c.setAttribute("aria-pressed", i >= 0);
    c.querySelector(".n")?.remove();
    if (i >= 0) c.insertAdjacentHTML("beforeend", `<span class="n">${i + 1}</span>`);
  });
  $("#wants-order").innerHTML = state.wants.length
    ? `الترتيب: ${state.wants.map((w) => `<b>${WANTS[w]}</b>`).join(" ← ")}`
    : "اختار حاجة واحدة على الأقل";
}

function savePrefs(body) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({
      area: $("#f-area").value === "gps" ? null : $("#f-area").value,
      people: body.people, budget: body.budget_per_person, hours: body.hours,
      transport: body.transport, wants: body.wants, families: body.families, radius: body.max_radius_km,
    }));
  } catch { /* ignore */ }
}

function loadPrefs() {
  let p;
  try { p = JSON.parse(localStorage.getItem(PREFS_KEY) || "null"); } catch { p = null; }
  if (!p) return;
  if (p.area && $(`#f-area option[value="${CSS.escape(p.area)}"]`)) $("#f-area").value = p.area;
  if (p.people) $("#f-people").value = p.people;
  if (p.budget) $("#f-budget").value = p.budget;
  if (p.hours) $("#f-hours").value = p.hours;
  if (p.radius) $("#f-radius").value = p.radius;
  if (p.transport) { const r = $(`#f-transport input[value="${CSS.escape(p.transport)}"]`); if (r) r.checked = true; }
  if (Array.isArray(p.wants) && p.wants.length) state.wants = p.wants.filter((w) => w in WANTS);
  $("#f-families").checked = !!p.families;
  state.syncRanges();
  renderWants();
}

/* ---------------------------------------------------------- planner submit */
async function onPlanSubmit(e) {
  e.preventDefault();
  if (!state.wants.length) return toast("اختار حاجة واحدة على الأقل في الخروجة");
  const origin = getOrigin();
  if (!origin) return toast("اختار منطقتك الأول");

  const btn = $("#plan-submit");
  btn.disabled = true; btn.classList.add("loading");
  $(".btn-label", btn).textContent = "بنرتبلك…";

  const body = {
    lat: origin.lat, lng: origin.lng,
    wants: state.wants,
    people: +$("#f-people").value || 2,
    budget_per_person: +$("#f-budget").value,
    hours: +$("#f-hours").value,
    start_time: $("#f-start").value || "17:00",
    day: $("#f-day").value || null,
    transport: $('#f-transport input:checked').value,
    families: $("#f-families").checked,
    max_radius_km: +$("#f-radius").value,
  };

  try {
    const plan = await api("/plan", { method: "POST", body: JSON.stringify(body) });
    savePrefs(body);
    renderPlan(plan, origin, body);
  } catch (err) {
    $("#plan-result").innerHTML = `<div class="card glass empty-state"><div class="empty-ico">⚠️</div>
      <h3>حصلت مشكلة</h3><p class="muted">${esc(err.message)}</p></div>`;
  } finally {
    btn.disabled = false; btn.classList.remove("loading");
    $(".btn-label", btn).textContent = "رتبلي الخروجة 🚀";
  }
}

function renderPlan(plan, origin, req) {
  const out = $("#plan-result");
  const notes = plan.notes.length ? `<div class="notes"><ul>${plan.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>` : "";

  if (!plan.stops.length) {
    out.innerHTML = `<div class="card glass result-card">
      <div class="empty-state" style="padding:30px 10px"><div class="empty-ico">😕</div>
      <h3>ملقيناش خطة مناسبة</h3><p class="muted">جرّب تزوّد الميزانية أو الوقت أو المسافة، أو غيّر اختياراتك.</p></div>${notes}</div>`;
    scrollToResult();
    return;
  }

  const pct = Math.min(100, Math.round((plan.total_cost_pp / Math.max(req.budget_per_person, 1)) * 100));
  const last = plan.stops[plan.stops.length - 1];

  const stops = plan.stops.map((s, i) => {
    const p = s.place, leg = s.travel_from_previous;
    return `<div class="stop" style="animation-delay:${150 + i * 140}ms">
      ${leg ? `<div class="leg">${MODES[leg.mode]?.[0] ?? "🚗"} ${esc(leg.mode_label)} <span>· ${num(leg.km)} كم</span> <span>· ${leg.minutes} دقيقة</span> <span>· ${leg.cost_pp ? egp(leg.cost_pp) + " للفرد" : "ببلاش"}</span></div>` : ""}
      <span class="stop-num">${i + 1}</span>
      <div class="stop-card" data-id="${p.id}" tabindex="0" role="button" aria-label="تفاصيل ${esc(p.name_ar)}">
        <div class="stop-ico ${tint(p.category.slug)}">${esc(p.category.icon)}</div>
        <div>
          <div class="time">${s.arrive} → ${s.leave}</div>
          <h4>${esc(p.name_ar)}</h4>
          <div class="meta">
            <span class="pill">⏱ ${durText(s.stay_min)}</span>
            <span class="pill ${p.price_is_estimate ? "est" : ""}">${s.spend_pp ? egp(s.spend_pp) + " للفرد" : "مجاني"}${p.price_is_estimate ? " *" : ""}</span>
            ${p.area ? `<span class="pill">📍 ${esc(p.area.name_ar)}</span>` : ""}
            ${openPill(s.open_status)}
          </div>
        </div>
      </div>
    </div>`;
  }).join("");

  out.innerHTML = `<div class="card glass result-card">
    <div class="result-head">
      <div><h3>خطتك جاهزة 🎉</h3><span class="muted">من ${esc(origin.label)} · ${req.people} ${req.people === 1 ? "فرد" : req.people === 2 ? "فردين" : "أفراد"} · ${plan.stops.length} محطات</span></div>
      <div class="result-actions">
        <button class="btn sm ghost" id="plan-share" title="شارك الخطة">📤 شارك</button>
        <a class="btn sm ghost" id="plan-route" target="_blank" rel="noopener" href="${routeLink(origin, plan.stops)}">🧭 المسار</a>
      </div>
    </div>
    <div class="summary">
      <div class="stat"><span>للفرد</span><b>${egp(plan.total_cost_pp)}</b></div>
      <div class="stat"><span>للمجموعة</span><b>${egp(plan.total_cost_group)}</b></div>
      <div class="stat"><span>المدة</span><b>${durText(plan.total_minutes)}</b></div>
      <div class="stat ${plan.within_budget ? "ok" : "bad"}"><span>الميزانية</span><b>${plan.within_budget ? "✔ تمام" : "✖ زيادة"}</b></div>
    </div>
    <div>
      <div class="label-row" style="font-size:.85rem"><span class="muted">استهلاك الميزانية (شامل المواصلات)</span><span class="val">${pct}%</span></div>
      <div class="budget-bar ${plan.within_budget ? "" : "over"}" style="margin-top:6px"><i data-w="${pct}"></i></div>
    </div>
    ${hasMaps() ? '<div id="plan-map" class="map plan-map"></div>' : ""}
    <div class="timeline">
      <div class="t-start">🚩 ${esc(req.start_time)} — البداية من ${esc(origin.label)}</div>
      ${stops}
      <div class="t-end">🏁 ${last.leave} — نهاية الخروجة</div>
    </div>
    ${notes}
  </div>`;

  requestAnimationFrame(() => { const bar = $(".budget-bar i", out); if (bar) bar.style.width = `${bar.dataset.w}%`; });

  $$(".stop-card", out).forEach((el) => {
    el.addEventListener("click", () => openPlace(el.dataset.id));
    el.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openPlace(el.dataset.id); } });
  });
  $("#plan-share").addEventListener("click", () => sharePlan(plan, origin, req));

  if (hasMaps()) drawPlanMap(origin, plan.stops);
  scrollToResult();
}

function scrollToResult() {
  if (matchMedia("(max-width: 1020px)").matches) $("#plan-result").scrollIntoView({ behavior: "smooth", block: "start" });
}

function routeLink(origin, stops) {
  const pts = stops.map((s) => `${s.place.lat},${s.place.lng}`);
  const dest = pts.pop();
  const mode = $('#f-transport input:checked')?.value;
  const travelmode = mode === "walk" ? "walking" : mode === "public" ? "transit" : "driving";
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${dest}` +
    (pts.length ? `&waypoints=${encodeURIComponent(pts.join("|"))}` : "") + `&travelmode=${travelmode}`;
}

function drawPlanMap(origin, stops) {
  if (state.planMap) { state.planMap.remove(); state.planMap = null; }
  const map = makeMap($("#plan-map"));
  state.planMap = map;
  const pts = [[origin.lat, origin.lng]];
  L.marker(pts[0], { icon: meIcon() }).addTo(map).bindPopup(`<b>🚩 البداية</b><br>${esc(origin.label)}`);
  stops.forEach((s, i) => {
    const ll = [s.place.lat, s.place.lng];
    pts.push(ll);
    L.marker(ll, { icon: pinIcon(s.place.category.slug, i + 1, true) }).addTo(map)
      .bindPopup(`<span style="color:#ffbe3d;font-weight:700">${s.arrive} → ${s.leave}</span><br>${popupHtml(s.place)}`);
  });
  L.polyline(pts, { color: "#ffbe3d", weight: 4, opacity: .9, dashArray: "8 10", lineCap: "round" }).addTo(map);
  setTimeout(() => { map.invalidateSize(); map.fitBounds(pts, { padding: [40, 40], maxZoom: 14 }); }, 60);
}

async function sharePlan(plan, origin, req) {
  const lines = [
    `🧭 خطة خروجة من «تخرج فين»`,
    `📍 من ${origin.label} · ${req.people} أفراد`,
    ...plan.stops.map((s, i) => `${i + 1}. ${s.arrive}–${s.leave} ${s.place.category.icon} ${s.place.name_ar} (${s.spend_pp ? s.spend_pp + " ج" : "مجاني"})`),
    `💸 التكلفة: ${plan.total_cost_pp} ج للفرد · ${plan.total_cost_group} ج للمجموعة`,
    `🗺️ المسار: ${routeLink(origin, plan.stops)}`,
  ];
  const text = lines.join("\n");
  try {
    if (navigator.share) await navigator.share({ title: "خطة خروجة", text });
    else { await navigator.clipboard.writeText(text); toast("اتنسخت الخطة — ابعتها للشلة 📋"); }
  } catch { /* user cancelled */ }
}

/* ---------------------------------------------------------- places */
function setupPlacesControls() {
  $("#cat-rail").addEventListener("click", (e) => {
    const b = e.target.closest(".cat"); if (!b) return;
    $$("#cat-rail .cat").forEach((x) => x.classList.toggle("active", x === b));
    state.cat = b.dataset.cat;
    loadPlaces();
  });

  let debounce;
  $("#q").addEventListener("input", () => { clearTimeout(debounce); debounce = setTimeout(loadPlaces, 300); });
  ["#sort", "#max-cost", "#open-now"].forEach((s) => $(s).addEventListener("change", loadPlaces));

  const radius = $("#radius");
  const syncRadius = () => { paintRange(radius); $("#radius-out").textContent = `${radius.value} كم`; };
  radius.addEventListener("input", () => { syncRadius(); clearTimeout(debounce); debounce = setTimeout(loadPlaces, 250); });
  syncRadius();

  $("#near-me").addEventListener("change", async (e) => {
    const on = e.target.checked;
    const distOpt = $('#sort option[value="distance"]');
    if (on) {
      try {
        await ensureGps();
      } catch {
        if (!getOrigin()) { e.target.checked = false; return toast("مقدرناش نحدد موقعك"); }
        toast(`هنستخدم منطقة «${getOrigin().label}» بدل الـ GPS`);
      }
      distOpt.disabled = false;
      $("#sort").value = "distance";
    } else {
      distOpt.disabled = true;
      if ($("#sort").value === "distance") $("#sort").value = "rating";
    }
    $("#near-row").hidden = !on;
    loadPlaces();
  });

  $$(".view-switch button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));

  $("#places-grid").addEventListener("click", (e) => {
    const card = e.target.closest(".place"); if (card) openPlace(card.dataset.id);
  });
  $("#places-grid").addEventListener("keydown", (e) => {
    const card = e.target.closest(".place");
    if (card && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openPlace(card.dataset.id); }
  });
}

function placesOrigin() {
  return state.gps ? { ...state.gps, label: "موقعك" } : getOrigin();
}

async function loadPlaces() {
  const id = ++state.reqId;
  const grid = $("#places-grid");
  if (state.view === "grid") grid.innerHTML = Array(6).fill('<div class="skeleton"></div>').join("");

  const p = new URLSearchParams({ sort: $("#sort").value, limit: 100 });
  const q = $("#q").value.trim();
  if (q) p.set("q", q);
  if (state.cat) p.set("category", state.cat);
  if ($("#open-now").checked) p.set("open_now", "true");
  if ($("#max-cost").value !== "") p.set("max_cost", $("#max-cost").value);
  if ($("#near-me").checked) {
    const o = placesOrigin();
    if (o) { p.set("lat", o.lat); p.set("lng", o.lng); p.set("radius_km", $("#radius").value); }
  }

  try {
    const data = await api("/places?" + p);
    if (id !== state.reqId) return; // stale response
    state.items = data.items;
    $("#places-count").textContent = data.total ? `${data.total} مكان` : "";
    grid.innerHTML = data.items.map(placeCard).join("") ||
      `<div class="no-results"><span class="big">🔍</span>مفيش نتايج بالفلاتر دي — جرّب تغيّرها.</div>`;
    if (state.view === "map") drawPlacesMap();
  } catch (err) {
    if (id !== state.reqId) return;
    $("#places-count").textContent = "";
    grid.innerHTML = `<div class="no-results"><span class="big">⚠️</span>${esc(err.message)}</div>`;
  }
}

function placeCard(pl, i) {
  return `<article class="place" data-id="${pl.id}" tabindex="0" style="animation-delay:${Math.min(i, 12) * 50}ms" aria-label="${esc(pl.name_ar)}">
    <div class="place-top ${tint(pl.category.slug)}">
      <div class="badges">
        <span class="rating">⭐ ${pl.rating ?? "—"}</span>
        ${pl.is_featured ? '<span class="pill feat">✦ مميز</span>' : ""}
      </div>
      <span class="emoji">${esc(pl.category.icon)}</span>
    </div>
    <div class="place-body">
      <h3>${esc(pl.name_ar)}</h3>
      <span class="sub">${esc(pl.category.name_ar)}${pl.area ? " · " + esc(pl.area.name_ar) : ""}${pl.distance_km != null ? ` · ${num(pl.distance_km)} كم` : ""}</span>
      <p>${esc(pl.description ?? "")}</p>
      <div class="meta">
        <span class="pill ${pl.price_is_estimate ? "est" : ""}">💰 ${esc(priceText(pl))}</span>
        ${openPill(pl.open_now)}
      </div>
    </div>
  </article>`;
}

function setView(view) {
  if (view === "map" && !hasMaps()) return toast("الخريطة مش متاحة دلوقتي");
  state.view = view;
  $$(".view-switch button").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  $("#places-grid").hidden = view !== "grid";
  $("#places-map").hidden = view !== "map";
  if (view === "map") drawPlacesMap(); else loadPlaces();
}

function drawPlacesMap() {
  if (!state.placesMap) {
    state.placesMap = makeMap($("#places-map"));
    state.placesLayer = L.layerGroup().addTo(state.placesMap);
  }
  const map = state.placesMap;
  state.placesLayer.clearLayers();
  const pts = state.items.map((p) => {
    L.marker([p.lat, p.lng], { icon: pinIcon(p.category.slug, esc(p.category.icon)) })
      .addTo(state.placesLayer).bindPopup(popupHtml(p));
    return [p.lat, p.lng];
  });
  const o = $("#near-me").checked ? placesOrigin() : null;
  if (o) {
    L.marker([o.lat, o.lng], { icon: meIcon() }).addTo(state.placesLayer).bindPopup("📍 إنت هنا");
    L.circle([o.lat, o.lng], { radius: +$("#radius").value * 1000, color: "#3cc8e6", weight: 1, fillOpacity: .06 }).addTo(state.placesLayer);
    pts.push([o.lat, o.lng]);
  }
  setTimeout(() => {
    map.invalidateSize();
    if (pts.length) map.fitBounds(pts, { padding: [50, 50], maxZoom: 14 });
  }, 60);
}

/* ---------------------------------------------------------- place dialog */
async function openPlace(id) {
  const dlg = $("#place-dialog");
  const origin = placesOrigin();
  let p;
  try {
    p = await api(`/places/${id}` + (origin ? `?lat=${origin.lat}&lng=${origin.lng}` : ""));
  } catch (err) { return toast(err.message); }

  const list = (arr, cls) => arr?.length ? `<ul class="${cls}">${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : '<span class="muted">—</span>';
  const hrs = hoursLabel(p.opening_hours);
  const closed = (p.opening_hours?.closed || []).map((d) => DAY_AR[d]).filter(Boolean);

  dlg.innerHTML = `<div class="pd">
    <div class="pd-hero ${tint(p.category.slug)}">
      <button class="pd-close" id="pd-close" aria-label="إغلاق">✕</button>
      <span class="emoji">${esc(p.category.icon)}</span>
    </div>
    <div class="pd-body">
      <div>
        <h3 id="pd-title">${esc(p.name_ar)}</h3>
        <p class="muted">${[p.name_en, p.category.name_ar, p.area?.name_ar].filter(Boolean).map(esc).join(" · ")}</p>
      </div>
      <div class="meta">
        <span class="pill">⭐ ${p.rating ?? "—"}${p.rating_count ? ` (${num(p.rating_count)})` : ""}</span>
        <span class="pill ${p.price_is_estimate ? "est" : ""}">💰 ${esc(priceText(p))}${p.price_is_estimate ? " · تقديري" : ""}</span>
        ${hrs ? `<span class="pill">🕒 ${esc(hrs)}</span>` : ""}
        ${openPill(p.open_now)}
        ${p.distance_km != null ? `<span class="pill">📏 ${num(p.distance_km)} كم من ${esc(origin.label)}</span>` : ""}
        ${p.good_for_families ? '<span class="pill">👨‍👩‍👧 عائلات</span>' : ""}
        ${p.good_for_groups ? '<span class="pill">👥 مجموعات</span>' : ""}
        ${p.booking_required ? '<span class="pill est">📅 محتاج حجز</span>' : ""}
        ${p.verification_status === "needs_review" ? '<span class="pill unk">🔎 البيانات تحت المراجعة</span>' : ""}
      </div>
      ${p.description ? `<p>${esc(p.description)}</p>` : ""}
      ${closed.length ? `<p class="muted">🚫 مقفول يوم: ${closed.join("، ")}</p>` : ""}
      ${(p.pros?.length || p.cons?.length) ? `<div class="pc">
        <div class="pd-section"><h4>👍 المميزات</h4>${list(p.pros, "pros")}</div>
        <div class="pd-section"><h4>👎 العيوب</h4>${list(p.cons, "cons")}</div>
      </div>` : ""}
      ${origin ? `<div class="pd-section"><h4>🚗 توصلها إزاي من ${esc(origin.label)}؟</h4>
        <div class="travel-grid" id="pd-travel">${Array(4).fill('<div class="skeleton" style="height:84px"></div>').join("")}</div>
        <small class="hint">تقديرات تقريبية حسب زحمة القاهرة المعتادة.</small></div>` : ""}
      ${p.price_note ? `<p class="hint">ℹ️ ${esc(p.price_note)}</p>` : ""}
      <div class="actions">
        <a class="btn primary sm" target="_blank" rel="noopener" href="${mapsLink(p)}" id="pd-map">📍 افتح في الخريطة</a>
        ${origin ? `<a class="btn sm" target="_blank" rel="noopener" href="${dirLink(origin, p)}" id="pd-dir">🧭 الاتجاهات</a>` : ""}
        ${p.phone ? `<a class="btn sm" href="tel:${esc(p.phone)}" id="pd-call">📞 اتصل</a>` : ""}
        ${p.website ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(p.website)}" id="pd-web">🌐 الموقع</a>` : ""}
        <button class="btn sm ghost" id="rp-btn">🚩 بلّغ عن مشكلة</button>
      </div>
      <form class="report-box" id="rp-box" hidden>
        <b>إيه المشكلة؟</b>
        <div class="select-wrap"><select id="rp-reason">
          <option value="closed">المكان اتقفل</option><option value="wrong_location">الموقع غلط</option>
          <option value="wrong_price">السعر غلط</option><option value="wrong_hours">المواعيد غلط</option><option value="other">حاجة تانية</option>
        </select></div>
        <textarea id="rp-details" rows="2" maxlength="2000" placeholder="تفاصيل (اختياري)"></textarea>
        <button class="btn primary sm" id="rp-send" type="submit">إرسال البلاغ</button>
      </form>
    </div>
  </div>`;

  if (!dlg.open) dlg.showModal();
  $("#pd-close").onclick = () => dlg.close();
  $("#rp-btn").onclick = () => { const b = $("#rp-box"); b.hidden = !b.hidden; if (!b.hidden) b.scrollIntoView({ behavior: "smooth", block: "nearest" }); };
  $("#rp-box").onsubmit = async (ev) => {
    ev.preventDefault();
    const send = $("#rp-send"); send.disabled = true;
    try {
      await api(`/places/${id}/reports`, {
        method: "POST",
        body: JSON.stringify({ reason: $("#rp-reason").value, details: $("#rp-details").value.trim() || null }),
      });
      dlg.close(); toast("شكراً! وصلنا بلاغك وهنراجعه 🙏");
    } catch (err) { toast(err.message); send.disabled = false; }
  };

  if (origin) loadTravel(origin, p);
}

async function loadTravel(origin, p) {
  const people = +$("#f-people").value || 1;
  const base = `/travel?lat1=${origin.lat}&lng1=${origin.lng}&lat2=${p.lat}&lng2=${p.lng}&people=${people}`;
  try {
    const legs = await Promise.all(Object.keys(MODES).map((m) => api(`${base}&mode=${m}`).then((r) => ({ ...r, req: m }))));
    const box = $("#pd-travel"); if (!box) return;
    box.innerHTML = legs.map((l) => `<div>
      <span class="ico">${MODES[l.req][0]}</span>
      <b>${durText(l.minutes)}</b>
      <span class="muted">${MODES[l.req][1]}</span><br>
      <span>${l.cost_pp ? egp(l.cost_pp) + "/فرد" : "ببلاش"}</span>
    </div>`).join("");
  } catch {
    const box = $("#pd-travel"); if (box) box.innerHTML = '<span class="muted">مقدرناش نحسب المواصلات.</span>';
  }
}

$("#place-dialog").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

/* ---------------------------------------------------------- suggestions */
function setupSuggest() {
  $("#sg-loc").addEventListener("click", async () => {
    const hint = $("#sg-loc-hint");
    hint.textContent = "بنحدد الموقع…";
    try {
      state.sgLoc = await getPosition();
      hint.textContent = `✔ ${state.sgLoc.lat.toFixed(5)}, ${state.sgLoc.lng.toFixed(5)}`;
    } catch (err) { hint.textContent = err.message; }
  });

  $("#sg-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("#sg-msg"), btn = $("#sg-submit");
    const name = $("#sg-name").value.trim();
    if (name.length < 2) { msg.className = "msg full err"; msg.textContent = "اكتب اسم المكان (حرفين على الأقل)"; return; }
    const cost = $("#sg-cost").value;
    btn.disabled = true;
    try {
      await api("/suggestions", {
        method: "POST",
        body: JSON.stringify({
          kind: $('#sg-kind input:checked').value,
          name,
          category_slug: $("#sg-cat").value || null,
          area_text: $("#sg-area").value.trim() || null,
          avg_cost_per_person: cost === "" ? null : +cost,
          notes: $("#sg-notes").value.trim() || null,
          contact: $("#sg-contact").value.trim() || null,
          lat: state.sgLoc?.lat ?? null,
          lng: state.sgLoc?.lng ?? null,
        }),
      });
      msg.className = "msg full ok"; msg.textContent = "تم الإرسال، شكراً ليك! هنراجعه قريب ❤️";
      e.target.reset(); state.sgLoc = null; $("#sg-loc-hint").textContent = "";
      toast("وصلنا اقتراحك 🎉");
    } catch (err) { msg.className = "msg full err"; msg.textContent = err.message; }
    finally { btn.disabled = false; }
  });
}

/* ---------------------------------------------------------- go */
init().catch((err) => {
  toast("تعذر الاتصال بالسيرفر: " + err.message);
  $("#places-grid").innerHTML = `<div class="no-results"><span class="big">🔌</span>السيرفر مش شغال؟ شغّل الباك إند وجرّب تاني.</div>`;
});
