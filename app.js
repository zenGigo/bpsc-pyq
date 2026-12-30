"use strict";
const $ = (s, el) => (el || document).querySelector(s);
const app = $("#app");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KEYS = ["A", "B", "C", "D", "E"];
const CH_ICON = { "ancient-history": ["🏛️", "#fef3c7"], "medieval-history": ["🕌", "#ede9fe"], "modern-history": ["🇮🇳", "#ffedd5"], "bihar": ["🌸", "#fce7f3"], "geography": ["🌍", "#dcfce7"], "polity": ["⚖️", "#dbeafe"], "economy": ["📈", "#fef9c3"], "science": ["🔬", "#cffafe"], "environment": ["🌿", "#dcfce7"], "current-affairs": ["📰", "#ffe4e6"], "maths-reasoning": ["🧮", "#e0e7ff"] };
let INDEX = null;
const chapterCache = {};
let ALL = null;
let view = "home";
let session = null;
let timerInt = null;

/* ---------- state ---------- */
const LS = "bpsc-pyq-v1";
let S = load();
function load() {
  try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; }
}
S.attempts = S.attempts || {};      // id -> {r:c|w|s, conf, reason, ch, kind, n, ts}
S.bookmarks = S.bookmarks || [];
S.revision = S.revision || {};      // id -> {due, stage}
S.days = S.days || {};              // yyyy-mm-dd -> count
S.mission = S.mission || null;      // {date, ids, done}
function save() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch {} }
const today = () => new Date().toISOString().slice(0, 10);

/* ---------- data ---------- */
async function getIndex() {
  if (!INDEX) INDEX = await (await fetch("data/index.json")).json();
  return INDEX;
}
async function getChapter(ch) {
  if (!chapterCache[ch]) {
    const idx = await getIndex();
    const c = idx.chapters.find((x) => x.id === ch);
    const parts = await Promise.all(c.parts.map(async (f) => await (await fetch("data/" + f)).json()));
    chapterCache[ch] = parts.flat();
  }
  return chapterCache[ch];
}
async function getAll() {
  if (ALL) return ALL;
  const idx = await getIndex();
  const parts = await Promise.all(idx.chapters.map((c) => getChapter(c.id)));
  ALL = parts.flat();
  return ALL;
}
const chName = (id) => { const c = INDEX && INDEX.chapters.find((x) => x.id === id); return c ? c.name : id; };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; setTimeout(() => (t.hidden = true), 2200); }
function loading() { app.innerHTML = '<div class="loading"><div class="spin"></div></div>'; }

/* ---------- stats ---------- */
function stats() {
  const at = Object.values(S.attempts);
  const c = at.filter((a) => a.r === "c").length, w = at.filter((a) => a.r === "w").length, s = at.filter((a) => a.r === "s").length;
  const due = Object.entries(S.revision).filter(([, v]) => v.due <= Date.now()).length;
  let streak = 0; const d = new Date();
  if (!S.days[today()]) d.setDate(d.getDate() - 1);
  while (S.days[d.toISOString().slice(0, 10)]) { streak++; d.setDate(d.getDate() - 1); }
  return { total: at.length, c, w, s, acc: c + w ? Math.round((c / (c + w)) * 100) : 0, due, streak, todayCount: S.days[today()] || 0 };
}
function record(q, result, conf) {
  const prev = S.attempts[q.i];
  S.attempts[q.i] = { r: result, conf: conf || (prev && prev.conf) || null, reason: prev && prev.reason, ch: q.c, kind: q.k, n: (prev ? prev.n : 0) + 1, ts: Date.now() };
  S.days[today()] = (S.days[today()] || 0) + 1;
  const stages = [1, 3, 7, 15, 30];
  if (result === "w" || S.bookmarks.includes(q.i)) {
    const st = S.revision[q.i] ? Math.min(S.revision[q.i].stage, 0) : 0;
    S.revision[q.i] = { due: Date.now() + stages[0] * 864e5, stage: st };
  } else if (result === "c" && S.revision[q.i]) {
    const st = Math.min(S.revision[q.i].stage + 1, stages.length - 1);
    S.revision[q.i] = { due: Date.now() + stages[st] * 864e5, stage: st };
  }
  save();
}

