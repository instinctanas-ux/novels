/* Paperlight — static reading site. No build step, no server. */
(() => {
"use strict";

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, html = "") => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === "class") n.className = v; else n.setAttribute(k, v); }
  if (html) n.innerHTML = html;
  return n;
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => n >= 1000 ? Math.round(n / 100) / 10 + "k" : String(n);

/* ---------------- storage ---------------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const SETTINGS_KEY = "pl.settings.v1", PROGRESS_KEY = "pl.progress.v1";
let settings = Object.assign({ theme: "light", fs: 19, lh: 1.72, font: "serif" }, LS.get(SETTINGS_KEY, {}));
let progress = LS.get(PROGRESS_KEY, {});
const saveSettings = () => LS.set(SETTINGS_KEY, settings);
const saveProgress = () => LS.set(PROGRESS_KEY, progress);

/* ---------------- data ---------------- */
let CATALOG = null;
const bookCache = new Map();
let catalogPromise = null;

async function getCatalog() {
  if (CATALOG) return CATALOG;
  if (!catalogPromise) {
    catalogPromise = fetch("catalog.json").then((r) => {
      if (!r.ok) throw new Error("catalog " + r.status);
      return r.json();
    }).then((j) => (CATALOG = j));
  }
  return catalogPromise;
}
async function getBook(slug) {
  if (bookCache.has(slug)) return bookCache.get(slug);
  const p = fetch("bk-" + slug + ".json").then((r) => {
    if (!r.ok) throw new Error("book " + r.status);
    return r.json();
  });
  bookCache.set(slug, p);
  return p;
}
const bySlug = (slug) => (CATALOG || []).find((b) => b.slug === slug);
const genresOf = (cat) => {
  const set = new Set();
  cat.forEach((b) => b.genres.forEach((g) => set.add(g)));
  return [...set].sort();
};

/* ---------------- covers ---------------- */
const PALETTES = [
  ["#f7d9c4", "#e9a883", "#4a2416"], ["#dbe7d1", "#a5c596", "#1f2e19"],
  ["#e7dcf1", "#b6a3d4", "#2a1f3c"], ["#f8e7c6", "#e5bf78", "#3a2a10"],
  ["#d7e6ef", "#98bcd2", "#12293a"], ["#f3dade", "#dca1ab", "#3b1a20"],
  ["#e4e3dc", "#bebbad", "#242318"], ["#fae0d1", "#e9b28c", "#42220f"]
];
const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
function wrapTitle(t, max) {
  const words = t.replace(/[“”]/g, '"').split(/\s+/);
  const lines = []; let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) { lines.push(cur.trim()); cur = w; }
    else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur.trim());
  return lines.slice(0, 5);
}
function coverSVG(book, small) {
  const p = PALETTES[hash(book.slug) % PALETTES.length];
  const lines = wrapTitle(book.title, book.title.length > 28 ? 13 : 15);
  const fs = lines.length > 3 ? 17 : 21;
  const startY = 118 - (lines.length - 1) * (fs * 0.55);
  const id = "g" + hash(book.slug);
  const tspans = lines.map((l, i) => `<tspan x="20" y="${startY + i * fs * 1.12}">${esc(l)}</tspan>`).join("");
  const genre = esc((book.genres && book.genres[0] || "Novel").toUpperCase());
  return `<svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(book.title)} cover">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient></defs>
  <rect width="200" height="300" fill="url(#${id})"/>
  <circle cx="168" cy="42" r="46" fill="#fff" opacity=".16"/>
  <circle cx="30" cy="268" r="58" fill="#000" opacity=".05"/>
  <rect x="20" y="26" width="26" height="3" rx="1.5" fill="${p[2]}" opacity=".55"/>
  <text x="20" y="46" font-family="Inter,system-ui,sans-serif" font-size="8" letter-spacing="1.6" fill="${p[2]}" opacity=".72">${genre}</text>
  <text font-family="Fraunces,Georgia,serif" font-weight="600" font-size="${fs}" fill="${p[2]}" letter-spacing="-0.3">${tspans}</text>
  <text x="20" y="272" font-family="Inter,system-ui,sans-serif" font-size="9" fill="${p[2]}" opacity=".8">${esc(book.author)}</text>
  </svg>`;
}
function coverHTML(book, opts = {}) {
  const pct = progressPct(book);
  return `<div class="cover">${coverSVG(book)}
    ${opts.badge ? `<span class="badge">${esc(opts.badge)}</span>` : ""}
    ${pct > 0 && pct < 99.5 ? `<span class="progress-ring">${Math.round(pct)}%</span>` : ""}
  </div>`;
}
function progressPct(book) {
  const p = progress[book.slug];
  if (!p) return 0;
  return Math.min(100, ((p.ch + (p.ratio || 0)) / Math.max(1, book.chapters)) * 100);
}
function cardHTML(book, opts = {}) {
  return `<a class="card" href="#/book/${book.slug}">${coverHTML(book, opts)}
    <h3>${esc(book.title)}</h3><div class="sub">${esc(book.author)}</div></a>`;
}

