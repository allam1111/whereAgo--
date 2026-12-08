/* =========================================================
   تخرج فين — Firebase & Cloudinary Admin Engine
   Handles:
   1. Firebase Auth for mohamed@gmail.com
   2. Firestore CRUD for Places & Categories
   3. Direct Unsigned Upload to Cloudinary (zmcu4oem / ml_default)
   4. Excel Bulk Import & Template Generator (SheetJS)
   ========================================================= */
import { 
  auth, db, CLOUDINARY_CONFIG,
  signInWithEmailAndPassword, onAuthStateChanged, signOut,
  collection, doc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, orderBy
} from "./firebase-config.js";

const $ = (s) =>document.querySelector(s);
const esc = (s) =>String(s ?? "").replace(/[&<>"']/g, (c) =>({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let allPlaces = [];
let allCategories = [];

// Toast notification
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() =>t.classList.remove("show"), 3200);
}

// Coordinate extractor from Google Maps links or raw coordinates
function parseCoords(input) {
  if (!input) return { lat: 30.0444, lng: 31.2357 };
  const s = String(input);
  // Pattern 1: raw coords "30.044, 31.235"
  const m1 = s.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (m1) return { lat: parseFloat(m1[1]), lng: parseFloat(m1[2]) };

  // Pattern 2: google maps !3dlat!4dlng (place data URL)
  const m3d = s.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (m3d) return { lat: parseFloat(m3d[1]), lng: parseFloat(m3d[2]) };

  // Pattern 3: google maps @lat,lng
  const m2 = s.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  if (m2) return { lat: parseFloat(m2[1]), lng: parseFloat(m2[2]) };

  // Pattern 4: query param ?q=lat,lng
  const m3 = s.match(/[?&]q=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  if (m3) return { lat: parseFloat(m3[1]), lng: parseFloat(m3[2]) };

  return { lat: 30.0444, lng: 31.2357 };
}

/* ---------------------------------------------------------- Auth */
const loginSec = $("#admin-login-sec");
const adminPanel = $("#admin-panel");
const logoutBtn = $("#admin-logout-btn");
const loginForm = $("#admin-login-form");

const ADMIN_EMAILS = ["mohamed@gmail.com"];

onAuthStateChanged(auth, (user) =>{
  if (user && ADMIN_EMAILS.includes(String(user.email || "").toLowerCase())) {
    loginSec.style.display = "none";
    adminPanel.style.display = "block";
    logoutBtn.style.display = "inline-flex";
    const userInfo = $("#admin-user-info");
    const userEmail = $("#admin-user-email");
    if (userInfo && userEmail) {
      userInfo.style.display = "inline-flex";
      userEmail.textContent = user.email || "mohamed@gmail.com";
    }
    initDashboard();
  } else {
    loginSec.style.display = "block";
    adminPanel.style.display = "none";
    logoutBtn.style.display = "none";
    const userInfo = $("#admin-user-info");
    if (userInfo) userInfo.style.display = "none";
  }
});

loginForm.addEventListener("submit", async (e) =>{
  e.preventDefault();
  const email = $("#login-email").value.trim();
  const pass = $("#login-pass").value;
  const btn = $("#login-btn");
  const errBox = $("#login-err");
  errBox.textContent = "";
  btn.classList.add("loading");
  btn.disabled = true;

  try {
    await signInWithEmailAndPassword(auth, email, pass);
    toast("مرحباً بك في لوحة الإدارة ");
  } catch (err) {
    errBox.textContent = "خطأ في تسجيل الدخول: " + (err.message.includes("invalid-credential") ? "البريد أو كلمة المرور غير صحيحة" : err.message);
  } finally {
    btn.classList.remove("loading");
    btn.disabled = false;
  }
});

logoutBtn.addEventListener("click", () =>{
  signOut(auth).then(() =>toast("تم تسجيل الخروج"));
});

/* ---------------------------------------------------------- Cloudinary Upload */
async function uploadToCloudinary(file) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_CONFIG.uploadPreset);

  const res = await fetch(CLOUDINARY_CONFIG.uploadUrl, {
    method: "POST",
    body: formData
  });

  if (!res.ok) {
    const errData = await res.json().catch(() =>({}));
    throw new Error(errData.error?.message || "فشل رفع الصورة إلى Cloudinary");
  }

  const data = await res.json();
  return data.secure_url;
}

/* ---------------------------------------------------------- Dashboard Logic */
async function initDashboard() {
  setupExcelImport();
  setupFormEvents();
  await loadCategories();
  await loadPlaces();
  await loadSuggestions();
}

