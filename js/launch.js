/**
 * INEN 출시 스위치
 *
 * phase
 *   store-beta  스토어 설치 → 앱 가입 → 승인 대기 (현재)
 *   open-beta   오픈 베타 카피
 *   live        정식 스토어 출시 이후
 *
 * stores  App Store / Play / 테스터 그룹 링크
 *         링크가 비어 있으면 카드는 "준비 중"으로 보이고,
 *         값이 들어가면 즉시 다운로드 버튼이 살아납니다.
 *
 * 남·여 진행 바 (install 페이지)
 *   분자 = Firestore reviews 승인신청 인원 (프로필 제출·대기중 등, 성별은 profiles)
 *   분모 = caps (기본 남·여 각 50)
 *   공개 읽기 순서:
 *     1) Firestore REST `public/launchCounts`  (admin이 집계를 미러링)
 *     2) countsUrl 이 있으면 GET JSON { counts: { male, female } }
 *     3) reserveUrl Apps Script GET (레거시 사전예약 시트 — reviews와 다를 수 있음)
 *     4) seed 폴백
 *   `public/launchCounts` 공개 읽기가 되려면 firestore.rules 에
 *   `match /public/{docId} { allow read: if true; }` 가 필요합니다.
 */
window.InenLaunch = {
  phase: "store-beta",
  reserveUrl: "https://script.google.com/macros/s/AKfycbwWT3iOQaBMuAadcPI934ULw_PbYlPGjap4mWV5Ahx-JFtnnwH9IzHA8ee8Tp8s3Td7iw/exec",
  countsUrl: "",
  caps: { male: 50, female: 50 },
  seed: { male: 0, female: 0 },
  stillAcceptWhenFull: true,
  // Locale strings (ko / ja). wireStores picks by <html lang>.
  // Apple: same trackId 6837040145 on /kr and /jp (verified INEN, bundle kr.co.inen.app).
  // Play: standard details URL for package kr.co.inen.app (same bundle as App Store).
  stores: {
    ios: {
      ko: "https://apps.apple.com/kr/app/inen/id6837040145",
      ja: "https://apps.apple.com/jp/app/inen/id6837040145",
    },
    android: {
      ko: "https://play.google.com/store/apps/details?id=kr.co.inen.app&hl=ko",
      ja: "https://play.google.com/store/apps/details?id=kr.co.inen.app&hl=ja",
    },
    androidGroup: "",
  },
  paths: {
    landing: "install.html",
    home: "index.html",
    install: "install.html",
  },
};

