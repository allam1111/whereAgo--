/* =========================================================
   تخرج فين — Frontend with Firebase Firestore & Client Planner
   Works 100% Serverless without needing Python Backend!
   ========================================================= */
import { 
  db, CLOUDINARY_CONFIG, collection, getDocs, addDoc, query, where, orderBy 
} from "./firebase-config.js";

async function uploadToCloudinary(file) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_CONFIG.uploadPreset);
  const res = await fetch(CLOUDINARY_CONFIG.uploadUrl, { method: "POST", body: formData });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || "فشل رفع الصورة إلى Cloudinary");
  }
  const data = await res.json();
  return data.secure_url;
}

const $ = (s, r = document) =>r.querySelector(s);
const $$ = (s, r = document) =>[...r.querySelectorAll(s)];
const esc = (s) =>String(s ?? "").replace(/[&<>"']/g, (c) =>({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v) =>Number(v).toLocaleString("en-US", { maximumFractionDigits: 1 });
const egp = (v) =>`${num(Math.round(v))} ج`;

const WANTS = { activity: " فسحة", culture: " ثقافة", walk: " مشي وطبيعة", fun: " ترفيه", food: " أكل", coffee: " كافيه" };
const MODES = { ride: ["", "أوبر / كريم"], car: ["", "عربيتك"], public: ["", "مواصلات"], walk: ["", "مشي"] };
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_AR = { sat: "السبت", sun: "الأحد", mon: "الاثنين", tue: "الثلاثاء", wed: "الأربعاء", thu: "الخميس", fri: "الجمعة" };

const WANT_GROUPS = {
  activity: ["park", "museum", "historical", "entertainment", "nile", "cinema", "mall"],
  food: ["restaurant"],
  coffee: ["cafe"],
  walk: ["park", "nile", "historical"],
  culture: ["museum", "historical"],
  fun: ["entertainment", "cinema", "mall"]
};

const POPULAR_LOCATIONS = {
  // القاهرة
  "وسط البلد": { lat: 30.0444, lng: 31.2357, gov: "القاهرة" },
  "المعادي": { lat: 29.9602, lng: 31.2569, gov: "القاهرة" },
  "الزمالك": { lat: 30.0609, lng: 31.2197, gov: "القاهرة" },
  "مدينة نصر": { lat: 30.0566, lng: 31.3301, gov: "القاهرة" },
  "مصر الجديدة": { lat: 30.0911, lng: 31.3235, gov: "القاهرة" },
  "التجمع الخامس": { lat: 30.0131, lng: 31.4289, gov: "القاهرة" },
  "القاهرة الجديدة": { lat: 30.0074, lng: 31.4913, gov: "القاهرة" },
  "الشروق": { lat: 30.1219, lng: 31.6083, gov: "القاهرة" },
  "حلوان": { lat: 29.8414, lng: 31.3342, gov: "القاهرة" },
  // الجيزة
  "الشيخ زايد": { lat: 30.0534, lng: 30.9634, gov: "الجيزة" },
  "6 أكتوبر": { lat: 29.9723, lng: 30.9427, gov: "الجيزة" },
  "الدقي": { lat: 30.0383, lng: 31.2122, gov: "الجيزة" },
  "المهندسين": { lat: 30.0561, lng: 31.2019, gov: "الجيزة" },
  "الهرم": { lat: 29.9870, lng: 31.1483, gov: "الجيزة" },
  // الإسكندرية
  "محطة الرمل": { lat: 31.2001, lng: 29.9006, gov: "الإسكندرية" },
  "سموحة": { lat: 31.2156, lng: 29.9422, gov: "الإسكندرية" },
  "سيدي جابر": { lat: 31.2225, lng: 29.9369, gov: "الإسكندرية" },
  "المنتزه": { lat: 31.2886, lng: 30.0161, gov: "الإسكندرية" },
  "ستانلي": { lat: 31.2347, lng: 29.9489, gov: "الإسكندرية" },
  // القليوبية
  "بنها": { lat: 30.4660, lng: 31.1848, gov: "القليوبية" },
  "شبرا الخيمة": { lat: 30.1286, lng: 31.2422, gov: "القليوبية" },
  "العبور": { lat: 30.2054, lng: 31.4587, gov: "القليوبية" },
  // الشرقية
  "الزقازيق": { lat: 30.5877, lng: 31.5020, gov: "الشرقية" },
  "العاشر من رمضان": { lat: 30.2994, lng: 31.7419, gov: "الشرقية" },
  "بلبيس": { lat: 30.4204, lng: 31.5622, gov: "الشرقية" },
  // الدقهلية
  "المنصورة": { lat: 31.0409, lng: 31.3785, gov: "الدقهلية" },
  "طلخا": { lat: 31.0536, lng: 31.3779, gov: "الدقهلية" },
  "ميت غمر": { lat: 30.7163, lng: 31.2588, gov: "الدقهلية" },
  // الغربية
  "طنطا": { lat: 30.7865, lng: 31.0004, gov: "الغربية" },
  "المحلة الكبرى": { lat: 30.9706, lng: 31.1669, gov: "الغربية" },
  // المنوفية
  "شبين الكوم": { lat: 30.5503, lng: 31.0106, gov: "المنوفية" },
  "مدينة السادات": { lat: 30.3711, lng: 30.5269, gov: "المنوفية" },
  // البحيرة
  "دمنهور": { lat: 31.0341, lng: 30.4682, gov: "البحيرة" },
  "كفر الدوار": { lat: 31.1338, lng: 30.1297, gov: "البحيرة" },
  // كفر الشيخ
  "كفر الشيخ": { lat: 31.1107, lng: 30.9388, gov: "كفر الشيخ" },
  "دسوق": { lat: 31.1326, lng: 30.6479, gov: "كفر الشيخ" },
  // دمياط
  "دمياط": { lat: 31.4175, lng: 31.8144, gov: "دمياط" },
  "رأس البر": { lat: 31.5117, lng: 31.8358, gov: "دمياط" },
  "دمياط الجديدة": { lat: 31.4342, lng: 31.6644, gov: "دمياط" },
  // بورسعيد
  "بورسعيد": { lat: 31.2653, lng: 32.3019, gov: "بورسعيد" },
  "بورفؤاد": { lat: 31.2456, lng: 32.3175, gov: "بورسعيد" },
  // الإسماعيلية
  "الإسماعيلية": { lat: 30.5965, lng: 32.2715, gov: "الإسماعيلية" },
  "فايد": { lat: 30.3270, lng: 32.3015, gov: "الإسماعيلية" },
  // السويس
  "السويس": { lat: 29.9668, lng: 32.5498, gov: "السويس" },
  "العين السخنة": { lat: 29.6002, lng: 32.3167, gov: "السويس" },
  // البحر الأحمر
  "الغردقة": { lat: 27.2579, lng: 33.8116, gov: "البحر الأحمر" },
  "الجونة": { lat: 27.3949, lng: 33.6782, gov: "البحر الأحمر" },
  "مرسى علم": { lat: 25.0676, lng: 34.8790, gov: "البحر الأحمر" },
  // جنوب سيناء
  "شرم الشيخ": { lat: 27.9158, lng: 34.3299, gov: "جنوب سيناء" },
  "دهب": { lat: 28.5091, lng: 34.5136, gov: "جنوب سيناء" },
  "نويبع": { lat: 29.0468, lng: 34.6634, gov: "جنوب سيناء" },
  // شمال سيناء
  "العريش": { lat: 31.1321, lng: 33.8033, gov: "شمال سيناء" },
  // مطروح
  "مرسى مطروح": { lat: 31.3543, lng: 27.2373, gov: "مطروح" },
  "الساحل الشمالي": { lat: 30.9200, lng: 28.7500, gov: "مطروح" },
  "العلمين الجديدة": { lat: 30.8316, lng: 28.9533, gov: "مطروح" },
  "سيوة": { lat: 29.2032, lng: 25.5195, gov: "مطروح" },
  // الفيوم
  "الفيوم": { lat: 29.3084, lng: 30.8428, gov: "الفيوم" },
  "قرية تونس": { lat: 29.4067, lng: 30.4864, gov: "الفيوم" },
  // بني سويف
  "بني سويف": { lat: 29.0661, lng: 31.0994, gov: "بني سويف" },
  // المنيا
  "المنيا": { lat: 28.1099, lng: 30.7503, gov: "المنيا" },
  // أسيوط
  "أسيوط": { lat: 27.1801, lng: 31.1837, gov: "أسيوط" },
  // سوهاج
  "سوهاج": { lat: 26.5569, lng: 31.6948, gov: "سوهاج" },
  // قنا
  "قنا": { lat: 26.1551, lng: 32.7160, gov: "قنا" },
  // الأقصر
  "الأقصر": { lat: 25.6872, lng: 32.6396, gov: "الأقصر" },
  // أسوان
  "أسوان": { lat: 24.0889, lng: 32.8998, gov: "أسوان" },
  // الوادي الجديد
  "الخارجة": { lat: 25.4390, lng: 30.5586, gov: "الوادي الجديد" },
  "الداخلة": { lat: 25.4950, lng: 29.0000, gov: "الوادي الجديد" }
};

const EGYPT_GOVERNORATES = [
  "القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الشرقية", "الدقهلية",
  "الغربية", "المنوفية", "البحيرة", "كفر الشيخ", "دمياط", "بورسعيد",
  "الإسماعيلية", "السويس", "البحر الأحمر", "جنوب سيناء", "شمال سيناء",
  "مطروح", "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج",
  "قنا", "الأقصر", "أسوان", "الوادي الجديد"
];

const GOV_AREA_RULES = [
  { gov: "الجيزة", keys: ["الجيزة", "الهرم", "الأهرامات", "فيصل", "الدقي", "المهندسين", "العجوزة", "أكتوبر", "6 أكتوبر", "الشيخ زايد", "حدائق الأهرام", "إمبابة", "الوراق", "البدرشين", "الحوامدية"] },
  { gov: "الإسكندرية", keys: ["الإسكندرية", "الاسكندرية", "سموحة", "سيدي جابر", "محطة الرمل", "المنتزه", "المعمورة", "ستانلي", "جليم", "لوران", "العجمي", "المندرة", "سان ستيفانو", "رشدي", "كفر عبده", "بحري"] },
  { gov: "القليوبية", keys: ["بنها", "شبرا الخيمة", "العبور", "قليوب", "القناطر", "الخانكة", "طوخ"] },
  { gov: "الشرقية", keys: ["الزقازيق", "العاشر من رمضان", "بلبيس", "منيا القمح", "فاقوس"] },
  { gov: "الدقهلية", keys: ["المنصورة", "طلخا", "ميت غمر", "السنبلاوين", "بلقاس"] },
  { gov: "الغربية", keys: ["طنطا", "المحلة الكبرى", "كفر الزيات", "زفتى"] },
  { gov: "المنوفية", keys: ["شبين الكوم", "السادات", "منوف", "أشمون"] },
  { gov: "البحيرة", keys: ["دمنهور", "كفر الدوار", "رشيد", "إدكو"] },
  { gov: "كفر الشيخ", keys: ["كفر الشيخ", "دسوق", "بلطيم"] },
  { gov: "دمياط", keys: ["دمياط", "رأس البر", "دمياط الجديدة"] },
  { gov: "بورسعيد", keys: ["بورسعيد", "بورفؤاد"] },
  { gov: "الإسماعيلية", keys: ["الإسماعيلية", "فايد"] },
  { gov: "السويس", keys: ["السويس", "العين السخنة"] },
  { gov: "البحر الأحمر", keys: ["الغردقة", "الجونة", "سهل حشيش", "سفاجا", "مرسى علم", "القصير"] },
  { gov: "جنوب سيناء", keys: ["شرم الشيخ", "دهب", "نويبع", "طابا", "سانت كاترين", "رأس سدر"] },
  { gov: "شمال سيناء", keys: ["العريش", "الشيخ زويد", "رفح", "بئر العبد"] },
  { gov: "الفيوم", keys: ["الفيوم", "تونس"] },
  { gov: "بني سويف", keys: ["بني سويف"] },
  { gov: "المنيا", keys: ["المنيا"] },
  { gov: "أسيوط", keys: ["أسيوط"] },
  { gov: "سوهاج", keys: ["سوهاج"] },
  { gov: "قنا", keys: ["قنا"] },
  { gov: "الأقصر", keys: ["الأقصر"] },
  { gov: "أسوان", keys: ["أسوان"] },
  { gov: "مطروح", keys: ["مرسى مطروح", "مطروح", "الساحل الشمالي", "العلمين", "سيوة"] },
  { gov: "الوادي الجديد", keys: ["الوادي الجديد", "الخارجة", "الداخلة", "الفرافرة"] },
  { gov: "القاهرة", keys: ["القاهرة", "وسط البلد", "المعادي", "الزمالك", "مدينة نصر", "مصر الجديدة", "التجمع", "الرحاب", "مدينتي", "الشروق", "بدر", "حلوان", "شبرا", "المقطم", "العباسية", "جاردن سيتي", "المنيل", "الدرب الأحمر", "الفسطاط", "العاصمة الإدارية", "عين شمس", "المطرية", "المرج", "الزيتون", "حدائق القبة"] }
];

function inferGovernorate(areaName, sample) {
  if (sample?.governorate) return sample.governorate;
  if (POPULAR_LOCATIONS[areaName]?.gov) return POPULAR_LOCATIONS[areaName].gov;
  const text = `${areaName || ""} ${sample?.address || ""}`;
  for (const rule of GOV_AREA_RULES) {
    if (rule.keys.some(k => text.includes(k))) return rule.gov;
  }
  const lat = Number(sample?.lat);
  const lng = Number(sample?.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    if (lat >= 30.8 && lng <= 30.3) return "الإسكندرية";
    if (lat >= 29.8 && lat <= 30.2 && lng < 31.22) return "الجيزة";
  }
  return "القاهرة";
}

const state = {
  places: [],
  cats: [],
  areas: [],
  gps: null,
  wants: ["activity", "food"],
  cat: "",
  view: "grid",
  visibleCount: 12,
  siteOnly: false,
  items: [],
  planMap: null,
  placesMap: null,
  placesLayer: null
};

const isSitePlace = (p) => Boolean(p) && p.source !== "lo_scraper" && !String(p.id || "").startsWith("lo_");

// Distance calculation (Haversine formula in KM)
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() =>t.classList.remove("show"), 3200);
}

