if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}
if (location.hash) {
  history.replaceState(null, "", location.pathname + location.search);
}
window.scrollTo(0, 0);
window.addEventListener("load", () => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));

function updateThemeBtn() {
  const btn = document.getElementById("theme-toggle");
  if (btn) {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    btn.classList.toggle("is-dark", isDark);
  }
}
function toggleTheme() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const next = isDark ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("ekhrog:theme", next);
  updateThemeBtn();
}
window.toggleChatbot = function (forceState) {
  const widget = document.getElementById("chat-widget");
  if (!widget) return;
  const isCurrentlyOpen = widget.classList.contains("is-open");
  const next = typeof forceState === "boolean" ? forceState : !isCurrentlyOpen;
  if (next) {
    widget.classList.add("is-open");
    const inp = document.getElementById("chat-input");
    if (inp) setTimeout(() => inp.focus(), 150);
  } else {
    widget.classList.remove("is-open");
  }
};
// Close chat when clicking outside or pressing Escape
document.addEventListener("click", function (e) {
  const widget = document.getElementById("chat-widget");
  if (widget && widget.classList.contains("is-open")) {
    if (!widget.contains(e.target)) {
      window.toggleChatbot(false);
    }
  }
});
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    window.toggleChatbot(false);
  }
});
(function () {
  const theme = localStorage.getItem("ekhrog:theme") || "light";
  document.documentElement.setAttribute("data-theme", theme);
  document.addEventListener("DOMContentLoaded", function () {
    updateThemeBtn();
    const daySel = document.getElementById("f-day");
    if (daySel && daySel.options.length > 0) {
      const todayKey = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date().getDay()];
      if ([...daySel.options].some((o) => o.value === todayKey)) {
        daySel.value = todayKey;
      }
    }
    const chatBoxEl = document.getElementById("chat-box");
    if (chatBoxEl) {
      chatBoxEl.addEventListener("wheel", function (e) {
        const bodyEl = document.getElementById("chat-body");
        if (!bodyEl) return;
        const notScrollable = bodyEl.scrollHeight <= bodyEl.clientHeight;
        const atTop = bodyEl.scrollTop <= 0 && e.deltaY < 0;
        const atBottom = bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 1 && e.deltaY > 0;
        if (notScrollable || atTop || atBottom) {
          e.preventDefault();
        }
      }, { passive: false });
    }
  });
})();