async function loadCategories() {
  try {
    const snap = await getDocs(collection(db, "categories"));
    if (snap.empty) {
      // Default categories
      allCategories = [
        { slug: "cafe", name_ar: "كافيهات", icon: "" },
        { slug: "restaurant", name_ar: "مطاعم", icon: "" },
        { slug: "park", name_ar: "حدائق ومتنزهات", icon: "" },
        { slug: "entertainment", name_ar: "أنشطة وترفيه", icon: "" },
        { slug: "historical", name_ar: "معالم وتاريخ", icon: "" },
        { slug: "museum", name_ar: "متاحف", icon: "" },
        { slug: "cinema", name_ar: "سينما", icon: "" },
        { slug: "mall", name_ar: "مولات وتسوق", icon: "" },
        { slug: "nile", name_ar: "خروجات نيلية", icon: "" },
      ];
      // Seed categories
      for (const cat of allCategories) {
        await setDoc(doc(db, "categories", cat.slug), cat);
      }
    } else {
      allCategories = snap.docs.map(d =>({ id: d.id, ...d.data() }));
    }

    $("#stat-total-cats").textContent = allCategories.length;
    
    // Fill select elements
    const catOptions = allCategories.map(c =>`<option value="${c.slug}">${c.icon} ${c.name_ar}</option>`).join("");
    $("#p-cat").innerHTML = catOptions;
    $("#admin-filter-cat").innerHTML =`<option value="">كل التصنيفات</option>`+ catOptions;
  } catch (err) {
    console.error("Error loading categories:", err);
  }
}

