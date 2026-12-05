import React, { useState, useEffect, useRef } from "react";

const VAL_TOWN_CHAT_URL = "https://youssefosama--3abfbd14608111f1b4191607ee4eb77e.web.val.run/";

const QUICK_CHIPS = [
  { label: "أضف / اقترح مكان", action: "suggest" },
  { label: "صحاب في المعادي (1500ج)", msg: "عايز خروجة أنا وصحابي في المعادي ميزانيتنا 1500 جنيه" },
  { label: "ديت في الزمالك (800ج)", msg: "خروجة كابلز رومانسية ورايقة في الزمالك بـ 800 جنيه" },
  { label: "فسحة عائلية للأطفال", msg: "فسحة عائلية مناسبة للأطفال يوم الجمعة" },
  { label: "على قد الإيد (300ج)", msg: "خروجة على قد الإيد في وسط البلد بـ 300 جنيه" },
];

const SUGGEST_CATS = [
  { slug: "cafe", label: "كافيهات" },
  { slug: "restaurant", label: "مطاعم" },
  { slug: "park", label: "حدائق ومتنزهات" },
  { slug: "entertainment", label: "أنشطة وترفيه" },
  { slug: "historical", label: "معالم وتاريخ" },
  { slug: "museum", label: "متاحف" },
  { slug: "cinema", label: "سينما" },
  { slug: "mall", label: "مولات وتسوق" },
  { slug: "nile", label: "خروجات نيلية" },
];

function isSuggestIntent(text) {
  const t = text.trim().toLowerCase();
  return /(اضف|أضف|اضافة|إضافة|اقترح|اقتراح|سجل مكان|عندي مكان|صاحب مكان|بضيف مكان|اضيف مكان)/.test(t);
}

function isPlanIntent(text) {
  const t = text.trim().toLowerCase();
  return /(رتب|خطط|خطة|خطه|خروجة|خروجه|عايز اخرج|عاوز اخرج|نخرج فين)/.test(t);
}

function parsePlanArgs(text) {
  const t = text.trim();
  const lower = t.toLowerCase();
  const areas = typeof window.getSiteAreas === "function" ? window.getSiteAreas() : [];
  const areaName = areas.find((a) => a && lower.includes(a.toLowerCase())) || undefined;

  const isUnlimited = /(بدون حد|مفتوح|مفتوحة|بلا حدود|unlimited)/.test(lower);
  const budgetMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:جنيه|جنيها|ج|egp)/i) || t.match(/بـ?\s*(\d{2,6})/);
  const totalBudget = budgetMatch ? parseFloat(budgetMatch[1]) : undefined;

  const peopleMatch = t.match(/(\d+)\s*(?:أفراد|افراد|نفر|أشخاص|اشخاص|صحاب|شخص)/);
  const people = peopleMatch ? parseInt(peopleMatch[1], 10) : (/كابلز|ديت|اتنين|اثنين/.test(lower) ? 2 : undefined);

  const hoursMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:ساعات|ساعة|ساعه)/);
  const hours = hoursMatch ? parseFloat(hoursMatch[1]) : undefined;

  const wants = [];
  if (/فسحة|فسح|تمشية|مشي/.test(lower)) wants.push("activity");
  if (/أكل|اكل|مطعم|مطاعم|غدا|عشا/.test(lower)) wants.push("food");
  if (/كافيه|قهوة|قعدة/.test(lower)) wants.push("coffee");
  if (/ترفيه|العاب|ألعاب|ملاهي|سينما|مول/.test(lower)) wants.push("fun");
  if (/متحف|تاريخ|ثقافة/.test(lower)) wants.push("culture");

  const isSecondPlan = /(تانية|تانيه|تاني|غيرها|بديلة|بديله|كمان|أخرى|اخرى|جديدة|جديده)/.test(lower);

  return { areaName, totalBudget, unlimited: isUnlimited, people, hours, wants: wants.length ? wants : undefined, isSecondPlan };
}

function renderFormattedText(text) {
  const escaped = String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
  return escaped
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/\n/g, "<br>");
}

