// Runs the whole page script under a stub DOM (no browser, no dependencies), once
// as a desktop and once as a phone, and walks through what a visitor does: select,
// re-centre, the claims view, a level, up, back, the list, search, every help entry.
// Fails on any error or console warning. It checks that the page runs, not that it
// looks right: still open it in a browser after visible changes.
// Run: node tests/smoke.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = fileURLToPath(new URL("..", import.meta.url));
const html = readFileSync(join(root, "index.html"), "utf8");
const html0 = html;
const dataJs = readFileSync(join(root, "data", "atlas.js"), "utf8");
const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
let failures = 0;
const fail = msg => { console.error("✗ " + msg); failures++; };

function run(screen, opts = {}) {
  const queue = [];
  let now = 0, seq = 0;
  const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  class ClassList {
    constructor() { this.s = new Set(); }
    add(...c) { c.forEach(x => this.s.add(x)); } remove(...c) { c.forEach(x => this.s.delete(x)); }
    toggle(c, on) { const v = on === undefined ? !this.s.has(c) : !!on; v ? this.s.add(c) : this.s.delete(c); return v; }
    contains(c) { return this.s.has(c); } toString() { return [...this.s].join(" "); }
  }
  class Style { setProperty(k, v) { this[k] = v; } removeProperty(k) { delete this[k]; } }
  const byId = new Map();
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.attrs = new Map(); this.children = []; this.parentNode = null;
      this.listeners = {}; this.style = new Style(); this.dataset = {}; this.classList = new ClassList();
      this._text = ""; this._html = ""; this.hidden = false; this.value = ""; this.open = false; this.disabled = false;
      this.scrollTop = 0; this.offsetWidth = 100;
    }
    setAttribute(k, v) {
      v = String(v); this.attrs.set(k, v);
      if (k === "id") byId.set(v, this);
      if (k === "class") { this.classList = new ClassList(); v.split(/\s+/).filter(Boolean).forEach(c => this.classList.add(c)); }
      if (k.startsWith("data-")) this.dataset[camel(k.slice(5))] = v;
      if (k === "open") this.open = true;
    }
    getAttribute(k) { return k === "class" ? this.classList.toString() : this.attrs.has(k) ? this.attrs.get(k) : (k in this.dataset ? null : null); }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); if (k === "open") this.open = false; }
    appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }   // moves it, as the DOM does
    append(...cs) { cs.forEach(c => this.appendChild(c)); }
    removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    get firstChild() { return this.children[0] || null; }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(""); }
    set textContent(v) { this._text = String(v); this.children = []; }
    get innerHTML() { return this._html; }
    set innerHTML(v) {
      this._html = String(v); this.children = []; this._text = this._html.replace(/<[^>]+>/g, ""); this._opts = null;
      if (/data-act="undefined"|data-id="undefined"|undefined<|>undefined|NaN/.test(this._html)) fail(`${screen}: rendered "undefined" or NaN into #${this.attrs.get("id") || this.tagName}`);
    }
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
    fire(t, ev = {}) { for (const f of this.listeners[t] || []) f({ target: this, preventDefault() {}, ...ev }); }
    closest(sel) {
      const attr = (sel.match(/^\[([\w-]+)\]$/) || [])[1];
      for (let e = this; attr && e; e = e.parentNode) if (e.attrs && e.attrs.has(attr)) return e;
      return null;
    }
    matches() { return false; }
    querySelector() { return new El("div"); }
    // only the options of a listbox (the search's dropdown) are found, as elements made from the markup, the same
    // ones until the markup changes, so a test can read the highlight the page script set on them
    querySelectorAll(sel) {
      if (sel !== "[role=option]") return [];
      if (!this._opts) this._opts = [...this._html.matchAll(/<button\b[^>]*\brole="option"[^>]*>/g)].map(m => {
        const e = new El("button");
        for (const [, k, v] of m[0].matchAll(/([\w-]+)="([^"]*)"/g)) e.setAttribute(k, v);
        e.parentNode = this;
        return e;
      });
      return this._opts;
    }
    contains() { return false; }
    getBoundingClientRect() { return { left: 0, top: 0, width: W, height: H, right: W, bottom: H }; }
    get clientWidth() { return W; } get clientHeight() { return H; }
    focus() {} blur() {} scrollIntoView() {} setPointerCapture() {} releasePointerCapture() {}
    showModal() { this.open = true; } close() { this.open = false; this.fire("close"); }
    getContext() { return { font: "", measureText: s => ({ width: String(s).length * 7 }) }; }
  }
  // desktop: map and panel side by side; phone (upright): the bottom sheet; sideways (a phone on its side):
  // too little height for a sheet, so the drawer from the right, as on a tablet
  const phone = screen === "phone", desk = screen === "desktop";
  const [W, H] = { desktop: [1280, 760], phone: [375, 620], sideways: [667, 375] }[screen];
  const body = new El("body");
  const document = {
    body, documentElement: new El("html"), listeners: {},
    getElementById(id) { if (!byId.has(id)) { const e = new El("div"); e.setAttribute("id", id); } return byId.get(id); },
    querySelector() { return new El("div"); },
    querySelectorAll() { return []; },
    createElement: t => new El(t), createElementNS: (ns, t) => new El(t),
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); },
    fire(t, ev) { for (const f of this.listeners[t] || []) f({ target: body, preventDefault() {}, ...ev }); },
  };
  const store = new Map();
  const hist = [{ state: null, url: "/" }];
  let hi = 0;
  const hi_ = () => hi;
  const location = { pathname: "/", search: "", hash: "", protocol: "http:", get href() { return "http://localhost" + this.pathname + this.search + this.hash; } };
  const setUrl = url => { const u = new URL(url, "http://localhost/"); location.pathname = u.pathname; location.search = u.search; location.hash = u.hash; };
  const winListeners = {};
  const console_ = { log() {}, info() {}, warn: (...a) => fail(`${screen}: console.warn ${a.join(" ")}`), error: (...a) => fail(`${screen}: console.error ${a.join(" ")}`) };
  const ctx = {
    document, location, console: console_, URLSearchParams, URL, Promise, Math, JSON, Date,
    navigator: { clipboard: { writeText: () => Promise.resolve() } },
    localStorage: opts.noStorage ? { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } }
      : { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    history: {
      get state() { return hist[hi].state; },
      pushState(s, _, url) { hist.splice(hi + 1); hist.push({ state: s, url }); hi++; setUrl(url); },
      replaceState(s, _, url) { hist[hi] = { state: s, url: url || hist[hi].url }; setUrl(hist[hi].url); },
      back() { if (hi > 0) { hi--; setUrl(hist[hi].url); queue.push({ t: now, f: () => (winListeners.popstate || []).forEach(f => f({})) }); } },
    },
    matchMedia: q => ({
      matches: /prefers-reduced-motion/.test(q) ? false
        : /min-width: 1100px/.test(q) ? desk
        : /max-height: 500px/.test(q) ? !phone && !desk && W < 700 || phone       // a phone, upright or on its side
        : /max-width: 700px/.test(q) ? phone : false,
      addEventListener() {},
    }),
    requestAnimationFrame: f => { const id = ++seq; queue.push({ t: now + 16, f: () => f(now), id }); return id; },
    cancelAnimationFrame: id => { const i = queue.findIndex(q => q.id === id); if (i >= 0) queue.splice(i, 1); },
    setTimeout: (f, ms = 0) => { const id = ++seq; queue.push({ t: now + ms, f, id }); return id; },
    clearTimeout: id => { const i = queue.findIndex(q => q.id === id); if (i >= 0) queue.splice(i, 1); },
    performance: { now: () => now },
    fetch: url => Promise.resolve({ ok: url === "CHANGELOG.md", status: 200, text: () => Promise.resolve(changelog) }),
    addEventListener(t, f) { (winListeners[t] ||= []).push(f); },
    innerWidth: W, innerHeight: H, prompt() {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const drain = async () => {
    for (let i = 0; i < 3000 && queue.length; i++) {
      queue.sort((a, b) => a.t - b.t);
      const job = queue.shift();
      now = Math.max(now, job.t);
      job.f();
      await null;
    }
    await new Promise(r => setImmediate(r));
  };
  return (async () => {
    vm.runInContext(dataJs, ctx, { filename: "data/atlas.js" });
    if (opts.start) ctx.MGA.start = opts.start;            // the data may name the field the atlas opens on
    else delete ctx.MGA.start;                             // the plain runs open on the whole atlas, whatever the real data names
    if (opts.stars) store.set("mga_stars", JSON.stringify(opts.stars));
    if (opts.recent) store.set("mga_recent", JSON.stringify(opts.recent));
    for (const [i, s] of scripts.entries()) vm.runInContext(s, ctx, { filename: `index.html#script${i}` });
    await drain();
    const M = ctx.__mga;
    if (!M) return fail(`${screen}: no test hook window.__mga`);
    if (byId.get("ver").textContent !== "v" + M.version) fail(`${screen}: the version chip says ${byId.get("ver").textContent}`);
    const D = M.data;
    const st = () => M.state();
    const fieldOf = k => D.papers.find(p => p.key === k).field;
    const within = (f, root) => !root || f === root || f.startsWith(root + "/");
    const refsOf = k => D.cites.filter(([a]) => a === k).map(([, b]) => b);
    const buildsOn = key => { const out = new Set(), q = [key]; while (q.length) { const k = q.pop(); for (const [a, b] of D.cites) if (b === k && a !== key && !out.has(a)) { out.add(a); q.push(a); } } return out; };
    // no prototype note and no talk of a pilot: the atlas holds every paper with its claims
    if (/prototype|pilot/i.test(html)) fail(`${screen}: the page still speaks of a prototype or a pilot`);
    if (!M.labels().length) fail(`${screen}: no names on the map`);
    if (opts.recent) return recentScenario(opts, { M, D, st, byId, drain, store, screen });
    if (opts.stars || opts.noStorage) return starScenario(opts, { M, D, st, byId, drain, store, screen });

    // light or dark: the system's (light in this stub) until the switch in the header picks one, which then
    // holds in this browser, also on the next visit (the script in <head> applies it before the first paint)
    {
      const theme = () => document.documentElement.attrs.get("data-theme");
      const btn = byId.get("themebtn");
      if (theme() !== "light" || store.has("mga_theme")) fail(`${screen}: the page does not start with the system's light or dark (${theme()})`);
      btn.fire("click");
      if (theme() !== "dark" || store.get("mga_theme") !== "dark" || btn.attrs.get("aria-pressed") !== "true") fail(`${screen}: the switch does not turn the page dark and keep the choice (${theme()}, ${store.get("mga_theme")})`);
      document.documentElement.setAttribute("data-theme", "light");
      vm.runInContext(scripts[0], ctx, { filename: "index.html#head" });
      if (theme() !== "dark") fail(`${screen}: a chosen dark does not hold on the next visit`);
      const was = location.search;
      location.search = "?t=light";
      vm.runInContext(scripts[0], ctx, { filename: "index.html#head" });
      if (theme() !== "light") fail(`${screen}: t=light in the address does not override a kept dark before the first paint`);
      location.search = was;
      document.documentElement.setAttribute("data-theme", "dark");
      btn.fire("click");
      if (theme() !== "light" || store.get("mga_theme") !== "light" || btn.attrs.get("aria-pressed") !== "false") fail(`${screen}: the switch does not turn the page light again (${theme()})`);
    }

    // the logo and the title are one real link to the page's own bare address
    {
      if (!/<a class="home" id="home" href="[^"]*"[^>]*>\s*<svg[\s\S]*?<\/svg>\s*<h1><span class="tfull">Mechano-Genomics Atlas<\/span><span class="tshort">Atlas<\/span><\/h1>\s*<\/a>/.test(html)) fail(`${screen}: the logo and the title are not one link with id home`);
      if (!/id="upbtn"/.test(html)) fail(`${screen}: no up button (↑) in the path row`);
      if (byId.get("home").attrs.get("href") !== location.pathname) fail(`${screen}: the home link does not lead to the page's own address (${byId.get("home").attrs.get("href")})`);
    }
    if (opts.start) return startScenario(opts.start, { M, D, st, byId, drain, ctx, store, location, screen, hist, setUrl });

    // the atlas opens as a field view: every paper, nothing at the centre, the oldest nearest it
    if (st().view.focus || st().view.root || M.frame().centre) fail(`${screen}: the atlas opens with ${JSON.stringify(st().view)}`);
    if (M.frame().nodes.size !== D.papers.length || M.frame().earlier) fail(`${screen}: the whole atlas does not show every paper on rings`);
    // the title above the disc: Mechano-Genomics for the whole atlas; shown on a phone on its side too, under the path
    const vt = byId.get("vtitle");
    if (vt.textContent !== "Mechano-Genomics") fail(`${screen}: the title of the whole atlas is ${vt.textContent}`);
    if (vt.hidden) fail(`${screen}: the title is ${vt.hidden ? "hidden" : "shown"}`);
    // a paper's dot grows with the papers citing it: the most cited is larger than an uncited one
    {
      const n = k => D.cites.filter(([, b]) => b === k).length;
      const byCites = [...D.papers].sort((x, y) => n(y.key) - n(x.key));
      const most = byCites[0].key, none = byCites[byCites.length - 1].key;
      const r = k => +byId.get("g-dots").children.find(g => g.attrs.get("data-id") === k).children[0].attrs.get("r");
      if (!(n(none) === 0 && r(most) > 2 * r(none))) fail(`${screen}: the dot of the most cited paper (${most}, r ${r(most)}) is not clearly larger than an uncited one (${none}, r ${r(none)})`);
    }
    // names stay inside the disc, clear of the field names on the rim (the selection and the centre may not)
    {
      const dsc = M.disc();
      const out = byId.get("g-chips").children.filter(g => g.attrs.get("display") !== "none" && !g.classList.contains("sel") && !g.classList.contains("ctr")).filter(g => {
        const [x, y] = (g.attrs.get("transform").match(/-?[\d.]+/g) || []).map(Number), w = +g.children[0].attrs.get("width");
        return [[x, y], [x + w, y], [x, y + 19], [x + w, y + 19]].some(([cx, cy]) => Math.hypot(cx - dsc.x, cy - dsc.y) > dsc.r);
      }).length;
      if (out) fail(`${screen}: ${out} names reach out of the disc`);
      // where dots overlap, the larger lies on top: the most cited paper is drawn after an uncited one
      const order = byId.get("g-dots").children.map(g => g.attrs.get("data-id"));
      const n = k => D.cites.filter(([, b]) => b === k).length, byN = [...D.papers].sort((x, y) => n(y.key) - n(x.key));
      if (!(order.indexOf(byN[0].key) > order.indexOf(byN[byN.length - 1].key))) fail(`${screen}: the most cited paper's dot lies under an uncited one`);
    }
    // small screens zoom by pinching: + and − are hidden there
    if (!/@media \(max-width:700px\),\(max-height:500px\)\{#zin,#zout\{display:none\}\}/.test(html)) fail(`${screen}: + and − are not hidden on small screens`);
    // a picture of the map: a camera button; the file named after the view, the foot line saying what it shows
    if (!byId.get("picbtn")) fail(`${screen}: no button to save a picture`);
    if (!/^mechano-genomics-atlas-\d{4}-\d{2}-\d{2}\.png$/.test(M.pictureName())) fail(`${screen}: the picture of the whole atlas is named ${M.pictureName()}`);
    if (M.pictureCaption() !== `Mechano-Genomics Atlas v${M.version}`) fail(`${screen}: the foot line of the whole atlas says ${M.pictureCaption()}`);

    // The click rules (no double clicks): a click on a dot selects its paper, a click on the selected one centres
    // it (it and all later work that builds on it, older only its references). A click on the background inside
    // the disc unselects; outside the disc it keeps the selection and goes up one level. A field opens by its name.
    // The browser aims pointerup at the map once the map has captured the pointer (0.1.0 lost the click).
    const mapEl = byId.get("map");
    const dotOf = key => byId.get("g-dots").children.find(g => g.attrs.get("data-id") === key)?.children[0];
    const press = (target, x = 200, y = 200) => {
      mapEl.fire("pointerdown", { target, pointerId: 1, clientX: x, clientY: y });
      mapEl.fire("pointerup", { target: mapEl, pointerId: 1, clientX: x, clientY: y });
    };
    const outside = () => press(mapEl, 2, H - 2);        // the corner of the map, well outside the disc
    const inside = () => { const d = M.disc(); press(mapEl, d.x, d.y); };   // the middle of the disc: no dot, no sector name
    const key = "mazumder2010prestressed";
    press(dotOf(key)); await drain();
    if (st().sel !== key || st().view.focus) fail(`${screen}: a click on a dot does not select its paper, or centres it (${JSON.stringify(st())})`);
    if (!byId.get("path").innerHTML.includes('data-act="unselect"')) fail(`${screen}: no × in the path to unselect`);
    // a phone on its side has too little height for the sheet: the details slide in from the right, as on a tablet
    if (screen === "sideways" && (body.classList.contains("phone") || !body.classList.contains("popen"))) fail(`sideways: selecting does not open the drawer (${body.classList.toString()})`);
    now += 1000;
    mapEl.fire("pointerover", { target: dotOf(key), pointerType: "mouse" });
    press(dotOf(key)); await drain();
    if (st().view.focus !== key || st().sel !== key || M.frame().centre !== key) fail(`${screen}: a second click on the selected paper does not centre it, selected (${JSON.stringify(st())})`);
    // a click on the centred, selected paper changes nothing
    const was = JSON.stringify(st());
    press(dotOf(key)); await drain();
    if (JSON.stringify(st()) !== was) fail(`${screen}: a click on the centred selection changes the view (${JSON.stringify(st())})`);
    // a click on the background inside the disc unselects; the centre stays; no highlights, no lines
    const lit = () => {
      const dots = byId.get("g-dots").children.flatMap(g => g.children).filter(d => d.classList && ["on", "sel", "rel", "hov"].some(c => d.classList.contains(c))).length;
      const chips = byId.get("g-chips").children.filter(g => ["sel", "rel", "hov"].some(c => g.classList.contains(c))).length;
      return { lines: byId.get("g-edges").children.length, dots, chips };
    };
    mapEl.fire("pointerover", { target: mapEl, pointerType: "mouse" });
    now += 1000;
    inside(); await drain();
    if (st().sel || st().view.focus !== key) fail(`${screen}: a click inside the disc does not just unselect (${JSON.stringify(st())})`);
    const cleared = lit();
    if (cleared.lines || cleared.dots || cleared.chips) fail(`${screen}: unselecting a paper leaves highlights (${JSON.stringify(cleared)})`);
    // in the whole atlas: select, then a click inside the disc (a sector, the middle) unselects and opens nothing
    M.fullAtlas(); await drain();
    now += 1000;
    press(dotOf(key)); await drain();
    now += 1000;
    inside(); await drain();
    if (st().sel || st().view.root || st().view.focus) fail(`${screen}: one click on the background does not just unselect (${JSON.stringify(st())})`);
    now += 1000;
    press(dotOf(key)); await drain();
    now += 1000;
    press(dotOf(key)); await drain();
    if (st().view.focus !== key || st().sel !== key || M.frame().centre !== key) fail(`${screen}: selecting, then clicking a dot again does not centre its paper (${JSON.stringify(st().view)})`);
    if (!M.pictureName().includes(key) || !/centred on Mazumder 2010/.test(M.pictureCaption())) fail(`${screen}: the picture of a centred paper: ${M.pictureName()}, ${M.pictureCaption()}`);
    // the × in the path is only beside a selection that is not centred: beside the centre it would read as "leave"
    if (byId.get("path").innerHTML.includes('data-act="unselect"')) fail(`${screen}: an × beside the centred paper in the path`);
    const builds = buildsOn(key), refs = refsOf(key);
    const shown = new Set(M.frame().nodes.keys());
    for (const k of builds) if (!shown.has(k)) fail(`${screen}: ${k} builds on ${key} but is not shown`);
    for (const k of shown) if (k !== key && !builds.has(k) && !refs.includes(k)) fail(`${screen}: ${k} is shown though it neither builds on ${key} nor is cited by it`);
    for (const [k, n] of M.frame().nodes) if (n.earlier && !refs.includes(k)) fail(`${screen}: ${k} is in the earlier band though ${key} does not cite it`);
    if (!/c=mazumder2010prestressed/.test(location.search)) fail(`${screen}: the address does not hold the centre (${location.search})`);
    // the bend shows the direction of dependence at both ends of every line: it leaves the earlier work
    // (the cause) outward and enters the later work (the dependent) from the inside
    const checkBends = label => {
      const seen = {}, bad = [];
      for (const p of byId.get("g-edges").children) {
        const cls = (p.attrs.get("class") || "").split(" ")[1];
        const [x0, y0, c0x, c0y, c1x, c1y, x1, y1] = (p.attrs.get("d").match(/-?[\d.]+/g) || []).map(Number);
        seen[cls] = (seen[cls] || 0) + 1;
        const leavesOut = Math.hypot(x0, y0) < 1 || (c0x - x0) * x0 + (c0y - y0) * y0 >= 0;
        const entersFromInside = Math.hypot(x1, y1) < 1 || (c1x - x1) * x1 + (c1y - y1) * y1 <= 0;
        if (!leavesOut || !entersFromInside) bad.push(cls);
        // toward later work further out, a line fans out at most a third of the radial distance at each
        // end, so it does not overshoot and double back; but at least a tenth of its length (FAN_MIN), so
        // that papers of nearly the same date still show which way it runs
        const r0 = Math.hypot(x0, y0), r1 = Math.hypot(x1, y1), dr = r1 - r0, chord = Math.hypot(x1 - x0, y1 - y0);
        const most = Math.max(dr / 3, 0.1 * chord) + 0.05, h0 = Math.hypot(c0x - x0, c0y - y0), h1 = Math.hypot(c1x - x1, c1y - y1);
        if (dr > 1 && r0 > 1 && (h0 > most || h1 > most)) bad.push(cls + " (fans out too far)");
        if (dr > 0 && r0 > 1 && r1 > 1 && h0 < 0.1 * chord - 0.05) bad.push(cls + " (no fan-out)");
      }
      if (bad.length) fail(`${screen}: ${bad.length} lines around ${label} do not leave the earlier work outward and enter the later from inside (${bad})`);
      return seen;
    };
    const paperLines = checkBends(key);
    if (!paperLines.out || !paperLines.in || paperLines.in2 || paperLines.out2) fail(`${screen}: at link depth 1 expected only references and citations around ${key}: ${JSON.stringify(paperLines)}`);
    // link depth 2: one step further, fainter
    M.setDepth(2); await drain();
    const lines2 = checkBends(key);
    if (!lines2.in2 || !lines2.out2) fail(`${screen}: at link depth 2 no lines one step further: ${JSON.stringify(lines2)}`);
    const fades = byId.get("g-edges").children.map(e => [(e.attrs.get("class") || "").split(" ")[1], +((e.attrs.get("style") || "").match(/opacity:([\d.]+)/) || [0, 1])[1]]);
    const maxOf = cls => Math.max(...fades.filter(f => f[0] === cls).map(f => f[1]));
    if (!(maxOf("in2") < maxOf("in"))) fail(`${screen}: the second step of lines is not fainter than the first`);
    // one step further only: the faded lines join the citers of its citers and the references of its references
    const citesIn = k => D.cites.filter(([, b]) => b === k).map(([a]) => a), citesOut = k => D.cites.filter(([a]) => a === k).map(([, b]) => b);
    const on = k => M.frame().nodes.has(k);
    const want2 = new Set();
    for (const a of citesIn(key)) for (const aa of citesIn(a)) if (aa !== key && on(a) && on(aa)) want2.add(aa + ">" + a);
    if (lines2.in2 !== want2.size) fail(`${screen}: ${lines2.in2} faded lines to citers of citers, expected ${want2.size} (one step only)`);
    // with the mouse on another paper, its lines show instead of the selection's
    const other = citesIn(key).find(on);
    const lineCount = () => byId.get("g-edges").children.length;
    const selLines = lineCount();
    mapEl.fire("pointerover", { target: dotOf(other), pointerType: "mouse" }); await drain();
    const hovered = checkBends(other);
    const card = byId.get("hovercard"), otherTitle = D.papers.find(pp => pp.key === other).title;
    if (card.hidden || !card.innerHTML.includes(otherTitle.slice(0, 30).replace(/&/g, "&amp;"))) fail(`${screen}: the card in the corner does not show the title of the hovered paper`);
    const direct = citesOut(other).filter(on).length + citesIn(other).filter(on).length;
    if ((hovered.out || 0) + (hovered.in || 0) !== direct) fail(`${screen}: hovering ${other} shows ${JSON.stringify(hovered)}, expected its ${direct} direct lines`);
    mapEl.fire("pointerover", { target: dotOf(other), pointerType: "touch" }); mapEl.fire("pointerleave", {}); await drain();
    if (lineCount() !== selLines) fail(`${screen}: leaving the hovered paper does not bring the selection's lines back (${lineCount()} vs ${selLines})`);
    M.setDepth(1); await drain();
    if (!card.hidden) fail(`${screen}: the hover card stays after the mouse leaves`);
    // on a phone, centring keeps the sheet compact, so the map stays usable
    if (screen === "phone" && body.dataset.sheet !== "peek") fail(`phone: centring a paper opens the sheet to ${body.dataset.sheet}`);
    // the link depth goes as far as the longest chain of the atlas, so that around the oldest paper, centred,
    // the lines reach every paper that builds on it, the furthest steps still visible
    {
      const steps = (start, next) => {
        let n = 0, front = [start];
        const seen = new Set(front);
        while (front.length) {       // rounds that draw a line, as computeHighlights walks
          const nxt = [], ys = front.flatMap(next);
          for (const y of ys) if (!seen.has(y)) { seen.add(y); nxt.push(y); }
          if (ys.length) n++;
          front = nxt;
        }
        return n;
      };
      const claimsOn = id => D.claims.filter(c => c.pre.some(q => q.id === id)).map(c => c.id);
      const longest = Math.max(1, ...D.papers.map(pp => steps(pp.key, citesIn)), ...D.claims.map(c => steps(c.id, claimsOn)));
      M.focus(D.centre); M.setDepth(99); await drain();
      if (st().depth !== longest) fail(`${screen}: the link depth stops at ${st().depth}, the longest chain of the atlas is ${longest} steps`);
      const reach = [D.centre, ...buildsOn(D.centre)];
      const want = reach.reduce((s, x) => s + citesIn(x).filter(on).length, 0);
      const deepLines = checkBends(D.centre);
      const got = Object.entries(deepLines).filter(([c]) => c === "in" || c === "in2").reduce((s, [, v]) => s + v, 0);
      if (got !== want) fail(`${screen}: at the full link depth ${got} lines join the papers building on ${D.centre}, expected ${want}`);
      const ops = byId.get("g-edges").children.map(e => +((e.attrs.get("style") || "").match(/opacity:([\d.]+)/) || [0, NaN])[1]);
      if (ops.some(o => !(o >= 0.2))) fail(`${screen}: some lines at the full link depth are invisible (opacity ${Math.min(...ops)})`);
      M.setDepth(1); M.focus(key); await drain();
    }

    // up: from the paper to its field, where it stays selected (on the rings: it belongs to the field)
    M.up(); await drain();
    if (st().view.focus || st().view.root !== fieldOf(key) || st().sel !== key) fail(`${screen}: up from a paper: ${JSON.stringify(st())}`);
    if (!/s=mazumder2010prestressed/.test(location.search)) fail(`${screen}: the selection is not in the address (${location.search})`);
    if (M.frame().nodes.get(key)?.outside) fail(`${screen}: a paper of the field is put outside it`);
    // a field it does not belong to: it stays selected, in the band marked outside the field
    M.drill("mechanotransduction"); await drain();
    {   // the long name on a desktop, the short one (fields.yaml) on a phone, upright or on its side
      const fd = D.fields.find(f => f.id === "mechanotransduction"), want = screen === "desktop" ? fd.label : fd.short;
      if (byId.get("vtitle").textContent !== want) fail(`${screen}: the title of a field is not its ${screen === "desktop" ? "full" : "short"} name (${byId.get("vtitle").textContent})`);
    }
    if (st().sel !== key || !M.frame().nodes.get(key)?.outside || !M.frame().earlier) fail(`${screen}: a selected paper of another field is not in the band: ${JSON.stringify(st())}`);
    // a second click on it there centres it again
    now += 1000;
    press(dotOf(key)); await drain();
    if (st().view.focus !== key) fail(`${screen}: a click on the selection in the band does not centre it (${JSON.stringify(st().view)})`);
    // with a paper centred, a click on the band is a click inside the disc: it unselects, it goes nowhere
    if (!/<circle id="earlier"[^>]*data-earlier/.test(html)) fail(`${screen}: the band #earlier has no data-earlier`);
    byId.get("earlier").setAttribute("data-earlier", "");
    now += 1000;
    press(byId.get("earlier")); await drain();
    if (st().view.focus !== key || st().sel) fail(`${screen}: a click on the band of a centred paper does not just unselect (${JSON.stringify(st())})`);
    M.select(key); await drain();
    // a click outside the disc goes up one level and keeps the selection: from the centred paper to its field,
    // then to the parent, at last to the whole atlas, where it does nothing
    now += 1000;
    outside(); await drain();
    if (st().view.focus || st().view.root !== fieldOf(key) || st().sel !== key) fail(`${screen}: a click outside the disc of a centred paper does not go to its field with it selected (${JSON.stringify(st())})`);
    now += 1000;
    outside(); await drain();
    if (st().view.root !== fieldOf(key).split("/").slice(0, -1).join("/") || st().sel !== key) fail(`${screen}: a click outside the disc of a field does not go to its parent, the selection kept (${JSON.stringify(st())})`);
    while (st().view.root) { now += 1000; outside(); await drain(); }
    const top = JSON.stringify(st());
    now += 1000;
    outside(); await drain();
    if (JSON.stringify(st()) !== top || st().sel !== key) fail(`${screen}: a click outside the disc of the whole atlas changes something (${JSON.stringify(st())})`);
    // a centred claim: outside goes to its paper, the claim kept where it is shown; back returns
    {
      const cc = D.claims.find(c => c.pre.length);
      M.focus(cc.id); await drain();
      now += 1000;
      outside(); await drain();
      if (st().view.focus !== cc.paper) fail(`${screen}: a click outside the disc of a centred claim does not go to its paper (${JSON.stringify(st().view)})`);
      ctx.history.back(); await drain();
      if (st().view.focus !== cc.id) fail(`${screen}: back from the outside click does not return to the claim (${JSON.stringify(st().view)})`);
      M.fullAtlas(); M.setMode("papers"); await drain();
    }
    // a click inside a sector only unselects; it does not open the field
    M.fullAtlas(); M.select(key); await drain();
    const sector = byId.get("g-sectors").children[0], wedge = sector && sector.children[0];
    now += 1000;
    press(wedge); await drain();
    if (st().view.root || st().sel) fail(`${screen}: one click inside a sector should only unselect (${JSON.stringify(st())})`);
    M.select(key); await drain();
    now += 1000;
    press(wedge); press(wedge); await drain();
    if (st().view.root || st().view.focus || st().sel) fail(`${screen}: clicking a sector opens it, or centres something (${JSON.stringify(st())})`);
    M.fullAtlas(); await drain();
    // a field's name on the rim opens that field; the selection stays
    const label = byId.get("g-flabels").children.find(e => e.attrs.get("data-flabel") === "nucleus");
    if (!label) fail(`${screen}: no name of the field nucleus on the rim`);
    else { press(label); await drain(); if (st().view.root !== "nucleus" || st().view.focus) fail(`${screen}: a click on a field's name does not open it (${JSON.stringify(st().view)})`); }
    // nothing selected: the × in the path clears it, the field stays
    M.select(null); await drain();
    if (st().sel || st().view.root !== "nucleus") fail(`${screen}: clearing the selection: ${JSON.stringify(st())}`);
    // up from a field goes to its parent; back returns
    M.drill("nucleus/prestress"); await drain();
    M.up(); await drain();
    if (st().view.root !== "nucleus") fail(`${screen}: up from a sub-field`);
    ctx.history.back(); await drain();
    if (st().view.root !== "nucleus/prestress") fail(`${screen}: back: ${JSON.stringify(st().view)}`);
    M.fullAtlas(); await drain();

    // claims: a centred claim shows the claims that build on it, and in the band those it builds on
    const C = new Map(D.claims.map(c => [c.id, c]));
    const chained = D.claims.find(c => c.pre.length && D.claims.some(d => d.pre.some(q => q.id === c.id)));
    M.focus(chained.id); await drain();
    if (st().mode !== "claims" || st().view.focus !== chained.id) fail(`${screen}: centring a claim: ${JSON.stringify(st())}`);
    const later = new Set(), q = [chained.id];
    while (q.length) { const x = q.pop(); for (const d of D.claims) if (d.pre.some(p => p.id === x) && !later.has(d.id)) { later.add(d.id); q.push(d.id); } }
    const shownClaims = new Set(M.frame().claims.keys());
    for (const id of later) if (!shownClaims.has(id)) fail(`${screen}: claim ${id} builds on ${chained.id} but is not shown`);
    for (const pq of chained.pre) if (!shownClaims.has(pq.id)) fail(`${screen}: claim ${pq.id}, which ${chained.id} builds on, is not shown`);
    const claimLines = checkBends(chained.id);
    if (!claimLines.pre || !claimLines.post) fail(`${screen}: expected prerequisites and later claims: ${JSON.stringify(claimLines)}`);
    M.up(); await drain();
    if (st().view.focus !== chained.paper) fail(`${screen}: up from a claim goes to its paper (${JSON.stringify(st().view)})`);
    M.setLevel("chromatin"); await drain();
    if (!/lv=chromatin/.test(location.search)) fail(`${screen}: the level is not in the address`);
    M.setLevel(null); M.setMode("papers"); await drain();
    for (const f of D.fields) { M.drill(f.id); await drain(); if (st().view.root !== f.id) fail(`${screen}: opening ${f.id}`); }
    M.select(null); M.fullAtlas(); await drain();

    // the address round trip
    M.focus("jain2013modular"); await drain();
    const back = M.readUrl();
    if (back.view.focus !== st().view.focus || back.mode !== st().mode) fail(`${screen}: the address does not read back (${st().query})`);
    M.up(); await drain();
    const back2 = M.readUrl();
    if (back2.view.root !== st().view.root || back2.view.sel !== st().sel) fail(`${screen}: the address of a field with a selection does not read back (${st().query})`);
    M.select(null); M.fullAtlas(); await drain();
    // settings (papers or claims, map or list, link depth, light or dark): kept in this browser, always in the
    // address (light or dark once chosen), and the address overrides what the browser keeps
    {
      M.setMode("claims"); M.setList(true); M.setDepth(3); await drain();
      if (store.get("mga_mode") !== "claims" || store.get("mga_list") !== "list" || store.get("mga_depth") !== "3") fail(`${screen}: the settings are not kept (${[...store].join(" ")})`);
      if (!/v=claims/.test(location.search) || !/m=list/.test(location.search) || !/d=3/.test(location.search)) fail(`${screen}: the settings are not in the address (${location.search})`);
      location.search = "";
      const plain = M.readUrl();
      if (plain.mode !== "claims" || !plain.list || plain.depth) fail(`${screen}: an address without settings does not fall back to the kept ones (${JSON.stringify(plain)})`);
      location.search = "?v=papers&m=map&d=2&t=dark";
      const over = M.readUrl();
      if (over.mode !== "papers" || over.list || over.depth !== 2 || over.theme !== "dark") fail(`${screen}: the address does not override the kept settings (${JSON.stringify(over)})`);
      // the link button writes every setting out, so the link opens the same for anyone
      let copied = "";
      ctx.navigator.clipboard.writeText = u => { copied = u; return Promise.resolve(); };
      M.setMode("papers"); M.setList(false); M.setDepth(1); await drain();
      byId.get("linkbtn").fire("click"); await drain();
      if (!/v=papers/.test(copied) || !/m=map/.test(copied) || !/d=1/.test(copied) || !/t=(light|dark)/.test(copied)) fail(`${screen}: the copied link does not carry every setting (${copied})`);
      if (!/v=papers/.test(location.search) || !/m=map/.test(location.search) || !/d=1/.test(location.search)) fail(`${screen}: the address leaves out settings at their start values, so a reload would lose an override (${location.search})`);
    }
    // list and search
    M.setList(true); await drain();
    if (!byId.get("list").innerHTML.includes("rowbtn")) fail(`${screen}: the list is empty`);
    // its order: dates newest first at the start; the arrow turns it round; kept, and in the address
    {
      const rows = () => [...byId.get("list").innerHTML.matchAll(/class="rowbtn" data-id="([^"]+)"/g)].map(m => D.papers.find(pp => pp.key === m[1]));
      const years = () => rows().map(pp => pp.year);
      let ys = years();
      if (st().order !== "date-desc" || ys[0] < ys[ys.length - 1]) fail(`${screen}: the list does not start newest first (${st().order}: ${ys[0]}…${ys[ys.length - 1]})`);
      const arrow = () => byId.get("list").innerHTML.match(/data-sortdir[^>]*aria-label="([^"]+)"/);
      if (!arrow() || !/Newest first/.test(arrow()[1])) fail(`${screen}: no arrow that says the order (${arrow() && arrow()[1]})`);
      M.setSort("date", "asc"); await drain();
      ys = years();
      if (ys[0] > ys[ys.length - 1] || store.get("mga_sort") !== "date-asc" || !/o=date-asc/.test(location.search)) fail(`${screen}: turning the order round (${ys[0]}…${ys[ys.length - 1]}, ${store.get("mga_sort")}, ${location.search})`);
      M.setSort("author"); await drain();
      const names = rows().map(pp => pp.first);
      if (st().order !== "author-asc" || names[0].localeCompare(names[names.length - 1]) > 0) fail(`${screen}: by author does not start A to Z (${st().order}: ${names[0]}…${names[names.length - 1]})`);
      M.setSort("date"); await drain();
      if (st().order !== "date-desc") fail(`${screen}: back to the date, the list does not start newest first again`);
      if (!byId.get("vtitle").hidden) fail(`${screen}: the title above the disc shows over the list`);
    }
    M.setMode("claims"); await drain();
    if (!byId.get("list").innerHTML.includes("rowbtn")) fail(`${screen}: the list of claims is empty`);
    M.setMode("papers"); M.setList(false); await drain();
    for (const term of ["mazumder", "2013", "chromatin", "Shivashankar 1997"]) if (!M.search(term).length) fail(`${screen}: search finds nothing for "${term}"`);
    if (M.search("zzzzqqq").length) fail(`${screen}: search finds something for nonsense`);
    // keys: the cursor, and Enter centres what it is on
    M.moveCursor(1); M.moveCursor(1); await drain();
    mapEl.fire("keydown", { key: "Enter" }); await drain();
    if (!st().sel || st().view.focus) fail(`${screen}: Enter does not select the paper under the cursor`);
    document.fire("keydown", { key: "c" }); await drain();
    if (st().view.focus !== st().sel) fail(`${screen}: C does not centre the selected paper`);
    for (const k of ["+", "-", "0", "v", "v", "l", "l", "u", "Escape", "Escape"]) { document.fire("keydown", { key: k }); await drain(); }
    // every help entry opens, and every data-help target of the page exists
    const targets = M.helpTargets();
    for (const t of targets) { M.openHelp(t); await drain(); }
    M.openHelp("changelog"); await drain();
    const after = M.helpTargets();
    const vEntry = M.version.replace(/[^\w.-]/g, "");
    if (!after.includes("changelog/" + vEntry)) fail(`${screen}: the changelog has no entry for ${M.version}`);
    M.closeHelp();
    const topics = new Set(after.map(t => t.split("/")[0]));
    for (const m of html.matchAll(/data-help="([^"$]*)"/g)) {
      const t = m[1];
      if (t && !after.includes(t) && !topics.has(t)) fail(`${screen}: data-help="${t}" has no help entry`);
    }
    for (const m of html.matchAll(/hl\("([^"]+)"/g)) if (!after.includes(m[1])) fail(`${screen}: link to help ${m[1]} has no entry`);
    // browsing in the panel: each step made there can be undone with the panel's back link (or ‹ and the
    // browser's back); a selection on the map makes no such step
    {
      const pb = byId.get("pbody"), A = "mazumder2010prestressed";
      const panelClick = (act, id) => { const t = new El("button"); t.setAttribute("data-act", act); if (id) t.setAttribute("data-id", id); pb.fire("click", { target: t }); };
      const cites = D.cites.filter(([, b]) => b === A).map(([a]) => a), [B, Cc] = cites;
      M.fullAtlas(); await drain();
      M.select(A); await drain();
      if (/data-act="back"/.test(pb.innerHTML)) fail(`${screen}: a back link before any step in the panel`);
      pb.scrollTop = 345;                    // read down the panel, then follow a link in it
      panelClick("select", B); await drain();
      if (pb.scrollTop !== 0) fail(`${screen}: the panel of the next step does not open at its top`);
      if (st().sel !== B || !(ctx.history.state && ctx.history.state.from === A) || !pb.innerHTML.includes('data-act="back"')) fail(`${screen}: a step in the panel to ${B} offers no way back to ${A} (${JSON.stringify(ctx.history.state)})`);
      panelClick("select", Cc); await drain();
      panelClick("back"); await drain();
      if (st().sel !== B || ctx.history.state.from !== A) fail(`${screen}: back from ${Cc} does not return to ${B} (${st().sel})`);
      panelClick("back"); await drain();
      if (st().sel !== A || /data-act="back"/.test(pb.innerHTML)) fail(`${screen}: back twice does not return to ${A}, the start (${st().sel})`);
      if (pb.scrollTop !== 345) fail(`${screen}: back, the panel is not scrolled to where it was left (${pb.scrollTop})`);
      M.select(null); await drain();
    }
    // the details in groups: closed by default (the claims open for one or two), a row of links, header buttons
    // that open and close, jumps that open, Expand/Collapse all, a long list capped, the choice of a header kept
    {
      const pb = byId.get("pbody");
      const gClick = (act, g) => { const t = new El("button"); t.setAttribute("data-act", act); if (g) t.setAttribute("data-g", g); pb.fire("click", { target: t }); };
      const per = new Map(); for (const c of D.claims) per.set(c.paper, (per.get(c.paper) || 0) + 1);
      const MANY = [...per].find(([k, n]) => n >= 3 && !D.papers.find(x => x.key === k).figures && D.cites.some(([a, b]) => a === k || b === k))[0], ONE = [...per].find(([, n]) => n === 1)[0], LONG = "thomson1955pigment";
      store.delete("mga_groups");
      M.fullAtlas(); await drain();
      M.select(MANY); await drain();
      let g = M.groups(), h = pb.innerHTML;
      if (!g || g.kind !== "paper" || g.id !== MANY || g.open.claims !== false) fail(`${screen}: the claims of ${MANY} (${per.get(MANY)}) do not start closed (${JSON.stringify(g)})`);
      const iNav = h.indexOf('<nav class="gnav"'), iGrp = h.indexOf('<section class="grp"');
      if (iNav < 0 || (h.match(/<nav class="gnav"/g) || []).length !== 1) fail(`${screen}: ${MANY} has not exactly one row of links`);
      else if (!(h.indexOf("<h2>") < h.indexOf('<div class="links">') && h.indexOf('<div class="links">') < iNav && iNav < iGrp)) fail(`${screen}: the row of links is not between the always-visible block and the groups`);
      if (!new RegExp(`class="gtoggle" data-act="gtoggle" data-g="claims" id="gh-claims" aria-expanded="false" aria-controls="gb-claims"><span class="gcaret" aria-hidden="true">▸</span><span>Claims \\(${per.get(MANY)}\\)`).test(h)) fail(`${screen}: the Claims header of ${MANY} lacks its button, state or count`);
      if (!/id="gb-claims"[^>]*hidden/.test(h)) fail(`${screen}: the closed claims of ${MANY} are not hidden`);
      if (!new RegExp(`class="gjump" data-act="gjump" data-g="claims"[^>]*><span class="gc" aria-hidden="true">▸</span>Claims <span class="gn">${per.get(MANY)}</span>`).test(h)) fail(`${screen}: the row of links lacks Claims with its count`);
      if (/<h3>(Claims|Building on it|What it builds on)/.test(h)) fail(`${screen}: an old, non-collapsible heading is still in the panel`);
      gClick("gtoggle", "claims");
      g = M.groups();
      if (g.open.claims !== true || JSON.parse(store.get("mga_groups"))["paper.claims"] !== true) fail(`${screen}: a click on the Claims header does not open it and keep the choice (${JSON.stringify(g)}, ${store.get("mga_groups")})`);
      M.select(null); await drain(); M.select(MANY); await drain();
      if (M.groups().open.claims !== true) fail(`${screen}: the opened Claims is not kept for the next time`);
      M.select(ONE); await drain();
      if (M.groups().open.claims !== true || JSON.parse(store.get("mga_groups"))["paper.claims"] !== true) fail(`${screen}: the kept choice does not apply to another paper`);
      store.delete("mga_groups"); M.select(null); await drain(); M.select(ONE); await drain();
      if (M.groups().open.claims !== true) fail(`${screen}: the claim of ${ONE} (one claim) does not start open`);
      if (pb.innerHTML.includes('class="gnav"') && Object.keys(M.groups().open).length < 2) fail(`${screen}: a row of links over a single group`);
      // jumps and Expand all are for this panel only
      store.delete("mga_groups"); M.select(null); await drain();
      M.select(LONG); await drain();
      g = M.groups();
      if (g.open.later !== false) fail(`${screen}: Building on it of ${LONG} does not start closed`);
      gClick("gjump", "later");
      if (M.groups().open.later !== true || store.has("mga_groups")) fail(`${screen}: a jump does not open its group, or it was kept (${store.get("mga_groups")})`);
      if (!pb.innerHTML.includes('class="gjump" data-act="gjump" data-g="later"')) fail(`${screen}: no jump to Building on it`);
      const lis = () => (pb.innerHTML.match(/<ul class="plist later">[\s\S]*?<\/ul>/g) || []).join("").split("<li>").length - 1;
      if (lis() !== 20 || !/data-act="gmore" data-g="later"[^>]*>Show all \d+</.test(pb.innerHTML)) fail(`${screen}: a long list of later papers is not capped at 20 with Show all (${lis()})`);
      gClick("gmore", "later");
      if (lis() <= 20 || /data-act="gmore"/.test(pb.innerHTML) || M.groups().open.later !== true) fail(`${screen}: Show all does not show all (${lis()})`);
      gClick("gall");                          // every group is open now (the claim of this paper opens by itself): this closes all
      if (Object.values(M.groups().open).some(Boolean)) fail(`${screen}: Collapse all leaves a group open (${JSON.stringify(M.groups().open)})`);
      gClick("gall");
      if (!Object.values(M.groups().open).every(Boolean)) fail(`${screen}: Expand all leaves a group closed (${JSON.stringify(M.groups().open)})`);
      if (store.has("mga_groups")) fail(`${screen}: Expand/Collapse all was kept (${store.get("mga_groups")})`);
      // a claim panel; the panel of a node with no groups has no row
      const CL = D.claims.find(c => c.pre.length && D.claims.some(d => d.pre.some(q => q.id === c.id)));
      M.select(CL.id); await drain();
      g = M.groups();
      if (!g || g.kind !== "claim" || g.id !== CL.id || g.open.depends !== false || g.open.later !== false) fail(`${screen}: the claim panel of ${CL.id} does not start closed (${JSON.stringify(g)})`);
      if (!/<section class="grp" data-g="depends">/.test(pb.innerHTML) || !/<article class="claim/.test(pb.innerHTML)) fail(`${screen}: the claim panel of ${CL.id} lacks its card or its groups`);
      gClick("gtoggle", "depends");
      if (M.groups().open.depends !== true || JSON.parse(store.get("mga_groups"))["claim.depends"] !== true) fail(`${screen}: a toggle in a claim panel is not kept as a claim preference (${store.get("mga_groups")})`);
      store.delete("mga_groups"); M.select(null); await drain();
      store.set("mga_groups", "not json"); M.select([...per].filter(([k, n]) => n >= 3 && k !== MANY)[0][0]); await drain();     // a paper this panel has not been given a state for
      if (M.groups().open.claims !== false) fail(`${screen}: a broken stored choice breaks the groups`);
      store.delete("mga_groups"); M.select(null); await drain();
    }
    // works outside the atlas: opened in the panel only (builds on, background), never on the map, with a way back
    {
      const pb = byId.get("pbody");
      const panelClick = (act, id) => { const t = new El("button"); t.setAttribute("data-act", act); if (id) t.setAttribute("data-id", id); pb.fire("click", { target: t }); };
      const LIAO = "liao2026chromatin", NAK = "nakao1997smad", BR = "braunger2024aging", FL = "fleischer2018transcriptome";
      const extIds = D.external.flatMap(e => [e.key, ...e.claims.map(c => c.id)]);
      const drawn = new Set(D.papers.map(q => q.key));
      if (D.external.some(e => drawn.has(e.key))) fail(`${screen}: an external paper is also drawn`);
      const nodes = M.layout({ root: null, focus: null }, "papers").nodes;
      if (D.external.some(e => nodes.has(e.key))) fail(`${screen}: an external paper is a node of the map`);
      // background that names a paper or claim of the atlas (since NE-21 nothing is outside it): a button that selects the node
      M.fullAtlas(); await drain();
      M.select(LIAO); await drain();
      if (!/Background \(\d+\)/.test(pb.innerHTML) || /Builds on, outside the atlas/.test(pb.innerHTML) || !pb.innerHTML.includes(`data-act="select" data-id="${NAK}"`) || pb.innerHTML.includes('data-act="ext"')) fail(`${screen}: the panel of ${LIAO} lacks its background section of atlas papers (or opens one as an outside entry)`);
      panelClick("select", NAK); await drain();
      if (st().sel !== NAK || st().ext) fail(`${screen}: a background paper does not select its node (${st().sel}, ${st().ext})`);
      M.select("liao2026chromatin.3"); await drain();
      if (!/<section class="grp" data-g="background">/.test(pb.innerHTML) || !pb.innerHTML.includes(`data-act="select" data-id="${NAK}.1"`)) fail(`${screen}: the claim card lacks its background claim of the atlas`);
      panelClick("select", `${NAK}.1`); await drain();
      if (st().sel !== `${NAK}.1`) fail(`${screen}: a background claim does not select its node (${st().sel})`);
      M.select(`braunger2024aging.1`); await drain();
      if (!pb.innerHTML.includes(`data-id="${FL}.1"`) || pb.innerHTML.includes("outside the atlas")) fail(`${screen}: braunger2024aging.1 does not build on ${FL}.1 as a claim of the atlas`);
      if (D.external.length) {
        M.fullAtlas(); await drain();
        M.select(LIAO); await drain();
        if (!/Background \(\d+\)/.test(pb.innerHTML) || /Builds on, outside the atlas/.test(pb.innerHTML) || !pb.innerHTML.includes(`data-act="ext" data-id="${NAK}"`)) fail(`${screen}: the panel of ${LIAO} lacks its background section (or shows one as a citation)`);
        pb.scrollTop = 211;
        panelClick("ext", NAK); await drain();
        if (st().ext !== NAK || st().sel !== LIAO) fail(`${screen}: opening ${NAK} changed the selection on the map (${st().sel}, ${st().ext})`);
        if (!st().query.includes(`x=${NAK}`) || ctx.history.state.from !== LIAO || !pb.innerHTML.includes('data-act="back"') || !pb.innerHTML.includes("outside the atlas")) fail(`${screen}: the entry of ${NAK} lacks its address, back link or mark`);
        if (!pb.innerHTML.includes('data-act="select" data-id="liao2026chromatin.3"') || !pb.innerHTML.includes("Background to (")) fail(`${screen}: the entry of ${NAK} does not name the atlas claims it is background to`);
        panelClick("ext", `${NAK}.1`); await drain();
        if (st().ext !== `${NAK}.1` || !pb.innerHTML.includes(`Claim ${/Nakao 1997a/.test(pb.innerHTML) ? "Nakao 1997a" : "Nakao 1997"} · 1`)) fail(`${screen}: the outside claim ${NAK}.1 does not open`);
        panelClick("select", "liao2026chromatin.3"); await drain();
        if (st().sel !== "liao2026chromatin.3" || st().ext || st().query.includes("x=") || ctx.history.state.from !== `${NAK}.1`) fail(`${screen}: from an outside entry to a claim of the atlas (${st().sel}, ${st().ext})`);
        if (!pb.innerHTML.includes("Background, not cited by it")) fail(`${screen}: the claim card lacks its background list`);
        panelClick("back"); await drain();
        if (st().ext !== `${NAK}.1`) fail(`${screen}: back from the claim does not return to the outside entry (${st().ext})`);
        panelClick("back"); await drain();
        if (st().ext !== NAK || st().sel !== LIAO) fail(`${screen}: back to ${NAK} (${st().ext}, ${st().sel})`);
        if (pb.scrollTop !== 0) fail(`${screen}: the outside entry opens scrolled (${pb.scrollTop})`);
        panelClick("xclose"); await drain();
        if (st().ext || st().sel !== LIAO || pb.scrollTop !== 211 || st().query.includes("x=")) fail(`${screen}: closing the entry does not return to ${LIAO} as it was (${st().ext}, ${st().sel}, ${pb.scrollTop})`);
        // a citation is marked differently from background, and its entry lists who cites it
        M.select(`${BR}.1`); await drain();
        if (!pb.innerHTML.includes("Builds on, outside the atlas") || !pb.innerHTML.includes("not on the map") || /class="btag"/.test(pb.innerHTML)) fail(`${screen}: ${BR}.1 shows its outside citation wrongly`);
        panelClick("ext", FL); await drain();
        if (!pb.innerHTML.includes("Built on by, in the atlas") || !pb.innerHTML.includes(`data-id="${BR}.1"`) || !pb.innerHTML.includes('data-id="lee2020modules.1"')) fail(`${screen}: the entry of ${FL} does not list who builds on it`);
        panelClick("ext", `${FL}.1`); await drain();           // its claim: the citations of the paper as a whole are listed there too
        if (!pb.innerHTML.includes("the paper as a whole")) fail(`${screen}: the outside claim ${FL}.1 does not list the citations of its paper`);
        panelClick("back"); await drain();
        document.fire("keydown", { key: "Escape" }); await drain();
        if (st().ext || st().sel !== `${BR}.1`) fail(`${screen}: Escape does not close the outside entry (${st().ext}, ${st().sel})`);
        // an address with an entry opens it; an unknown one is ignored; a selection on the map closes it
        location.search = `?x=${NAK}&v=papers&m=map`;
        if (M.readUrl().ext !== NAK) fail(`${screen}: the address x=${NAK} is not read`);
        location.search = "?x=nobody1999nothing";
        if (M.readUrl().ext !== null) fail(`${screen}: an unknown x= is not ignored`);
        location.search = "";
        M.select(LIAO); await drain();
        M.showExternal(NAK); await drain();
        M.select(LIAO); await drain();
        if (st().ext) fail(`${screen}: selecting on the map leaves the outside entry open`);
        // every outside entry renders (the stub fails on "undefined" or NaN), and none is on the map
        for (const id of extIds) { M.showExternal(id); await drain(); if (st().ext !== id) fail(`${screen}: ${id} does not open`); }
      }
      M.select(null); await drain();
    }
    // the chain drawing of a claim: the label of its arrow sits clear of the arrow, its baseline above the
    // arrow's apex by half the stroke, the descenders and a pixel of gap
    if (screen === "desktop") {
      let tight = 0;
      for (const c of D.claims) {
        if (!c.model || c.model.measures) continue;
        M.focus(c.id);
        const svg = (byId.get("pbody").innerHTML.match(/<svg viewBox="[^"]*" role="img"[\s\S]*?<\/svg>/) || [""])[0];
        const d = (svg.match(/class="arr" d="([^"]+)"/) || [])[1], ly = +(svg.match(/class="eff" x="[^"]+" y="([-\d.]+)"/) || [])[1];
        if (!d) { tight++; continue; }
        const n = d.match(/-?[\d.]+/g).map(Number);
        const apex = d.includes("Q") ? (n[1] + n[3]) / 2 : (2 * n[1] + 6 * n[3]) / 8;   // quadratic or cubic (a loop)
        if (!(ly <= apex - 3.8)) tight++;
      }
      if (tight) fail(`desktop: ${tight} claim drawings put the arrow's label on the arrow`);
    }
    // the lists in the panel run outward in time: what a paper or claim builds on newest first, what builds
    // on it (class later) oldest first
    if (screen === "desktop") {
      const yearOf = id => { const c = D.claims.find(x => x.id === id) || D.external.flatMap(e => e.claims).find(x => x.id === id); return [...D.papers, ...D.external].find(pp => pp.key === (c ? c.paper : id)).year; };
      let rising = [];
      for (const id of [...D.papers.map(pp => pp.key), ...D.claims.map(c => c.id)]) {
        M.focus(id);
        for (const [ul, later] of byId.get("pbody").innerHTML.matchAll(/<ul class="(?:plist|refs)( later)?">[\s\S]*?<\/ul>/g)) {
          const ys = [...ul.matchAll(/data-id="([^"]+)"/g)].map(m => yearOf(m[1]));
          if (ys.some((y, i) => i && (later ? y < ys[i - 1] : y > ys[i - 1]))) rising.push(id);
        }
      }
      if (rising.length) fail(`desktop: lists in the panel of ${rising.length} papers or claims do not run outward in time (e.g. ${rising[0]})`);
    }
    // every paper and claim, centred, renders its panel
    // the reset link: a plain click puts everything back as on a fresh visit; other clicks are the browser's own
    {
      const home = byId.get("home");
      const plain = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
      const key = "mazumder2010prestressed";
      const dirty = async () => {
        M.setMode("claims"); M.setList(true); M.setDepth(3); M.setSort("title"); M.setLevel("chromatin");
        byId.get("themebtn").fire("click"); await drain();
        if (D.external.length) { M.showExternal(D.external[0].key); await drain(); }
        M.setList(false); M.select(key); M.drill("nucleus"); await drain();
        document.fire("keydown", { key: "?" });
      };
      await dirty(); await drain();
      if (!store.has("mga_theme") || !store.has("mga_mode")) fail(`${screen}: the reset test did not make settings to clear`);
      // with a modifier or the middle button the link is left alone: not prevented, nothing reset, so the browser opens it in a new tab
      for (const mod of [{ button: 1 }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }]) {
        let prevented = false;
        const before = JSON.stringify(st()) + store.size;
        home.fire("click", { ...plain, ...mod, preventDefault() { prevented = true; } }); await drain();
        if (prevented || JSON.stringify(st()) + store.size !== before) fail(`${screen}: the home link with ${JSON.stringify(mod)} is not left to the browser`);
      }
      let prevented = false;
      const histLen = hist.length;
      home.fire("click", { ...plain, preventDefault() { prevented = true; } }); await drain();
      if (!prevented) fail(`${screen}: a plain click on the home link is not taken over`);
      const r = st();
      if (r.sel || r.ext || r.view.root || r.view.focus || r.mode !== "papers" || r.list || r.level || r.depth !== 1 || r.order !== "date-desc" || r.z.k !== 1 || r.z.px || r.z.py) fail(`${screen}: the reset leaves the state ${JSON.stringify(r)}`);
      for (const k of ["mga_mode", "mga_list", "mga_sort", "mga_depth", "mga_theme"]) if (store.has(k)) fail(`${screen}: the reset keeps the setting ${k}`);
      if (document.documentElement.attrs.get("data-theme") !== "light" || byId.get("themebtn").attrs.get("aria-pressed") !== "false") fail(`${screen}: after the reset the theme does not follow the system (${document.documentElement.attrs.get("data-theme")})`);
      if (location.search !== "?v=papers&m=map&d=1") fail(`${screen}: after the reset the address is ${location.search}`);
      if (hist.length !== histLen + 1) fail(`${screen}: the reset does not add one history step`);
      if (!/Back at the start/.test(byId.get("live")?.textContent || "")) fail(`${screen}: the reset is not announced`);
      if (byId.get("help").open || byId.get("q").value) fail(`${screen}: the reset leaves help or the search open`);
      if (!/home/.test(JSON.stringify(M.helpTargets()))) fail(`${screen}: no help entry for the home link`);
      ctx.history.back(); await drain();
      if (!st().view.root && !st().sel) fail(`${screen}: back from the reset does not return to where it was`);
      // at the start already: a click only keeps the start (no step is added)
      M.select(null); M.fullAtlas(); await drain(); home.fire("click", { ...plain, preventDefault() {} }); await drain();
      const n = hist.length;
      home.fire("click", { ...plain, preventDefault() {} }); await drain();
      if (hist.length !== n || st().view.root || st().sel) fail(`${screen}: a reset at the start adds a step or moves (${hist.length} ${n})`);
      M.fullAtlas(); await drain();
    }
    // figures: an image only under an allowed licence (CC BY, CC BY-SA, CC0, not third-party), any other figure a
    // link card: the heading opens the publisher in a new tab (no preview); help explains why; one figure once per panel;
    // the lightbox (images only) closes by Esc, a click outside the image, its close button and the browser's back
    {
      const ALLOWED = ["cc-by", "cc-by-sa", "cc0", "public-domain", "cc-by-nc", "cc-by-nc-sa", "cc-by-nc-nd", "cc-by-nd"];
      const figs = D.papers.flatMap(pp => (pp.figures || []).map(f => ({ ...f, paper: pp.key, year: pp.year })));
      if (!figs.some(f => f.img) || !figs.some(f => !f.img)) fail(`${screen}: the data have no image or no link figure to test`);
      for (const f of figs) {
        if (f.img && (!ALLOWED.includes(f.licence) || f.third_party)) fail(`${screen}: figure ${f.id} is an image under ${f.licence}`);
      }
      const esc_ = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      for (const key of new Set(figs.map(f => f.paper))) {
        for (const html_ of [M.paperPanel(key), ...D.claims.filter(c => c.paper === key).map(c => M.claimPanel(c.id))]) {
          for (const f of figs.filter(x => x.paper === key)) {
            const shown = (html_.match(new RegExp(`class="(?:fimg|fph)"[^>]*data-id="${esc_(f.id)}"`, "g")) || []).length;
            if (shown > 1) fail(`${screen}: ${f.id} is shown ${shown} times in one panel`);
            if (!f.img && html_.includes(`src="data/figures/${f.id}`)) fail(`${screen}: ${f.id} (${f.licence}) is shown as an image`);
          }
          for (const a_ of [...html_.matchAll(/<figure class="fig[\s\S]*?<\/figure>/g)].flatMap(m => [...m[0].matchAll(/<a [^>]*>/g)])) {
            if (/data-help=/.test(a_[0])) continue;          // the card's help icon opens help, not the publisher
            if (!/target="_blank" rel="noopener noreferrer"/.test(a_[0])) fail(`${screen}: a publisher link of ${key} does not open in a new tab: ${a_[0]}`);
          }
        }
        const ph = M.paperPanel(key);
        for (const f of figs.filter(x => x.paper === key && !x.img && x.caption)) if (!ph.includes(f.caption.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;"))) fail(`${screen}: the caption of the link figure ${f.id} is not under its card`);
        const top = figs.find(x => x.paper === key && x.role === "top"), iTop = top ? ph.indexOf(`data-id="${top.id}"`) : -1;
        if (top && !(ph.indexOf('<div class="links">') < iTop && iTop < ph.indexOf('class="grp" data-g="claims"'))) fail(`${screen}: the top figure of ${key} is not between the links and the claims`);
      }
      // all rights reserved and unknown stay link cards; a non-commercial image shows its credit with the licence
      // linked to its deed, the link to the paper and the non-commercial notice (decision of 2026-12-04)
      for (const lic of ["all rights reserved", "unknown"]) {
        const f = figs.find(x => x.licence === lic);
        if (!f) continue;
        const h_ = M.paperPanel(f.paper);
        if (f.img || !h_.includes(`class="fph" href="${f.link}"`) || h_.includes(`src="data/figures/${f.id}`)) fail(`${screen}: ${f.id} (${lic}) is not a link card`);
        if (/Not shown here|does not allow it/.test(h_.slice(h_.indexOf(`data-id="${f.id}"`), h_.indexOf("</figure>", h_.indexOf(`data-id="${f.id}"`))))) fail(`${screen}: ${f.id} still explains the licence on the card`);
        if (!h_.includes(`data-help="papers/publisher"`)) fail(`${screen}: ${f.id} has no help link for why it is only a link`);
      }
      for (const lic of ["cc-by-nc", "cc-by-nc-sa", "cc-by-nc-nd"]) {
        const f = figs.find(x => x.licence === lic && x.img && x.role === "top");
        if (!f) { fail(`${screen}: no ${lic} top figure shown as an image`); continue; }
        const h_ = M.paperPanel(f.paper), i_ = h_.indexOf(`data-id="${f.id}"`), fig_ = h_.slice(i_, h_.indexOf("</figure>", i_));
        if (!fig_.includes(`<img src="${f.thumb}"`)) fail(`${screen}: ${f.id} (${lic}) is not shown as an image`);
        if (!fig_.includes(`href="${f.licence_url}"`) || !/class="flic"/.test(fig_)) fail(`${screen}: ${f.id} (${lic}) lacks its licence linked to the deed`);
        if (!fig_.includes(`href="${f.link}"`)) fail(`${screen}: ${f.id} (${lic}) lacks the link to the paper`);
        if (!/Non-commercial use only/.test(fig_)) fail(`${screen}: ${f.id} (${lic}) lacks the non-commercial notice`);
        if (lic === "cc-by-nc-sa" && !/stay under CC BY-NC-SA/.test(fig_)) fail(`${screen}: ${f.id} lacks the share-alike note`);
        if (lic === "cc-by-nc-nd" && (f.thumb !== f.img || !/shown unmodified/.test(fig_))) fail(`${screen}: ${f.id} is not the unmodified original`);
      }
      // CC BY-ND (no figure of it in the data yet): the same unmodified rules as CC BY-NC-ND, but no non-commercial notice
      {
        const f = figs.find(x => x.licence === "cc-by-nc-nd" && x.img && x.role === "top");
        const orig = M.FIG.get(f.id);
        M.FIG.set(f.id, { ...orig, licence: "cc-by-nd", attribution: orig.attribution.replace("CC BY-NC-ND", "CC BY-ND"), licence_url: orig.licence_url.replace("by-nc-nd", "by-nd") });
        const h_ = M.paperPanel(f.paper), i_ = h_.indexOf(`data-id="${f.id}"`), fig_ = h_.slice(i_, h_.indexOf("</figure>", i_));
        M.FIG.set(f.id, orig);
        if (!fig_.includes(`<img src="${f.thumb}"`) || !/Shown unmodified/.test(fig_) || /Non-commercial/.test(fig_) || !fig_.includes("/licenses/by-nd/") || !/class="flic"[^>]*>CC BY-ND \d\.\d</.test(fig_)) fail(`${screen}: a CC BY-ND figure is not shown unmodified without a non-commercial notice`);
      }
      const multi = figs.find(f => f.claims.length > 1);
      if (multi && !/shown above/.test(M.paperPanel(multi.paper))) fail(`${screen}: ${multi.id} serves ${multi.claims.length} claims but no "shown above" chip`);
      // gap and aim: under the title and links, above the top figure and the claims; "inferred" only where so
      {
        const withGap = D.papers.filter(pp => pp.gap_aim);
        const pk = (figs.find(f => f.role === "top") || {}).paper, pp = D.papers.find(x => x.key === pk);
        const own = pp.gap_aim, ownMarks = pp.marks;
        delete pp.marks;                                   // the real marks belong to the real texts, not to the stand-ins below
        for (const basis of ["stated", "inferred"]) {
          pp.gap_aim = { gap: "What was open <before>.", aim: "What they set out to do.", basis };
          const h = M.paperPanel(pk), iG = h.indexOf('class="gapaim"'), iF = h.indexOf('class="fig'), iL = h.indexOf('<div class="links">'), iC = h.indexOf('class="grp" data-g="claims"');
          if (!(iL < iG && iG < iF && iF < iC)) fail(`${screen}: Gap and aim of ${pk} is not between the links and the top figure (${iL}, ${iG}, ${iF}, ${iC})`);
          if (!/<h3>Gap and aim/.test(h) || !h.includes("What was open &lt;before&gt;.") || !h.includes("What they set out to do.")) fail(`${screen}: the Gap and aim section of ${pk} lacks its heading or texts`);
          if (/class="inf"/.test(h) !== (basis === "inferred")) fail(`${screen}: the "inferred" label of a ${basis} gap`);
          if (!/data-help="papers\/gap"/.test(h)) fail(`${screen}: Gap and aim has no help link`);
        }
        pp.gap_aim = own; if (!own) delete pp.gap_aim;
        if (ownMarks) pp.marks = ownMarks;
        const none = D.papers.find(x => !x.gap_aim);
        if (none && /class="gapaim"/.test(M.paperPanel(none.key))) fail(`${screen}: a paper without a gap shows the section`);
        for (const x of withGap) if (!/class="gapaim"/.test(M.paperPanel(x.key))) fail(`${screen}: ${x.key} has a gap_aim but no section`);
      }
      // labels as printed: chapter-numbered (Fig. 31.1, Fig. 2-1) and Roman (Fig. II) ones show in the panel, the large view
      // and the address like any other, and the address parses back to the figure
      {
        const odd = figs.filter(f => !/^Fig\. \d+$/.test(f.label));
        if (!odd.length || !odd.some(f => /^Fig\. \d+[.-]\d+$/.test(f.label)) || !odd.some(f => /^Fig\. [IVXL]+$/.test(f.label))) fail(`${screen}: the data have no chapter-numbered and no Roman-numbered figure label to test`);
        for (const f of odd) {
          M.select(f.paper); await drain();
          if (!M.paperPanel(f.paper).includes(f.label)) fail(`${screen}: ${f.id} (${f.label}) is not labelled in its panel`);
          M.openFig(f.id); await drain();
          if (!f.img) {
            if (byId.get("lightbox").open) fail(`${screen}: a link figure ${f.id} (${f.label}) opened a preview`);
            continue;
          }
          if (!byId.get("lightbox").open || location.hash !== "#fig/" + encodeURIComponent(f.id) || !byId.get("lbtitle").textContent.includes(f.label) || !byId.get("lbcap").innerHTML.includes("<b>" + f.label + "</b>")) fail(`${screen}: the large view of ${f.id} does not show ${f.label}`);
          document.fire("keydown", { key: "Escape" }); await drain();
          if (byId.get("lightbox").open) fail(`${screen}: Esc does not close the large view of ${f.id}`);
        }
      }
      // the lightbox
      const lb = byId.get("lightbox"), img = figs.find(f => f.img), link = figs.find(f => !f.img);
      M.select(img.paper); await drain();
      const n0 = hist.length, h0 = hi_();
      M.openFig(img.id); await drain();
      if (!lb.open || location.hash !== "#fig/" + encodeURIComponent(img.id) || hi_() !== h0 + 1) fail(`${screen}: opening ${img.id} does not open the lightbox with its own history step (${location.hash})`);
      if (byId.get("lbimg").attrs.get("src") !== img.img) fail(`${screen}: the lightbox does not load the original ${img.img}`);
      byId.get("lbimg").fire("click"); await drain();
      if (M.figure().fit !== false || !lb.classList.contains("actual")) fail(`${screen}: a click on the image does not switch to 100%`);
      document.fire("keydown", { key: "Escape" }); await drain();
      if (lb.open || location.hash || hi_() !== h0 || !st().sel) fail(`${screen}: Esc does not close the lightbox and step back (${location.hash}, sel ${st().sel})`);
      M.openFig(img.id); await drain();
      byId.get("lbclose").fire("click"); await drain();
      if (lb.open || location.hash) fail(`${screen}: the close button does not close the lightbox`);
      M.openFig(img.id); await drain();
      lb.fire("click", { target: document.getElementById("lbstage") }); await drain();
      if (lb.open || location.hash) fail(`${screen}: a click outside the image does not close the lightbox`);
      M.openFig(img.id); await drain();
      ctx.history.back(); await drain();
      if (lb.open || location.hash || st().sel !== img.paper) fail(`${screen}: the browser's back does not close the lightbox (or moves the view: ${st().sel})`);
      M.openFig(link.id); await drain();
      if (lb.open || location.hash === "#fig/" + encodeURIComponent(link.id)) fail(`${screen}: openFig of the link figure ${link.id} opened a preview`);
      {
        const card = M.paperPanel(link.paper);
        const i_ = card.indexOf(`data-id="${link.id}"`);
        const start = i_ >= 0 ? card.lastIndexOf("<figure", i_) : -1;
        const fig_ = start >= 0 ? card.slice(start, card.indexOf("</figure>", i_)) : "";
        if (!fig_.includes(`class="fph" href="${link.link}"`) || !/target="_blank" rel="noopener noreferrer"/.test(fig_)) fail(`${screen}: the card of ${link.id} is not a publisher link`);
        if (/Not shown here|does not allow it/.test(fig_)) fail(`${screen}: the card of ${link.id} still explains the licence`);
        if (!fig_.includes(`data-help="papers/publisher"`)) fail(`${screen}: the card of ${link.id} has no help link`);
        if (!M.helpTargets().includes("papers/publisher")) fail(`${screen}: help has no papers/publisher entry`);
      }
      if (hist.length < n0) fail(`${screen}: the history shrank`);
      M.select(null); await drain();
    }
    // starring: the ☆ in the panel's header is the only toggle (kept as mga_stars); the map adds a golden ring and a
    // ★ after the name, both display only, beside the type symbol (dot or diamond), never instead of it; starred
    // names win the collisions; "Starred only" sits on the map, not in the header, and keeps a starred claim's paper
    {
      const pbody = byId.get("pbody"), hdr = html.slice(html.indexOf('<header id="top">'), html.indexOf("</header>"));
      if (!/id="backbtn"/.test(hdr) || hdr.indexOf('id="backbtn"') > hdr.indexOf('id="home"')) fail(`${screen}: Back is not at the left of the header`);
      if (/staronly|Starred only/.test(hdr) || (html.match(/id="staronly"/g) || []).length !== 1 || !/<div id="starbar" class="overlay">/.test(html)) fail(`${screen}: the Starred-only toggle is not (only) on the map`);
      if (/data-act="unstar"|Remove from favorites[^"]*"[^>]*class="star"/.test(html)) fail(`${screen}: the map's star has its own action`);
      const c0 = D.claims[0], p0 = D.papers.find(pp => pp.key !== c0.paper && pp.year >= 2015).key;
      const click = (id) => { const b = document.createElement("button"); b.setAttribute("data-act", "star"); b.setAttribute("data-id", id); pbody.fire("click", { target: b }); };
      M.select(p0); await drain();
      if (!pbody.innerHTML.includes(`data-act="star" data-id="${p0}" aria-pressed="false"`)) fail(`${screen}: no star toggle in the header of ${p0}`);
      click(p0); await drain();
      if (!M.stars().includes(p0) || !JSON.parse(store.get("mga_stars") || "[]").includes(p0)) fail(`${screen}: the toggle does not star ${p0} (or does not keep it)`);
      if (!pbody.innerHTML.includes(`data-act="star" data-id="${p0}" aria-pressed="true"`)) fail(`${screen}: the toggle does not show ${p0} as starred`);
      let fv = M.fav(p0);
      if (!fv.ring || fv.dot !== "dot" && !/^dot\b/.test(fv.dot || "")) fail(`${screen}: ${p0} has no golden ring beside its dot (${JSON.stringify(fv)})`);
      if (fv.chip && (!/\bfav\b/.test(fv.chip) || !/\bsel\b/.test(fv.chip) || !fv.star)) fail(`${screen}: the selected starred name lacks its ★ or one of its outlines (${fv.chip})`);
      M.select(null); await drain();
      fv = M.fav(p0);
      if (screen !== "sideways" && (!fv.chip || !fv.star || !/\bfav\b/.test(fv.chip))) fail(`${screen}: the starred ${p0} has no name with ★ on the whole map (${JSON.stringify(fv)})`);
      if (fv.chip && fv.width < fv.name.length * 7 + 12 + 10) fail(`${screen}: the name's box of ${p0} leaves no room for the ★ (${fv.width})`);
      // a starred paper always gets its name on the whole map, also near the rim of the disc (where no name fits inside
      // it) and in a sparse field: the starred may go outside the disc (the six papers nearest the rim and every paper of the
      // sparse SUMO field; a name too long to fit the screen at all, such as an institution taken for an author, is data)
      if (screen !== "sideways") {
        const sparse = D.papers.filter(pp => /^sumo(\/|$)/.test(pp.field)).map(pp => pp.key);       // the sparse SUMO field
        const rimKeys = [...new Set([...[...M.frame().nodes].filter(([, n]) => n.op > 0.5).sort((a, b) => b[1].r - a[1].r).slice(0, 6).map(([k]) => k), ...sparse])];
        for (const k of rimKeys) {
          M.toggleStar(k, true); await drain();
          const v = M.fav(k);
          if (!v.chip || !v.star) fail(`${screen}: the starred ${k} at the rim of the disc has no name (${JSON.stringify(v)})`);
          M.toggleStar(k, false);
        }
        await drain();
      }
      // the starred win: an unlabelled paper gets its name once starred
      const off = [...M.frame().nodes.keys()].filter(k => !M.labels().includes(k) && M.frame().nodes.get(k).op > 0.5).slice(0, 6);
      for (const k of off) M.toggleStar(k, true);
      await drain();
      if (screen !== "sideways" && off.length && !off.some(k => M.labels().includes(k))) fail(`${screen}: starring unlabelled papers does not give any of them a name`);
      for (const k of off) M.toggleStar(k, false);
      // claims: a diamond keeps its shape, with the ring beside it
      M.toggleStar(c0.id, true); M.setMode("claims"); await drain();
      fv = M.fav(c0.id);
      if (M.frame().claims.has(c0.id) && (!fv.ring || !/\bcl\b/.test(fv.dot || ""))) fail(`${screen}: the starred claim ${c0.id} lost its diamond or has no ring (${JSON.stringify(fv)})`);
      M.setMode("papers"); await drain();
      // Starred only
      M.setStarOnly(true); await drain();
      const keys = [...M.frame().nodes.keys()].sort();
      if (byId.get("staronly").getAttribute("aria-pressed") !== "true" || keys.join() !== [p0, c0.paper].sort().join()) fail(`${screen}: Starred only shows ${keys.length} papers, not the starred one and the paper of the starred claim (${keys.slice(0, 5)})`);
      M.setMode("claims"); await drain();
      if (!M.frame().claims.has(c0.id)) fail(`${screen}: Starred only (claims) does not show the starred claim`);
      M.setMode("papers"); await drain();
      // unstarring what is open keeps its panel; it leaves the map once let go
      M.select(p0); await drain(); click(p0); await drain();
      if (M.stars().includes(p0) || st().sel !== p0) fail(`${screen}: unstarring the open ${p0} under Starred only loses its panel (sel ${st().sel})`);
      M.select(null); await drain();
      if (M.frame().nodes.has(p0)) fail(`${screen}: the unstarred ${p0} stays on the Starred-only map`);
      // the logo's reset turns the filter off and keeps the stars
      byId.get("home").fire("click", { button: 0, preventDefault() {} }); await drain();
      if (M.starOnly() || !M.stars().includes(c0.id)) fail(`${screen}: the reset does not turn Starred only off, or drops the stars`);
      M.toggleStar(c0.id, false); await drain();
      if (M.stars().length || !byId.get("staronly").disabled) fail(`${screen}: with nothing starred the filter is not disabled (${M.stars()})`);
      // Back, left in the header: closes a figure, else a step back in the history of views
      const img = D.papers.flatMap(pp => pp.figures || []).find(f => f.img);
      M.openFig(img.id); await drain();
      if (byId.get("backbtn").disabled) fail(`${screen}: Back is disabled while a figure is open`);
      byId.get("backbtn").fire("click"); await drain();
      if (byId.get("lightbox").open || location.hash) fail(`${screen}: Back does not close the figure`);
      const h1 = hi_();
      M.select(p0, { push: true }); await drain();
      if (byId.get("backbtn").disabled) fail(`${screen}: Back is disabled after a step`);
      byId.get("backbtn").fire("click"); await drain();
      if (hi_() !== h1 || st().sel === p0) fail(`${screen}: Back does not step back (sel ${st().sel})`);
    }
    // recently viewed: in the search's dropdown while the box is empty; newest first, each once, at most ten
    {
      const q = byId.get("q"), box = byId.get("results");
      const [a, b] = D.papers.slice(-2).map(pp => pp.key), c = D.claims[3].id;
      M.select(a); await drain(); M.select(b); await drain(); M.select(c); await drain(); M.select(a); await drain();
      const r = M.recent().map(x => x.id);
      if (r[0] !== a || r[1] !== c || r[2] !== b || new Set(r).size !== r.length) fail(`${screen}: recently viewed is not newest first and once each (${r.slice(0, 4)})`);
      if (!JSON.parse(store.get("mga_recent") || "[]").some(x => x.id === c)) fail(`${screen}: recently viewed is not kept`);
      M.toggleStar(c, true); M.select(null); await drain();
      q.value = ""; q.fire("focus"); await drain();
      const h = box.innerHTML;
      if (box.hidden || !/Recently viewed/.test(h) || h.indexOf(`data-id="${a}"`) > h.indexOf(`data-id="${b}"`)) fail(`${screen}: focusing the empty search does not show recently viewed, newest first`);
      const crow = (h.match(new RegExp(`<button[^>]*data-id="${c.replace(/\./g, "\\.")}"[\\s\\S]*?</button>`)) || [""])[0];
      if (!/class="sw dia"/.test(crow) || !/favmark/.test(crow) || !/ago|just now/.test(crow) || !/title="[^"]+"/.test(crow)) fail(`${screen}: the claim's row lacks its diamond, its star or its time (${crow.slice(0, 200)})`);
      if (!/<button[^>]*data-id="[^"]*"[^>]*><span class="sw" /.test(h.slice(h.indexOf(`data-id="${a}"`) - 60))) fail(`${screen}: the paper's row has no dot`);
      M.toggleStar(c, false);
      q.value = "mazumder"; q.fire("input"); await drain();
      if (/Recently viewed/.test(box.innerHTML) || box.hidden) fail(`${screen}: typing does not switch to the search results`);
      q.value = ""; q.fire("input"); await drain();
      if (!/Recently viewed/.test(box.innerHTML) || box.hidden) fail(`${screen}: clearing the box does not bring recently viewed back`);
      const pick = document.createElement("button"); pick.setAttribute("data-id", b);
      box.fire("click", { target: pick }); await drain();
      if (st().sel !== b || !box.hidden || M.recent()[0].id !== b) fail(`${screen}: picking a recent row does not open it (sel ${st().sel})`);
      q.fire("focus"); await drain(); q.fire("keydown", { key: "Escape" }); await drain();
      if (!box.hidden) fail(`${screen}: Esc does not close recently viewed`);
      // the keys, as for the search results: ↓ ↑ move the highlight and wrap round at either end, Enter opens the
      // highlighted row; nothing is highlighted at first, so Enter alone opens nothing
      {
        const key = k => q.fire("keydown", { key: k, target: q });
        const opts = () => box.querySelectorAll("[role=option]");
        const lit = () => opts().map(o => o.getAttribute("aria-selected") === "true");
        const at = () => lit().indexOf(true);
        q.value = ""; q.fire("focus"); await drain();
        const ids = opts().map(o => o.getAttribute("data-id")), n = ids.length, sel0 = st().sel;
        if (n < 3) fail(`${screen}: too few recent rows (${n}) to test the keys`);
        if (lit().some(Boolean)) fail(`${screen}: a recent row is highlighted before any key`);
        key("Enter"); await drain();
        if (st().sel !== sel0 || box.hidden) fail(`${screen}: Enter with nothing highlighted opens something (${st().sel}) or closes the list`);
        key("ArrowDown"); if (at() !== 0) fail(`${screen}: ↓ does not highlight the first recent row (${at()})`);
        key("ArrowDown"); if (at() !== 1 || lit().filter(Boolean).length !== 1) fail(`${screen}: ↓ does not move to the second row alone (${lit()})`);
        key("ArrowUp"); if (at() !== 0) fail(`${screen}: ↑ does not move back (${at()})`);
        key("ArrowUp"); if (at() !== n - 1) fail(`${screen}: ↑ on the first row does not wrap to the last (${at()} of ${n})`);
        key("ArrowDown"); if (at() !== 0) fail(`${screen}: ↓ on the last row does not wrap to the first (${at()})`);
        key("ArrowDown"); key("ArrowDown");
        key("Enter"); await drain();
        if (st().sel !== ids[2] || !box.hidden) fail(`${screen}: Enter does not open the highlighted recent row ${ids[2]} (sel ${st().sel})`);
        q.value = ""; q.fire("focus"); await drain();
        key("ArrowUp"); if (at() !== opts().length - 1) fail(`${screen}: ↑ with nothing highlighted does not start at the last row (${at()})`);
        key("Escape"); await drain();
        if (!box.hidden) fail(`${screen}: Esc after the keys does not close the list`);
        // the search results behave the same: the first is highlighted, ↓ ↑ wrap, Enter opens
        q.value = "mazumder"; q.fire("input"); await drain();
        const r = opts().map(o => o.getAttribute("data-id"));
        if (at() !== 0) fail(`${screen}: the first search result is not highlighted (${at()})`);
        key("ArrowUp"); if (at() !== r.length - 1) fail(`${screen}: ↑ on the first result does not wrap (${at()})`);
        key("ArrowDown"); key("ArrowDown"); key("Enter"); await drain();
        if (st().sel !== r[1]) fail(`${screen}: Enter does not open the highlighted result ${r[1]} (sel ${st().sel})`);
        q.value = ""; byId.get("results").hidden = true;
      }
      for (const pp of D.papers.slice(0, 12)) { M.select(pp.key); await drain(); }
      if (M.recent().length !== 10) fail(`${screen}: recently viewed holds ${M.recent().length}, not the last ten`);
      const t0 = Date.parse("2026-12-03T12:00:00Z");
      if (M.ago(t0 - 5 * 60000, t0) !== "5 min ago" || M.ago(t0 - 10000, t0) !== "just now" || M.ago(t0 - 3 * 3600000, t0) !== "3 h ago" || M.ago(t0 - 86400000, t0) !== "yesterday") fail(`${screen}: relative times`);
      M.select(null); await drain();
    }
    // the glossary: marks and chips in the panel, the card (click, hover, Esc), a term in the panel and back, the
    // underlining off and on, every term's panel, narrower terms, the search (terms first, other names), the dialog
    {
      const G = D.glossary, q = byId.get("q"), box = byId.get("results"), pb = byId.get("pbody"), card = byId.get("termcard");
      if (!G || G.terms.length < 100) fail(`${screen}: no glossary in the data`);
      const c = D.claims.find(x => x.marks), tid = G.terms[+c.marks.split(";")[0].split(",")[2]].id;
      M.select(c.id); await drain();
      if (!pb.innerHTML.includes(`data-term="${tid}"`)) fail(`${screen}: the claim's first term (${tid}) is not marked in the panel`);
      if (!/class="tchips"/.test(pb.innerHTML)) fail(`${screen}: the claim has no term chips`);
      const mark = document.createElement("button"); mark.setAttribute("data-term", tid); mark.parentNode = pb;
      pb.fire("click", { target: mark }); await drain();
      if (!M.card().open || M.card().id !== tid || !M.card().pinned || !/data-tc="open"/.test(card.innerHTML)) fail(`${screen}: a click on a term does not pin its card (${JSON.stringify(M.card())})`);
      if (phone !== card.classList.contains("sheet")) fail(`${screen}: the card is ${phone ? "not " : ""}a sheet`);
      document.fire("keydown", { key: "Escape" }); await drain();
      if (M.card().open || st().sel !== c.id) fail(`${screen}: Esc does not close the card alone (sel ${st().sel})`);
      // the × must close the card and must not reopen it when focus returns to the term, which is what
      // a click on the × does in a browser (closeCard refocuses the mark, and focusin would open it again)
      if (!/#termcard \.tcx\{[^}]*width:32px;height:32px/.test(html)) fail(`${screen}: the card's × is not at least 32×32 px`);
      if (!/#termcard\.sheet \.tcx\{[^}]*width:44px;height:44px/.test(html)) fail(`${screen}: the card's × is not at least 44×44 px on a phone`);
      pb.fire("click", { target: mark }); await drain();
      const xbtn = document.createElement("button"); xbtn.setAttribute("data-tc", "close"); xbtn.parentNode = card;
      card.fire("click", { target: xbtn });
      pb.fire("focusin", { target: mark });   // the same turn as from.focus() after the ×, before timers run
      if (M.card().open) fail(`${screen}: the card's × does not close it, or it reopens when focus returns to the term`);
      await drain();
      if (M.card().open) fail(`${screen}: the card reopens after the × once timers run`);
      pb.fire("click", { target: mark }); await drain();
      card.fire("pointerup", { target: xbtn });
      pb.fire("focusin", { target: mark });
      if (M.card().open) fail(`${screen}: pointerup on the × does not close the card, or it reopens`);
      await drain();
      pb.fire("click", { target: mark }); await drain();
      document.fire("keydown", { key: "Escape" });
      pb.fire("focusin", { target: mark });
      if (M.card().open) fail(`${screen}: Esc then focus on the term reopens the card`);
      await drain();
      pb.fire("pointerover", { target: mark, pointerType: "mouse" }); await drain();
      if (!M.card().open || M.card().pinned) fail(`${screen}: hovering a term does not show its card`);
      pb.fire("pointerout", { target: mark, pointerType: "mouse" }); await drain();
      if (M.card().open) fail(`${screen}: leaving the term does not close its card`);
      pb.fire("click", { target: mark }); await drain();
      const go = document.createElement("button"); go.setAttribute("data-tc", "open");
      card.fire("click", { target: go }); await drain();
      if (st().term !== tid || M.card().open || !/glossary term/.test(pb.innerHTML) || !st().query.includes(`g=${tid}`)) fail(`${screen}: the card's button does not open the term in the panel (${st().term}, ${st().query})`);
      if (!/class="pback"/.test(pb.innerHTML)) fail(`${screen}: the term's panel has no link back to the claim`);
      if (!M.recent().some(r => r.id === "term:" + tid)) fail(`${screen}: the term is not in recently viewed`);
      M.closeTerm(); await drain();
      if (st().term || st().sel !== c.id) fail(`${screen}: closing the term does not go back to the claim (${st().term}, ${st().sel})`);
      M.setMarks(false); await drain();
      if (pb.innerHTML.includes("data-term=") || store.get("mga_terms") !== "off" || byId.get("termsbtn").attrs.get("aria-pressed") !== "false") fail(`${screen}: Aa off still underlines or is not kept`);
      M.setMarks(true); await drain();
      if (!pb.innerHTML.includes(`data-term="${tid}"`)) fail(`${screen}: Aa on does not underline again`);
      for (const t of G.terms) {
        M.showTerm(t.id); await drain();
        if (st().term !== t.id || !pb.innerHTML.includes("Claims (") || !pb.innerHTML.includes("In other vocabularies")) { fail(`${screen}: the panel of the term ${t.id}`); break; }
      }
      const wide = G.terms.find(t => G.terms.some(u => (u.broader || []).includes(t.id)));
      M.showTerm(wide.id); await drain();
      const n0 = +(pb.innerHTML.match(/Claims \((\d+)\)/) || [])[1];
      const tick = document.createElement("input"); tick.setAttribute("data-act", "twide");
      pb.fire("click", { target: tick }); await drain();
      const n1 = +(pb.innerHTML.match(/Claims \((\d+)\)/) || [])[1];
      if (!(n1 > n0)) fail(`${screen}: the narrower terms of ${wide.id} add no claims (${n0} → ${n1})`);
      M.closeTerm(); await drain();
      q.value = "rigidity"; q.fire("input"); await drain();
      if (!/>Terms</.test(box.innerHTML) || !box.innerHTML.includes('data-id="term:substrate-stiffness"') || !box.innerHTML.includes('data-id="glossary:"')) fail(`${screen}: the search shows no Terms group for "rigidity"`);
      const syn = M.searchAll("rigidity", 2000).filter(x => x.kind === "claim");
      if (!syn.some(x => !/rigidity/i.test(D.claims.find(cc => cc.id === x.id).text))) fail(`${screen}: "rigidity" does not find the claims on substrate stiffness that use another name`);
      const pick = document.createElement("button"); pick.setAttribute("data-id", "term:substrate-stiffness");
      box.fire("click", { target: pick }); await drain();
      if (st().term !== "substrate-stiffness" || !box.hidden) fail(`${screen}: picking a term in the search does not open it`);
      q.value = "";
      document.fire("keydown", { key: "g" }); await drain();
      const gl = byId.get("glist"), gs = byId.get("gsearch");
      if (!byId.get("gloss").open || (gl.innerHTML.match(/data-pick=/g) || []).length !== G.terms.length || !/Sources and licences/.test(gl.innerHTML)) fail(`${screen}: G does not open the glossary with every term and the sources`);
      {
        const srcs = D.glossary.sources || {}, keys = ["go", "mesh", "uberon", "cl"].filter(k => srcs[k]);
        const n = (gl.innerHTML.match(/class="gsrc"/g) || []).length;
        if (n !== keys.length) fail(`${screen}: the sources section has ${n} blocks, not one per vocabulary (${keys.length})`);
        for (const k of keys) {
          const s = srcs[k], host = String(s.url).replace(/^https?:\/\//, "").replace(/\/$/, "");
          if (!gl.innerHTML.includes(s.name) || !gl.innerHTML.includes(s.licence) || !gl.innerHTML.includes(host)) fail(`${screen}: the ${s.name} block is missing its name, licence or site link`);
        }
        if (!/not endorsed by the NLM/.test(gl.innerHTML) || !/first draft, still to be reviewed/.test(gl.innerHTML)) fail(`${screen}: the sources section dropped the first-draft or MeSH wording`);
      }
      gs.value = "lamin"; gs.fire("input");
      if (!/data-pick="lamina"/.test(gl.innerHTML) || /data-pick="skin"/.test(gl.innerHTML)) fail(`${screen}: the glossary's search does not filter`);
      const gp = document.createElement("button"); gp.setAttribute("data-pick", "lamina");
      byId.get("gloss").fire("click", { target: gp }); await drain();
      if (byId.get("gloss").open || st().term !== "lamina") fail(`${screen}: a term picked in the glossary does not open in the panel`);
      gs.value = "";
      M.closeTerm(); await drain(); M.select(null); await drain();
    }
    // the term filter and the comparison: terms picked in a card, a term's panel or the glossary fade what does not
    // carry them (nothing is removed), one term filters, two or more compare (shared first), chips at the map's lower
    // left; the filter survives Back, Starred only and Recently viewed; Esc closes the panel, then clears it
    {
      const G = D.glossary.terms, TB = byId.get("termbar"), pb = byId.get("pbody"), gl = byId.get("gloss"), card = byId.get("termcard"), gpick = byId.get("gpick");
      const belowM = new Map(), below = id => { if (belowM.has(id)) return belowM.get(id); const out = new Set(), qq = [id]; while (qq.length) { const x = qq.pop(); for (const t of G) if ((t.broader || []).includes(x) && !out.has(t.id)) { out.add(t.id); qq.push(t.id); } } belowM.set(id, out); return out; };
      const marksOf = s => !s ? [] : s.split(";").map(x => x.split(",").map(Number)).filter(m => m.length === 3).map(m => G[m[2]].id);
      const claimT = c => { const s = new Set([...(c.terms || []), ...marksOf(c.marks)]); for (const k of ["from", "to", "measures"]) if (c.model && c.model[k] && c.model[k].term) s.add(c.model[k].term); return s; };
      const CT = new Map(D.claims.map(c => [c.id, claimT(c)]));
      const PT = new Map(D.papers.map(p => { const m = p.marks || {}, s = new Set([...marksOf(m.title), ...marksOf(m.gap), ...marksOf(m.aim)]); return [p.key, s]; }));
      for (const c of D.claims) for (const x of CT.get(c.id)) PT.get(c.paper).add(x);
      const has = (ts, id, wide) => ts.has(id) || (wide && [...below(id)].some(x => ts.has(x)));
      const expect = (ids, wide) => {
        const cl = D.claims.map(c => c.id), pk = D.papers.map(p => p.key);
        const pick = (all, T, any) => all.filter(k => (any ? ids.some(i => has(T.get(k), i, wide)) : ids.every(i => has(T.get(k), i, wide)))).sort();
        return { cAll: pick(cl, CT, false), cAny: pick(cl, CT, true), pAll: pick(pk, PT, false), pAny: pick(pk, PT, true) };
      };
      const same = (ids, wide, what) => {
        const e = expect(ids, wide), g = M.tfData();
        for (const k of Object.keys(e)) if (JSON.stringify(e[k]) !== JSON.stringify([...g[k]].sort())) { fail(`${screen}: term filter ${what} (${ids}, wide ${wide}): ${k} is ${g[k].length}, expected ${e[k].length}`); break; }
        return e;
      };
      const [a, b] = ["chromatin", "nuclear-shape"];
      if (!G.some(t => t.id === a && below(a).size) || !G.some(t => t.id === b)) fail(`${screen}: terms for the filter test are missing`);
      M.select(null); await drain();
      // no filter: the bar is hidden, no dot faded
      if (!TB.hidden || st().tf.length || M.dim(D.papers[0].key).op < 0.99) fail(`${screen}: the term bar shows without a filter`);
      const nodes0 = M.frame().nodes.size;
      // one term: the filter, with its narrower terms
      M.setTermFilter([a]); await drain();
      let e1 = same([a], true, "one term");
      if (TB.hidden || !TB.innerHTML.includes(`data-id="${a}"`) || !TB.innerHTML.includes(`${e1.cAny.length} claims`) || !/data-tb="add"/.test(TB.innerHTML) || !/data-tb="clear"/.test(TB.innerHTML)) fail(`${screen}: the term bar of one term (${TB.innerHTML.slice(0, 200)})`);
      if (!/data-tb="wide" checked/.test(TB.innerHTML)) fail(`${screen}: the narrower terms are not on by default`);
      if (!st().query.includes(`tf=${a}`) || st().query.includes("tn=")) fail(`${screen}: the filter is not in the address (${st().query})`);
      if (M.frame().nodes.size !== nodes0) fail(`${screen}: the filter changed which papers are on the map`);
      const faded = [...M.frame().nodes.keys()].filter(k => !M.tfMatch(k));
      let bad = 0;
      for (const k of M.frame().nodes.keys()) { const d = M.dim(k); if (!d.shown || (M.tfMatch(k) ? d.op < 0.99 : Math.abs(d.op - 0.13) > 0.01)) bad++; }
      if (bad || !faded.length || faded.length === nodes0) fail(`${screen}: the map does not fade exactly what lacks the term (${bad} wrong, ${faded.length} of ${nodes0} faded)`);
      if (!M.labels().every(id => M.tfMatch(id) || id === st().cur)) fail(`${screen}: a faded paper has a name on the map`);   // the keyboard cursor keeps its name
      // narrower terms off
      M.setTfWide(false); await drain();
      let e1n = same([a], false, "one term, no narrower terms");
      if (e1n.cAny.length >= e1.cAny.length || !st().query.includes("tn=0") || /data-tb="wide" checked/.test(TB.innerHTML)) fail(`${screen}: the narrower terms switch does nothing (${e1n.cAny.length} / ${e1.cAny.length}, ${st().query})`);
      M.setTfWide(true); await drain();
      // the claims view fades claims
      M.setMode("claims"); await drain();
      bad = 0;
      for (const k of M.frame().claims.keys()) { const d = M.dim(k); if (!d.shown || (M.tfMatch(k) ? d.op < 0.99 : Math.abs(d.op - 0.13) > 0.01)) bad++; }
      if (bad || !M.frame().claims.size) fail(`${screen}: the claims view does not fade the claims without the term (${bad})`);
      M.setMode("papers"); await drain();
      // two terms: a comparison, shared first
      M.addToFilter(b); await drain();
      let e2 = same([a, b], true, "two terms");
      if (!e2.cAll.length || e2.cAll.length >= e2.cAny.length) fail(`${screen}: the two terms share no claims, or all of them`);
      if (!/Comparing/.test(TB.innerHTML) || !TB.innerHTML.includes(`${e2.cAll.length} shared claims`) || !st().query.includes(`tf=${a},${b}`)) fail(`${screen}: the term bar of the comparison (${TB.innerHTML.slice(0, 300)})`);
      const sh = [...M.frame().nodes.keys()].filter(k => M.dim(k).shared);
      if (sh.length !== e2.pAll.filter(k => M.frame().nodes.has(k)).length) fail(`${screen}: the shared papers are not ringed on the map (${sh.length})`);
      M.openCompare(); await drain();
      const html = pb.innerHTML;
      if (!st().cmp || !st().query.includes("cp=1") || !html.includes(`Claims with all 2 terms (${e2.cAll.length})`) || !/data-act="tfadd"/.test(html) || !/data-act="tfclear"/.test(html)) fail(`${screen}: the comparison panel (${st().cmp}, ${st().query})`);
      if (html.indexOf("Claims with all 2 terms") > html.indexOf("not all together") || html.indexOf("not all together") > html.indexOf("Steps of the model that name")) fail(`${screen}: the comparison panel is not in the order shared, own claims, steps`);
      for (const [i, id] of [a, b].entries()) {
        const tset = new Set([id, ...below(id)]), anyOf = new Set(expect([id], true).cAny), nSteps = D.claims.filter(c => anyOf.has(c.id)).reduce((n, c) => n + ["from", "to", "measures"].filter(k => c.model && c.model[k] && tset.has(c.model[k].term)).length, 0);
        if (!html.includes(`Steps of the model that name ${D.glossary.terms.find(t => t.id === id).label} (${nSteps})`)) fail(`${screen}: the model steps naming ${id} are not ${nSteps} in the panel`);
        const own = anyOf.size - e2.cAll.filter(c => anyOf.has(c)).length;
        if (!html.includes(`(${own})</h3>`)) fail(`${screen}: the claims with ${id} but not all terms are not ${own}`);
      }
      // a row of the panel leaves the comparison; Back returns to it, the filter stays
      const row = document.createElement("button"); row.setAttribute("data-act", "select"); row.setAttribute("data-id", e2.cAll[0]); row.parentNode = pb;
      pb.fire("click", { target: row }); await drain();
      if (st().cmp || st().sel !== e2.cAll[0] || st().tf.length !== 2 || !/the term comparison/.test(pb.innerHTML)) fail(`${screen}: a claim picked in the comparison (${st().cmp}, ${st().sel}, ${st().tf})`);
      byId.get("backbtn").fire("click"); await drain();
      if (!st().cmp || st().tf.length !== 2) fail(`${screen}: Back does not return to the comparison with the filter (${st().cmp}, ${st().tf})`);
      // Starred only keeps both
      const star0 = e2.cAll[0];
      M.toggleStar(star0); await drain();
      M.setStarOnly(true); await drain();
      if (!st().cmp || st().tf.length !== 2 || !M.tfMatch(star0)) fail(`${screen}: Starred only drops the comparison or the filter`);
      M.setStarOnly(false); M.toggleStar(star0); await drain();
      // Recently viewed with a filter
      byId.get("q").value = ""; M.showRecent();
      if (!byId.get("results").innerHTML.includes("role=\"option\"") && !/Nothing viewed/.test(byId.get("results").innerHTML)) fail(`${screen}: Recently viewed is empty or broken with a filter`);
      byId.get("results").hidden = true;
      // the chips of the bar: a term opens in the panel, × removes one, the switch, Clear
      const tbBtn = (act, id) => { const x = document.createElement("button"); x.setAttribute("data-tb", act); if (id) x.setAttribute("data-id", id); x.parentNode = TB; return x; };
      TB.fire("click", { target: tbBtn("term", b) }); await drain();
      if (st().term !== b || st().cmp) fail(`${screen}: a chip of the bar does not open its term (${st().term})`);
      M.closeTerm(); await drain();
      TB.fire("click", { target: tbBtn("del", b) }); await drain();
      if (st().tf.join() !== a || !M.tfData().cAny.length) fail(`${screen}: × on a chip does not remove the term (${st().tf})`);
      TB.fire("click", { target: tbBtn("add") }); await drain();
      if (!gl.open || gpick.hidden || !/Show the comparison/.test(gpick.innerHTML) || !/data-gp="show" disabled/.test(gpick.innerHTML)) fail(`${screen}: + Compare does not open the glossary to pick terms`);
      // pick mode: a click on a term adds it, the list stays, Show the comparison opens the panel
      const gpk = id => { const x = document.createElement("button"); x.setAttribute("data-pick", id); return x; };
      gl.fire("click", { target: gpk(b) }); await drain();
      if (!gl.open || st().tf.join() !== `${a},${b}` || /data-gp="show" disabled/.test(gpick.innerHTML)) fail(`${screen}: a term picked in pick mode is not added (${st().tf})`);
      gl.fire("click", { target: gpk("lamina") }); gl.fire("click", { target: gpk("lamina") }); await drain();
      if (st().tf.join() !== `${a},${b}`) fail(`${screen}: a term picked twice in pick mode is not removed again (${st().tf})`);
      const gpb = act => { const x = document.createElement("button"); x.setAttribute("data-gp", act); return x; };
      gl.fire("click", { target: gpb("show") }); await drain();
      if (gl.open || !st().cmp) fail(`${screen}: Show the comparison does not close the glossary and open the panel`);
      // Esc: on a phone first the expanded sheet; then the panel; then the filter
      if (phone && document.body.dataset.sheet === "full") { document.fire("keydown", { key: "Escape" }); await drain(); }
      document.fire("keydown", { key: "Escape" }); await drain();
      if (st().cmp || st().tf.length !== 2) fail(`${screen}: Esc does not close the comparison panel alone (${st().cmp}, ${st().tf})`);
      document.fire("keydown", { key: "Escape" }); await drain();
      if (st().tf.length || !TB.hidden || M.dim(D.papers[0].key).op < 0.99 || /tf=/.test(st().query)) fail(`${screen}: Esc does not clear the filter (${st().tf}, ${st().query})`);
      // the entry points: a term's card, its panel, the glossary
      M.openCard(a, null, true);
      const tcb = act => { const x = document.createElement("button"); x.setAttribute("data-tc", act); return x; };
      if (!/data-tc="map"/.test(card.innerHTML) || !/data-tc="cmp"/.test(card.innerHTML)) fail(`${screen}: the card has no "Show on the map" and "Compare with…"`);
      card.fire("click", { target: tcb("map") }); await drain();
      if (st().tf.join() !== a || M.card().open) fail(`${screen}: the card's "Show on the map" (${st().tf})`);
      M.openCard(b, null, true);
      card.fire("click", { target: tcb("cmp") }); await drain();
      if (st().tf.join() !== `${a},${b}` || !gl.open || gpick.hidden) fail(`${screen}: the card's "Compare with…" does not add the term and open the picker (${st().tf})`);
      gl.fire("click", { target: gpb("done") }); await drain();
      if (gl.open || st().tf.length !== 2) fail(`${screen}: Done does not close the picker and keep the terms`);
      M.clearTermFilter(); await drain();
      M.showTerm(a); await drain();
      if (!/data-act="tfset"/.test(pb.innerHTML) || !/data-act="tfcmp"/.test(pb.innerHTML)) fail(`${screen}: the term's panel has no map and compare buttons`);
      const act = (name, id) => { const x = document.createElement("button"); x.setAttribute("data-act", name); if (id) x.setAttribute("data-id", id); x.parentNode = pb; return x; };
      pb.fire("click", { target: act("tfset", a) }); await drain();
      if (st().tf.join() !== a || !/aria-pressed="true"[^>]*>✓ On the map/.test(pb.innerHTML)) fail(`${screen}: "Show on the map" in a term's panel (${st().tf})`);
      pb.fire("click", { target: act("tfset", a) }); await drain();
      if (st().tf.length) fail(`${screen}: "Show on the map" again does not turn the filter off`);
      pb.fire("click", { target: act("tfcmp", a) }); await drain();
      if (st().tf.join() !== a || !gl.open || gpick.hidden) fail(`${screen}: a term panel's "Compare with…" (${st().tf})`);
      gl.fire("click", { target: gpb("done") }); await drain();
      M.clearTermFilter(); M.closeTerm(); await drain();
      document.fire("keydown", { key: "g" }); await drain();
      const gf = document.createElement("button"); gf.setAttribute("data-gf", b); const gcm = document.createElement("button"); gcm.setAttribute("data-gc", a);
      if (!/data-gf="/.test(byId.get("glist").innerHTML) || !/data-gc="/.test(byId.get("glist").innerHTML)) fail(`${screen}: the glossary rows have no map and compare buttons`);
      gl.fire("click", { target: gf }); await drain();
      if (gl.open || st().tf.join() !== b) fail(`${screen}: the glossary's "On the map" (${st().tf})`);
      document.fire("keydown", { key: "g" }); await drain();
      gl.fire("click", { target: gcm }); await drain();
      if (!gl.open || gpick.hidden || st().tf.join() !== `${b},${a}`) fail(`${screen}: the glossary's "Compare with…" (${st().tf})`);
      M.closeGlossary(); await drain();
      if (!gpick.hidden) fail(`${screen}: the picker stays after the glossary is closed`);
      // the address: read, bad terms dropped, a comparison needs a filter; the home link clears it
      const was = location.search;
      location.search = `?tf=${a},bogus,${b}&tn=0&cp=1`;
      let r = M.readUrl();
      if (r.tf.join() !== `${a},${b}` || r.tfWide !== false || !r.cmp) fail(`${screen}: readUrl of a filter (${JSON.stringify([r.tf, r.tfWide, r.cmp])})`);
      location.search = "?cp=1";
      if (M.readUrl().cmp || M.readUrl().tf.length) fail(`${screen}: cp=1 without a filter is read as a comparison`);
      location.search = was;
      byId.get("home").fire("click", { button: 0, preventDefault() {} }); await drain();
      if (st().tf.length || !TB.hidden || st().cmp) fail(`${screen}: the home link does not clear the filter`);
      // the bar sits at the map's lower left with the star toggle, not in the header; it must fit a phone
      const hdr = html0.slice(html0.indexOf('<header id="top">'), html0.indexOf("</header>"));
      if (/termbar/.test(hdr) || !/<div id="starbar" class="overlay"><div id="termbar"/.test(html0)) fail(`${screen}: the term bar is not in the map's lower left`);
      if (!/#termbar\{max-width:min\(540px,calc\(100vw - 70px\)\)/.test(html0) || !/@media \(max-height:500px\)\{#termbar\{/.test(html0) || !/body\.tfon #hovercard\{bottom:/.test(html0)) fail(`${screen}: the term bar's width limit, landscape rule or hover card offset is missing`);
      M.select(null); await drain();
    }
    for (const pp of D.papers) M.focus(pp.key);
    for (const c of D.claims) M.focus(c.id);
    await drain();
    M.select(null); await drain();
    return `${screen}: ${targets.length} help entries, ${D.papers.length} paper and ${D.claims.length} claim panels`;
  })().catch(e => fail(`${screen}: ${e.stack || e}`));
}

// Recently viewed from an earlier visit: a merged claim's old id is read as its claim, ids no longer in the atlas
// are dropped, an id listed twice once, newest first; nothing viewed shows a hint
async function recentScenario(opts, { M, D, st, byId, drain, store, screen }) {
  const r = M.recent().map(x => x.id), [old, into] = Object.entries(D.same_as || {})[0] || [];
  if (r.includes("gone1999paper") || r.includes(old) || (old && !r.includes(into))) fail(`${screen}+recent: kept ids not read right (${r})`);
  if (r[0] !== D.papers[0].key || r.filter(x => x === D.papers[0].key).length !== 1) fail(`${screen}+recent: not newest first, once each (${r})`);
  store.set("mga_recent", "not json"); M.loadRecent();
  if (M.recent().length) fail(`${screen}+recent: broken storage is not read as nothing`);
  byId.get("q").value = ""; M.showRecent();
  if (!/Nothing viewed yet/.test(byId.get("results").innerHTML)) fail(`${screen}+recent: no hint with nothing viewed`);
  return `${screen}+recent: ok`;
}

// Stars kept from an earlier visit: a merged claim's old id counts as the claim it went into, an id no longer in the
// atlas is kept but not shown; without storage (private mode) the page runs and stars last as long as the page
async function starScenario(opts, { M, D, st, byId, drain, store, screen }) {
  if (opts.noStorage) {
    const k = D.papers[0].key;
    M.toggleStar(k); await drain();
    if (!M.stars().includes(k)) fail(`${screen}+nostorage: starring without storage fails`);
    M.select(k); await drain();
    if (!M.recent().length || M.recent()[0].id !== k) fail(`${screen}+nostorage: recently viewed without storage fails`);
    return `${screen}+nostorage: ok`;
  }
  const [old, into] = Object.entries(D.same_as || {})[0] || [];
  const s = M.stars();
  if (old && (!s.includes(into) || s.includes(old))) fail(`${screen}+stars: the merged ${old} is not read as ${into} (${s})`);
  if (s.includes("gone1999paper") || !s.includes(D.papers[0].key)) fail(`${screen}+stars: the kept stars are not read right (${s})`);
  M.toggleStar(D.papers[1].key); await drain();
  if (!JSON.parse(store.get("mga_stars")).includes("gone1999paper")) fail(`${screen}+stars: an id no longer in the atlas is dropped from the kept stars`);
  if (byId.get("starn").textContent !== String(M.stars().length)) fail(`${screen}+stars: the count on the toggle is ${byId.get("starn").textContent}`);
  return `${screen}+stars: ok`;
}

// The data may name the field the atlas opens on (D.start): a bare address opens it, "Atlas" in the path and any
// address with settings but no field keep meaning every top-level field, the logo and the title return to it.
async function startScenario(start, { M, D, st, byId, drain, ctx, store, location, screen, hist }) {
  const title = () => byId.get("vtitle").textContent, path = () => byId.get("path").innerHTML;
  if (st().view.root !== start || st().view.focus || st().sel) fail(`${screen}+start: a bare address does not open on ${start} (${JSON.stringify(st().view)})`);
  if (!path().includes("Atlas") || title() !== (screen === "desktop" ? D.fields.find(f => f.id === start).label : D.fields.find(f => f.id === start).short)) fail(`${screen}+start: the path or title of the start field (${title()})`);
  location.search = "";
  if (M.readUrl().view.root !== start) fail(`${screen}+start: readUrl of a bare address is not the start`);
  location.search = "?v=papers&m=map&d=1";
  if (M.readUrl().view.root !== null) fail(`${screen}+start: an address with settings but no field is not the whole atlas`);
  location.search = `?f=${encodeURIComponent(start)}&v=papers`;
  if (M.readUrl().view.root !== start) fail(`${screen}+start: f=${start} is not read`);
  M.fullAtlas(); await drain();
  if (st().view.root) fail(`${screen}+start: Atlas does not go to the whole atlas (${JSON.stringify(st().view)})`);
  if (!/^\?v=papers/.test(location.search)) fail(`${screen}+start: the whole atlas is not an explicit address (${location.search})`);
  M.drill("nucleus"); M.select("mazumder2010prestressed"); await drain();
  byId.get("home").fire("click", { button: 0, preventDefault() {} }); await drain();
  if (st().view.root !== start || st().sel || st().view.focus) fail(`${screen}+start: the home link does not return to ${start} (${JSON.stringify(st().view)})`);
  return `${screen}+start (${start}): ok`;
}

const done = [];
for (const screen of ["desktop", "phone", "sideways"]) done.push(await run(screen));
done.push(await run("desktop", { start: "nucleus" }));
{ const d0 = JSON.parse(readFileSync(join(root, "data", "atlas.json"), "utf8")); done.push(await run("desktop", { stars: [...Object.keys(d0.same_as || {}).slice(0, 1), "gone1999paper", d0.papers[0].key] })); }
done.push(await run("phone", { noStorage: true }));
{ const d0 = JSON.parse(readFileSync(join(root, "data", "atlas.json"), "utf8")), n = Date.now(), old = Object.keys(d0.same_as || {})[0];
  done.push(await run("desktop", { recent: [{ id: d0.papers[0].key, t: n - 1000 }, ...(old ? [{ id: old, t: n - 60000 }] : []), { id: "gone1999paper", t: n - 2000 }, { id: d0.papers[0].key, t: n - 90000 }, { id: d0.papers[1].key, t: n - 7200000 }] })); }
done.push(await run("phone", { start: "mechanotransduction" }));
{ const real = JSON.parse(readFileSync(join(root, "data", "atlas.json"), "utf8")).start; if (real) done.push(await run("desktop", { start: real })); }   // the start the data names itself
if (failures) process.exitCode = 1;
else console.log("smoke OK: " + done.join("; "));