/* ---------------- theme ---------------- */
function applyTheme() {
  document.documentElement.setAttribute("data-theme", settings.theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", settings.theme === "dark" ? "#141412" : settings.theme === "sepia" ? "#f6ecd9" : "#fbf8f3");
}
function cycleTheme() {
  const order = ["light", "sepia", "dark"];
  settings.theme = order[(order.indexOf(settings.theme) + 1) % order.length];
  saveSettings(); applyTheme(); toast(settings.theme[0].toUpperCase() + settings.theme.slice(1) + " theme");
}
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 1600);
}

/* ---------------- views ---------------- */
const app = $("#app");

function viewLoading() { app.innerHTML = `<div class="wrap"><div class="loading">Loading the library…</div></div>`; }

async function viewHome() {
  const cat = await getCatalog();
  const hot = [...cat].sort((a, b) => a.hot - b.hot);
  const featured = hot[0];
  const cont = Object.keys(progress).map(bySlug).filter(Boolean)
    .sort((a, b) => (progress[b.slug].at || 0) - (progress[a.slug].at || 0)).slice(0, 10);
  const shorts = [...cat].filter((b) => b.words < 60000).sort((a, b) => a.words - b.words);
  const newest = [...cat].sort((a, b) => a.added - b.added);
  const genres = genresOf(cat);

  app.innerHTML = `<div class="wrap">
    <section class="hero">
      <a class="hero-cover" href="#/book/${featured.slug}">${coverHTML(featured)}</a>
      <div>
        <span class="ch-eyebrow" style="font-size:12px;text-transform:uppercase;letter-spacing:.09em;color:var(--accent);font-weight:700">Featured</span>
        <h1>${esc(featured.title)}</h1>
        <p class="byline">${esc(featured.author)} · ${featured.year} · ${featured.chapters} chapters</p>
        <p class="blurb">${esc(featured.blurb || "")}</p>
        <div class="hero-actions">
          <a class="btn primary" href="#/read/${featured.slug}/0">Start reading</a>
          <a class="btn" href="#/book/${featured.slug}">About this book</a>
        </div>
      </div>
    </section>
    <div class="chips" role="list">
      ${genres.map((g) => `<a class="chip" href="#/browse?g=${encodeURIComponent(g)}">${esc(g)}</a>`).join("")}
    </div>
    ${cont.length ? `<section class="row"><div class="row-head"><h2>Continue reading</h2><a href="#/browse">All books</a></div>
      <div class="rail">${cont.map((b) => cardHTML(b, { badge: Math.round(progressPct(b)) + "%" })).join("")}</div></section>` : ""}
    <section class="row"><div class="row-head"><h2>Hot right now</h2><a href="#/browse?sort=popular">See all</a></div>
      <div class="rail">${hot.slice(0, 14).map((b) => cardHTML(b)).join("")}</div></section>
    <section class="row"><div class="row-head"><h2>Short reads</h2><a href="#/browse?sort=short">See all</a></div>
      <div class="rail">${shorts.slice(0, 14).map((b) => cardHTML(b, { badge: fmt(b.words) + " words" })).join("")}</div></section>
    <section class="row"><div class="row-head"><h2>New in the library</h2><a href="#/browse?sort=new">See all</a></div>
      <div class="rail">${newest.slice(0, 14).map((b) => cardHTML(b)).join("")}</div></section>
    <section class="row"><div class="row-head"><h2>Completed — read straight through</h2><a href="#/browse">Browse</a></div>
      <div class="grid">${cat.slice(0, 12).map((b) => cardHTML(b)).join("")}</div></section>
  </div>`;
}