export default function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestForm, setShowSuggestForm] = useState(false);
  const [sgSaving, setSgSaving] = useState(false);
  const [sgImageFile, setSgImageFile] = useState(null);
  const [sgData, setSgData] = useState({
    kind: "user",
    name: "",
    category_slug: "cafe",
    area_text: "",
    avg_cost_per_person: "",
    contact: "",
    notes: ""
  });
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      sender: "bot",
      isHtml: true,
      text: "أهلاً بيك! أنا شات بوت <b>تخرج فين</b> الذكي.<br>قولي حابب تخرج فين، مع مين، والميزانية كام في حدود كام؟ وأنا هرتبلك أحلى برنامج فوراً!"
    }
  ]);

  const widgetRef = useRef(null);
  const boxRef = useRef(null);
  const bodyRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    window.toggleChatbot = (forceState) => {
      setIsOpen((prev) => (typeof forceState === "boolean" ? forceState : !prev));
    };
  }, []);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      const t = setTimeout(() => inputRef.current?.focus(), 150);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (isOpen && widgetRef.current && !widgetRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    const boxEl = boxRef.current;
    if (!boxEl) return;
    const onWheel = (e) => {
      const bodyEl = bodyRef.current;
      if (!bodyEl) return;
      const notScrollable = bodyEl.scrollHeight <= bodyEl.clientHeight;
      const atTop = bodyEl.scrollTop <= 0 && e.deltaY < 0;
      const atBottom = bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 1 && e.deltaY > 0;
      if (notScrollable || atTop || atBottom) {
        e.preventDefault();
      }
    };
    boxEl.addEventListener("wheel", onWheel, { passive: false });
    return () => boxEl.removeEventListener("wheel", onWheel);
  }, []);

  async function handleSuggestSubmit(e) {
    e.preventDefault();
    if (!sgData.name.trim() || sgSaving) return;
    if (typeof window.submitSiteSuggestion !== "function") {
      setMessages((prev) => [
        ...prev,
        { id: `err_${Date.now()}`, sender: "bot", isError: true, text: "تعذر الاتصال بقاعدة البيانات حالياً، حاول من نموذج «اقترح مكان» في الصفحة." }
      ]);
      return;
    }

    setSgSaving(true);
    try {
      let imageUrl = null;
      if (sgImageFile && typeof window.uploadSiteImage === "function") {
        imageUrl = await window.uploadSiteImage(sgImageFile);
      }
      await window.submitSiteSuggestion({
        kind: sgData.kind,
        name: sgData.name.trim(),
        category_slug: sgData.category_slug,
        area_text: sgData.area_text.trim() || "القاهرة",
        avg_cost_per_person: sgData.avg_cost_per_person ? parseFloat(sgData.avg_cost_per_person) : 0,
        contact: sgData.contact.trim() || null,
        notes: sgData.notes.trim() || null,
        image_url: imageUrl
      });
      const addedName = sgData.name.trim();
      const roleLabel = sgData.kind === "owner" ? "كصاحب مكان" : "كزائر";
      setShowSuggestForm(false);
      setSgImageFile(null);
      setSgData({ kind: "user", name: "", category_slug: "cafe", area_text: "", avg_cost_per_person: "", contact: "", notes: "" });
      setMessages((prev) => [
        ...prev,
        {
          id: `sg_${Date.now()}`,
          sender: "bot",
          isHtml: true,
          text: `تم استلام اقتراحك ${roleLabel} بنجاح! <b>${addedName}</b> وصل لإدارة الموقع وهيظهر في لوحة الأدمن للمراجعة والإضافة.`
        }
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { id: `err_${Date.now()}`, sender: "bot", isError: true, text: "حدث خطأ أثناء إرسال الاقتراح: " + (err?.message || "") }
      ]);
    } finally {
      setSgSaving(false);
    }
  }

  async function handleSend(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || isLoading) return;

    const userMsg = { id: `u_${Date.now()}`, sender: "user", text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");

    if (isSuggestIntent(text)) {
      setShowSuggestForm(true);
      setMessages((prev) => [
        ...prev,
        {
          id: `b_${Date.now()}`,
          sender: "bot",
          isHtml: true,
          text: "أكيد! تقدر تسجّل المكان من النموذج ده مباشرة، وهيوصل للأدمن فوراً للمراجعة:"
        }
      ]);
      return;
    }

    if (isPlanIntent(text) && typeof window.planSiteOuting === "function") {
      const args = parsePlanArgs(text);
      const currentSitePlan = typeof window.getLastSitePlan === "function" ? window.getLastSitePlan() : null;
      const hasExisting = Boolean(currentSitePlan && currentSitePlan.stops && currentSitePlan.stops.length);
      const keepExisting = args.isSecondPlan && hasExisting;
      const excludeIds = keepExisting ? currentSitePlan.stops.map((s) => s.place.id) : [];

      const planObj = window.planSiteOuting({
        ...args,
        excludeIds,
        renderToSite: !keepExisting
      });

      if (planObj && planObj.stops && planObj.stops.length) {
        const lines = planObj.stops
          .map((s, i) => `${i + 1}. **${s.place.name_ar}** (${s.arrive} - ${s.leave}) · حوالي ${s.spend_pp} ج للفرد`)
          .join("\n");
        const header = keepExisting
          ? `عملتلك **خطة خروجة تانية** في **${planObj.areaName}** بدون ما أغير خطتك الحالية في الموقع:`
          : `رتبتلك الخروجة في **${planObj.areaName}** وحدّثتلك مخطط الموقع بيها فوراً:`;
        const summary = `\n\n**الإجمالي:** ${Math.round(planObj.total_cost_group)} ج للكل (${Math.round(planObj.total_cost_pp)} ج للفرد لـ ${planObj.people} أفراد)`;
        setMessages((prev) => [
          ...prev,
          {
            id: `plan_${Date.now()}`,
            sender: "bot",
            isFormatted: true,
            text: `${header}\n\n${lines}${summary}`,
            planData: keepExisting ? planObj : null
          }
        ]);
        return;
      }
    }

    setIsLoading(true);

    try {
      const allPlaces = typeof window.getSitePlaces === "function" ? window.getSitePlaces() : [];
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

      const compactPlaces = [...allPlaces]
        .sort((a, b) => scorePlace(b) - scorePlace(a))
        .slice(0, 40)
        .map((p) => ({
          name_ar: p.name_ar,
          area_name: p.area_name,
          category_slug: p.category_slug,
          avg_cost_per_person: p.avg_cost_per_person || 100,
          rating: p.rating || null,
          description_ar: (p.description_ar || p.description || p.address || "").slice(0, 80)
        }));

      const history = messages
        .filter((m) => m.id !== "welcome" && !m.isError)
        .slice(-6)
        .map((m) => ({
          role: m.sender === "bot" ? "assistant" : "user",
          content: m.text
        }));

      const res = await fetch(VAL_TOWN_CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history, places: compactPlaces })
      });

      const data = await res.json();
      if (!res.ok || !data.reply) {
        throw new Error(data.error || "AI error");
      }

      setMessages((prev) => [
        ...prev,
        { id: `b_${Date.now()}`, sender: "bot", text: data.reply, isFormatted: true }
      ]);
    } catch (err) {
      console.error("Val Town AI error:", err);
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: "bot",
          isError: true,
          text: "عذراً، يوجد عطل في الشات بوت حالياً. حاول مرة أخرى بعد قليل."
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div ref={widgetRef} id="chat-widget" className={`chat-widget${isOpen ? " is-open" : ""}`}>
      <button
        type="button"
        className="chat-btn"
        id="chat-btn"
        onClick={() => setIsOpen((v) => !v)}
        aria-label="شات بوت تخرج فين"
        title="تحدث مع شات بوت الخروجات الذكي"
      >
        <span className="chat-btn-pulse" />
        <span className="chat-btn-icon open-ico">
          <svg viewBox="0 0 36 36" width="34" height="34" fill="none">
            <line x1="18" y1="3" x2="18" y2="7" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="18" cy="3" r="2.5" fill="#B3262E" />
            <rect x="2" y="13" width="3" height="8" rx="1.5" fill="#ffffff" />
            <rect x="31" y="13" width="3" height="8" rx="1.5" fill="#ffffff" />
            <rect x="5" y="7" width="26" height="20" rx="8" fill="#141311" stroke="#ffffff" strokeWidth="2" />
            <ellipse cx="13" cy="16" rx="2.6" ry="3.2" fill="#38bdf8" />
            <ellipse cx="23" cy="16" rx="2.6" ry="3.2" fill="#38bdf8" />
            <circle cx="14" cy="15" r="0.9" fill="#ffffff" />
            <circle cx="24" cy="15" r="0.9" fill="#ffffff" />
            <path d="M14.5 21 Q18 24 21.5 21" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
        <span className="chat-btn-icon close-ico">✕</span>
        <span className="chat-btn-badge">AI</span>
      </button>

      <div ref={boxRef} className="chat-box" id="chat-box">
        <div className="chat-head">
          <div className="chat-head-user">
            <div className="chat-avatar">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <div className="chat-head-text">
              <h3>شات بوت تخرج فين</h3>
            </div>
          </div>
          <button
            type="button"
            className="chat-close"
            id="chat-close-btn"
            onClick={() => setIsOpen(false)}
            aria-label="إغلاق الشات"
          >
            ✕
          </button>
        </div>

        <div className="chat-quick-wrap">
          <div className="chat-quick-chips" id="chat-quick-chips">
            {QUICK_CHIPS.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                className="c-chip"
                onClick={() => {
                  if (chip.action === "suggest") {
                    setShowSuggestForm(true);
                    setMessages((prev) => [
                      ...prev,
                      {
                        id: `b_${Date.now()}`,
                        sender: "bot",
                        isHtml: true,
                        text: "املا بيانات المكان هنا (سواء كنت زائر أو صاحب المكان) وهيتبعت للأدمن فوراً:"
                      }
                    ]);
                  } else {
                    setInput(chip.msg);
                    inputRef.current?.focus();
                  }
                }}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div ref={bodyRef} className="chat-body" id="chat-body">
          {messages.map((m) => (
            <div key={m.id} className={`c-msg ${m.sender}`}>
              {m.isHtml ? (
                <div className="c-bubble" dangerouslySetInnerHTML={{ __html: m.text }} />
              ) : m.isFormatted ? (
                <div className="c-bubble">
                  <div dangerouslySetInnerHTML={{ __html: renderFormattedText(m.text) }} />
                  {m.planData && (
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window.renderPlanToSite === "function") {
                          window.renderPlanToSite(m.planData);
                          document.getElementById("planner")?.scrollIntoView({ behavior: "smooth" });
                        }
                      }}
                      style={{
                        marginTop: "8px",
                        padding: "6px 12px",
                        borderRadius: "8px",
                        border: "none",
                        background: "var(--primary, #B3262E)",
                        color: "#fff",
                        fontWeight: 700,
                        fontSize: "0.8rem",
                        cursor: "pointer",
                        fontFamily: "inherit"
                      }}
                    >
                      اعرضها في مخطط الموقع
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className="c-bubble"
                  style={m.isError ? { color: "#ef4444", fontWeight: 600 } : undefined}
                >
                  {m.text}
                </div>
              )}
            </div>
          ))}
          {showSuggestForm && (
            <form
              onSubmit={handleSuggestSubmit}
              style={{
                background: "var(--surface, #ffffff)",
                border: "1px solid var(--border, #E6E2DC)",
                borderRadius: "14px",
                padding: "12px",
                display: "grid",
                gap: "8px",
                marginTop: "6px",
                fontSize: "0.86rem"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ color: "var(--primary, #B3262E)" }}>إضافة / اقتراح مكان</strong>
                <button
                  type="button"
                  onClick={() => setShowSuggestForm(false)}
                  style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted, #6B665F)", fontWeight: 700 }}
                >
                  ✕
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                <button
                  type="button"
                  onClick={() => setSgData((d) => ({ ...d, kind: "user" }))}
                  style={{
                    padding: "6px",
                    borderRadius: "8px",
                    border: "1px solid var(--border, #E6E2DC)",
                    background: sgData.kind === "user" ? "var(--primary, #B3262E)" : "transparent",
                    color: sgData.kind === "user" ? "#fff" : "inherit",
                    fontWeight: 700,
                    cursor: "pointer"
                  }}
                >
                  أنا زائر
                </button>
                <button
                  type="button"
                  onClick={() => setSgData((d) => ({ ...d, kind: "owner" }))}
                  style={{
                    padding: "6px",
                    borderRadius: "8px",
                    border: "1px solid var(--border, #E6E2DC)",
                    background: sgData.kind === "owner" ? "var(--primary, #B3262E)" : "transparent",
                    color: sgData.kind === "owner" ? "#fff" : "inherit",
                    fontWeight: 700,
                    cursor: "pointer"
                  }}
                >
                  صاحب المكان
                </button>
              </div>
              <input
                type="text"
                required
                minLength={2}
                placeholder="اسم المكان *"
                value={sgData.name}
                onChange={(e) => setSgData((d) => ({ ...d, name: e.target.value }))}
                style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid var(--border, #E6E2DC)", background: "var(--surface-2, #F4F1EC)", color: "inherit", fontFamily: "inherit" }}
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                <select
                  value={sgData.category_slug}
                  onChange={(e) => setSgData((d) => ({ ...d, category_slug: e.target.value }))}
                  style={{ padding: "8px 8px", borderRadius: "8px", border: "1px solid var(--border, #E6E2DC)", background: "var(--surface-2, #F4F1EC)", color: "inherit", fontFamily: "inherit" }}
                >
                  {SUGGEST_CATS.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="المنطقة (مثلاً: المعادي)"
                  value={sgData.area_text}
                  onChange={(e) => setSgData((d) => ({ ...d, area_text: e.target.value }))}
                  style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid var(--border, #E6E2DC)", background: "var(--surface-2, #F4F1EC)", color: "inherit", fontFamily: "inherit" }}
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                <input
                  type="number"
                  min={0}
                  placeholder="التكلفة للفرد (ج)"
                  value={sgData.avg_cost_per_person}
                  onChange={(e) => setSgData((d) => ({ ...d, avg_cost_per_person: e.target.value }))}
                  style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid var(--border, #E6E2DC)", background: "var(--surface-2, #F4F1EC)", color: "inherit", fontFamily: "inherit" }}
                />
                <input
                  type="text"
                  placeholder="موبايل / إيميل (اختياري)"
                  value={sgData.contact}
                  onChange={(e) => setSgData((d) => ({ ...d, contact: e.target.value }))}
                  style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid var(--border, #E6E2DC)", background: "var(--surface-2, #F4F1EC)", color: "inherit", fontFamily: "inherit" }}
                />
              </div>
              <textarea
                rows={2}
                placeholder="ملاحظات عن المكان أو المواعيد (اختياري)"
                value={sgData.notes}
                onChange={(e) => setSgData((d) => ({ ...d, notes: e.target.value }))}
                style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid var(--border, #E6E2DC)", background: "var(--surface-2, #F4F1EC)", color: "inherit", fontFamily: "inherit", resize: "vertical" }}
              />
              <label style={{ fontSize: "0.78rem", color: "var(--muted, #6B665F)", display: "grid", gap: "4px" }}>
                صورة المكان (اختياري)
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setSgImageFile(e.target.files?.[0] || null)}
                  style={{ fontSize: "0.78rem" }}
                />
              </label>
              <button
                type="submit"
                disabled={sgSaving}
                style={{
                  padding: "9px",
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--primary, #B3262E)",
                  color: "#fff",
                  fontWeight: 700,
                  cursor: "pointer",
                  fontFamily: "inherit"
                }}
              >
                {sgSaving ? "جاري الإرسال..." : "ابعت الاقتراح للأدمن"}
              </button>
            </form>
          )}
          {isLoading && (
            <div className="c-msg bot">
              <div className="c-bubble">
                <span
                  className="spinner"
                  style={{ display: "inline-block", verticalAlign: "middle", width: "14px", height: "14px", marginLeft: "6px" }}
                />
                جاري التفكير وترتيب أحلى خروجة...
              </div>
            </div>
          )}
        </div>

        <form className="chat-footer" id="chat-form" onSubmit={handleSend}>
          <input
            ref={inputRef}
            type="text"
            id="chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="اكتب استفسارك هنا..."
            autoComplete="off"
            required
          />
          <button type="submit" className="chat-send" id="chat-send-btn" aria-label="إرسال" disabled={isLoading}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </form>
      </div>
    </div>
  );
}