/* ---------- home ---------- */
async function renderHome() {
  view = "home"; setNav();
  const idx = await getIndex();
  const st = stats();
  const donePct = idx.counts.original ? Math.min(100, Math.round((Object.keys(S.attempts).length / idx.counts.original) * 100)) : 0;
  const m = S.mission && S.mission.date === today() ? S.mission : null;
  app.innerHTML = `
  <section class="card hero">
    <div class="row"><div><h2 style="margin:0">Daily Mission</h2><div class="mut">30 questions</div></div>
    <div style="text-align:right"><div class="big">${st.streak} 🔥</div><div class="mut">day streak</div></div></div>
    <div class="bar"><i style="width:${m ? Math.round((m.done.length / m.ids.length) * 100) : 0}%"></i></div>
    <div class="row"><span class="mut">${m ? m.done.length + " / " + m.ids.length : "Not started"}</span>
    <button class="btn small" style="background:#fff;color:#312e81" id="missionBtn">${m && m.done.length ? "Continue" : "Start"} →</button></div>
  </section>
  <div class="grid3">
    <div class="card stat"><div class="n">${idx.counts.original.toLocaleString("en-IN")}</div><div class="l">🔴 Original</div></div>
    <div class="card stat"><div class="n">${idx.counts.similar.toLocaleString("en-IN")}</div><div class="l">🟢 Similar</div></div>
    <div class="card stat"><div class="n">${st.acc}%</div><div class="l">Accuracy</div></div>
  </div>
  <div class="grid2">
    <button class="btn" id="goTopics" style="padding:20px 10px">▦<br>Topic-wise</button>
    <button class="btn org" id="goMixed" style="padding:20px 10px">⇄<br>Mixed Practice</button>
  </div>
  <section class="card" style="margin-top:12px">
    <div class="row"><h3>Progress</h3><span class="chip">${donePct}%</span></div>
    <div class="bar light"><i style="width:${donePct}%"></i></div>
    <div class="row mut"><span>Attempted ${st.total}</span><span>Today ${st.todayCount}</span><span>Revision due ${st.due}</span></div>
  </section>
  <section class="card">
    <h3>Coverage</h3>
    <div class="row mut"><span>18 papers · 2001–2025</span><span>Deleted ${idx.counts.deleted}</span></div>
    <div class="row mut" style="margin-top:6px"><span>Similar ready</span><span>${idx.counts.similar.toLocaleString("en-IN")} / ${(idx.counts.original * 2).toLocaleString("en-IN")}</span></div>
    <div class="bar light"><i style="width:${Math.round((idx.counts.similar / (idx.counts.original * 2)) * 100)}%"></i></div>
    ${idx.counts.relatedPoints != null ? `<div class="row mut" style="margin-top:6px"><span>💡 Hint points</span><span>${idx.counts.relatedPoints.toLocaleString("en-IN")} / ${idx.counts.total.toLocaleString("en-IN")}</span></div>
    <div class="bar light"><i style="width:${Math.round((idx.counts.relatedPoints / idx.counts.total) * 100)}%"></i></div>` : ""}
  </section>`;
  $("#missionBtn").onclick = startMission;
  $("#goTopics").onclick = renderTopics;
  $("#goMixed").onclick = renderMixedSetup;
}
async function startMission() {
  loading();
  const all = (await getAll()).filter((q) => !q.d);
  let m = S.mission;
  if (!m || m.date !== today()) {
    const dueIds = Object.entries(S.revision).filter(([, v]) => v.due <= Date.now()).map(([id]) => +id);
    const byId = new Map(all.map((q) => [q.i, q]));
    const weak = weakChapters();
    const pool = shuffle(all.filter((q) => q.k === "original" && !S.attempts[q.i]));
    const weakPool = pool.filter((q) => weak.includes(q.c));
    const ids = [];
    for (const id of dueIds) if (byId.has(id) && ids.length < 10) ids.push(id);
    for (const q of weakPool) if (ids.length < 20 && !ids.includes(q.i)) ids.push(q.i);
    for (const q of pool) if (ids.length < 30 && !ids.includes(q.i)) ids.push(q.i);
    m = S.mission = { date: today(), ids, done: [] };
    save();
  }
  const byId = new Map(all.map((q) => [q.i, q]));
  const qs = m.ids.filter((id) => !m.done.includes(id)).map((id) => byId.get(id)).filter(Boolean);
  if (!qs.length) { toast("Mission complete 🎉"); return renderHome(); }
  startSession(qs, { mode: "practice", title: "Daily Mission", mission: true });
}
function weakChapters() {
  const by = {};
  for (const a of Object.values(S.attempts)) {
    by[a.ch] = by[a.ch] || { c: 0, w: 0 };
    if (a.r === "c") by[a.ch].c++; if (a.r === "w") by[a.ch].w++;
  }
  return Object.entries(by).filter(([, v]) => v.c + v.w >= 5).sort((a, b) => a[1].c / (a[1].c + a[1].w) - b[1].c / (b[1].c + b[1].w)).slice(0, 3).map(([k]) => k);
}