const tint = (slug) =>`t-${["restaurant", "cafe", "park", "museum", "historical", "entertainment", "cinema", "mall", "nile"].includes(slug) ? slug : "default"}`;

function getEffectiveCost(p) {
  const real = Number(p?.avg_cost_per_person) || Number(p?.entry_fee) || 0;
  if (real > 0) return real;
  const slug = String(p?.category_slug || "").toLowerCase();
  const txt = `${p?.name_ar || ""} ${p?.description || ""}`.toLowerCase();
  if (slug === "mall" || slug === "historical" || slug === "nile") return 0;
  if (slug === "park") return 30;
  if (slug === "museum") return 60;
  if (slug === "cinema") return 180;
  if (slug === "entertainment") return /ملاهي|دريم|zed|زيد|escapers|متاهة/.test(txt) ? 320 : 220;
  if (slug === "cafe") return /specialty|ستاربكس|costa|كوستا|cilantro|شغف/.test(txt) ? 165 : 110;
  if (slug === "restaurant") {
    if (/سوشي|ياباني|sushi|kazoku|ستيك|steak|فاخر|بوفيه/.test(txt)) return 480;
    if (/فول|فلافل|طعمية|كشري|كشرى|فطير|كريب|شاورما/.test(txt)) return 85;
    if (/مشويات|فسخاني|سمك|بحرية|كباب|برجر|بيتزا|تركي|لبناني|نيشانتاشي|nişantaşı/.test(txt)) return 290;
    return 220;
  }
  return 120;
}

const priceText = (p) => {
  if (Number(p?.avg_cost_per_person) > 0) return `${egp(p.avg_cost_per_person)} للفرد`;
  if (Number(p?.entry_fee) > 0) return `${egp(p.entry_fee)} تذكرة`;
  const est = getEffectiveCost(p);
  return est === 0 ? "دخول مجاني" : `~${egp(est)} للفرد`;
};

/* ---------------------------------------------------------- Init Data from Firebase */
const DEFAULT_CATS = [
  { slug: "cafe", name_ar: "كافيهات" },
  { slug: "restaurant", name_ar: "مطاعم" },
  { slug: "park", name_ar: "حدائق ومتنزهات" },
  { slug: "entertainment", name_ar: "أنشطة وترفيه" },
  { slug: "historical", name_ar: "معالم وتاريخ" },
  { slug: "museum", name_ar: "متاحف" },
  { slug: "cinema", name_ar: "سينما" },
  { slug: "mall", name_ar: "مولات وتسوق" },
  { slug: "nile", name_ar: "خروجات نيلية" },
];

function populateDays() {
  const daySel = $("#f-day");
  if (!daySel) return;
  const todayKey = DAY_KEYS[new Date().getDay()];
  daySel.innerHTML = DAY_KEYS.map(k =>
    `<option value="${k}" ${k === todayKey ? "selected" : ""}>${DAY_AR[k]}</option>`
  ).join("");
}

function withTimeout(promise, ms = 6000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))
  ]);
}

function renderAreasForGov(gov, preferredArea = "") {
  const areaEl = $("#f-area");
  if (!areaEl) return;
  const filtered = (!gov || gov === "__all__")
    ? state.areas
    : state.areas.filter(a => a.governorate === gov);
  const list = filtered.length ? filtered : state.areas;
  const prev = preferredArea || areaEl.value;
  areaEl.innerHTML = list.map(a => `<option value="${esc(a.name_ar)}">${esc(a.name_ar)}</option>`).join("");
  if (prev && list.some(a => a.name_ar === prev)) {
    areaEl.value = prev;
  }
}

