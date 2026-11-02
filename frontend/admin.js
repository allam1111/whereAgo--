/* تخرج فين — admin console */
const API = (location.protocol === "file:" ? "http://127.0.0.1:8000" : "") + "/api";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TOKEN_KEY = "ekhrog:admin";

const STATUSES = {
  suggestions: [["pending", "⏳ مستني مراجعة"], ["approved", "✔ اتقبل"], ["rejected", "✖ اترفض"]],
  reports: [["open", "🔴 مفتوح"], ["resolved", "✔ اتحل"]],
};
const REASONS = { closed: "المكان اتقفل", wrong_location: "الموقع غلط", wrong_price: "السعر غلط", wrong_hours: "المواعيد غلط", other: "حاجة تانية" };
const placeNames = new Map();
let categories = [];

let token = sessionStorage.getItem(TOKEN_KEY) || "";

/** Parse "30.04, 31.23" or a Google Maps URL (…@30.04,31.23,15z / ?q=30.04,31.23). */
function parseCoords(text) {
  const m = String(text || "").match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

async function loadCategories() {
  if (categories.length) return;
  try { categories = await api("/categories"); } catch { categories = []; }
}

async function api(path, opts = {}) {
  const res = await fetch(API + path, { ...opts, headers: { "X-Admin-Token": token, ...(opts.headers || {}) } });
  if (!res.ok) {
    let msg = `خطأ ${res.status}`;
    try { const j = await res.json(); if (typeof j.detail === "string") msg = j.detail; } catch { /* ignore */ }
    const err = new Error(res.status === 503 ? "لوحة الإدارة مقفولة — اظبط ADMIN_TOKEN في السيرفر" : res.status === 401 ? "التوكن غلط" : msg);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function toast(t) {
  const el = $("#toast"); el.textContent = t; el.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 3000);
}

const tab = () => document.querySelector('#tab input:checked').value;
const fmtDate = (d) => new Date(d).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" });

async function login() {
  try {
    await loadStats();
    sessionStorage.setItem(TOKEN_KEY, token);
    $("#login").hidden = true; $("#panel").hidden = false; $("#logout").hidden = false;
    fillStatus(); await loadCategories(); loadRows();
  } catch (err) {
    $("#login-msg").textContent = err.message;
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

async function loadStats() {
  const s = await api("/admin/stats");
  $("#stats").innerHTML = [
    ["الأماكن", s.places], ["محتاجة مراجعة", s.needs_review],
    ["اقتراحات جديدة", s.pending_suggestions], ["بلاغات مفتوحة", s.open_reports],
  ].map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join("");
}

function fillStatus() {
  $("#status").innerHTML = STATUSES[tab()].map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
}

async function placeName(id) {
  if (placeNames.has(id)) return placeNames.get(id);
  try { const p = await api(`/places/${id}`); placeNames.set(id, `${p.category.icon} ${p.name_ar}`); }
  catch { placeNames.set(id, `مكان #${id}`); }
  return placeNames.get(id);
}

async function loadRows() {
  const rows = $("#rows");
  rows.innerHTML = '<div class="skeleton" style="height:110px"></div><div class="skeleton" style="height:110px"></div>';
  const kind = tab(), status = $("#status").value;
  try {
    const items = await api(`/admin/${kind}?status=${status}`);
    if (!items.length) { rows.innerHTML = '<div class="no-results"><span class="big">🎉</span>مفيش حاجة هنا.</div>'; return; }
    if (kind === "suggestions") {
      rows.innerHTML = items.map((s, i) => {
        const catOpts = `<option value="">— التصنيف —</option>` + categories.map((c) =>
          `<option value="${esc(c.slug)}" ${c.slug === s.category_slug ? "selected" : ""}>${c.icon} ${esc(c.name_ar)}</option>`).join("");
        const coords = s.lat != null ? `${s.lat}, ${s.lng}` : "";
        return `<article class="row" data-id="${s.id}" style="animation-delay:${i * 40}ms">
        <div>
          <h3>${s.kind === "owner" ? "🏪" : "🙋"} ${esc(s.name)}</h3>
          <div class="meta">
            ${s.category_slug ? `<span class="pill">${esc(s.category_slug)}</span>` : ""}
            ${s.area_text ? `<span class="pill">📍 ${esc(s.area_text)}</span>` : ""}
            ${s.avg_cost_per_person != null ? `<span class="pill est">💰 ${s.avg_cost_per_person} ج</span>` : ""}
            ${s.lat != null ? `<a class="pill" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}">🗺️ الموقع</a>` : ""}
            ${s.contact ? `<span class="pill">☎ ${esc(s.contact)}</span>` : ""}
            ${s.place_id ? `<span class="pill open">🔗 اتضاف كمكان #${s.place_id}</span>` : ""}
            <span class="pill unk">${fmtDate(s.created_at)}</span>
          </div>
          ${s.notes ? `<p style="margin-top:8px">${esc(s.notes)}</p>` : ""}
          ${s.status === "pending" ? `<div class="fix">
            <div class="select-wrap"><select class="fx-cat" aria-label="التصنيف">${catOpts}</select></div>
            <input class="fx-loc" value="${esc(coords)}" placeholder="lat, lng أو لينك جوجل مابس" aria-label="الموقع" dir="ltr">
            <a class="btn sm ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.name + " " + (s.area_text || "القاهرة"))}">🔎 دوّر على الخريطة</a>
          </div>` : ""}
        </div>
        ${s.status === "pending" ? `<div class="btns">
          <button class="btn sm ok" data-act="approve" data-id="${s.id}">✔ قبول</button>
          <button class="btn sm no" data-act="reject" data-id="${s.id}">✖ رفض</button></div>` : ""}
      </article>`;
      }).join("");
    } else {
      const names = await Promise.all(items.map((r) => placeName(r.place_id)));
      rows.innerHTML = items.map((r, i) => `<article class="row" style="animation-delay:${i * 40}ms">
        <div>
          <h3>🚩 ${esc(REASONS[r.reason] || r.reason)} — ${esc(names[i])}</h3>
          <div class="meta"><span class="pill unk">${fmtDate(r.created_at)}</span><span class="pill">#${r.place_id}</span></div>
          ${r.details ? `<p style="margin-top:8px">${esc(r.details)}</p>` : ""}
        </div>
        ${r.status === "open" ? `<div class="btns"><button class="btn sm ok" data-act="resolve" data-id="${r.id}">✔ اتحل</button></div>` : ""}
      </article>`).join("");
    }
  } catch (err) {
    rows.innerHTML = `<div class="no-results"><span class="big">⚠️</span>${esc(err.message)}</div>`;
  }
}

$("#rows").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  const { act, id } = b.dataset;
  const row = b.closest(".row");
  let opts = { method: "POST" };

  if (act === "approve") {
    const cat = row.querySelector(".fx-cat")?.value;
    const locText = row.querySelector(".fx-loc")?.value.trim();
    const loc = parseCoords(locText);
    if (!cat) return toast("اختار التصنيف الأول");
    if (!loc) { row.querySelector(".fx-loc")?.focus(); return toast(locText ? "الموقع مش مفهوم — اكتبه كده: 30.04, 31.23" : "حدد موقع المكان الأول"); }
    opts = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category_slug: cat, ...loc }) };
  }

  b.disabled = true;
  try {
    const res = await api(act === "resolve" ? `/admin/reports/${id}/resolve` : `/admin/suggestions/${id}/${act}`, opts);
    toast(act === "approve" ? `اتقبل واتضاف كمكان #${res.place_id} ✔` : act === "reject" ? "اترفض" : "اتقفل البلاغ ✔");
    row.remove();
    loadStats();
    if (!$("#rows").children.length) loadRows();
  } catch (err) { toast(err.message); b.disabled = false; }
});

$("#login-form").addEventListener("submit", (e) => { e.preventDefault(); token = $("#token").value.trim(); login(); });
$("#tab").addEventListener("change", () => { fillStatus(); loadRows(); });
$("#status").addEventListener("change", loadRows);
$("#refresh").addEventListener("click", () => { loadStats(); loadRows(); });
$("#logout").addEventListener("click", () => { sessionStorage.removeItem(TOKEN_KEY); location.reload(); });

if (token) login();