/* ---------- topics ---------- */
async function renderTopics() {
  view = "topics"; setNav();
  const idx = await getIndex();
  app.innerHTML = `<input type="search" id="q" placeholder="Search questions…" autocomplete="off">
  <div id="searchOut"></div>
  ${idx.chapters.map((c) => {
    const [ic, bg] = CH_ICON[c.id] || ["📘", "#eef2ff"];
    const at = Object.values(S.attempts).filter((a) => a.ch === c.id);
    const acc = at.filter((a) => a.r === "c").length, tot = at.filter((a) => a.r !== "s").length;
    return `<button class="topic" data-ch="${c.id}"><span class="ic" style="background:${bg}">${ic}</span>
    <span class="t"><strong>${esc(c.name)}</strong><span class="mut">${c.original} 🔴 · ${c.similar} 🟢${tot ? " · " + Math.round((acc / tot) * 100) + "%" : ""}</span></span><span>›</span></button>`;
  }).join("")}
  <section class="card"><h3>Paper-wise</h3>
  <select id="paperSel"><option value="">Select paper…</option>
  ${idx.papers.map((p) => `<option value="${esc(p.code)}">${esc(p.title)} (${p.year}) · ${p.total}</option>`).join("")}
  </select><button class="btn sec" id="paperBtn">Start Paper</button></section>`;
  app.querySelectorAll("[data-ch]").forEach((b) => (b.onclick = () => renderChapter(b.dataset.ch)));
  $("#paperBtn").onclick = async () => {
    const code = $("#paperSel").value;
    if (!code) return toast("Select a paper");
    loading();
    const all = await getAll();
    const qs = all.filter((q) => q.pc === code && q.k === "original").sort((a, b) => a.q - b.q);
    startSession(qs, { mode: "test", title: qs[0] ? qs[0].pt : code, minutes: Math.round(qs.length * 0.8) });
  };
  let deb;
  $("#q").oninput = (e) => {
    clearTimeout(deb);
    const term = e.target.value.trim().toLowerCase();
    deb = setTimeout(async () => {
      const out = $("#searchOut");
      if (term.length < 3) { out.innerHTML = ""; return; }
      out.innerHTML = '<div class="card mut">Searching…</div>';
      const all = await getAll();
      const hits = all.filter((q) => !q.d && q.s.toLowerCase().includes(term)).slice(0, 30);
      out.innerHTML = hits.length ? hits.map((q) => `<button class="topic" data-hit="${q.i}"><span class="dot ${q.k === "original" ? "r" : "g"}"></span><span class="t"><strong style="font-weight:600;font-size:14px">${esc(q.s.slice(0, 110))}</strong><span class="mut">${esc(chName(q.c))} · ${q.y || ""}</span></span></button>`).join("") : '<div class="card empty">No match</div>';
      out.querySelectorAll("[data-hit]").forEach((b) => (b.onclick = () => {
        const q = hits.find((x) => x.i === +b.dataset.hit);
        startSession([q], { mode: "practice", title: "Search" });
      }));
    }, 300);
  };
}
async function renderChapter(ch) {
  view = "topics"; setNav();
  const idx = await getIndex();
  const c = idx.chapters.find((x) => x.id === ch);
  app.innerHTML = `<div class="row"><button class="btn ghost small" id="back">← Topics</button><span class="chip">${c.original} 🔴 · ${c.similar} 🟢</span></div>
  <h2 style="margin:14px 0">${esc(c.name)}</h2>
  <div class="seg" id="kindSeg">
    <button data-k="original" class="on">🔴 Original</button><button data-k="similar">🟢 Similar</button><button data-k="both">Both</button>
  </div>
  <label class="fl">Questions</label>
  <div class="seg" id="nSeg"><button data-n="10">10</button><button data-n="25" class="on">25</button><button data-n="50">50</button><button data-n="0">All</button></div>
  <button class="btn" id="startBtn">Start Practice</button>`;
  let kind = "original", n = 25;
  const seg = (id, fn) => app.querySelectorAll(id + " button").forEach((b) => (b.onclick = () => { app.querySelectorAll(id + " button").forEach((x) => x.classList.remove("on")); b.classList.add("on"); fn(b.dataset); }));
  seg("#kindSeg", (d) => (kind = d.k));
  seg("#nSeg", (d) => (n = +d.n));
  $("#back").onclick = renderTopics;
  $("#startBtn").onclick = async () => {
    loading();
    let qs = (await getChapter(ch)).filter((q) => !q.d && (kind === "both" || q.k === kind));
    qs = shuffle(qs);
    if (n) qs = qs.slice(0, n);
    if (!qs.length) { toast("No questions yet"); return renderChapter(ch); }
    startSession(qs, { mode: "practice", title: c.name });
  };
}