function normalizeAdminName(s) {
  return String(s || "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

async function loadPlaces() {
  const tbody = $("#places-table-body");
  tbody.innerHTML =`<tr><td colspan="7" style="text-align:center; padding:30px;">جاري تحميل الأماكن...</td></tr>`;

  try {
    const [snap, loRes] = await Promise.allSettled([
      getDocs(query(collection(db, "places"))),
      fetch("lo_places.json?v=3").then(r => (r.ok ? r.json() : []))
    ]);

    const fsPlaces = snap.status === "fulfilled" ? snap.value.docs.map(d =>({ id: d.id, ...d.data() })) : [];
    const loPlaces = loRes.status === "fulfilled" && Array.isArray(loRes.value) ? loRes.value : [];

    const merged = [];
    const seenKeys = new Set();
    for (const p of [...fsPlaces, ...loPlaces]) {
      const k = normalizeAdminName(p.name_ar || "");
      if (k && !seenKeys.has(k)) {
        seenKeys.add(k);
        merged.push(p);
      }
    }

    allPlaces = merged;
    $("#stat-total-places").textContent = allPlaces.length;
    renderPlacesTable(allPlaces);
  } catch (err) {
    tbody.innerHTML =`<tr><td colspan="7" style="text-align:center; color:var(--bad);">خطأ أثناء جلب الأماكن: ${esc(err.message)}</td></tr>`;
  }
}

const dedupBtn = $("#btn-dedup-firestore");
if (dedupBtn) {
  dedupBtn.addEventListener("click", async () => {
    if (!confirm("هل تريد حذف جميع الأماكن المكررة من Firestore والإبقاء على نسخة واحدة من كل مكان؟")) return;
    const statusEl = $("#excel-status");
    dedupBtn.disabled = true;
    try {
      const snap = await getDocs(query(collection(db, "places")));
      const seen = new Map();
      const toDelete = [];
      for (const d of snap.docs) {
        const data = d.data();
        const k = normalizeAdminName(data.name_ar || "");
        if (!k) continue;
        if (!seen.has(k)) {
          seen.set(k, d.id);
        } else {
          toDelete.push(d.id);
        }
      }
      if (!toDelete.length) {
        if (statusEl) statusEl.innerHTML = `<span style="color:var(--ok);">لا توجد أماكن مكررة في Firestore!</span>`;
        return;
      }
      let deleted = 0;
      for (let i = 0; i < toDelete.length; i += 20) {
        await Promise.all(toDelete.slice(i, i + 20).map((id) => deleteDoc(doc(db, "places", id))));
        deleted += Math.min(20, toDelete.length - i);
        if (statusEl) statusEl.textContent = `جاري حذف المكرر... (${deleted} / ${toDelete.length})`;
      }
      if (statusEl) statusEl.innerHTML = `<span style="color:var(--ok);">تم حذف ${deleted} مكان مكرر والإبقاء على نسخة واحدة لكل مكان!</span>`;
      toast(`تم حذف ${deleted} مكان مكرر`);
      await loadPlaces();
    } catch (err) {
      if (statusEl) statusEl.innerHTML = `<span style="color:var(--bad);">خطأ: ${esc(err.message)}</span>`;
    } finally {
      dedupBtn.disabled = false;
    }
  });
}

const syncLoBtn = $("#btn-sync-lo");
if (syncLoBtn) {
  syncLoBtn.addEventListener("click", async () => {
    const statusEl = $("#excel-status");
    syncLoBtn.disabled = true;
    try {
      const res = await fetch("lo_places.json?v=2");
      if (!res.ok) throw new Error("تعذر قراءة ملف lo_places.json");
      const loPlaces = await res.json();
      const snap = await getDocs(query(collection(db, "places")));
      const existing = new Set(snap.docs.map(d => {
        const data = d.data();
        return `${String(data.name_ar || "").trim().toLowerCase()}|${String(data.area_name || "").trim().toLowerCase()}`;
      }));
      const toAdd = loPlaces.filter(p => !existing.has(`${String(p.name_ar || "").trim().toLowerCase()}|${String(p.area_name || "").trim().toLowerCase()}`));
      if (!toAdd.length) {
        if (statusEl) statusEl.innerHTML = `<span style="color:var(--ok);">جميع أماكن أداة lo (${loPlaces.length}) موجودة بالفعل في Firestore!</span>`;
        return;
      }
      let added = 0;
      for (const p of toAdd) {
        const { id, ...payload } = p;
        await addDoc(collection(db, "places"), payload);
        added++;
        if (statusEl && added % 15 === 0) {
          statusEl.textContent = `جاري الحفظ في Firestore... (${added} / ${toAdd.length})`;
        }
      }
      if (statusEl) statusEl.innerHTML = `<span style="color:var(--ok);">تم حفظ ${added} مكان من أداة lo في Firestore بنجاح!</span>`;
      await loadPlaces();
    } catch (err) {
      if (statusEl) statusEl.innerHTML = `<span style="color:var(--bad);">خطأ: ${esc(err.message)}</span>`;
    } finally {
      syncLoBtn.disabled = false;
    }
  });
}

function renderPlacesTable(places) {
  const tbody = $("#places-table-body");
  if (!places.length) {
    tbody.innerHTML =`<tr><td colspan="7" style="text-align:center; padding:40px;" class="muted">لا توجد أماكن حتى الآن. اضغط «إضافة مكان جديد» أو ارفع ملف Excel.</td></tr>`;
    return;
  }

  tbody.innerHTML = places.map(p =>`
    <tr>
      <td>
        <div class="table-thumb-wrap">
          <img src="${p.image_url || 'assets/hero.png'}" alt="${esc(p.name_ar)}" onerror="this.src='assets/hero.png'">
        </div>
      </td>
      <td>
        <div style="font-weight:700; font-size:1.02rem; color:var(--text);">${esc(p.name_ar)}</div>
        ${p.phone ?`<div style="font-size:0.84rem; color:var(--dim); margin-top:2px;">${esc(p.phone)}</div>`: ""}
      </td>
      <td>
        <span class="badge-pill">
          ${esc(allCategories.find(c =>c.slug === p.category_slug)?.icon || "")} 
          ${esc(allCategories.find(c =>c.slug === p.category_slug)?.name_ar || p.category_slug)}
        </span>
      </td>
      <td>
        <span class="badge-area">${esc(p.area_name || "—")}</span>
      </td>
      <td>
        <span class="badge-price">${p.avg_cost_per_person ? p.avg_cost_per_person + " ج" : "مجاني"}</span>
      </td>
      <td>
        <a href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}" target="_blank" class="btn sm ghost" style="padding:4px 10px; font-size:0.85rem; border-radius:8px;">
           الخريطة
        </a>
      </td>
      <td>
        <div style="display:flex; gap:6px; justify-content:center;">
          <button class="btn sm ghost edit-btn" data-id="${p.id}" title="تعديل">تعديل / صورة</button>
          <button class="btn sm ghost del-btn" data-id="${p.id}" style="color:var(--bad);" title="حذف">حذف</button>
        </div>
      </td>
    </tr>
`).join("");

  // Attach row actions
  tbody.querySelectorAll(".edit-btn").forEach(b =>b.addEventListener("click", () =>openEditModal(b.dataset.id)));
  tbody.querySelectorAll(".del-btn").forEach(b =>b.addEventListener("click", () =>deletePlace(b.dataset.id)));
}

// Search and Filter
const refreshSuggestionsBtn = $("#suggestions-refresh-btn");
if (refreshSuggestionsBtn) {
  refreshSuggestionsBtn.addEventListener("click", () => loadSuggestions());
}

async function loadSuggestions() {
  const tbody = $("#suggestions-table-body");
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:24px;">جاري تحميل الاقتراحات...</td></tr>`;

  try {
    const snap = await getDocs(query(collection(db, "suggestions")));
    const items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));

    const statEl = $("#stat-total-suggestions");
    if (statEl) statEl.textContent = items.length;

    if (!items.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:28px;" class="muted">لا توجد اقتراحات جديدة حتى الآن.</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map((s) => {
      const catName = allCategories.find((c) => c.slug === s.category_slug)?.name_ar || s.category_slug || "—";
      const kindLabel = s.kind === "owner" ? "صاحب المكان" : "زائر";
      const mapLink = (s.lat && s.lng)
        ? `<a href="https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}" target="_blank" class="btn sm ghost" style="padding:3px 8px; font-size:0.8rem;">الموقع</a>`
        : "";
      return `
        <tr>
          <td><span class="badge-pill">${kindLabel}</span></td>
          <td>
            <div style="font-weight:700; color:var(--text);">${esc(s.name)}</div>
            ${s.notes ? `<div style="font-size:0.85rem; color:var(--muted); margin-top:3px;">${esc(s.notes)}</div>` : ""}
          </td>
          <td><span class="badge-pill">${esc(catName)}</span></td>
          <td><span class="badge-area">${esc(s.area_text || "—")}</span></td>
          <td><span class="badge-price">${s.avg_cost_per_person ? s.avg_cost_per_person + " ج" : "مجاني"}</span></td>
          <td>
            <div style="display:flex; flex-direction:column; gap:4px; align-items:flex-start;">
              ${s.contact ? `<span style="font-size:0.85rem;">${esc(s.contact)}</span>` : `<span class="muted" style="font-size:0.82rem;">—</span>`}
              ${mapLink}
            </div>
          </td>
          <td>
            <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
              <button class="btn sm primary sg-approve-btn" data-id="${s.id}" type="button">اعتماد وإضافة</button>
              <button class="btn sm ghost sg-del-btn" data-id="${s.id}" type="button" style="color:var(--bad);">حذف</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".sg-approve-btn").forEach((b) => {
      b.addEventListener("click", () => approveSuggestion(items.find((x) => x.id === b.dataset.id)));
    });
    tbody.querySelectorAll(".sg-del-btn").forEach((b) => {
      b.addEventListener("click", () => deleteSuggestion(b.dataset.id));
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--bad);">خطأ أثناء جلب الاقتراحات: ${esc(err.message)}</td></tr>`;
  }
}

async function approveSuggestion(s) {
  if (!s) return;
  try {
    await addDoc(collection(db, "places"), {
      name_ar: s.name,
      category_slug: s.category_slug || "cafe",
      area_name: s.area_text || "القاهرة",
      avg_cost_per_person: Number(s.avg_cost_per_person) || 0,
      entry_fee: Number(s.avg_cost_per_person) || 0,
      description: s.notes || "",
      phone: s.contact || "",
      image_url: s.image_url || null,
      lat: s.lat || 30.0444,
      lng: s.lng || 31.2357,
      rating: 4.5,
      is_featured: false,
      created_at: new Date().toISOString()
    });
    await deleteDoc(doc(db, "suggestions", s.id));
    await loadPlaces();
    await loadSuggestions();
    alert(`تم اعتماد «${s.name}» وإضافته لقائمة الأماكن بنجاح!`);
  } catch (err) {
    alert("حدث خطأ أثناء الاعتماد: " + err.message);
  }
}

async function deleteSuggestion(id) {
  if (!confirm("هل تريد حذف هذا الاقتراح؟")) return;
  try {
    await deleteDoc(doc(db, "suggestions", id));
    await loadSuggestions();
  } catch (err) {
    alert("حدث خطأ أثناء الحذف: " + err.message);
  }
}

// Search and Filter
$("#admin-search").addEventListener("input", filterTable);
$("#admin-filter-cat").addEventListener("change", filterTable);
$("#admin-refresh-btn").addEventListener("click", loadPlaces);

function filterTable() {
  const q = $("#admin-search").value.trim().toLowerCase();
  const cat = $("#admin-filter-cat").value;

  const filtered = allPlaces.filter(p =>{
    const matchQ = !q || (p.name_ar && p.name_ar.toLowerCase().includes(q)) || (p.area_name && p.area_name.toLowerCase().includes(q));
    const matchCat = !cat || p.category_slug === cat;
    return matchQ && matchCat;
  });
  renderPlacesTable(filtered);
}

/* ---------------------------------------------------------- Add / Edit Modal */
const modal = $("#place-modal");
const placeForm = $("#place-form");
const imgInput = $("#p-img-file");
const imgUrlInput = $("#p-img-url");
const imgPreview = $("#p-img-preview");

$("#btn-add-place").addEventListener("click", () =>{
  placeForm.reset();
  $("#p-id").value = "";
  $("#modal-title").textContent = "إضافة مكان جديد";
  imgPreview.innerHTML = '<span class="muted">معاينة الصورة</span>';
  modal.classList.add("open");
});

$("#modal-close-btn").addEventListener("click", () =>modal.classList.remove("open"));
$("#modal-cancel-btn").addEventListener("click", () =>modal.classList.remove("open"));

imgInput.addEventListener("change", () =>{
  const file = imgInput.files[0];
  if (file) {
    const url = URL.createObjectURL(file);
    imgPreview.innerHTML =`<img src="${url}">`;
  }
});

imgUrlInput.addEventListener("input", () =>{
  const url = imgUrlInput.value.trim();
  if (url) imgPreview.innerHTML =`<img src="${url}">`;
});

function openEditModal(id) {
  const p = allPlaces.find(x =>x.id === id);
  if (!p) return;
  $("#p-id").value = p.id;
  $("#p-name-ar").value = p.name_ar || "";
  $("#p-cat").value = p.category_slug || "cafe";
  $("#p-area").value = p.area_name || "";
  $("#p-cost").value = p.avg_cost_per_person || "";
  $("#p-phone").value = p.phone || "";
  $("#p-map-link").value = p.lat && p.lng ?`${p.lat}, ${p.lng}`: (p.address || "");
  $("#p-img-url").value = p.image_url || "";
  $("#p-desc").value = p.description || "";

  if (p.image_url) {
    imgPreview.innerHTML =`<img src="${p.image_url}">`;
  } else {
    imgPreview.innerHTML = '<span class="muted">لا توجد صورة</span>';
  }

  $("#modal-title").textContent = "تعديل: " + p.name_ar;
  modal.classList.add("open");
}

placeForm.addEventListener("submit", async (e) =>{
  e.preventDefault();
  const saveBtn = $("#save-place-btn");
  saveBtn.classList.add("loading");
  saveBtn.disabled = true;

  try {
    const id = $("#p-id").value;
    let finalImageUrl = $("#p-img-url").value.trim();

    // If an image file was selected, upload directly to Cloudinary
    if (imgInput.files && imgInput.files[0]) {
      toast("جاري رفع الصورة إلى Cloudinary... ");
      finalImageUrl = await uploadToCloudinary(imgInput.files[0]);
    }

    const coords = parseCoords($("#p-map-link").value.trim());

    const placeData = {
      name_ar: $("#p-name-ar").value.trim(),
      category_slug: $("#p-cat").value,
      area_name: $("#p-area").value.trim(),
      avg_cost_per_person: $("#p-cost").value ? parseFloat($("#p-cost").value) : 0,
      phone: $("#p-phone").value.trim() || null,
      address: $("#p-map-link").value.trim(),
      lat: coords.lat,
      lng: coords.lng,
      image_url: finalImageUrl || null,
      description: $("#p-desc").value.trim() || null,
      is_active: true,
      updated_at: new Date().toISOString()
    };

    if (id && !String(id).startsWith("lo_")) {
      await updateDoc(doc(db, "places", id), placeData);
      toast("تم تعديل بيانات المكان بنجاح ✔");
    } else {
      placeData.created_at = new Date().toISOString();
      await addDoc(collection(db, "places"), placeData);
      toast("تمت إضافة المكان إلى Firebase بنجاح ");
    }

    modal.classList.remove("open");
    await loadPlaces();
    await loadSuggestions();
  } catch (err) {
    alert("حدث خطأ: " + err.message);
  } finally {
    saveBtn.classList.remove("loading");
    saveBtn.disabled = false;
  }
});

async function deletePlace(id) {
  if (!confirm("هل أنت متأكد من حذف هذا المكان نهائياً؟")) return;
  try {
    await deleteDoc(doc(db, "places", id));
    toast("تم حذف المكان ✔");
    await loadPlaces();
    await loadSuggestions();
  } catch (err) {
    alert("تعذر الحذف: " + err.message);
  }
}

/* ---------------------------------------------------------- Excel Bulk Import */
function setupExcelImport() {
  const dropZone = $("#drop-zone");
  const fileInput = $("#excel-file-input");
  const statusBox = $("#excel-status");
  if (!dropZone || !fileInput || !statusBox) return;
  if (dropZone.dataset.bound) return;
  dropZone.dataset.bound = "1";

  // Drag and drop events
  dropZone.addEventListener("dragover", (e) =>{ e.preventDefault(); dropZone.classList.add("dragover"); });
  dropZone.addEventListener("dragleave", () =>dropZone.classList.remove("dragover"));
  dropZone.addEventListener("drop", (e) =>{
    e.preventDefault();
    dropZone.classList.remove("dragover");
    if (e.dataTransfer.files.length) handleExcelFile(e.dataTransfer.files[0]);
  });

  fileInput.addEventListener("change", (e) =>{
    if (e.target.files.length) handleExcelFile(e.target.files[0]);
  });

  function extractAreaFromFilename(fileName) {
    const cleaned = String(fileName || "")
      .replace(/\.xlsx?$/i, "")
      .replace(/\.csv$/i, "")
      .replace(/^Places_/i, "")
      .replace(/_\d{8}_\d{6}$/, "")
      .replace(/^(القاهرة|الجيزة|الإسكندرية|الاسكندرية|القليوبية|الشرقية|الدقهلية|الغربية|المنوفية|البحيرة|كفر_الشيخ|كفر الشيخ|دمياط|بورسعيد|الإسماعيلية|السويس|البحر_الأحمر|البحر الأحمر|جنوب_سيناء|جنوب سيناء|شمال_سيناء|شمال سيناء|مطروح|الفيوم|بني_سويف|بني سويف|المنيا|أسيوط|سوهاج|قنا|الأقصر|أسوان|الوادي_الجديد|الوادي الجديد)[_\s]+/, "")
      .replace(/_/g, " ")
      .trim();
    return cleaned || "القاهرة";
  }

  async function ensureXlsxLoaded() {
    if (typeof window.XLSX !== "undefined") return window.XLSX;
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js";
      s.onload = resolve;
      s.onerror = () => reject(new Error("تعذر تحميل مكتبة قراءة Excel (XLSX). تأكد من اتصالك بالإنترنت."));
      document.head.appendChild(s);
    });
    return window.XLSX;
  }

  function detectCategorySlug(rawCat, sheetName) {
    const text =`${rawCat || ""} ${sheetName || ""}`.toLowerCase();
    const exact = allCategories.find(
      (c) =>c.name_ar === rawCat || c.slug === String(rawCat || "").toLowerCase()
    );
    if (exact) return exact.slug;

    if (/كافيه|مقهى|مقاهي|coffee|cafe/.test(text)) return "cafe";
    if (/مطعم|مطاعم|أكل|مشويات|بيتزا|برجر|restaurant|food/.test(text)) return "restaurant";
    if (/مول|تسوق|مراكز تسوق|mall|shopping/.test(text)) return "mall";
    if (/حديقة|حدائق|متنزه|park|garden/.test(text)) return "park";
    if (/سينما|cinema/.test(text)) return "cinema";
    if (/متحف|متاحف|museum/.test(text)) return "museum";
    if (/تاريخ|معالم|أثر|historical/.test(text)) return "historical";
    if (/نيل|مركب|nile/.test(text)) return "nile";
    if (/ترفيه|ألعاب|أنشطة|entertainment/.test(text)) return "entertainment";
    return "cafe";
  }

  async function handleExcelFile(file) {
    statusBox.style.color = "var(--primary)";
    statusBox.textContent =`جاري قراءة الملف: ${file.name}...`;

    const reader = new FileReader();
    reader.onload = async (e) =>{
      try {
        const defaultArea = extractAreaFromFilename(file.name);
        const fsByKey = new Map();
        if (allPlaces && allPlaces.length > 0) {
          allPlaces.forEach((pd) => {
            const k = `${String(pd.name_ar || "").trim().toLowerCase()}|${String(pd.area_name || "").trim().toLowerCase()}`;
            if (pd.name_ar) fsByKey.set(k, pd);
          });
        } else {
          const fsSnap = await getDocs(query(collection(db, "places")));
          fsSnap.docs.forEach((d) => {
            const pd = d.data();
            const k = `${String(pd.name_ar || "").trim().toLowerCase()}|${String(pd.area_name || "").trim().toLowerCase()}`;
            if (pd.name_ar) fsByKey.set(k, { id: d.id, ...pd });
          });
        }

        const getCol = (row, keys) => {
          for (const k of keys) {
            if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== "") return row[k];
          }
          const rowKeys = Object.keys(row);
          for (const target of keys) {
            const tl = target.toLowerCase();
            const found = rowKeys.find((rk) => rk.trim().toLowerCase() === tl);
            if (found && row[found] !== undefined && row[found] !== null && String(row[found]).trim() !== "") {
              return row[found];
            }
          }
          return "";
        };

        const itemsMap = new Map();
        const isJson = /\.json$/i.test(file.name);

        if (isJson) {
          const text = new TextDecoder("utf-8").decode(new Uint8Array(e.target.result));
          const parsed = JSON.parse(text);
          const pushJsonItem = (row, sheetName) => {
            const nameRaw = getCol(row, ["اسم المكان", "اسم المكان بالعربي", "الاسم", "name_ar", "name", "Name", "Title", "title"]);
            const name = String(nameRaw).trim();
            if (!name) return;
            const area = String(getCol(row, ["المنطقة", "area_name", "area", "city", "المدينة", "المحافظة"]) || parsed.city || defaultArea).trim();
            const key = `${name.toLowerCase()}|${area.toLowerCase()}`;
            itemsMap.set(key, { row, sheetName, name, area, key });
          };
          if (Array.isArray(parsed)) {
            parsed.forEach((r) => pushJsonItem(r, r.category_slug || ""));
          } else if (parsed && typeof parsed.categories === "object") {
            for (const [catName, list] of Object.entries(parsed.categories)) {
              if (Array.isArray(list)) list.forEach((r) => pushJsonItem(r, catName));
            }
          }
        } else {
          const xlsxLib = await ensureXlsxLoaded();
          const data = new Uint8Array(e.target.result);
          const workbook = xlsxLib.read(data, { type: "array" });

          for (const sheetName of workbook.SheetNames) {
            if (sheetName.includes("الملخص") || sheetName.includes("الإحصائيات")) continue;
            const ws = workbook.Sheets[sheetName];
            // Detect actual header row in first 6 rows in case of a title banner
            const matrix = xlsxLib.utils.sheet_to_json(ws, { header: 1, defval: "" });
            let headerRowIdx = 0;
            for (let rIdx = 0; rIdx < Math.min(6, matrix.length); rIdx++) {
              const cells = (matrix[rIdx] || []).map((c) => String(c).trim().toLowerCase());
              if (cells.some((c) => ["اسم المكان", "اسم المكان بالعربي", "الاسم", "name_ar", "name", "title"].includes(c))) {
                headerRowIdx = rIdx;
                break;
              }
            }
            const sheetRows = xlsxLib.utils.sheet_to_json(ws, { defval: "", range: headerRowIdx });
            if (!sheetRows || !sheetRows.length) continue;

            for (const row of sheetRows) {
              const nameRaw = getCol(row, ["اسم المكان", "اسم المكان بالعربي", "الاسم", "name_ar", "name", "Name", "Title", "title"]);
              const name = String(nameRaw).trim();
              if (!name) continue;
              const area = String(getCol(row, ["المنطقة", "area_name", "area", "city", "المدينة", "المحافظة"]) || defaultArea).trim();
              const key = `${name.toLowerCase()}|${area.toLowerCase()}`;
              if (!itemsMap.has(key) || !sheetName.includes("جميع الأماكن")) {
                itemsMap.set(key, { row, sheetName, name, area, key });
              }
            }
          }
        }

        const itemsToImport = Array.from(itemsMap.values());
        if (!itemsToImport.length) {
          throw new Error("الملف لا يحتوي على أماكن صالحة للاستيراد! تأكد من وجود عمود «اسم المكان».");
        }

        statusBox.textContent =`تم العثور على ${itemsToImport.length} مكان. جاري الحفظ في Firebase...`;

        let added = 0;
        let updated = 0;
        const CHUNK = 15;
        for (let i = 0; i < itemsToImport.length; i += CHUNK) {
          const slice = itemsToImport.slice(i, i + CHUNK);
          await Promise.all(slice.map(async ({ row, sheetName, name, area, key }) => {
            const rawCat = getCol(row, ["النوع / التصنيف", "التصنيف", "category_slug", "category", "Category"]);
            const catSlug = detectCategorySlug(rawCat, sheetName);
            const phone = getCol(row, ["رقم الهاتف", "رقم التواصل", "الهاتف", "phone", "Phone"]);
            const website = getCol(row, ["الموقع الإلكتروني", "website", "Website"]);
            const mapUrl = getCol(row, ["رابط خرائط جوجل", "رابط الخريطة", "map", "Google Maps", "maps_url", "الموقع"]);
            const detailedAddrRaw = getCol(row, ["العنوان التفصيلي", "العنوان", "address", "Address"]);
            const detailedAddr = String(detailedAddrRaw || "").replace(/[\uE000-\uF8FF]/g, "").trim();
            const cost = getCol(row, ["التكلفة", "التكلفة للفرد", "السعر", "cost", "avg_cost_per_person", "الميزانية"]);
            const img = getCol(row, ["رابط الصورة", "الصورة", "image_url", "image", "صورة"]);
            const desc = getCol(row, ["الوصف", "description", "ملاحظات"]) || rawCat || "";
            const rating = parseFloat(getCol(row, ["التقييم (Rating)", "التقييم", "rating", "Rating"]));
            const reviewsCount = parseInt(getCol(row, ["عدد المراجعات", "عدد التقييمات", "reviews_count"]), 10);

            const rawLat = parseFloat(getCol(row, ["خط العرض (Lat)", "lat", "Lat"]));
            const rawLng = parseFloat(getCol(row, ["خط الطول (Lng)", "lng", "Lng"]));
            const coords = (!Number.isNaN(rawLat) && !Number.isNaN(rawLng))
              ? { lat: rawLat, lng: rawLng }
              : parseCoords(mapUrl);

            const payload = {
              name_ar: name,
              category_slug: catSlug,
              area_name: area,
              phone: phone ? String(phone).trim() : null,
              website: website ? String(website).trim() : null,
              address: detailedAddr ? String(detailedAddr).trim() : (mapUrl ? String(mapUrl).trim() : null),
              google_maps_url: mapUrl ? String(mapUrl).trim() : null,
              lat: coords.lat,
              lng: coords.lng,
              rating: !Number.isNaN(rating) ? rating : 4.5,
              reviews_count: !Number.isNaN(reviewsCount) ? reviewsCount : 0,
              avg_cost_per_person: parseFloat(cost) || 0,
              image_url: img ? String(img).trim() : null,
              description: desc ? String(desc).trim() : null,
              is_active: true,
              updated_at: new Date().toISOString()
            };

            const existing = fsByKey.get(key);
            if (existing) {
              await updateDoc(doc(db, "places", existing.id), payload);
              updated++;
            } else {
              payload.created_at = new Date().toISOString();
              await addDoc(collection(db, "places"), payload);
              added++;
            }
          }));
          statusBox.textContent =`جاري الحفظ في Firebase... (${Math.min(i + CHUNK, itemsToImport.length)} من ${itemsToImport.length})`;
        }

        statusBox.style.color = "var(--ok)";
        statusBox.textContent =`تم بنجاح! إضافة ${added} مكان جديد وتحديث ${updated} مكان في Firebase!`;
        toast(`تم استيراد ${added} وتحديث ${updated} مكان بنجاح`);
        fileInput.value = "";
        await loadPlaces();
        await loadSuggestions();
      } catch (err) {
        statusBox.style.color = "var(--bad)";
        statusBox.textContent = "حدث خطأ أثناء قراءة الملف: " + err.message;
      }
    };
    reader.onerror = () => {
      statusBox.style.color = "var(--bad)";
      statusBox.textContent = "تعذر قراءة الملف من المتصفح.";
    };
    reader.readAsArrayBuffer(file);
  }

  // Excel template downloader (متوافق مع أداة الاستخراج)
  $("#btn-download-template").addEventListener("click", () =>{
    const templateData = [
      {
        "م": 1,
        "اسم المكان": "NOA Specialty Coffee",
        "النوع / التصنيف": "5.0(537) كافيه",
        "التقييم (Rating)": "5.0",
        "عدد المراجعات": "537",
        "العنوان التفصيلي": "The Garden Mall",
        "المنطقة": "مدينة نصر",
        "رقم الهاتف": "01299989384",
        "الموقع الإلكتروني": "",
        "رابط خرائط جوجل": "https://maps.google.com/?q=30.051152,31.334183",
        "خط العرض (Lat)": "30.051152",
        "خط الطول (Lng)": "31.334183",
        "التكلفة": 120,
        "رابط الصورة": "",
        "الوصف": "كافيه مميز في مدينة نصر"
      }
    ];

    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "كافيهات ومقاهي");
    XLSX.writeFile(wb, "نموذج_أماكن_تخرج_فين.xlsx");
    toast("تم تنزيل نموذج الإكسيل ");
  });
}

/* ---------------------------------------------------------- Seed Existing SQLite Data */
$("#btn-seed-data").addEventListener("click", async () =>{
  if (!confirm("هل تريد استيراد الأماكن الأصلية الـ 20 من ملف seed_data.json إلى Firebase؟")) return;
  try {
    toast("جاري نقل البيانات إلى Firebase... ");
    const res = await fetch("seed_data.json");
    const data = await res.json();

    let count = 0;
    for (const p of data.places) {
      await addDoc(collection(db, "places"), {
        ...p,
        created_at: new Date().toISOString()
      });
      count++;
    }
    toast(`تم نقل ${count} مكان إلى Firebase بنجاح ✔`);
    await loadPlaces();
    await loadSuggestions();
  } catch (err) {
    alert("تعذر النقل: " + err.message);
  }
});