function populateAreasAndCats() {
  const areaSet = new Set(state.places.map(p => p.area_name).filter(Boolean));
  Object.keys(POPULAR_LOCATIONS).forEach(a => areaSet.add(a));
  state.areas = Array.from(areaSet).map(name => {
    const sample = state.places.find(p => p.area_name === name && p.lat && p.lng);
    return {
      name_ar: name,
      governorate: inferGovernorate(name, sample),
      lat: POPULAR_LOCATIONS[name]?.lat || sample?.lat || 30.0444,
      lng: POPULAR_LOCATIONS[name]?.lng || sample?.lng || 31.2357
    };
  });

  const govEl = $("#f-gov");
  if (govEl) {
    const govs = Array.from(new Set([...EGYPT_GOVERNORATES, ...state.areas.map(a => a.governorate).filter(Boolean)]));
    const prevGov = govEl.value;
    govEl.innerHTML = `<option value="__all__">كل المحافظات</option>` +
      govs.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join("");
    if (prevGov && (prevGov === "__all__" || govs.includes(prevGov))) {
      govEl.value = prevGov;
    } else if (govs.includes("القاهرة")) {
      govEl.value = "القاهرة";
    } else if (govs[0]) {
      govEl.value = govs[0];
    }
    if (!govEl.dataset.bound) {
      govEl.dataset.bound = "1";
      govEl.addEventListener("change", () => renderAreasForGov(govEl.value));
    }
    renderAreasForGov(govEl.value);
  } else if ($("#f-area")) {
    renderAreasForGov("__all__");
  }

  if ($("#cat-rail")) {
    const rail = $("#cat-rail");
    const firstBtn = rail.querySelector('[data-cat=""]');
    rail.innerHTML = (firstBtn ? firstBtn.outerHTML : `<button class="cat active" data-cat="">الكل</button>`) +
      state.cats.map(c => `<button class="cat" data-cat="${esc(c.slug)}" id="cat-${esc(c.slug)}">${esc(c.name_ar)}</button>`).join("");
  }

  if ($("#sg-cat")) {
    const prevCat = $("#sg-cat").value;
    $("#sg-cat").innerHTML = `<option value="">— اختار —</option>` +
      state.cats.map(c => `<option value="${esc(c.slug)}">${esc(c.name_ar)}</option>`).join("");
    if (prevCat && state.cats.some(c => c.slug === prevCat)) {
      $("#sg-cat").value = prevCat;
    }
  }
}

function normalizePlaceName(s) {
  return String(s || "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function mergePlacesLists(fsDocs, loList) {
  const merged = [];
  const seenKeys = new Set();
  const addUnique = (list) => {
    for (const p of list) {
      const key = normalizePlaceName(p.name_ar || p.name || "");
      if (!key) continue;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        merged.push(p);
      }
    }
  };
  addUnique(fsDocs || []);
  addUnique(loList || []);
  return merged;
}

function parseFsValue(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return parseInt(v.integerValue, 10);
  if ("doubleValue" in v) return parseFloat(v.doubleValue);
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  return null;
}

async function fetchFirestorePlacesRest() {
  const all = [];
  let pageToken = "";
  for (let page = 0; page < 5; page++) {
    const url = `https://firestore.googleapis.com/v1/projects/alll-a09ae/databases/(default)/documents/places?pageSize=300${pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""}`;
    const res = await withTimeout(fetch(url), 6000);
    if (!res.ok) break;
    const data = await res.json();
    if (Array.isArray(data.documents)) {
      for (const docItem of data.documents) {
        const obj = { id: docItem.name.split("/").pop() };
        for (const [k, val] of Object.entries(docItem.fields || {})) {
          obj[k] = parseFsValue(val);
        }
        all.push(obj);
      }
    }
    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }
  return all;
}

async function init() {
  try { setupNav(); } catch (e) { console.error("setupNav:", e); }
  try { setupReveal(); } catch (e) { console.error("setupReveal:", e); }
  try { populateDays(); } catch (e) { console.error("populateDays:", e); }
  try { setupPlannerControls(); } catch (e) { console.error("setupPlannerControls:", e); }
  try { setupPlacesControls(); } catch (e) { console.error("setupPlacesControls:", e); }
  try { setupSuggest(); } catch (e) { console.error("setupSuggest:", e); }

  state.cats = [...DEFAULT_CATS];
  populateAreasAndCats();

  // 1. Load fast static places first (instant display)
  let loPlaces = [];
  try {
    const loRes = await withTimeout(fetch("lo_places.json?v=3"), 5000);
    if (loRes.ok) {
      const parsed = await loRes.json();
      if (Array.isArray(parsed)) loPlaces = parsed;
    }
  } catch (err) {
    console.warn("lo_places fetch failed:", err);
  }

  if (loPlaces.length) {
    state.places = mergePlacesLists([], loPlaces);
    populateAreasAndCats();
    loadPlaces();
    loadHeroStats();
  }

  // 2. Load Firestore categories & places (with REST fallback so Excel uploads always show up)
  const [catRes, fsRes] = await Promise.allSettled([
    withTimeout(getDocs(collection(db, "categories")), 10000),
    withTimeout(getDocs(collection(db, "places")), 12000)
  ]);

  if (catRes.status === "fulfilled" && !catRes.value.empty) {
    state.cats = catRes.value.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  let fsPlaces = (fsRes.status === "fulfilled" && !fsRes.value.empty)
    ? fsRes.value.docs.map(d => ({ id: d.id, ...d.data() }))
    : [];

  if (!fsPlaces.length) {
    try {
      fsPlaces = await fetchFirestorePlacesRest();
    } catch (err) {
      console.warn("Firestore REST fallback failed:", err);
    }
  }

  if (fsPlaces.length || loPlaces.length) {
    state.places = mergePlacesLists(fsPlaces, loPlaces);
  } else {
    try {
      const seedRes = await fetch("seed_data.json");
      if (seedRes.ok) {
        const seedData = await seedRes.json();
        state.places = (seedData.places || []).map((p, i) => ({ id: "p_" + i, ...p }));
      }
    } catch (err) {
      console.warn("seed_data fallback failed:", err);
    }
  }

  populateAreasAndCats();
  loadPlaces();
  loadHeroStats();
}

function loadHeroStats() {
  countUp($("#st-places"), state.places.length || 20);
  countUp($("#st-areas"), state.areas.length || 8);
  countUp($("#st-cats"), state.cats.length || 9);
}

function countUp(el, to) {
  const start = performance.now(), dur = 1000;
  const tick = (t) =>{
    const k = Math.min(1, (t - start) / dur);
    el.textContent = Math.round(to * k);
    if (k< 1) requestAnimationFrame(tick); else el.textContent =`${to}+`;
  };
  requestAnimationFrame(tick);
}

/* ---------------------------------------------------------- Places Filter & Render */
function parseTimeMinutes(str) {
  if (!str) return null;
  const m = String(str).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function isPlaceOpenNow(p) {
  if (typeof p.is_open_now === "boolean") return p.is_open_now;
  const oh = String(p.opening_hours || "").toLowerCase();
  if (oh.includes("24")) return true;

  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();

  const openMin = parseTimeMinutes(p.open_time);
  const closeMin = parseTimeMinutes(p.close_time);
  if (openMin !== null && closeMin !== null) {
    if (closeMin < openMin) return cur >= openMin || cur <= closeMin;
    return cur >= openMin && cur <= closeMin;
  }

  // Fallback realistic Cairo hours by category
  const slug = (p.category_slug || "").toLowerCase();
  const h = now.getHours();
  if (slug.includes("nile")) return true;
  if (slug.includes("museum") || slug.includes("hist")) return h >= 9 && h < 17;
  if (slug.includes("park") || slug.includes("garden")) return h >= 8 && h < 23;
  if (slug.includes("mall") || slug.includes("shop") || slug.includes("cinema")) return h >= 10 || h < 1;
  // Cafes & restaurants typically open 9 AM - 2 AM
  return h >= 9 || h < 2;
}

function renderPlacesMap(items) {
  const mapEl = $("#places-map");
  if (!mapEl || typeof L === "undefined") return;

  if (!state.placesMap) {
    const center = state.gps ? [state.gps.lat, state.gps.lng] : [30.0444, 31.2357];
    state.placesMap = L.map(mapEl, { scrollWheelZoom: false }).setView(center, 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap"
    }).addTo(state.placesMap);
    state.placesLayer = L.layerGroup().addTo(state.placesMap);

    let hintEl = mapEl.querySelector(".map-zoom-hint");
    if (!hintEl) {
      hintEl = document.createElement("div");
      hintEl.className = "map-zoom-hint";
      hintEl.textContent = "للتكبير استخدم Ctrl + عجلة الماوس أو أزرار + / -";
      mapEl.appendChild(hintEl);
    }
    let hintTimer = null;
    mapEl.addEventListener("wheel", (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (e.deltaY < 0) state.placesMap.zoomIn();
        else if (e.deltaY > 0) state.placesMap.zoomOut();
        hintEl.classList.remove("show");
      } else {
        hintEl.classList.add("show");
        clearTimeout(hintTimer);
        hintTimer = setTimeout(() => hintEl.classList.remove("show"), 1400);
      }
    }, { passive: false });
  }

  state.placesLayer.clearLayers();
  const bounds = [];

  if (state.gps) {
    L.circleMarker([state.gps.lat, state.gps.lng], {
      radius: 8,
      color: "#1A5FB4",
      fillColor: "#1A5FB4",
      fillOpacity: 0.9
    }).bindPopup("موقعك الحالي").addTo(state.placesLayer);
    bounds.push([state.gps.lat, state.gps.lng]);
  }

  items.slice(0, 120).forEach((p) => {
    if (!p.lat || !p.lng) return;
    const marker = L.marker([p.lat, p.lng]).addTo(state.placesLayer);
    const cat = state.cats.find(c => c.slug === p.category_slug) || { name_ar: "خروجة" };
    const distLine = p._distKm != null ? `<br><small>يبعد ${p._distKm.toFixed(1)} كم</small>` : "";
    marker.bindPopup(
      `<div style="text-align:right;font-family:Cairo,sans-serif;min-width:150px;">
        <strong>${esc(p.name_ar)}</strong><br>
        <small>${esc(cat.name_ar)} · ★ ${p.rating ?? "4.5"}</small>${distLine}<br>
        <button type="button" onclick="window.__openPlace('${esc(p.id)}')" style="margin-top:6px;padding:4px 10px;border:none;border-radius:6px;background:#B3262E;color:#fff;cursor:pointer;font-family:inherit;font-size:12px;">التفاصيل</button>
      </div>`
    );
    bounds.push([p.lat, p.lng]);
  });

  setTimeout(() => {
    state.placesMap.invalidateSize();
    if (bounds.length > 1) {
      state.placesMap.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
    } else if (bounds.length === 1) {
      state.placesMap.setView(bounds[0], 13);
    }
  }, 60);
}