/* ---------- mixed ---------- */
async function renderMixedSetup() {
  view = "mixed"; setNav();
  await getIndex();
  app.innerHTML = `<h2 style="margin:4px 0 14px">Mixed Practice</h2>
  <div class="seg" id="kindSeg"><button data-k="original" class="on">🔴 Original</button><button data-k="similar">🟢 Similar</button><button data-k="both">Both</button></div>
  <label class="fl">Questions</label>
  <div class="seg" id="nSeg"><button data-n="25" class="on">25</button><button data-n="50">50</button><button data-n="100">100</button><button data-n="150">150</button></div>
  <div class="card">
    <div class="switch"><span>Timed test</span><input type="checkbox" id="timed"></div>
    <div class="mut">+1 correct · −1/3 wrong · skip = 0</div>
  </div>
  <button class="btn org" id="startBtn">Start</button>`;
  let kind = "original", n = 25;
  const seg = (id, fn) => app.querySelectorAll(id + " button").forEach((b) => (b.onclick = () => { app.querySelectorAll(id + " button").forEach((x) => x.classList.remove("on")); b.classList.add("on"); fn(b.dataset); }));
  seg("#kindSeg", (d) => (kind = d.k));
  seg("#nSeg", (d) => (n = +d.n));
  $("#startBtn").onclick = async () => {
    loading();
    const all = (await getAll()).filter((q) => !q.d && (kind === "both" || q.k === kind));
    const qs = shuffle(all).slice(0, n);
    const timed = $("#timed").checked;
    startSession(qs, { mode: timed ? "test" : "practice", title: "Mixed Practice", minutes: Math.round(n * 0.8) });
  };
}

