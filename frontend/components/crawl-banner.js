import { S, log, save } from "../core/state.js";
import { api } from "../core/api.js";
import { $, esc, meter, toast } from "../core/utils.js";

export function runCardHtml() {
  const r = S.run;
  const en = S.sources.filter(s => s.enabled).length;
  const on = r && r.running;
  const btn = on
    ? (S.stopping
        ? '<button class="b p" disabled>Stopping…</button>'
        : '<button class="b p" disabled>Researching…</button> <button class="b" id="stopCrawlBtn">Stop</button>')
    : '<button class="b p" id="startCrawlBtn">Start research</button>';

  return `<div class="card" id="run"><div class="bar" style="margin:0">${btn}<span class="mut">Ready (0%) · Visits ${en} enabled sources.</span></div>${r ? runBodyHtml(r) : ""}</div>`;
}

function runBodyHtml(r) {
  const pc = r.total ? Math.round((r.done / r.total) * 100) : 0;
  const nm = id => (S.sources.find(s => s.id === id) || { program: id }).program;
  const cl = { ok: "ok", error: "bad", running: "warn", waiting: "mut", skipped: "mut", needs_login: "warn" };
  const loginBanner =
    r.login_prompted && r.login_prompted.length
      ? `<div style="margin:8px 0;padding:8px 10px;border:1px solid var(--warn);border-radius:6px"><b class="warn">Login Required:</b> Opened browser window for ${r.login_prompted.map(u => `<code>${esc(u)}</code>`).join(", ")}. Log in inside that browser window, then click <b>Start research</b> again.</div>`
      : "";

  return (
    (r.msg ? `<p class="bad" style="margin:10px 0 0">${esc(r.msg)}</p>` : "") +
    loginBanner +
    (r.total ? `<p style="margin:10px 0 4px">${meter(pc)} ${r.done}/${r.total} sources, <b>${r.new || 0}</b> new offers${r.running ? "" : " (finished)"}</p>` : "") +
    (r.sources || [])
      .map(s => `<span class="chip ${s.status === "ok" ? "g" : s.status === "error" ? "r" : s.status === "needs_login" ? "w" : ""}" title="${esc(s.error || s.note || "")}">${esc(nm(s.id))}: <span class="${cl[s.status] || "mut"}">${esc(s.status)}${s.found != null && s.status === "ok" ? " · " + s.found + " new" : ""}${s.note ? " · " + esc(s.note) : ""}</span></span>`)
      .join("") +
    (r.sources || []).filter(s => s.status === "error").map(s => `<div class="bad" style="font-size:12px;margin-top:4px">${esc(nm(s.id))}: ${esc(s.error)}</div>`).join("")
  );
}

export function bindRunCard(onComplete) {
  const startBtn = $("#startCrawlBtn");
  const stopBtn = $("#stopCrawlBtn");
  if (startBtn) startBtn.onclick = () => startCrawl(onComplete);
  if (stopBtn) stopBtn.onclick = async () => {
    S.stopping = true;
    refreshRun(onComplete);
    await api("/crawl/stop", { method: "POST" });
  };
}

function refreshRun(onComplete) {
  const el = $("#run");
  if (el) {
    el.outerHTML = runCardHtml();
    bindRunCard(onComplete);
  }
}

export async function startCrawl(onComplete) {
  S.stopping = false;
  const total = S.sources.filter(s => s.enabled).length;
  S.run = { running: true, done: 0, total, new: 0, sources: [], msg: "", login_prompted: [] };
  log("Research started on " + total + " sources");
  refreshRun(onComplete);
  const r = await api("/crawl/start", { method: "POST" });
  if (!r) {
    S.run = { running: false, done: 0, total: 0, new: 0, sources: [], msg: "Backend not reachable. Start with: .\\.venv\\Scripts\\python.exe run.py" };
    refreshRun(onComplete);
    return;
  }
  pollCrawl(onComplete);
}

export async function pollCrawl(onComplete) {
  const s = await api("/crawl/status");
  if (!s) {
    S.run = { ...S.run, running: false, msg: "Lost connection to backend." };
    refreshRun(onComplete);
    return;
  }
  S.run = { msg: "", ...s };
  if (!s.running) S.stopping = false;
  refreshRun(onComplete);
  if (s.running) {
    setTimeout(() => pollCrawl(onComplete), 1500);
    return;
  }
  const o = await api("/offers");
  if (o) S.offers = o;
  const ct = await api("/contacts");
  if (ct) S.contacts = ct;
  save();
  log("Research finished: " + (s.new || 0) + " new offers");
  toast((s.new || 0) + " new offers found");
  if (onComplete) onComplete();
}