window.__openPlace = (id) => openPlace(id);

function setupPlacesControls() {
  $("#cat-rail").addEventListener("click", (e) =>{
    const b = e.target.closest(".cat"); if (!b) return;
    $$("#cat-rail .cat").forEach((x) =>x.classList.toggle("active", x === b));
    state.cat = b.dataset.cat;
    state.visibleCount = 6;
    loadPlaces();
  });

  let debounce;
  $("#q").addEventListener("input", () =>{ clearTimeout(debounce); debounce = setTimeout(() => { state.visibleCount = 6; loadPlaces(); }, 250); });
  $("#sort").addEventListener("change", () => {
    if ($("#sort").value === "distance" && !state.gps) {
      if (!navigator.geolocation) {
        $("#sort").value = "rating";
        toast("المتصفح لا يدعم تحديد الموقع");
        return;
      }
      toast("جاري تحديد موقعك لترتيب الأماكن حسب الأقرب...");
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          state.gps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          state.visibleCount = 6;
          loadPlaces();
          toast("تم ترتيب الأماكن من الأقرب إليك");
        },
        (err) => {
          $("#sort").value = "rating";
          toast(err.code === 1 ? "يرجى السماح بالوصول إلى الموقع لترتيب الأقرب" : "تعذر تحديد موقعك حالياً");
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
      return;
    }
    state.visibleCount = 6;
    loadPlaces();
  });

  const openNow = $("#open-now");
  if (openNow) {
    openNow.addEventListener("change", () => {
      state.visibleCount = 6;
      loadPlaces();
    });
  }

  const nearMe = $("#near-me");
  const nearRow = $("#near-row");
  const radiusInput = $("#radius");
  const radiusOut = $("#radius-out");

  if (radiusInput && radiusOut) {
    radiusInput.addEventListener("input", () => {
      radiusOut.textContent = `${radiusInput.value} كم`;
      loadPlaces();
    });
  }

  if (nearMe) {
    nearMe.addEventListener("change", () => {
      const distOpt = $("#sort option[value='distance']");
      if (!nearMe.checked) {
        if (nearRow) nearRow.hidden = true;
        if ($("#sort").value === "distance") $("#sort").value = "rating";
        state.visibleCount = 6;
        loadPlaces();
        return;
      }

      const activateNearMe = () => {
        if (nearRow) nearRow.hidden = false;
        if (distOpt) distOpt.disabled = false;
        $("#sort").value = "distance";
        state.visibleCount = 6;
        loadPlaces();
      };

      if (state.gps) {
        activateNearMe();
        return;
      }

      if (!navigator.geolocation) {
        nearMe.checked = false;
        toast("المتصفح لا يدعم تحديد الموقع");
        return;
      }

      toast("جاري تحديد موقعك...");
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          state.gps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          activateNearMe();
          toast("تم عرض الأماكن القريبة منك");
        },
        (err) => {
          nearMe.checked = false;
          if (nearRow) nearRow.hidden = true;
          toast(err.code === 1 ? "يرجى السماح بالوصول إلى الموقع لعرض الأماكن القريبة" : "تعذر تحديد موقعك حالياً");
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  const viewGrid = $("#view-grid");
  const viewMap = $("#view-map");
  if (viewGrid && viewMap) {
    const setView = (mode) => {
      state.viewMode = mode;
      viewGrid.classList.toggle("active", mode === "grid");
      viewMap.classList.toggle("active", mode === "map");
      $("#places-grid").hidden = mode === "map";
      if ($("#places-more-wrap")) $("#places-more-wrap").hidden = mode === "map";
      $("#places-map").hidden = mode !== "map";
      if (mode === "map") renderPlacesMap(state.items || []);
    };
    viewGrid.addEventListener("click", () => setView("grid"));
    viewMap.addEventListener("click", () => setView("map"));
  }

  $("#places-grid").addEventListener("click", (e) =>{
    const card = e.target.closest(".place"); if (card) openPlace(card.dataset.id);
  });

  const moreWrap = $("#places-more-wrap");
  if (moreWrap) {
    moreWrap.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === "more") {
        state.visibleCount += 9;
        loadPlaces();
      } else if (action === "less") {
        state.visibleCount = 12;
        $("#places").scrollIntoView({ behavior: "smooth" });
        loadPlaces();
      } else if (action === "toggle-menu") {
        const split = moreWrap.querySelector(".more-split");
        if (split) {
          const isOpen = split.classList.toggle("open");
          btn.setAttribute("aria-expanded", String(isOpen));
        }
      } else if (action === "filter-all") {
        state.siteOnly = false;
        state.visibleCount = 12;
        loadPlaces();
      } else if (action === "filter-site") {
        state.siteOnly = true;
        state.visibleCount = 12;
        loadPlaces();
      }
    });

    document.addEventListener("click", (e) => {
      if (!moreWrap.contains(e.target)) {
        const split = moreWrap.querySelector(".more-split.open");
        if (split) {
          split.classList.remove("open");
          const arrow = split.querySelector(".more-arrow");
          if (arrow) arrow.setAttribute("aria-expanded", "false");
        }
      }
    });
  }
}

function loadPlaces() {
  const grid = $("#places-grid");
  const moreWrap = $("#places-more-wrap");
  const q = $("#q").value.trim().toLowerCase();
  const sort = $("#sort").value;
  const onlyOpen = Boolean($("#open-now")?.checked);
  const onlyNear = Boolean($("#near-me")?.checked);
  const maxRadius = parseFloat($("#radius")?.value || "10");

  let items = state.places.map((p) => {
    const distKm = (state.gps && p.lat && p.lng) ? haversineKm(state.gps.lat, state.gps.lng, p.lat, p.lng) : null;
    return { ...p, _distKm: distKm };
  });

  if (q) {
    items = items.filter(p =>(p.name_ar && p.name_ar.toLowerCase().includes(q)) || (p.description && p.description.toLowerCase().includes(q)) || (p.area_name && p.area_name.toLowerCase().includes(q)));
  }
  if (state.cat) {
    items = items.filter(p =>p.category_slug === state.cat);
  }
  if (state.siteOnly) {
    items = items.filter(isSitePlace);
  }
  if (onlyOpen) {
    items = items.filter(isPlaceOpenNow);
  }
  if (onlyNear && state.gps) {
    items = items.filter(p => p._distKm !== null && p._distKm <= maxRadius);
  }

  if (sort === "distance" && state.gps) {
    items.sort((a, b) => (a._distKm ?? 9999) - (b._distKm ?? 9999));
  } else if (sort === "newest") {
    items.sort((a, b) =>
      String(b.updated_at || b.created_at || "").localeCompare(String(a.updated_at || a.created_at || "")) ||
      (b.reviews_count || 0) - (a.reviews_count || 0) ||
      (b.rating || 0) - (a.rating || 0)
    );
  } else {
    items.sort((a, b) => {
      const aQual = (Number(a.reviews_count) || 0) >= 700 ? 1 : 0;
      const bQual = (Number(b.reviews_count) || 0) >= 700 ? 1 : 0;
      if (aQual !== bQual) return bQual - aQual;
      return (
        (Number(b.rating) || 0) - (Number(a.rating) || 0) ||
        (Number(b.reviews_count) || 0) - (Number(a.reviews_count) || 0)
      );
    });
  }

  state.items = items;

  if (state.viewMode === "map") {
    renderPlacesMap(items);
  }

  const totalCount = state.places.length;
  const siteCount = state.places.filter(isSitePlace).length;
  const renderMoreControls = () => {
    if (!moreWrap) return;
    if (items.length <= 6 && !state.siteOnly) {
      moreWrap.innerHTML = "";
      return;
    }
    let mainBtn = "";
    if (items.length > state.visibleCount) {
      const remaining = items.length - state.visibleCount;
      mainBtn = `<button type="button" class="btn ghost more-main" data-action="more">عرض المزيد (متبقي ${remaining} مكان)</button>`;
    } else if (items.length > 6) {
      mainBtn = `<button type="button" class="btn ghost sm more-main" data-action="less">عرض أقل</button>`;
    } else {
      mainBtn = `<button type="button" class="btn ghost sm more-main" data-action="filter-all">أماكن الموقع بس (${items.length})</button>`;
    }

    const arrowAction = state.visibleCount > 12 ? "less" : "toggle-menu";
    const arrowTitle = state.visibleCount > 12 ? "رجوع للأماكن الأصلية" : "اختيار الأماكن";

    moreWrap.innerHTML = `
      <div class="more-split ${state.siteOnly ? "site-only" : ""}">
        ${mainBtn}
        <button type="button" class="btn ghost more-arrow" data-action="${arrowAction}" aria-haspopup="true" aria-expanded="false" aria-label="${arrowTitle}" title="${arrowTitle}">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="6 15 12 9 18 15"></polyline>
          </svg>
        </button>
        <div class="more-menu" role="menu">
          <button type="button" class="more-opt ${!state.siteOnly ? "active" : ""}" data-action="filter-all" role="menuitem">
            <span>كل الأماكن</span>
            <small>${totalCount}</small>
          </button>
          <button type="button" class="more-opt ${state.siteOnly ? "active" : ""}" data-action="filter-site" role="menuitem">
            <span>أماكن الموقع بس</span>
            <small>${siteCount}</small>
          </button>
        </div>
      </div>`;
  };

  if (!items.length) {
    $("#places-count").textContent = "0 مكان";
    grid.innerHTML =`<div class="no-results"><span class="big"></span>مفيش أماكن تطابق بحثك حالياً.</div>`;
    renderMoreControls();
    return;
  }

  const shown = items.slice(0, state.visibleCount);
  $("#places-count").textContent = items.length > shown.length
    ? `عرض ${shown.length} من ${items.length} مكان${state.siteOnly ? " (أماكن الموقع بس)" : ""}`
    : `${items.length} مكان${state.siteOnly ? " (أماكن الموقع بس)" : ""}`;

  grid.innerHTML = shown.map((p, i) =>placeCard(p, i)).join("");
  renderMoreControls();
}