/* ---------- session ---------- */
function startSession(qs, opts) {
  clearInterval(timerInt);
  session = { qs, i: 0, mode: opts.mode, title: opts.title, mission: !!opts.mission, answers: {}, conf: {}, checked: {}, started: Date.now(), endsAt: opts.mode === "test" ? Date.now() + (opts.minutes || 20) * 60000 : null };
  view = "session"; setNav();
  if (session.endsAt) {
    timerInt = setInterval(() => {
      const el = $("#timer");
      if (!el) return;
      const left = session.endsAt - Date.now();
      if (left <= 0) { clearInterval(timerInt); return finishTest(); }
      el.textContent = fmtTime(left);
      el.classList.toggle("low", left < 60000);
    }, 500);
  }
  renderQuestion();
}
const fmtTime = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
function qBadge(q) {
  return q.k === "original"
    ? `<span class="chip red"><span class="dot r"></span>Original PYQ</span><span class="chip">${esc(q.pt || "")} ${q.y || ""}</span>`
    : `<span class="chip grn"><span class="dot g"></span>Similar</span>`;
}
function renderQuestion() {
  const s = session, q = s.qs[s.i];
  if (!q) return s.mode === "test" ? finishTest() : renderHome();
  const picked = s.answers[q.i];
  const checked = s.checked[q.i];
  const opts = KEYS.filter((k) => q.o && q.o[k] != null && String(q.o[k]).trim() !== "");
  app.innerHTML = `
  <div class="row"><button class="btn ghost small" id="exitBtn">← Exit</button>
    <span class="mut"><strong>${s.i + 1}</strong> / ${s.qs.length}</span>
    ${s.endsAt ? `<span class="timer" id="timer">${fmtTime(s.endsAt - Date.now())}</span>` : `<span class="chip">${esc(s.title)}</span>`}
  </div>
  <div class="bar light"><i style="width:${Math.round(((s.i) / s.qs.length) * 100)}%"></i></div>
  <section class="card">
    <div class="qhead">${qBadge(q)}<span class="chip">${esc(chName(q.c))}</span>
      <span style="flex:1"></span>
      <button class="iconbtn ${S.bookmarks.includes(q.i) ? "on" : ""}" id="bmBtn" title="Bookmark">🔖</button></div>
    <div class="qtext">${esc(q.s)}</div>
    <div id="opts">${opts.map((k) => {
      let cls = "opt";
      if (checked) { if (k === q.a) cls += " right"; else if (k === picked) cls += " wrong"; }
      else if (k === picked) cls += " sel";
      return `<button class="${cls}" data-k="${k}" ${checked ? "disabled" : ""}><span class="k">${k}</span><span>${esc(q.o[k])}</span></button>`;
    }).join("")}</div>
    ${s.mode === "practice" && !checked ? `<div class="conf" id="confRow">
      ${[["sure", "Sure"], ["fifty", "50-50"], ["guess", "Guess"]].map(([v, l]) => `<button data-v="${v}" class="${s.conf[q.i] === v ? "on" : ""}">${l}</button>`).join("")}
    </div>` : ""}
    <div id="feedback">${checked ? feedbackHtml(q, picked) : ""}</div>
    <div class="navrow">
      ${s.i > 0 ? `<button class="btn ghost" id="prevBtn">← Prev</button>` : ""}
      ${s.mode === "practice" && !checked ? `<button class="btn" id="checkBtn" ${picked ? "" : "disabled"}>Check</button><button class="btn ghost" id="skipBtn">Skip</button>` : ""}
      ${s.mode === "test" ? `<button class="btn ghost" id="skipBtn">Skip</button>` : ""}
      ${(checked || s.mode === "test") ? `<button class="btn" id="nextBtn">${s.i === s.qs.length - 1 ? (s.mode === "test" ? "Submit" : "Finish") : "Next →"}</button>` : ""}
    </div>
  </section>`;
  $("#exitBtn").onclick = () => { clearInterval(timerInt); session = null; renderHome(); };
  $("#bmBtn").onclick = (e) => {
    const i = S.bookmarks.indexOf(q.i);
    if (i >= 0) S.bookmarks.splice(i, 1); else { S.bookmarks.push(q.i); if (!S.revision[q.i]) S.revision[q.i] = { due: Date.now() + 864e5, stage: 0 }; }
    save(); e.currentTarget.classList.toggle("on");
  };
  app.querySelectorAll(".opt").forEach((b) => (b.onclick = () => { s.answers[q.i] = b.dataset.k; renderQuestion(); }));
  const confRow = $("#confRow");
  if (confRow) confRow.querySelectorAll("button").forEach((b) => (b.onclick = () => { s.conf[q.i] = b.dataset.v; renderQuestion(); }));
  const check = $("#checkBtn");
  if (check) check.onclick = () => {
    s.checked[q.i] = true;
    record(q, s.answers[q.i] === q.a ? "c" : "w", s.conf[q.i]);
    if (s.mission && S.mission && !S.mission.done.includes(q.i)) { S.mission.done.push(q.i); save(); }
    renderQuestion();
  };
  const skip = $("#skipBtn");
  if (skip) skip.onclick = () => {
    if (s.mode === "practice") { record(q, "s", s.conf[q.i]); if (s.mission && S.mission && !S.mission.done.includes(q.i)) { S.mission.done.push(q.i); save(); } }
    nextQ();
  };
  const prev = $("#prevBtn"); if (prev) prev.onclick = () => { s.i--; renderQuestion(); };
  const next = $("#nextBtn"); if (next) next.onclick = nextQ;
  const simBtn = $("#simBtn");
  if (simBtn) simBtn.onclick = async () => {
    simBtn.disabled = true; simBtn.textContent = "Loading…";
    const all = await getAll();
    const sims = all.filter((x) => x.p === q.i && !x.d);
    if (!sims.length) { simBtn.textContent = "Similar: pending"; return; }
    s.qs.splice(s.i + 1, 0, ...sims.filter((x) => !s.qs.some((y) => y.i === x.i)));
    toast(sims.length + " Similar added");
    nextQ();
  };
  app.querySelectorAll("[data-reason]").forEach((b) => (b.onclick = () => {
    if (S.attempts[q.i]) { S.attempts[q.i].reason = b.dataset.reason; save(); }
    app.querySelectorAll("[data-reason]").forEach((x) => x.classList.remove("on"));
    b.classList.add("on");
  }));
}
function nextQ() {
  const s = session;
  if (s.i >= s.qs.length - 1) { clearInterval(timerInt); return s.mode === "test" ? finishTest() : finishPractice(); }
  s.i++; renderQuestion(); window.scrollTo(0, 0);
}
const hl = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<strong class="hl">$1</strong>');
function hintHtml(q) {
  let ee = q.ee || q.expl || null;
  if (ee) ee = ee.replace(/^\s*The correct answer is option\s*['"]?[A-E]['"]?\s*[.:]?\s*/i, "").trim() || null;
  const eh = q.eh || null, mt = q.mt || null;
  const pts = Array.isArray(q.rp) ? q.rp.filter(Boolean).slice(0, 5) : [];
  let body = "";
  if (ee || eh || mt || q.cn) {
    body += ee ? `<div>${esc(ee)}</div>` : "";
    body += eh ? `<div class="hi">${esc(eh)}</div>` : "";
    body += q.cn && !ee ? `<div>${esc(q.cn)}</div>` : "";
    body += mt ? `<div class="trick">💡 ${esc(mt)}</div>` : "";
  } else {
    body += `<div>Answer ${esc(q.a)}${q.o && q.o[q.a] ? ": " + esc(q.o[q.a]) : ""} · ${esc(q.t || chName(q.c))}</div>`;
  }
  if (pts.length) {
    body += `<div class="rptitle">📌 Related Points</div><ul class="rpoints">${pts.map((p) => `<li>${hl(p)}</li>`).join("")}</ul>`;
  } else {
    body += `<div class="rpsoon">Related points coming soon</div>`;
  }
  return `<details class="hint"><summary><span class="hintic">💡</span><span class="hintt">Hint / Short Note</span><span class="chev">▾</span></summary><div class="hintbody">${body}</div></details>`;
}
function feedbackHtml(q, picked) {
  const ok = picked === q.a;
  let h = `<div class="result ${ok ? "ok" : "no"}">${ok ? "✓ Correct" : "✗ Wrong"} · Answer ${esc(q.a)}</div>`;
  if (!ok) h += `<div class="conf">${[["concept", "Concept"], ["confusion", "Confusion"], ["silly", "Silly"], ["guess", "Guess"], ["time", "Time"]].map(([v, l]) => `<button data-reason="${v}" class="${S.attempts[q.i] && S.attempts[q.i].reason === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
  h += hintHtml(q);
  if (q.k === "original") h += `<button class="btn sec" id="simBtn">🟢 Similar (2)</button>`;
  return h;
}
function finishPractice() {
  const s = session;
  const done = s.qs.filter((q) => s.checked[q.i]);
  const c = done.filter((q) => s.answers[q.i] === q.a).length;
  session = null;
  app.innerHTML = `<section class="card" style="text-align:center;padding:30px 16px">
    <div class="big">${c} / ${done.length}</div><div class="mut">correct</div>
    <div class="bar light"><i style="width:${done.length ? Math.round((c / done.length) * 100) : 0}%"></i></div>
    <button class="btn" onclick="renderHome()">Home</button>
    <button class="btn ghost" style="margin-top:10px" onclick="renderAnalysis()">Analysis</button></section>`;
}
function finishTest() {
  const s = session; if (!s) return renderHome();
  clearInterval(timerInt);
  let c = 0, w = 0, sk = 0;
  for (const q of s.qs) {
    const a = s.answers[q.i];
    if (!a) { sk++; record(q, "s"); }
    else if (a === q.a) { c++; record(q, "c"); }
    else { w++; record(q, "w"); }
  }
  const score = Math.round((c - w / 3) * 100) / 100;
  const mins = Math.max(1, Math.round((Date.now() - s.started) / 60000));
  const review = s.qs.map((q) => {
    const a = s.answers[q.i];
    return `<div class="review"><span class="dot ${q.k === "original" ? "r" : "g"}"></span> <strong>${a ? (a === q.a ? "✓" : "✗") : "—"}</strong> ${esc(q.s.slice(0, 140))}<br><span class="mut">Answer ${esc(q.a)}${a && a !== q.a ? " · You: " + esc(a) : ""} · ${esc(chName(q.c))}</span>${hintHtml(q)}</div>`;
  }).join("");
  session = null;
  app.innerHTML = `<section class="card" style="text-align:center">
    <div class="big">${score}</div><div class="mut">score / ${s.qs.length} · ${mins} min</div>
    <div class="grid3" style="margin-top:14px">
      <div class="stat"><div class="n" style="color:var(--grn)">${c}</div><div class="l">Correct</div></div>
      <div class="stat"><div class="n" style="color:var(--red)">${w}</div><div class="l">Wrong</div></div>
      <div class="stat"><div class="n">${sk}</div><div class="l">Skipped</div></div>
    </div>
    <button class="btn" onclick="renderHome()">Home</button>
    <button class="btn ghost" style="margin-top:10px" onclick="renderAnalysis()">Analysis</button></section>
  <section class="card"><h3>Review</h3>${review}</section>`;
  window.scrollTo(0, 0);
}

/* ---------- analysis ---------- */
function donut(parts, center) {
  const total = parts.reduce((a, p) => a + p.v, 0);
  if (!total) return '<div class="empty">No attempts yet</div>';
  const R = 52, C = 2 * Math.PI * R;
  let off = 0;
  const segs = parts.filter((p) => p.v > 0).map((p) => {
    const len = (p.v / total) * C;
    const el = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${p.color}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`;
    off += len; return el;
  }).join("");
  return `<div class="donutwrap"><svg width="140" height="140" viewBox="0 0 140 140">${segs}
    <text x="70" y="66" text-anchor="middle" font-size="24" font-weight="800" fill="#17142e">${center}</text>
    <text x="70" y="86" text-anchor="middle" font-size="11" fill="#6b6884">accuracy</text></svg>
    <div class="legend">${parts.map((p) => `<div><span class="dot" style="background:${p.color}"></span>${p.label}: <strong>${p.v}</strong></div>`).join("")}</div></div>`;
}
async function renderAnalysis() {
  view = "analysis"; setNav();
  await getIndex();
  const st = stats();
  const at = Object.values(S.attempts);
  const byCh = {};
  for (const a of at) { byCh[a.ch] = byCh[a.ch] || { c: 0, w: 0 }; if (a.r === "c") byCh[a.ch].c++; if (a.r === "w") byCh[a.ch].w++; }
  const reasons = {};
  for (const a of at) if (a.r === "w" && a.reason) reasons[a.reason] = (reasons[a.reason] || 0) + 1;
  const conf = { sure: [0, 0], fifty: [0, 0], guess: [0, 0] };
  for (const a of at) if (a.conf && conf[a.conf] && a.r !== "s") { conf[a.conf][1]++; if (a.r === "c") conf[a.conf][0]++; }
  const orig = at.filter((a) => a.kind === "original"), sim = at.filter((a) => a.kind === "similar");
  const accOf = (arr) => { const c = arr.filter((a) => a.r === "c").length, w = arr.filter((a) => a.r === "w").length; return c + w ? Math.round((c / (c + w)) * 100) + "%" : "—"; };
  app.innerHTML = `<h2 style="margin:4px 0 14px">Analysis</h2>
  <section class="card">${donut([
    { label: "Correct", v: st.c, color: "#16a34a" },
    { label: "Wrong", v: st.w, color: "#dc2626" },
    { label: "Skipped", v: st.s, color: "#f97316" },
  ], st.acc + "%")}
  <div class="row mut" style="margin-top:10px"><span>🔴 Original ${accOf(orig)}</span><span>🟢 Similar ${accOf(sim)}</span><span>Streak ${st.streak} 🔥</span></div></section>
  <section class="card"><h3>Topic accuracy</h3>
  ${Object.keys(byCh).length ? Object.entries(byCh).map(([ch, v]) => {
    const t = v.c + v.w, p = t ? Math.round((v.c / t) * 100) : 0;
    return `<div class="accrow"><div class="row"><span>${esc(chName(ch))}</span><strong>${p}%</strong></div><div class="bar light"><i style="width:${p}%"></i></div></div>`;
  }).join("") : '<div class="empty">No attempts yet</div>'}</section>
  <div class="grid2">
    <section class="card"><h3>Mistakes</h3>${Object.keys(reasons).length ? donut(Object.entries(reasons).map(([k, v], i) => ({ label: k, v, color: ["#dc2626", "#f97316", "#eab308", "#4f46e5", "#0d9488"][i % 5] })), st.w) : '<div class="empty">—</div>'}</section>
    <section class="card"><h3>Confidence</h3>
    ${[["sure", "Sure"], ["fifty", "50-50"], ["guess", "Guess"]].map(([k, l]) => `<div class="row" style="padding:7px 0"><span>${l}</span><strong>${conf[k][1] ? Math.round((conf[k][0] / conf[k][1]) * 100) + "%" : "—"}</strong></div>`).join("")}
    <div class="row" style="padding:7px 0;border-top:1px solid var(--line)"><span>Revision due</span><strong>${st.due}</strong></div></section>
  </div>`;
}

/* ---------- saved ---------- */
async function renderSaved() {
  view = "saved"; setNav();
  await getIndex();
  const wrongIds = Object.entries(S.attempts).filter(([, a]) => a.r === "w").map(([id]) => +id);
  const dueIds = Object.entries(S.revision).filter(([, v]) => v.due <= Date.now()).map(([id]) => +id);
  app.innerHTML = `<h2 style="margin:4px 0 14px">Saved</h2>
  <div class="grid3">
    <div class="card stat"><div class="n">${S.bookmarks.length}</div><div class="l">🔖 Saved</div></div>
    <div class="card stat"><div class="n">${wrongIds.length}</div><div class="l">✗ Wrong</div></div>
    <div class="card stat"><div class="n">${dueIds.length}</div><div class="l">↻ Due</div></div>
  </div>
  <button class="btn" id="revBtn" ${dueIds.length ? "" : "disabled"}>Start Revision (${dueIds.length})</button>
  <button class="btn sec" id="wrongBtn" style="margin-top:10px" ${wrongIds.length ? "" : "disabled"}>Wrong Notebook (${wrongIds.length})</button>
  <button class="btn ghost" id="bmBtn2" style="margin-top:10px" ${S.bookmarks.length ? "" : "disabled"}>Bookmarks (${S.bookmarks.length})</button>
  <button class="btn ghost" id="resetBtn" style="margin-top:22px;color:var(--red)">Reset progress</button>`;
  const start = async (ids, title) => {
    loading();
    const all = await getAll();
    const byId = new Map(all.map((q) => [q.i, q]));
    const qs = shuffle(ids.map((id) => byId.get(id)).filter((q) => q && !q.d));
    if (!qs.length) { toast("Nothing here"); return renderSaved(); }
    startSession(qs, { mode: "practice", title });
  };
  $("#revBtn").onclick = () => start(dueIds, "Revision");
  $("#wrongBtn").onclick = () => start(wrongIds, "Wrong Notebook");
  $("#bmBtn2").onclick = () => start(S.bookmarks.slice(), "Bookmarks");
  $("#resetBtn").onclick = () => {
    if (!confirm("Reset all progress?")) return;
    S = { attempts: {}, bookmarks: [], revision: {}, days: {}, mission: null };
    save(); toast("Reset done"); renderSaved();
  };
}

/* ---------- nav / boot ---------- */
function setNav() {
  document.querySelectorAll("#bottomnav button").forEach((b) => b.classList.toggle("active", b.dataset.nav === view));
}
document.querySelectorAll("#bottomnav button").forEach((b) => (b.onclick = () => {
  clearInterval(timerInt); session = null;
  ({ home: renderHome, topics: renderTopics, mixed: renderMixedSetup, analysis: renderAnalysis, saved: renderSaved })[b.dataset.nav]();
  window.scrollTo(0, 0);
}));
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); deferredInstall = e;
  const btn = $("#installBtn"); btn.hidden = false;
  btn.onclick = async () => { deferredInstall.prompt(); await deferredInstall.userChoice; btn.hidden = true; };
});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
renderHome().catch(() => { app.innerHTML = '<div class="card empty">Load failed. Check connection.</div>'; });
