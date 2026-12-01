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
const dataJs = readFileSync(join(root, "data", "atlas.js"), "utf8");
const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
let failures = 0;
const fail = msg => { console.error("✗ " + msg); failures++; };

function run(screen) {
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
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    append(...cs) { cs.forEach(c => this.appendChild(c)); }
    removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    get firstChild() { return this.children[0] || null; }
    get textContent() { return this._text + this.children.map(c => c.textContent).join(""); }
    set textContent(v) { this._text = String(v); this.children = []; }
    get innerHTML() { return this._html; }
    set innerHTML(v) {
      this._html = String(v); this.children = []; this._text = this._html.replace(/<[^>]+>/g, "");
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
    querySelectorAll() { return []; }
    contains() { return false; }
    getBoundingClientRect() { return { left: 0, top: 0, width: W, height: H, right: W, bottom: H }; }
    get clientWidth() { return W; } get clientHeight() { return H; }
    focus() {} blur() {} scrollIntoView() {} setPointerCapture() {} releasePointerCapture() {}
    showModal() { this.open = true; } close() { this.open = false; this.fire("close"); }
    getContext() { return { font: "", measureText: s => ({ width: String(s).length * 7 }) }; }
  }
  const phone = screen === "phone";
  const W = phone ? 375 : 1280, H = phone ? 620 : 760;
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
  const location = { pathname: "/", search: "", hash: "", protocol: "http:", get href() { return "http://localhost" + this.pathname + this.search + this.hash; } };
  const setUrl = url => { const u = new URL(url, "http://localhost/"); location.pathname = u.pathname; location.search = u.search; location.hash = u.hash; };
  const winListeners = {};
  const console_ = { log() {}, info() {}, warn: (...a) => fail(`${screen}: console.warn ${a.join(" ")}`), error: (...a) => fail(`${screen}: console.error ${a.join(" ")}`) };
  const ctx = {
    document, location, console: console_, URLSearchParams, URL, Promise, Math, JSON, Date,
    navigator: { clipboard: { writeText: () => Promise.resolve() } },
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
    history: {
      get state() { return hist[hi].state; },
      pushState(s, _, url) { hist.splice(hi + 1); hist.push({ state: s, url }); hi++; setUrl(url); },
      replaceState(s, _, url) { hist[hi] = { state: s, url: url || hist[hi].url }; setUrl(hist[hi].url); },
      back() { if (hi > 0) { hi--; setUrl(hist[hi].url); queue.push({ t: now, f: () => (winListeners.popstate || []).forEach(f => f({})) }); } },
    },
    matchMedia: q => ({
      matches: /prefers-reduced-motion/.test(q) ? false
        : /min-width: 1100px/.test(q) ? !phone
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
    for (const [i, s] of scripts.entries()) vm.runInContext(s, ctx, { filename: `index.html#script${i}` });
    await drain();
    const M = ctx.__mga;
    if (!M) return fail(`${screen}: no test hook window.__mga`);
    if (byId.get("ver").textContent !== "v" + M.version) fail(`${screen}: the version chip says ${byId.get("ver").textContent}`);
    const D = M.data;
    const st = () => M.state();
    if (!M.labels().length) fail(`${screen}: no names on the map`);
    // a click on a dot selects it, a double click re-centres on it. The browser aims
    // pointerup at the map once the map has captured the pointer (0.1.0 lost the click).
    const mapEl = byId.get("map");
    const dotOf = key => byId.get("g-dots").children.find(g => g.attrs.get("data-id") === key)?.children[0];
    const press = target => {
      mapEl.fire("pointerdown", { target, pointerId: 1, clientX: 200, clientY: 200 });
      mapEl.fire("pointerup", { target: mapEl, pointerId: 1, clientX: 200, clientY: 200 });
    };
    const dot = dotOf("mazumder2008decondensation");
    if (!dot) fail(`${screen}: no dot for mazumder2008decondensation`);
    else {
      press(dot); await drain();
      if (st().sel !== "mazumder2008decondensation") fail(`${screen}: clicking a dot does not select its paper (selected: ${st().sel})`);
      now += 1000;
      press(dot); press(dot); await drain();
      if (st().view.centre !== "mazumder2008decondensation") fail(`${screen}: a double click on a dot does not re-centre on it`);
      now += 1000;
      press(mapEl); await drain();
      if (st().sel !== null) fail(`${screen}: a click on the empty map does not clear the selection`);
      // a click on the band marked earlier keeps the field and centres it on its oldest paper
      const centre = st().view.centre, field = st().view.root;
      if (!M.frame().earlier) fail(`${screen}: no band marked earlier around ${centre}`);
      // the stub knows no attributes of the static HTML: check it there, then give it to the stub
      if (!/<circle id="earlier"[^>]*data-earlier/.test(html)) fail(`${screen}: the band #earlier has no data-earlier`);
      byId.get("earlier").setAttribute("data-earlier", "");
      press(byId.get("earlier")); await drain();
      if (st().view.root !== field || st().view.centre === centre || M.frame().earlier) fail(`${screen}: a click on the band marked earlier: ${JSON.stringify(st().view)}`);
      M.fullAtlas(); await drain();
      // a click on a field's name on the rim opens that field
      const label = byId.get("g-flabels").children.find(e => e.attrs.get("data-field") === "nucleus");
      if (!label) fail(`${screen}: no name of the field nucleus on the rim`);
      else { press(label); await drain(); if (st().view.root !== "nucleus") fail(`${screen}: a click on a field's name does not open it (${st().view.root})`); }
      M.fullAtlas(); await drain();
    }
    // select and re-centre
    M.select("jain2013modular"); await drain();
    if (st().sel !== "jain2013modular" || !/s=jain2013modular/.test(location.search)) fail(`${screen}: selecting a paper`);
    M.recentre("jain2013modular"); await drain();
    if (st().view.root !== "mechanotransduction" || st().view.centre !== "jain2013modular") fail(`${screen}: re-centring: ${JSON.stringify(st().view)}`);
    if (!M.frame().earlier) fail(`${screen}: no earlier band after re-centring on a later paper`);
    M.recentre("jain2013modular"); await drain();
    if (st().view.root !== "mechanotransduction/geometry") fail(`${screen}: a second re-centre goes one level deeper`);
    M.up(); await drain();
    if (st().view.root !== "mechanotransduction") fail(`${screen}: up`);
    ctx.history.back(); await drain();
    if (st().view.root !== "mechanotransduction/geometry") fail(`${screen}: back: ${JSON.stringify(st().view)}`);
    M.fullAtlas(); await drain();
    if (st().view.root !== null || st().view.centre !== D.centre) fail(`${screen}: the whole atlas`);
    // claims, chains, levels
    M.setMode("claims"); await drain();
    const chained = D.claims.find(c => c.pre.length);
    M.select(chained.id); await drain();
    if (st().mode !== "claims" || st().sel !== chained.id) fail(`${screen}: selecting a claim in the claims view`);
    M.recentre(chained.id); await drain();
    if (st().view.centre !== chained.paper) fail(`${screen}: re-centring on a claim centres its paper`);
    M.setLevel("chromatin"); await drain();
    if (!/lv=chromatin/.test(location.search)) fail(`${screen}: the level is not in the address`);
    M.setLevel(null); M.setMode("papers"); await drain();
    for (const f of D.fields) { M.drill(f.id); await drain(); if (st().view.root !== f.id) fail(`${screen}: opening ${f.id}`); }
    M.fullAtlas(); await drain();
    // the address round trip
    const q = st().query;
    const back = M.readUrl();
    if (back.view.root !== st().view.root || back.mode !== st().mode) fail(`${screen}: the address does not read back (${q})`);
    // list and search
    M.setList(true); await drain();
    if (!byId.get("list").innerHTML.includes("rowbtn")) fail(`${screen}: the list is empty`);
    M.setMode("claims"); await drain();
    if (!byId.get("list").innerHTML.includes("rowbtn")) fail(`${screen}: the list of claims is empty`);
    M.setMode("papers"); M.setList(false); await drain();
    for (const term of ["mazumder", "2013", "chromatin", "Shivashankar 1997"]) if (!M.search(term).length) fail(`${screen}: search finds nothing for "${term}"`);
    if (M.search("zzzzqqq").length) fail(`${screen}: search finds something for nonsense`);
    // keys
    for (const key of ["+", "-", "0", "v", "v", "l", "l", "u", "Escape"]) { document.fire("keydown", { key }); await drain(); }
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
    // every paper and claim panel renders
    for (const p of D.papers) M.select(p.key);
    for (const c of D.claims) M.select(c.id);
    await drain();
    M.select(null); await drain();
    return `${screen}: ${targets.length} help entries, ${D.papers.length} paper and ${D.claims.length} claim panels`;
  })().catch(e => fail(`${screen}: ${e.stack || e}`));
}

const done = [];
for (const screen of ["desktop", "phone"]) done.push(await run(screen));
if (failures) process.exitCode = 1;
else console.log("smoke OK: " + done.join("; "));