const PIN_SVG = `<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;
const STAR_SVG = `<svg viewBox="0 0 24 24" width="13" height="13" fill="#F2A900" stroke="#F2A900" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;

const CAT_ICONS = {
  cafe: `<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"></path><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"></path><line x1="6" y1="1" x2="6" y2="4"></line><line x1="10" y1="1" x2="10" y2="4"></line><line x1="14" y1="1" x2="14" y2="4"></line></svg>`,
  restaurant: `<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"></path><path d="M7 2v20"></path><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"></path></svg>`,
  park: `<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-7"></path><path d="M12 15a5 5 0 0 0 5-5c0-2-1.5-4.5-5-8-3.5 3.5-5 6-5 8a5 5 0 0 0 5 5Z"></path></svg>`,
  museum: `<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="22" x2="21" y2="22"></line><line x1="6" y1="18" x2="6" y2="11"></line><line x1="10" y1="18" x2="10" y2="11"></line><line x1="14" y1="18" x2="14" y2="11"></line><line x1="18" y1="18" x2="18" y2="11"></line><polygon points="12 2 20 7 4 7"></polygon></svg>`,
  cinema: `<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line></svg>`,
  mall: `<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>`,
  nile: `<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path></svg>`,
  entertainment: `<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"></path><path d="M13 5v2"></path><path d="M13 17v2"></path><path d="M13 11v2"></path></svg>`
};

function catIcon(slug) {
  const s = (slug || "").toLowerCase();
  if (s.includes("cafe") || s.includes("coffee")) return CAT_ICONS.cafe;
  if (s.includes("rest") || s.includes("food") || s.includes("eat")) return CAT_ICONS.restaurant;
  if (s.includes("park") || s.includes("garden")) return CAT_ICONS.park;
  if (s.includes("museum") || s.includes("hist")) return CAT_ICONS.museum;
  if (s.includes("cinema") || s.includes("movie")) return CAT_ICONS.cinema;
  if (s.includes("mall") || s.includes("shop")) return CAT_ICONS.mall;
  if (s.includes("nile")) return CAT_ICONS.nile;
  if (s.includes("enter") || s.includes("fun") || s.includes("game")) return CAT_ICONS.entertainment;
  return PIN_SVG;
}

function isValidPlaceImage(url) {
  if (!url) return false;
  const u = String(url).trim().toLowerCase();
  if (!u || u.startsWith("data:")) return false;
  if (u.includes("googleusercontent.com/a/") || u.includes("googleusercontent.com/a-/")) return false;
  if (u.includes("ggpht.com") || u.includes("gstatic.com/images/icons")) return false;
  if (/=s(?:24|32|36|40|44|48|64)\b/.test(u)) return false;
  return true;
}

const THEME_POOLS = {
  park: ["assets/themes/park.jpg", "assets/themes/park_2.jpg", "assets/themes/park_3.jpg", "assets/themes/park_4.jpg"],
  museum: ["assets/themes/museum.jpg", "assets/themes/museum_2.jpg", "assets/themes/museum_3.jpg", "assets/themes/museum_4.jpg"],
  historical: ["assets/themes/museum_2.jpg", "assets/themes/museum_3.jpg", "assets/themes/museum_4.jpg", "assets/themes/museum.jpg"],
  gallery: ["assets/themes/gallery_1.jpg", "assets/themes/gallery_2.jpg"],
  cafe: ["assets/themes/cafe.jpg", "assets/themes/cafe_2.jpg"],
  restaurant: ["assets/themes/restaurant.jpg", "assets/themes/restaurant_2.jpg", "assets/themes/restaurant_3.jpg", "assets/themes/restaurant_4.jpg"],
  mall: ["assets/themes/mall.jpg", "assets/themes/mall_2.jpg", "assets/themes/mall_3.jpg"],
  nile: ["assets/themes/nile.jpg", "assets/themes/nile_2.jpg", "assets/themes/nile_3.jpg"],
  cinema: ["assets/themes/cinema.jpg", "assets/themes/cinema_2.jpg", "assets/themes/cinema_3.jpg"],
  entertainment: ["assets/themes/entertainment.jpg", "assets/themes/entertainment_2.jpg", "assets/themes/entertainment_3.jpg"]
};