async function viewBrowse(params) {
  const cat = await getCatalog();
  const q = (params.get("q") || "").trim().toLowerCase();
  const g = params.get("g") || "";
  const sort = params.get("sort") || "popular";
  let list = cat.filter((b) => {
    if (g && !b.genres.includes(g)) return false;
    if (!q) return true;
    return (b.title + " " + b.author + " " + b.genres.join(" ")).toLowerCase().includes(q);
  });
  const sorters = {
    popular: (a, b) => a.hot - b.hot,
    new: (a, b) => a.added - b.added,
    short: (a, b) => a.words - b.words,
    long: (a, b) => b.words - a.words,
    az: (a, b) => a.title.replace(/^(the|a|an) /i, "").localeCompare(b.title.replace(/^(the|a|an) /i, ""))
  };
  list.sort(sorters[sort] || sorters.popular);
  const genres = genresOf(cat);
  app.innerHTML = `<div class="wrap">
    <h1 class="section-title">${q ? "Search" : g ? esc(g) : "All novels"}</h1>
    <p class="results-line">${list.length} ${list.length === 1 ? "book" : "books"}${q ? ` matching “${esc(q)}”` : ""}</p>
    <div class="chips">
      <a class="chip ${!g ? "active" : ""}" href="#/browse${q ? "?q=" + encodeURIComponent(q) : ""}">All</a>
      ${genres.map((x) => `<a class="chip ${g === x ? "active" : ""}" href="#/browse?g=${encodeURIComponent(x)}${q ? "&q=" + encodeURIComponent(q) : ""}">${esc(x)}</a>`).join("")}
    </div>
    <div class="chips" style="padding-top:2px">
      ${[["popular", "Most read"], ["new", "Newest"], ["short", "Shortest"], ["long", "Longest"], ["az", "A–Z"]]
        .map(([k, label]) => `<a class="chip ${sort === k ? "active" : ""}" href="#/browse?sort=${k}${g ? "&g=" + encodeURIComponent(g) : ""}${q ? "&q=" + encodeURIComponent(q) : ""}">${label}</a>`).join("")}
    </div>
    ${list.length ? `<div class="grid">${list.map((b) => cardHTML(b)).join("")}</div>` : `<div class="empty">Nothing here yet. Try another title or genre.</div>`}
  </div>`;
}

async function viewBook(slug) {
  const cat = await getCatalog();
  const book = bySlug(slug);
  if (!book) return viewMissing();
  const p = progress[slug];
  const pct = progressPct(book);
  const resumeCh = p ? Math.min(p.ch, book.chapters - 1) : 0;
  const showAll = book.chapters <= 60;
  const titles = book.chapterTitles || [];
  const chaptersHTML = (n) => titles.slice(0, n).map((t, i) =>
    `<li><a href="#/read/${slug}/${i}"><span class="n">${i + 1}</span><span class="t">${esc(t)}</span><span class="n">${p && p.ch === i ? "reading" : ""}</span></a></li>`).join("");
  app.innerHTML = `<div class="wrap">
    <div class="book-head">
      <div>${coverHTML(book)}</div>
      <div>
        <h1 class="book-title">${esc(book.title)}</h1>
        <p class="byline muted" style="margin:0">${esc(book.author)} · ${book.year}</p>
        <div class="book-meta">
          ${book.genres.map((g) => `<a href="#/browse?g=${encodeURIComponent(g)}"><span>${esc(g)}</span></a>`).join("")}
          <span>${book.chapters} chapters</span><span>${fmt(book.words)} words</span><span>Completed</span>
        </div>
      </div>
    </div>
    <p class="synopsis">${esc(book.blurb || "")}</p>
    <div class="book-actions">
      <a class="btn primary" href="#/read/${slug}/${resumeCh}">${pct > 0 ? "Continue reading" : "Start reading"}</a>
      <a class="btn" href="#/read/${slug}/${book.chapters - 1}">Last chapter</a>
    </div>
    <section class="panel">
      <h2>Chapters</h2>
      <ul class="chapter-list" id="chapters">${chaptersHTML(showAll ? book.chapters : 25)}</ul>
      ${showAll ? "" : `<button class="btn small" id="show-all" style="margin-top:12px">Show all ${book.chapters} chapters</button>`}
    </section>
    <section class="panel">
      <h2>About this edition</h2>
      <p class="muted" style="margin:0;font-size:14px">Public-domain text from <a href="${book.source}" target="_blank" rel="noopener" style="color:var(--accent)">Project Gutenberg</a>. Cover and layout are original to Paperlight. Your reading position is saved on this device only.</p>
    </section>
  </div>`;
  const btn = $("#show-all");
  if (btn) btn.addEventListener("click", () => {
    $("#chapters").innerHTML = chaptersHTML(book.chapters);
    btn.remove();
  });
}

