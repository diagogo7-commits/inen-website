const ja = document.documentElement.lang === "ja";
const nav = document.getElementById("nav");
const menu = document.getElementById("menu");
const links = document.getElementById("nav-links");
const form = document.getElementById("wait-form");
const ok = document.getElementById("form-ok");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (nav) {
  const onScroll = () => {
    nav.classList.toggle("is-scrolled", window.scrollY > 8);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
}

function setMenuOpen(open) {
  if (!nav || !menu) return;
  nav.classList.toggle("is-open", open);
  menu.setAttribute("aria-expanded", String(open));
  menu.setAttribute(
    "aria-label",
    open ? (ja ? "メニューを閉じる" : "메뉴 닫기") : ja ? "メニューを開く" : "메뉴 열기"
  );
  // Never lock document scroll (iOS Safari cancels touch-scroll if layout changes mid-gesture).
  document.documentElement.style.overflow = "";
  document.body.style.overflow = "";
  document.body.style.position = "";
  document.body.style.top = "";
  document.body.style.width = "";
}

function isMenuChrome(target) {
  return target instanceof Node && !!nav && nav.contains(target);
}

if (menu && nav) {
  menu.addEventListener("click", (e) => {
    e.stopPropagation();
    setMenuOpen(!nav.classList.contains("is-open"));
  });

  // iOS Safari: do NOT close on touchstart/pointerdown — that collapses the menu at the
  // start of a pan and cancels the scroll gesture. Close only on a tap (small movement).
  let tapStart = null;
  const TAP_MOVE_PX = 12;

  document.addEventListener(
    "touchstart",
    (e) => {
      if (!nav.classList.contains("is-open") || !e.changedTouches?.length) return;
      const t = e.changedTouches[0];
      tapStart = { x: t.clientX, y: t.clientY, target: e.target, id: t.identifier };
    },
    { passive: true }
  );

  document.addEventListener(
    "touchmove",
    (e) => {
      if (!tapStart) return;
      for (const t of e.touches) {
        if (t.identifier !== tapStart.id) continue;
        if (Math.hypot(t.clientX - tapStart.x, t.clientY - tapStart.y) > TAP_MOVE_PX) {
          tapStart = null; // treat as scroll / pan — keep menu open
        }
        break;
      }
    },
    { passive: true }
  );

  document.addEventListener(
    "touchend",
    (e) => {
      if (!tapStart || !nav.classList.contains("is-open")) {
        tapStart = null;
        return;
      }
      const start = tapStart;
      tapStart = null;
      if (isMenuChrome(start.target)) return;
      // Confirm this touch ended without becoming a pan.
      let ended = null;
      for (const t of e.changedTouches) {
        if (t.identifier === start.id) {
          ended = t;
          break;
        }
      }
      if (ended && Math.hypot(ended.clientX - start.x, ended.clientY - start.y) > TAP_MOVE_PX) {
        return;
      }
      setMenuOpen(false);
    },
    { passive: true }
  );

  document.addEventListener(
    "touchcancel",
    () => {
      tapStart = null;
    },
    { passive: true }
  );

  // Mouse / trackpad / VoiceOver fallback (desktop + non-touch).
  document.addEventListener("click", (e) => {
    if (!nav.classList.contains("is-open")) return;
    if (isMenuChrome(e.target)) return;
    setMenuOpen(false);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("is-open")) {
      setMenuOpen(false);
      menu.focus();
    }
  });
}

if (links) {
  links.querySelectorAll("a").forEach((a) => {
    a.addEventListener("click", () => {
      setMenuOpen(false);
    });
  });
}

document.querySelectorAll(".nav-lang a").forEach((a) => {
  a.addEventListener("click", (e) => {
    const hash = location.hash;
    if (!hash) return;
    const href = a.getAttribute("href");
    if (!href) return;
    e.preventDefault();
    location.href = href.split("#")[0] + hash;
  });
});

if (form && ok) {
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const list = JSON.parse(localStorage.getItem("inen-waitlist") || "[]");
    list.push({ ...data, at: new Date().toISOString() });
    localStorage.setItem("inen-waitlist", JSON.stringify(list));
    form.reset();
    ok.hidden = false;
  });
}

function petalsHtml(count = 18) {
  return Array.from({ length: count }, (_, i) => {
    const left = 3 + ((i * 19) % 94);
    const delay = ((i * 0.37) % 7).toFixed(2);
    const dur = 9 + (i % 6);
    const size = 7 + (i % 8);
    const drift = i % 2 === 0 ? 18 : -16;
    return `<span class="petal" style="left:${left}%;--delay:${delay}s;--dur:${dur}s;--size:${size}px;--drift:${drift}px"></span>`;
  }).join("");
}

function dustHtml(count = 16) {
  return Array.from({ length: count }, (_, i) => {
    const left = 10 + ((i * 17) % 80);
    const delay = ((i * 0.55) % 8).toFixed(2);
    const dur = 11 + (i % 7);
    const size = 2 + (i % 3);
    return `<i class="dust" style="left:${left}%;--delay:${delay}s;--dur:${dur}s;--size:${size}px"></i>`;
  }).join("");
}

function bindLivePhoto(root) {
  if (!root) return () => {};
  const frames = [...root.querySelectorAll(".live-frame")];
  frames.forEach((img) => {
    const preload = new Image();
    preload.src = img.currentSrc || img.src;
  });
  if (frames.length < 2 || reduceMotion) return () => {};
  const seq = frames.map((_, i) => i);
  for (let n = frames.length - 2; n > 0; n -= 1) seq.push(n);
  let k = 0;
  const id = setInterval(() => {
    frames[seq[k]].classList.remove("is-on");
    k = (k + 1) % seq.length;
    frames[seq[k]].classList.add("is-on");
  }, 2800);
  return () => clearInterval(id);
}

document.querySelectorAll("[data-petals]").forEach((el) => {
  if (!reduceMotion) el.innerHTML = petalsHtml();
});

document.querySelectorAll("[data-dust]").forEach((el) => {
  if (!reduceMotion) el.innerHTML = dustHtml();
});

document.querySelectorAll("[data-live-photo]").forEach((el) => bindLivePhoto(el));