function pickThemeVariant(poolKey, seedText) {
  const pool = THEME_POOLS[poolKey] || THEME_POOLS.restaurant;
  let h = 0;
  const s = String(seedText || "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
}

function getThematicImage(p) {
  const name = String(p?.name_ar || "");
  const txt = `${name} ${p?.description || ""}`.toLowerCase();
  const slug = String(p?.category_slug || "").toLowerCase();
  if (/كشري|كشرى|koshary|koshari/.test(txt)) return "assets/themes/koshary.jpg";
  if (/فول|فلافل|طعمية|طعميه|falafel|foul/.test(txt)) return "assets/themes/falafel.jpg";
  if (/مشويات|كباب|كفتة|كفته|حاتي|حاتى|grill|kebab|kofta|bbq/.test(txt)) return "assets/themes/grill.jpg";
  if (/سمك|اسماك|أسماك|بحرية|بحريه|فسخاني|سي فود|seafood|fish/.test(txt)) return "assets/themes/seafood.jpg";
  if (/بيتزا|pizza|إيطالي|ايطالي/.test(txt)) return "assets/themes/pizza.jpg";
  if (/برجر|burger/.test(txt)) return "assets/themes/burger.jpg";
  if (/شاورما|كريب|فطير|ساندوتش|shawarma|crepe/.test(txt)) return "assets/themes/shawarma.jpg";
  if (/فراخ|دجاج|بروستد|كنتاكي|chicken|fried/.test(txt)) return "assets/themes/chicken.jpg";
  if (/سوشي|ياباني|آسيوي|اسيوي|sushi|kazoku/.test(txt)) return "assets/themes/sushi.jpg";
  if (/حلو|حلويات|كنافة|بسبوسة|وافل|ايس كريم|آيس كريم|مخبوزات|bakery|cake|dessert|ice cream|waffle/.test(txt)) return "assets/themes/dessert.jpg";
  if (/جاليري|جاليرى|معرض|حرف يدوية|فنون|gallery|art/.test(txt)) return pickThemeVariant("gallery", name);
  if (/ممشى|كورنيش|مركب|فلوكة|نيل|river|nile/.test(txt)) return pickThemeVariant("nile", name);
  return pickThemeVariant(THEME_POOLS[slug] ? slug : "restaurant", name);
}

function placeCard(pl, i) {
  const cat = state.cats.find(c =>c.slug === pl.category_slug) || { name_ar: "خروجة" };
  const iconSvg = catIcon(pl.category_slug);
  const themeImg = getThematicImage(pl);
  const validImg = isValidPlaceImage(pl.image_url) ? pl.image_url : themeImg;
  const imgHtml = validImg
    ? `<img src="${esc(validImg)}" alt="${esc(pl.name_ar)}" class="place-thumb" loading="lazy" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${esc(themeImg)}';}else{this.style.display='none';this.nextElementSibling.style.display='grid';}">
       <span class="emoji fallback" style="display:none;">${iconSvg}</span>`
    : `<span class="emoji">${iconSvg}</span>`;

  return `<article class="place" data-id="${pl.id}" tabindex="0" style="animation-delay:${Math.min(i, 12) * 40}ms" aria-label="${esc(pl.name_ar)}">
    <div class="place-top ${tint(pl.category_slug)}">
      <div class="badges">
        <span class="rating">${STAR_SVG} ${pl.rating ?? "4.5"} / 5</span>
        ${pl.is_featured ? '<span class="pill feat">مميز</span>' : ""}
      </div>
      ${imgHtml}
    </div>
    <div class="place-body">
      <h3>${esc(pl.name_ar)}</h3>
      <span class="sub">${esc(cat.name_ar)}${pl.area_name ? " · " + esc(pl.area_name) : ""}</span>
      <p>${esc(pl.description ?? "")}</p>
      ${pl._distKm != null ? `<div class="meta"><span class="pill">${pl._distKm.toFixed(1)} كم</span></div>` : ""}
    </div>
  </article>`;
}

function openPlace(id) {
  const p = state.places.find(x =>x.id === id);
  if (!p) return;
  const dlg = $("#place-dialog");
  const cat = state.cats.find(c =>c.slug === p.category_slug) || { name_ar: "خروجة" };

  const validHeroImg = isValidPlaceImage(p.image_url) ? p.image_url : getThematicImage(p);
  const heroImg = validHeroImg
    ? `<img src="${esc(validHeroImg)}" alt="${esc(p.name_ar)}" class="pd-img" onerror="this.style.display='none'; this.nextElementSibling.style.display='grid';">
       <span class="emoji fallback" style="display:none; font-size:3rem;">${catIcon(p.category_slug)}</span>`
    : `<span class="emoji" style="font-size:3rem;">${catIcon(p.category_slug)}</span>`;

  dlg.innerHTML = `<div class="pd">
    <div class="pd-hero ${tint(p.category_slug)}">
      <button class="pd-close" id="pd-close" aria-label="إغلاق">✕</button>
      ${heroImg}
    </div>
    <div class="pd-body">
      <div>
        <h3 id="pd-title">${esc(p.name_ar)}</h3>
        <p class="muted">${cat.name_ar} · ${p.area_name || ""}</p>
      </div>
      <p>${esc(p.description || "مكان رائع ومميز لقضاء وقت ممتع.")}</p>
      ${p.phone ? `<div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:8px;">
        <span class="pill">الهاتف: ${esc(p.phone)}</span>
      </div>` : ""}
      <div style="margin-top:14px;">
        <a href="${esc(p.google_maps_url || `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`)}" target="_blank" class="btn primary full">
          فتح في خرائط Google
        </a>
      </div>
    </div>
  </div>`;

  const prevHtmlOverflow = document.documentElement.style.overflow;
  const prevBodyOverflow = document.body.style.overflow;
  document.documentElement.style.overflow = "hidden";
  document.body.style.overflow = "hidden";

  const onClose = () => {
    document.documentElement.style.overflow = prevHtmlOverflow;
    document.body.style.overflow = prevBodyOverflow;
    dlg.removeEventListener("close", onClose);
  };
  dlg.addEventListener("close", onClose);

  dlg.showModal();
  dlg.querySelector("#pd-close").addEventListener("click", () =>dlg.close());
  dlg.addEventListener("click", (e) =>{ if (e.target === dlg) dlg.close(); });
}

/* ---------------------------------------------------------- Client-Side Trip Planner */
function setupPlannerControls() {
  const budget = $("#f-budget"), budgetNum = $("#f-budget-num"), budgetOut = $("#f-budget-out"), unlimBtn = $("#budget-unlimited-btn");

  const setBudgetValue = (val) => {
    state.unlimitedBudget = false;
    if (unlimBtn) unlimBtn.classList.remove("active");
    if (budgetNum) {
      budgetNum.disabled = false;
      budgetNum.value = val;
    }
    if (budgetOut) budgetOut.textContent = "ج";
    if (budget) {
      budget.disabled = false;
      budget.value = Math.min(Number(budget.max) || 5000, Math.max(Number(budget.min) || 50, Number(val) || 400));
      paintRange(budget);
    }
  };

  if (budget) {
    budget.addEventListener("input", () => setBudgetValue(budget.value));
    paintRange(budget);
  }
  if (budgetNum) {
    budgetNum.addEventListener("input", () => {
      const v = parseFloat(budgetNum.value);
      state.unlimitedBudget = false;
      if (unlimBtn) unlimBtn.classList.remove("active");
      if (budget && !Number.isNaN(v)) {
        budget.value = Math.min(Number(budget.max) || 5000, Math.max(Number(budget.min) || 50, v));
        paintRange(budget);
      }
    });
  }
  if (unlimBtn) {
    unlimBtn.addEventListener("click", () => {
      state.unlimitedBudget = !state.unlimitedBudget;
      unlimBtn.classList.toggle("active", state.unlimitedBudget);
      unlimBtn.style.background = state.unlimitedBudget ? "var(--primary)" : "";
      unlimBtn.style.color = state.unlimitedBudget ? "#fff" : "";
      if (budgetNum) {
        budgetNum.disabled = state.unlimitedBudget;
        if (state.unlimitedBudget) budgetNum.value = "";
        else if (!budgetNum.value) budgetNum.value = budget?.value || 400;
      }
      if (budgetOut) budgetOut.textContent = state.unlimitedBudget ? "مفتوحة" : "ج";
      if (budget) budget.disabled = state.unlimitedBudget;
    });
  }

  // Budget quick presets
  const presets = $("#budget-presets");
  if (presets) {
    presets.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-v]");
      if (!btn) return;
      setBudgetValue(btn.dataset.v);
    });
  }

  const hours = $("#f-hours"), hoursOut = $("#f-hours-out");
  if (hours && hoursOut) {
    hours.addEventListener("input", () => {
      hoursOut.textContent = `${hours.value} ساعات`;
      paintRange(hours);
    });
    paintRange(hours);
  }

  const radius = $("#f-radius"), radiusOut = $("#f-radius-out");
  if (radius && radiusOut) {
    radius.addEventListener("input", () => {
      radiusOut.textContent = `${radius.value} كم`;
      paintRange(radius);
    });
    paintRange(radius);
  }

  // GPS "موقعي" button
  const gpsBtn = $("#f-gps");
  const locHint = $("#f-loc-hint");
  if (gpsBtn) {
    gpsBtn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        if (locHint) locHint.textContent = "المتصفح لا يدعم تحديد الموقع.";
        toast("المتصفح لا يدعم تحديد الموقع");
        return;
      }
      if (locHint) locHint.textContent = "جاري تحديد موقعك الحالي...";
      gpsBtn.disabled = true;

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          gpsBtn.disabled = false;
          const { latitude, longitude } = pos.coords;
          state.gps = { lat: latitude, lng: longitude };

          // Find nearest area
          let nearest = state.areas[0];
          let minDist = Infinity;
          for (const a of state.areas) {
            const d = haversineKm(latitude, longitude, a.lat, a.lng);
            if (d < minDist) {
              minDist = d;
              nearest = a;
            }
          }

          if (nearest && $("#f-area")) {
            if ($("#f-gov") && nearest.governorate) {
              $("#f-gov").value = nearest.governorate;
              renderAreasForGov(nearest.governorate, nearest.name_ar);
            }
            $("#f-area").value = nearest.name_ar;
            if (locHint) locHint.textContent = `تم تحديد موقعك — أقرب منطقة: ${nearest.name_ar} (${minDist.toFixed(1)} كم)`;
            toast(`تم تحديد موقعك: ${nearest.name_ar}`);
          }
        },
        (err) => {
          gpsBtn.disabled = false;
          const msg = err.code === 1
            ? "يرجى السماح بالوصول إلى الموقع من إعدادات المتصفح."
            : "تعذر تحديد موقعك حالياً، يمكنك اختيار المنطقة يدوياً.";
          if (locHint) locHint.textContent = msg;
          toast(msg);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  // Stepper
  const pPlus = $("#people-plus"), pMinus = $("#people-minus");
  if (pPlus) pPlus.addEventListener("click", () => {
    const inp = $("#f-people"); inp.value = Math.min(30, +inp.value + 1);
  });
  if (pMinus) pMinus.addEventListener("click", () => {
    const inp = $("#f-people"); inp.value = Math.max(1, +inp.value - 1);
  });

  // Wants Chips (#wants)
  const wantsEl = $("#wants");
  if (wantsEl) {
    $$("#wants .chip").forEach(ch => ch.classList.toggle("on", state.wants.includes(ch.dataset.want)));
    wantsEl.addEventListener("click", (e) => {
      const c = e.target.closest(".chip"); if (!c) return;
      const w = c.dataset.want;
      const idx = state.wants.indexOf(w);
      if (idx >= 0) {
        if (state.wants.length > 1) state.wants.splice(idx, 1);
      } else {
        state.wants.push(w);
      }
      $$("#wants .chip").forEach(ch => ch.classList.toggle("on", state.wants.includes(ch.dataset.want)));
    });
  }

  const planForm = $("#plan-form");
  if (planForm) {
    planForm.addEventListener("submit", (e) => {
      e.preventDefault();
      buildClientPlan();
    });
  }
}

function paintRange(el) {
  const p = ((el.value - el.min) / (el.max - el.min)) * 100;
  el.style.setProperty("--p",`${p}%`);
}