let scrollHandler = null;
async function viewRead(slug, chIndex) {
  await getCatalog();
  const book = bySlug(slug);
  if (!book) return viewMissing();
  app.innerHTML = `<div class="wrap"><div class="loading">Opening the book…</div></div>`;
  let data;
  try { data = await getBook(slug); } catch { return viewMissing(); }
  const idx = Math.max(0, Math.min(chIndex, data.chapters.length - 1));
  const ch = data.chapters[idx];
  const p = progress[slug];
  const restore = p && p.ch === idx ? p.ratio || 0 : 0;

  app.innerHTML = `<div class="reader-progress" id="rprog"></div>
    <div class="reader-bar">
      <a class="icon-btn" href="#/book/${slug}" aria-label="Back to book">
        <svg viewBox="0 0 24 24" width="20" height="20"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></a>
      <div class="r-title">${esc(book.title)}<span class="r-sub">${esc(ch.t)}</span></div>
      <button class="icon-btn" id="tools-btn" aria-label="Reading settings">
        <svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="6" r="2" fill="currentColor"/><circle cx="10" cy="12" r="2" fill="currentColor"/><circle cx="18" cy="18" r="2" fill="currentColor"/></svg></button>
    </div>
    <article class="reader" id="reader">
      <div class="ch-eyebrow">Chapter ${idx + 1} of ${data.chapters.length}</div>
      <h1>${esc(ch.t)}</h1>
      <div class="body" id="body">${ch.p.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
      <nav class="reader-nav">
        ${idx > 0 ? `<a class="btn" href="#/read/${slug}/${idx - 1}">← Previous</a>` : ""}
        ${idx < data.chapters.length - 1 ? `<a class="btn primary" href="#/read/${slug}/${idx + 1}">Next chapter →</a>` : `<a class="btn primary" href="#/book/${slug}">Finish</a>`}
      </nav>
      <div class="reader-foot">${esc(book.title)} · ${esc(book.author)}<br>Chapter ${idx + 1} of ${data.chapters.length}</div>
    </article>
    <div class="tools" id="tools">
      <h3>Text size</h3>
      <div class="tools-row">
        <div class="stepper" style="margin:0">
          <button id="fs-down" aria-label="Smaller text">A−</button>
          <output id="fs-out">${settings.fs}px</output>
          <button id="fs-up" aria-label="Larger text">A+</button>
        </div>
        <div class="stepper" style="margin-left:0">
          <button id="lh-down" aria-label="Tighter lines">↕−</button>
          <output id="lh-out">${settings.lh.toFixed(2)}</output>
          <button id="lh-up" aria-label="Looser lines">↕+</button>
        </div>
      </div>
      <h3>Theme</h3>
      <div class="tools-row"><div class="seg" id="theme-seg">
        ${["light", "sepia", "dark"].map((t) => `<button data-theme-opt="${t}" aria-pressed="${settings.theme === t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("")}
      </div></div>
      <h3>Typeface</h3>
      <div class="tools-row"><div class="seg" id="font-seg">
        <button data-font="serif" aria-pressed="${settings.font === "serif"}">Serif</button>
        <button data-font="sans" aria-pressed="${settings.font === "sans"}">Sans</button>
      </div>
      <a class="btn small" href="#/book/${slug}" style="margin-left:auto">Chapters</a></div>
    </div>`;

  // typography
  const bodyEl = $("#body"), reader = $("#reader");
  const applyType = () => {
    bodyEl.style.setProperty("--fs", settings.fs + "px");
    bodyEl.style.setProperty("--lh", settings.lh);
    bodyEl.querySelectorAll("p").forEach((p) => {
      p.style.fontSize = settings.fs + "px"; p.style.lineHeight = settings.lh;
      p.style.fontFamily = settings.font === "sans" ? 'var(--ui)' : "var(--reader-font)";
    });
    $("#fs-out").textContent = settings.fs + "px";
    $("#lh-out").textContent = settings.lh.toFixed(2);
    saveSettings();
  };
  applyType();

  $("#fs-up").onclick = () => { settings.fs = Math.min(28, settings.fs + 1); applyType(); };
  $("#fs-down").onclick = () => { settings.fs = Math.max(15, settings.fs - 1); applyType(); };
  $("#lh-up").onclick = () => { settings.lh = Math.min(2.2, +(settings.lh + 0.08).toFixed(2)); applyType(); };
  $("#lh-down").onclick = () => { settings.lh = Math.max(1.4, +(settings.lh - 0.08).toFixed(2)); applyType(); };
  $("#theme-seg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-theme-opt]"); if (!b) return;
    settings.theme = b.dataset.themeOpt; saveSettings(); applyTheme();
    [...$("#theme-seg").children].forEach((x) => x.setAttribute("aria-pressed", x === b));
  });
  $("#font-seg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-font]"); if (!b) return;
    settings.font = b.dataset.font; applyType();
    [...$("#font-seg").children].forEach((x) => x.setAttribute("aria-pressed", x === b));
  });
  const tools = $("#tools");
  $("#tools-btn").onclick = () => tools.classList.toggle("open");

  // scroll progress + position memory
  const prog = $("#rprog");
  let raf = 0;
  const onScroll = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      prog.style.width = (ratio * 100).toFixed(1) + "%";
      progress[slug] = { ch: idx, ratio, at: Date.now() };
      if (!onScroll._last || Date.now() - onScroll._last > 1200) { saveProgress(); onScroll._last = Date.now(); }
    });
  };
  if (scrollHandler) window.removeEventListener("scroll", scrollHandler);
  scrollHandler = onScroll;
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  if (restore > 0.02) {
    requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo(0, Math.round(max * restore));
      toast("Picked up where you left off");
    });
  } else {
    window.scrollTo(0, 0);
  }
  progress[slug] = { ch: idx, ratio: restore, at: Date.now() }; saveProgress();

  // keyboard
  document.onkeydown = (e) => {
    if (e.key === "ArrowRight" && idx < data.chapters.length - 1) location.hash = `#/read/${slug}/${idx + 1}`;
    if (e.key === "ArrowLeft" && idx > 0) location.hash = `#/read/${slug}/${idx - 1}`;
  };
}