(function () {
  const L = window.InenLaunch;
  const ja = document.documentElement.lang === "ja";
  const t = ja
    ? {
        closed: "満員",
        open: "募集中",
        noteBoth: "男女とも定員に達しました。承認が開く準備が整っています。",
        noteMale: "男性の定員は満員です。女性の申請が揃うと紹介が開きます。",
        noteFemale: "女性の定員は満員です。男性の申請が揃うと紹介が開きます。",
        noteOpen: "承認申請（プロフィール提出・審査待ち）の人数です。男女それぞれ50名が集まると紹介が始まります。",
      }
    : {
        closed: "모집 마감",
        open: "모집 중",
        noteBoth: "남·여 모두 정원에 찼습니다. 승인을 열 준비가 되었습니다.",
        noteMale: "남성 정원은 찼습니다. 여성 신청이 모이면 소개가 열립니다.",
        noteFemale: "여성 정원은 찼습니다. 남성 신청이 모이면 소개가 열립니다.",
        noteOpen: "승인 신청(프로필 제출·대기중 등) 인원입니다. 남·여 각각 50명이 모집되면 소개가 시작됩니다.",
      };

  let remote = { male: 0, female: 0 };
  let remoteReady = false;

  function counts() {
    if (remoteReady) return { male: remote.male, female: remote.female };
    return { male: L.seed.male, female: L.seed.female };
  }

  function applyPhase() {
    const phase = L.phase === "store-beta" ? "open-beta" : L.phase;
    document.documentElement.dataset.phase = phase;
    document.querySelectorAll("[data-show]").forEach((el) => {
      const allowed = el.dataset.show.split(/\s+/);
      const ok =
        allowed.includes(L.phase) ||
        (L.phase === "store-beta" && (allowed.includes("open-beta") || allowed.includes("store-beta"))) ||
        (L.phase !== "store-beta" && allowed.includes(phase));
      el.hidden = !ok;
    });
    document.querySelectorAll("[data-legacy-reserve]").forEach((el) => {
      el.hidden = L.phase === "store-beta" || L.phase === "open-beta" || L.phase === "live";
    });
  }

  function paintSeats() {
    const now = counts();
    ["male", "female"].forEach((gender) => {
      const cap = L.caps[gender] || 50;
      const n = Math.max(0, Number(now[gender]) || 0);
      const closed = n >= cap;
      const root = document.querySelector(`[data-seat="${gender}"]`);
      if (!root) return;
      const fill = root.querySelector("[data-seat-fill]");
      const num = root.querySelector("[data-seat-count]");
      const tag = root.querySelector("[data-seat-tag]");
      if (fill) fill.style.width = `${Math.min(100, (n / cap) * 100)}%`;
      if (num) num.textContent = `${Math.min(n, cap)} / ${cap}`;
      root.classList.toggle("is-closed", closed);
      if (tag) tag.textContent = closed ? t.closed : t.open;
    });
    const note = document.getElementById("seat-note");
    if (!note) return;
    const both = now.male >= L.caps.male && now.female >= L.caps.female;
    if (both) note.textContent = t.noteBoth;
    else if (now.male >= L.caps.male) note.textContent = t.noteMale;
    else if (now.female >= L.caps.female) note.textContent = t.noteFemale;
    else note.textContent = t.noteOpen;
  }

  function takeCounts(payload) {
    const c = payload && (payload.counts || payload);
    if (!c) return false;
    const male = Number(c.male);
    const female = Number(c.female);
    if (!Number.isFinite(male) || !Number.isFinite(female)) return false;
    remote = { male, female };
    remoteReady = true;
    return true;
  }

  async function fetchJson(url) {
    const res = await fetch(url, { method: "GET", redirect: "follow", credentials: "omit" });
    if (!res.ok) throw new Error(`http-${res.status}`);
    return res.json();
  }

  /** Firestore 공개 미러: admin이 reviews 승인신청 수를 기록 */
  async function fetchFirestoreLaunchCounts() {
    const cfg = window.InenFirebaseConfig;
    if (!cfg || !cfg.projectId || !cfg.apiKey) return false;
    const url =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}` +
      `/databases/(default)/documents/public/launchCounts?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(url, { credentials: "omit" });
    if (!res.ok) throw new Error(`fs-${res.status}`);
    const doc = await res.json();
    const fields = doc.fields || {};
    const num = (f) => {
      if (!f) return NaN;
      if (f.integerValue != null) return Number(f.integerValue);
      if (f.doubleValue != null) return Number(f.doubleValue);
      return NaN;
    };
    return takeCounts({ male: num(fields.male), female: num(fields.female) });
  }

  async function refreshCounts() {
    paintSeats();
    try {
      if (await fetchFirestoreLaunchCounts()) {
        paintSeats();
        return;
      }
    } catch {
      /* public/launchCounts 미공개 또는 미작성 — 다음 소스 */
    }
    if (L.countsUrl) {
      try {
        if (takeCounts(await fetchJson(L.countsUrl))) {
          paintSeats();
          return;
        }
      } catch {
        /* ignore */
      }
    }
    if (L.reserveUrl) {
      try {
        if (takeCounts(await fetchJson(L.reserveUrl))) {
          paintSeats();
          return;
        }
      } catch {
        /* Apps Script 미연결 시 seed */
      }
    }
    remoteReady = false;
    paintSeats();
  }

  function resolveStoreUrl(key) {
    const v = L.stores[key];
    if (!v) return "";
    if (typeof v === "string") return v;
    return v[ja ? "ja" : "ko"] || v.ko || "";
  }

  function wireStores() {
    document.querySelectorAll("[data-store-group]").forEach((el) => {
      el.hidden = !resolveStoreUrl("androidGroup");
    });
    document.querySelectorAll("[data-store]").forEach((el) => {
      const configured = resolveStoreUrl(el.dataset.store);
      const existing = el.getAttribute("href") || "";
      // Keep a real markup href if config is empty (e.g. stale cached launch.js risk).
      const url = configured || (/^https?:\/\//i.test(existing) ? existing : "");
      const soon = el.querySelector("[data-store-soon]");
      const ready = el.querySelector("[data-store-ready]");
      if (url) {
        el.href = url;
        el.target = "_blank";
        el.rel = "noopener noreferrer";
        el.classList.remove("is-soon");
        if (soon) soon.hidden = true;
        if (ready) ready.hidden = false;
      } else {
        el.href = "#";
        el.removeAttribute("target");
        el.removeAttribute("rel");
        el.classList.add("is-soon");
        if (soon) soon.hidden = false;
        if (ready) ready.hidden = true;
        // Block only when no store URL is available — never blank out live links.
        el.addEventListener("click", (ev) => {
          if (!resolveStoreUrl(el.dataset.store) && !/^https?:\/\//i.test(el.getAttribute("href") || "")) {
            ev.preventDefault();
          }
        });
      }
    });
  }

  applyPhase();
  wireStores();
  refreshCounts();
})();