function estimateStopCost(place, remainingPp, remainingStops) {
  const realCost = parseFloat(place.avg_cost_per_person) || parseFloat(place.entry_fee) || 0;
  if (realCost > 0) return realCost;
  const slug = (place.category_slug || "").toLowerCase();
  const weight = slug === "restaurant" ? 1.25
    : (slug === "entertainment" || slug === "mall" || slug === "cinema") ? 1.15
    : slug === "cafe" ? 0.85
    : 0.75;
  if (!Number.isFinite(remainingPp)) {
    return Math.round(180 * weight / 5) * 5;
  }
  const base = (remainingPp / Math.max(1, remainingStops)) * 0.88 * weight;
  return Math.max(25, Math.round(base / 5) * 5);
}

function buildClientPlan(overrides = null) {
  const areaName = overrides?.areaName || $("#f-area").value;
  const people = Math.max(1, parseInt(overrides?.people ?? $("#f-people").value) || 2);
  const isUnlimited = overrides?.unlimited ?? state.unlimitedBudget;
  const rawBudgetVal = overrides?.totalBudget ?? ($("#f-budget-num")?.value || $("#f-budget")?.value);
  const totalBudget = isUnlimited ? Infinity : (parseFloat(rawBudgetVal) || 400);
  const budgetPp = totalBudget === Infinity ? Infinity : totalBudget / people;
  const hours = parseFloat(overrides?.hours ?? $("#f-hours")?.value) || 5;
  const startTime = overrides?.startTime || $("#f-start").value || "17:00";
  const wantsList = (overrides?.wants && overrides.wants.length) ? overrides.wants : state.wants;
  const renderToSite = overrides?.renderToSite !== false;

  if (overrides && renderToSite) {
    const matched = state.areas.find(a => a.name_ar === areaName);
    if (matched && $("#f-gov") && matched.governorate) {
      $("#f-gov").value = matched.governorate;
      renderAreasForGov(matched.governorate, areaName);
    }
    if ($("#f-area") && state.areas.some(a => a.name_ar === areaName)) $("#f-area").value = areaName;
    if ($("#f-people")) $("#f-people").value = people;
    if (!isUnlimited && Number.isFinite(totalBudget)) {
      if ($("#f-budget-num")) $("#f-budget-num").value = totalBudget;
      if ($("#f-budget")) {
        $("#f-budget").value = Math.min(5000, Math.max(50, totalBudget));
        paintRange($("#f-budget"));
      }
    }
    if ($("#f-hours")) {
      $("#f-hours").value = hours;
      if ($("#f-hours-out")) $("#f-hours-out").textContent = `${hours} ساعات`;
      paintRange($("#f-hours"));
    }
    if (overrides.wants && overrides.wants.length) {
      state.wants = [...overrides.wants];
      $$("#wants .chip").forEach(ch => ch.classList.toggle("on", state.wants.includes(ch.dataset.want)));
    }
  }

  const matchedAreaObj = state.areas.find(a => a.name_ar === areaName);
  const areaCoords = POPULAR_LOCATIONS[areaName] || matchedAreaObj || { lat: 30.0444, lng: 31.2357 };

  const targetStopsCount = Math.max(wantsList.length, Math.min(5, Math.round(hours / 1.5)));
  const fallbackWants = ["food", "coffee", "activity", "fun", "walk"];
  const wantQueue = [...wantsList];
  let fi = 0;
  while (wantQueue.length < targetStopsCount) {
    const nextW = fallbackWants[fi % fallbackWants.length];
    wantQueue.push(nextW);
    fi++;
  }

  const stops = [];
  const used = new Set(overrides?.excludeIds || []);
  let [currHour, currMin] = startTime.split(":").map(Number);
  let totalCostPp = 0;

  for (let idx = 0; idx < wantQueue.length; idx++) {
    const want = wantQueue[idx];
    const allowedSlugs = WANT_GROUPS[want] || [want];
    const remainingPp = budgetPp === Infinity ? Infinity : Math.max(25, budgetPp - totalCostPp);
    const remainingStops = wantQueue.length - idx;
    const idealStopCost = remainingPp === Infinity ? 250 : (remainingPp / remainingStops) * 0.88;

    let candidates = state.places.filter(p =>
      !used.has(p.id) &&
      allowedSlugs.includes(p.category_slug) &&
      (p.avg_cost_per_person || 0) <= remainingPp
    );

    if (candidates.length === 0) {
      candidates = state.places.filter(p =>
        !used.has(p.id) &&
        p.area_name === areaName &&
        (p.avg_cost_per_person || 0) <= remainingPp
      );
    }

    if (candidates.length === 0) {
      candidates = state.places.filter(p => !used.has(p.id) && (p.avg_cost_per_person || 0) <= remainingPp);
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const aArea = a.area_name === areaName ? 0 : 1;
        const bArea = b.area_name === areaName ? 0 : 1;
        if (aArea !== bArea) return aArea - bArea;

        const aDist = (a.lat && a.lng) ? haversineKm(areaCoords.lat, areaCoords.lng, a.lat, a.lng) : 999;
        const bDist = (b.lat && b.lng) ? haversineKm(areaCoords.lat, areaCoords.lng, b.lat, b.lng) : 999;
        if (Math.abs(aDist - bDist) > 2.0) return aDist - bDist;

        const aCost = a.avg_cost_per_person || 0;
        const bCost = b.avg_cost_per_person || 0;
        const aFit = aCost > 0 ? Math.abs(aCost - idealStopCost) : idealStopCost * 0.6;
        const bFit = bCost > 0 ? Math.abs(bCost - idealStopCost) : idealStopCost * 0.6;
        if (Math.abs(aFit - bFit) > 40) return aFit - bFit;

        return (b.rating || 0) - (a.rating || 0);
      });

      const picked = candidates[0];
      used.add(picked.id);

      const arriveStr = `${String(currHour).padStart(2, "0")}:${String(currMin).padStart(2, "0")}`;
      const durHours = Math.max(1, Math.round(hours / wantQueue.length));
      currHour = (currHour + durHours) % 24;
      const leaveStr = `${String(currHour).padStart(2, "0")}:${String(currMin).padStart(2, "0")}`;

      const hasFixedCost = (parseFloat(picked.avg_cost_per_person) || parseFloat(picked.entry_fee) || 0) > 0;
      const spend = estimateStopCost(picked, remainingPp, remainingStops);
      totalCostPp += spend;

      stops.push({
        place: picked,
        arrive: arriveStr,
        leave: leaveStr,
        spend_pp: spend,
        hasFixedCost
      });
    }
  }

  // Ensure total spend uses more than 3/4 (> 75%) of the budget when flexible stops exist
  if (Number.isFinite(budgetPp)) {
    const minTargetPp = budgetPp * 0.82;
    if (stops.length > 0 && totalCostPp < minTargetPp) {
      const flexStops = stops.filter(s => !s.hasFixedCost);
      const fixedSum = stops.filter(s => s.hasFixedCost).reduce((acc, s) => acc + s.spend_pp, 0);
      if (flexStops.length > 0 && minTargetPp > fixedSum) {
        const targetFlexSum = minTargetPp - fixedSum;
        const currentFlexSum = flexStops.reduce((acc, s) => acc + s.spend_pp, 0) || flexStops.length * 50;
        const ratio = targetFlexSum / currentFlexSum;
        let newTotal = fixedSum;
        for (const s of flexStops) {
          s.spend_pp = Math.max(25, Math.round((s.spend_pp * ratio) / 5) * 5);
          newTotal += s.spend_pp;
        }
        totalCostPp = newTotal;
      }
    }
  }

  const planObj = {
    stops,
    total_cost_pp: totalCostPp,
    total_cost_group: totalCostPp * people,
    people,
    areaName
  };

  if (renderToSite) {
    state.lastSitePlan = planObj;
    renderPlanOutput(planObj);
  }
  return planObj;
}

function renderPlanOutput(plan) {
  const box = $("#plan-result");
  if (!plan.stops.length) {
    box.innerHTML =`<div class="empty-state card glass">
      <div class="empty-ico"></div>
      <h3>مفيش أماكن كافية مطابقة للميزانية دي</h3>
      <p class="muted">جرّب تزود الميزانية شوية أو تختار منطقة تانية.</p>
    </div>`;
    return;
  }

  box.innerHTML =`
    <dl class="summary">
      <div><dt>المحطات</dt><dd>${plan.stops.length}</dd></div>
      <div><dt>للفرد</dt><dd class="ok">${Math.round(plan.total_cost_pp)} ج</dd></div>
      <div><dt>للكل</dt><dd class="ok">${Math.round(plan.total_cost_group)} ج</dd></div>
      <div><dt>المنطقة</dt><dd>${esc(plan.areaName)}</dd></div>
    </dl>

    <div class="timeline">
      ${plan.stops.map((s, i) => {
        const catName = (state.cats.find(c => c.slug === s.place.category_slug)?.name_ar) || s.place.category_slug;
        return `
        <article class="stop-card">
          <div class="stop-time">
            ${s.arrive}<br>↓<br>${s.leave}
          </div>
          <div>
            <h4>${i + 1}. ${esc(s.place.name_ar)}</h4>
            <span class="muted">${esc(catName)} · حوالي ${s.spend_pp} ج للفرد</span>
            <p style="font-size:0.85rem; margin-top:4px;">
              <a href="https://www.google.com/maps/search/?api=1&query=${s.place.lat},${s.place.lng}" target="_blank" style="color:var(--primary); font-weight:700;">
                 اتجاهات الخريطة
              </a>
            </p>
          </div>
        </article>`;
      }).join("")}
    </div>
`;
}