function viewMissing() {
  app.innerHTML = `<div class="wrap"><div class="empty">
    <h1 class="section-title">Not found</h1>
    <p>That book isn't in the library.</p>
    <p><a class="btn" href="#/">Back to the home page</a></p></div></div>`;
}

/* ---------------- router ---------------- */
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [pathPart, queryPart] = raw.split("?");
  const params = new URLSearchParams(queryPart || "");
  return { parts: pathPart.split("/").filter(Boolean), params };
}
async function route() {
  const { parts, params } = parseHash();
  document.onkeydown = null;
  if (scrollHandler) { window.removeEventListener("scroll", scrollHandler); scrollHandler = null; }
  const tools = $("#tools"); if (tools) tools.classList.remove("open");
  window.scrollTo(0, 0);
  const page = parts[0] || "home";
  document.body.classList.toggle("reading", page === "read");
  try {
    if (page === "home") await viewHome();
    else if (page === "browse") await viewBrowse(params);
    else if (page === "book") await viewBook(parts[1]);
    else if (page === "read") await viewRead(parts[1], parseInt(parts[2] || "0", 10) || 0);
    else viewMissing();
  } catch (err) {
    app.innerHTML = `<div class="wrap"><div class="empty"><h1 class="section-title">Something broke</h1><p class="muted">${esc(err.message)}</p><p><a class="btn" href="#/">Home</a></p></div></div>`;
  }
  app.focus({ preventScroll: true });
}

/* ---------------- wiring ---------------- */
$("#theme-btn").addEventListener("click", cycleTheme);
$("#search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("#search-input").value.trim();
  location.hash = q ? `#/browse?q=${encodeURIComponent(q)}` : "#/browse";
});
document.addEventListener("click", (e) => {
  const t = $("#tools");
  if (t && t.classList.contains("open") && !t.contains(e.target) && !e.target.closest("#tools-btn")) t.classList.remove("open");
});
window.addEventListener("hashchange", route);
applyTheme();
viewLoading();
route();
})();