/* ---------------------------------------------------------- AI Assistant Engine (شات بوت تفاعلي) */
const VAL_TOWN_CHAT_URL = "https://youssefosama--3abfbd14608111f1b4191607ee4eb77e.web.val.run/";

function formatAiReply(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/\n/g, "<br>");
}

function initAIAssistant() {
  const chatForm = $("#chat-form");
  const chatInput = $("#chat-input");
  const messagesBox = $("#chat-body");
  const chatHistory = [];

  if (!chatForm || !chatInput || !messagesBox) return;

  // Quick Chips
  $$(".c-chip").forEach(chip =>{
    chip.addEventListener("click", () =>{
      chatInput.value = chip.dataset.msg;
      chatInput.focus();
    });
  });

  chatForm.addEventListener("submit", async (e) =>{
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;

    // Render User Message
    const userDiv = document.createElement("div");
    userDiv.className = "c-msg user";
    userDiv.innerHTML =`<div class="c-bubble">${esc(text)}</div>`;
    messagesBox.appendChild(userDiv);
    chatInput.value = "";
    messagesBox.scrollTop = messagesBox.scrollHeight;

    // Loading Bubble
    const aiDiv = document.createElement("div");
    aiDiv.className = "c-msg bot";
    aiDiv.innerHTML =`<div class="c-bubble"><span class="spinner" style="display:inline-block; vertical-align:middle; width:14px; height:14px;"></span>جاري التفكير وترتيب أحلى خروجة...</div>`;
    messagesBox.appendChild(aiDiv);
    messagesBox.scrollTop = messagesBox.scrollHeight;

    try {
      if (!state.places.length) {
        const placeSnap = await getDocs(collection(db, "places"));
        if (!placeSnap.empty) {
          state.places = placeSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        }
      }

      const normalized = text.toLowerCase();
      const wantedCats = [];
      if (/كافيه|قهوة|شاي|مقهى/.test(normalized)) wantedCats.push("cafe");
      if (/مطعم|أكل|اكل|غدا|عشا|فطار|برجر|بيتزا|مشويات/.test(normalized)) wantedCats.push("restaurant");
      if (/مول|تسوق|شوبينج/.test(normalized)) wantedCats.push("mall");
      if (/حديقة|حدائق|جنينة|مشي/.test(normalized)) wantedCats.push("park");
      if (/نيل|مركب/.test(normalized)) wantedCats.push("nile");
      if (/سينما|فيلم/.test(normalized)) wantedCats.push("cinema");

      const scorePlace = (p) => {
        let s = 0;
        if (p.area_name && normalized.includes(p.area_name.toLowerCase())) s += 5;
        if (p.name_ar && normalized.includes(p.name_ar.toLowerCase())) s += 5;
        if (wantedCats.includes(p.category_slug)) s += 3;
        if (p.rating) s += Math.min(Number(p.rating) / 5, 1);
        return s;
      };

      const scored = [...state.places].sort((a, b) => scorePlace(b) - scorePlace(a));

      const compactPlaces = scored.slice(0, 40).map(p => ({
        name_ar: p.name_ar,
        area_name: p.area_name,
        category_slug: p.category_slug,
        avg_cost_per_person: p.avg_cost_per_person || 100,
        rating: p.rating || null,
        description_ar: (p.description_ar || p.description || p.address || "").slice(0, 80)
      }));

      const res = await fetch(VAL_TOWN_CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: chatHistory.slice(-6),
          places: compactPlaces
        })
      });

      const data = await res.json();
      if (!res.ok || !data.reply) {
        throw new Error(data.error || "AI error");
      }

      chatHistory.push({ role: "user", content: text });
      chatHistory.push({ role: "assistant", content: data.reply });

      aiDiv.innerHTML =`<div class="c-bubble">${formatAiReply(data.reply)}</div>`;
    } catch (err) {
      console.error("Val Town AI error:", err);
      aiDiv.innerHTML =`<div class="c-bubble" style="color:#ef4444; font-weight:600;">عذراً، يوجد عطل في الشات بوت حالياً. حاول مرة أخرى بعد قليل.</div>`;
    }

    messagesBox.scrollTop = messagesBox.scrollHeight;
  });
}

/* ---------------------------------------------------------- Suggest Form ->Firestore */
function setupSuggest() {
  const form = $("#sg-form");
  if (!form) return;

  let sgCoords = null;
  const locBtn = $("#sg-loc");
  const locHint = $("#sg-loc-hint");
  if (locBtn) {
    locBtn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        if (locHint) locHint.textContent = "المتصفح لا يدعم تحديد الموقع.";
        return;
      }
      locBtn.disabled = true;
      if (locHint) locHint.textContent = "جاري تحديد موقعك...";
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          locBtn.disabled = false;
          sgCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          if (locHint) locHint.textContent = `تم التقاط الإحداثيات (${sgCoords.lat.toFixed(4)}, ${sgCoords.lng.toFixed(4)})`;
          toast("تم تحديد موقع المكان بنجاح");
        },
        (err) => {
          locBtn.disabled = false;
          if (locHint) locHint.textContent = err.code === 1 ? "يرجى السماح بالوصول للموقع." : "تعذر تحديد الموقع.";
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  form.addEventListener("submit", async (e) =>{
    e.preventDefault();
    const btn = $("#sg-submit");
    const msg = $("#sg-msg");
    const name = $("#sg-name").value.trim();
    if (name.length < 2) {
      msg.className = "msg full err"; msg.textContent = "اكتب اسم المكان بشكل صحيح"; return;
    }

    const kind = form.querySelector('input[name="sg-kind"]:checked')?.value || "user";
    const imgInput = $("#sg-img-file");
    const imgHint = $("#sg-img-hint");

    btn.disabled = true;
    try {
      let imageUrl = null;
      if (imgInput && imgInput.files && imgInput.files[0]) {
        if (imgHint) imgHint.textContent = "جاري رفع الصورة إلى Cloudinary...";
        imageUrl = await uploadToCloudinary(imgInput.files[0]);
      }

      await addDoc(collection(db, "suggestions"), {
        kind,
        name,
        category_slug: $("#sg-cat").value || "cafe",
        area_text: $("#sg-area").value.trim() || "القاهرة",
        avg_cost_per_person: $("#sg-cost").value ? parseFloat($("#sg-cost").value) : 0,
        notes: $("#sg-notes").value.trim() || null,
        contact: $("#sg-contact").value.trim() || null,
        image_url: imageUrl,
        lat: sgCoords?.lat ?? null,
        lng: sgCoords?.lng ?? null,
        status: "pending",
        created_at: new Date().toISOString()
      });

      msg.className = "msg full ok";
      msg.textContent = "شكراً لاقتراحك! تم حفظه في قاعدة البيانات للمراجعة.";
      form.reset();
      sgCoords = null;
      if (locHint) locHint.textContent = "";
      if (imgHint) imgHint.textContent = "";
      toast("وصلنا اقتراحك بنجاح");
    } catch (err) {
      msg.className = "msg full err";
      msg.textContent = "حدث خطأ: " + err.message;
    } finally {
      btn.disabled = false;
    }
  });
}

/* ---------------------------------------------------------- Nav & Reveal */
function setupNav() {
  const nav = $("#nav"), burger = $("#burger"), links = $("#nav-links");
  const onScroll = () =>nav.classList.toggle("scrolled", scrollY >10);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (burger) {
    burger.addEventListener("click", () =>{
      const open = links.classList.toggle("open");
      burger.setAttribute("aria-expanded", open);
    });
  }
}

function setupReveal() {
  $$(".reveal").forEach((el) =>el.classList.add("in"));
}

// Expose places, planner & suggestion submission for React components
window.getSitePlaces = () => state.places;
window.getSiteAreas = () => state.areas.map(a => a.name_ar);
window.getLastSitePlan = () => state.lastSitePlan || null;
window.planSiteOuting = (opts = {}) => buildClientPlan({ ...opts, renderToSite: opts.renderToSite !== false });
window.renderPlanToSite = (planObj) => {
  if (!planObj) return;
  state.lastSitePlan = planObj;
  renderPlanOutput(planObj);
};
window.uploadSiteImage = uploadToCloudinary;
window.submitSiteSuggestion = async ({
  kind = "user",
  name,
  category_slug = "cafe",
  area_text = "القاهرة",
  avg_cost_per_person = 0,
  contact = null,
  notes = null,
  image_url = null,
  lat = null,
  lng = null
}) => {
  await addDoc(collection(db, "suggestions"), {
    kind,
    name: String(name || "").trim(),
    category_slug: category_slug || "cafe",
    area_text: String(area_text || "القاهرة").trim(),
    avg_cost_per_person: Number(avg_cost_per_person) || 0,
    notes: notes ? String(notes).trim() : null,
    contact: contact ? String(contact).trim() : null,
    image_url: image_url || null,
    lat,
    lng,
    status: "pending",
    source: "chatbot",
    created_at: new Date().toISOString()
  });
  return true;
};

// Start
init().catch(err =>console.error("Bootstrap error:", err));

