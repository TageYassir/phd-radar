# Frontend Code Dump

- **Project root:** `D:\phd-radar\frontend`
- **Total files:** 24

## Table of Contents

- `app.js`
- `components/crawl-banner.js`
- `components/navbar.js`
- `core/api.js`
- `core/state.js`
- `core/utils.js`
- `outreach/analyzer.js`
- `outreach/app.js`
- `outreach/cv_builder.js`
- `outreach/email_composer.js`
- `outreach/gmail.js`
- `outreach/letters.js`
- `outreach/profile.js`
- `outreach/state.js`
- `outreach/tracker.js`
- `styles/cv-a4.css`
- `styles/outreach.css`
- `styles/radar.css`
- `views/contacts.js`
- `views/offers.js`
- `views/outreach.js`
- `views/profile.js`
- `views/report.js`
- `views/sources.js`

---

## File: `app.js`

```javascript
import { S, TABS, save } from "./core/state.js";
import { api } from "./core/api.js";
import { $ } from "./core/utils.js";
import { renderNavbar } from "./components/navbar.js";
import { pollCrawl } from "./components/crawl-banner.js";
import { renderOffersView } from "./views/offers.js";
import { renderReportView } from "./views/report.js";
import { renderOutreachView } from "./views/outreach.js";
import { renderProfileView } from "./views/profile.js";
import { renderSourcesView } from "./views/sources.js";
import { renderContactsView } from "./views/contacts.js";

function go(tab) {
  S.tab = tab;
  renderNavbar(go);
  render();
}

function render() {
  save();
  const routes = {
    dash: () => renderOffersView(go),
    detail: () => renderReportView(go),
    outreach: () => renderOutreachView(),
    profile: () => renderProfileView(),
    src: () => renderSourcesView(),
    contacts: () => renderContactsView(go)
  };
  (routes[S.tab] || routes.dash)();
}

document.addEventListener("keydown", e => {
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable) {
    if (e.key === "Escape") e.target.blur();
    return;
  }
  const n = +e.key;
  if (n >= 1 && n <= TABS.length) go(TABS[n - 1][0]);
  if (e.key === "/") {
    e.preventDefault();
    $("#q")?.focus();
  }
});

(async () => {
  const st = await api("/crawl/status");
  if (st && st.running) {
    S.run = st;
    pollCrawl(() => { if (S.tab === "dash") render(); });
  }
  const sr = await api("/sources");
  if (Array.isArray(sr)) S.sources = sr;
  const o = await api("/offers");
  if (Array.isArray(o)) S.offers = o;
  const ct = await api("/contacts");
  if (Array.isArray(ct)) S.contacts = ct;
  const p = await api("/profile");
  if (p && p.skills) S.profile = p;
  const cfgS = await api("/settings");
  if (cfgS && cfgS.provider) S.env = cfgS;

  renderNavbar(go);
  render();
})();
```

## File: `components/crawl-banner.js`

```javascript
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
```

## File: `components/navbar.js`

```javascript
import { S, TABS, clearPageState } from "../core/state.js";
import { $ } from "../core/utils.js";

export function renderNavbar(onNavigate) {
  const nav = $("#nav");
  nav.innerHTML =
    '<div class="logo">PhD<i>·</i>Radar</div>' +
    TABS.map((t, i) => `<button data-t="${t[0]}" class="${S.tab === t[0] ? "on" : ""}" title="Key ${i + 1}">${t[1]}</button>`).join("") +
    '<button id="outreachNavBtn" title="Open PhD Outreach & A4 CV">Outreach &amp; A4 CV</button>' +
    '<div style="margin-top:auto;padding-top:12px"><button id="clearStateNav" class="b warn" style="width:100%;font-size:12px">Clear Page State</button></div>';

  nav.querySelectorAll("button[data-t]").forEach(btn => {
    btn.onclick = () => onNavigate(btn.dataset.t);
  });
  $("#outreachNavBtn").onclick = () => {
    window.location.href = "/outreach";
  };
  $("#clearStateNav").onclick = clearPageState;
}
```

## File: `core/api.js`

```javascript
import { OState } from "./state.js";

export async function api(path, opt, ms = 30000) {
  try {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), ms);
    const r = await fetch("/api" + path, { ...opt, signal: ctrl.signal });
    clearTimeout(timeout);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

export async function fetchOllamaModels() {
  const baseUrl = OState.ollamaUrl.trim().replace(/\/+$/, "");
  const res = await fetch(`${baseUrl}/api/tags`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (data.models || []).map(m => m.name);
}

export async function callOllama(promptText, jsonMode = false) {
  const baseUrl = OState.ollamaUrl.trim().replace(/\/+$/, "");
  const model = OState.selectedOllamaModel || "gemma4:latest";
  const bodyObj = { model, prompt: promptText, stream: false, options: { temperature: 0.25 } };
  if (jsonMode) bodyObj.format = "json";

  const res = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(bodyObj)
  });
  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Ollama ${res.status} (${model}): ${errBody.slice(0, 120)}`);
  }
  const data = await res.json();
  return (data.response || "").trim();
}

export async function gmailApiFetch(endpoint, options = {}) {
  if (!OState.gmailAccessToken) throw new Error("Gmail not connected");
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${OState.gmailAccessToken}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gmail API ${res.status}: ${errText.slice(0, 160)}`);
  }
  return res.json();
}

export async function createGmailDraft(to, subject, bodyText, threadId = null) {
  const rawMime = [
    `To: ${to}`,
    `Subject: ${subject}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    ``,
    bodyText
  ].join("\r\n");

  const encoded = btoa(unescape(encodeURIComponent(rawMime)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const payload = { message: { raw: encoded } };
  if (threadId) payload.message.threadId = threadId;
  return gmailApiFetch("drafts", { method: "POST", body: JSON.stringify(payload) });
}
```

## File: `core/state.js`

```javascript
export const TABS = [
  ["dash", "Offers"],
  ["detail", "Report"],
  ["profile", "Profile & CVs"],
  ["src", "Sources"],
  ["contacts", "Contacts"]
];

export const DEFAULT_OUTREACH_PROFILE = {
  fullName: "Yassir Tagemouati",
  degree: "Final-Year Big Data Engineering Student (Master's Level)",
  institution: "Euro-Mediterranean University of Fès (UEMF), Morocco",
  grad: "July 2027",
  email: "tagemouatiyassir@gmail.com",
  phone: "+212 675 63 00 26",
  phoneLocal: "06 75 63 00 26",
  city: "Rabat, Maroc",
  age: "22 ans",
  github: "https://github.com/TageYassir",
  linkedin: "https://www.linkedin.com/in/yassir-tagemouati-471a6a2a2",
  portfolio: "https://tageyassir.github.io/",
  shortSummary: "building scalable data architectures (Azure Data Lakehouse, Spark, Airflow, Snowflake) and machine learning / RAG pipelines, including predictive modeling on U.S. environmental time-series data",
  skills: "Python, SQL, Java, Apache Spark, Hadoop, Kafka, Airflow, Azure Data Lake Gen2, Synapse, Snowflake, PostgreSQL, Neo4j, PyTorch, XGBoost, RAG / LLMs, Docker, Git",
  detailedBg: `1. Data Engineering & Analytics Intern at Smartovate (UK, Jul–Aug 2026): Architected a Medallion Lakehouse on Azure Data Lake Gen2, built ETL/ELT pipelines with Azure Data Factory and Azure Synapse (Spark & Serverless SQL) transforming Oracle SCM data, and delivered DirectQuery Power BI KPI dashboards secured via Azure Key Vault.
2. Soil Moisture Predictive Modeling Research Project (UEMF, Jan–May 2026): Built an end-to-end ML pipeline (XGBoost, Random Forest) on environmental time-series datasets with lag feature engineering and evaluation (R2, RMSE, MAE).
3. Distributed NASA Web Log Analytics (UEMF, May–Jun 2026): Deployed containerized HDFS clusters under Docker and wrote MapReduce jobs to extract traffic patterns and isolate anomalous IP activity.
4. End-to-End Big Data RAG Assistant (Sep 2026): Built a Retrieval-Augmented Generation assistant using Qwen2.5-1.5B, multilingual sentence-transformers embeddings, Tesseract OCR, and Gradio.
5. StreamVision Cloud Data Warehouse (Nov 2025–Jan 2026): Automated a VOD analytics pipeline on Amazon S3 and Snowflake orchestrated via Apache Airflow and Power BI.`
};

const DEFAULT_RADAR_STATE = {
  offers: [],
  profile: {
    name: "Yassir Tagemouati",
    headline: "Big Data engineering student, EIDIA, UEMF, Fès (2022–2027)",
    skills: ["AWS S3","Azure Synapse","ADF","ADLS Gen2","Key Vault","Snowflake","Spark","Hadoop/HDFS","MapReduce","Airflow","PostgreSQL","SQL","Power BI","Python","Docker","Git","Medallion architecture"],
    links: { github: "https://github.com/TageYassir", linkedin: "https://www.linkedin.com/in/yassir-tagemouati-471a6a2a2", portfolio: "https://tageyassir.github.io/" },
    languages: "French (advanced), English (advanced), Arabic (native)",
    prefs: "Funded or industrial PhD in data engineering, big data, cloud data architecture. Non-EU candidate based in Morocco.",
    cvs: []
  },
  sources: [],
  contacts: [],
  env: { provider: "ollama", model: "gemma4:26b", gemini_model: "gemini-4-hydrogen", openai_model: "gpt-6.1-sol", threshold: 50 }
};

export const S = JSON.parse(localStorage.getItem("phdradar") || "null") || structuredClone(DEFAULT_RADAR_STATE);
delete S.run;
delete S.apps;
delete S.settings;
S.env = S.env || structuredClone(DEFAULT_RADAR_STATE.env);
S.logs = [];
S.reports = S.reports || {};
S.f = S.f || { q: "", country: "", type: "", cat: "", min: 0, hideExp: true, sort: "chance", dir: -1 };
S.cur = null;
S.stopping = false;
S.tab = document.cookie.replace(/(?:(?:^|.*;\s*)phdradar_tab\s*\=\s*([^;]*).*$)|^.*$/, "$1") || "dash";
if (!TABS.some(t => t[0] === S.tab)) S.tab = "dash";

// Outreach V4 State (merged cleanly into centralized store)
const savedOutreach = JSON.parse(localStorage.getItem("phd_suite_v4_state") || "null") || {};
export const OState = {
  activeSubTab: "outreachSubTab",
  ollamaUrl: "http://localhost:11434",
  selectedOllamaModel: savedOutreach.selectedOllamaModel || "",
  fastTemplateMode: true,
  gmailClientId: savedOutreach.gmailClientId || "",
  gmailAccessToken: null,
  autoCreateGmailDrafts: true,
  profile: { ...DEFAULT_OUTREACH_PROFILE, ...(savedOutreach.profile || {}) },
  images: { cvPhoto: "", ...(savedOutreach.images || {}) },
  contacts: savedOutreach.contacts || [],
  selectedContactIndex: savedOutreach.selectedContactIndex ?? -1,
  customCvSummary: savedOutreach.customCvSummary || null,
  checkpoint: {
    offerProposition: "", contactType: "Professor", phdType: "Full Tuition",
    templateVariant: "prof_general", targetTerm: "Fall 2027", targetName: "",
    targetEmail: "", targetUni: "", targetDept: "", targetField: "", extraContext: "",
    docType: "motivation", docLang: "English", docLength: "Concise (~350 words, 1 page)",
    docUni: "", docSupervisor: "", docRequirements: "", letterOutput: "",
    cvLang: "fr", cvTrack: "all", cvCustomRole: "", cvTargetDesc: "",
    ...(savedOutreach.checkpoint || {})
  }
};

export function save() {
  const { cur, stopping, run, logs, ...rest } = S;
  localStorage.setItem("phdradar", JSON.stringify(rest));
  document.cookie = `phdradar_tab=${S.tab};path=/;max-age=2592000`;
}

export function persistOutreach() {
  const { gmailAccessToken, ...serializable } = OState;
  localStorage.setItem("phd_suite_v4_state", JSON.stringify(serializable));
}

export const log = m => {
  S.logs.unshift(new Date().toLocaleTimeString() + "  " + m);
  S.logs = S.logs.slice(0, 200);
};

export function clearPageState() {
  delete S.run;
  save();
  location.reload();
}
```

## File: `core/utils.js`

```javascript
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const today = () => new Date().toISOString().slice(0, 10);

export function toast(m) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = m;
  t.style.display = "block";
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.style.display = "none"), 2600);
}

export const days = d => (d ? Math.ceil((new Date(d) - new Date(today())) / 864e5) : null);

export function dlBadge(o) {
  const n = days(o.deadline);
  if (n === null) return '<span class="pill mut">unknown</span>';
  if (n < 0) return '<span class="pill bad">expired</span>';
  if (n <= 14) return `<span class="pill warn">${n} d left</span>`;
  return `<span class="pill ok">${o.deadline}</span>`;
}

export const pctVal = v => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
};

export const meter = v => {
  const p = pctVal(v);
  return `<span class="meter"><b style="width:${p}%"></b></span> <b>${p}%</b>`;
};

export function dlFile(name, text, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
}

export function parseCsvLine(line) {
  const result = [];
  let cur = "", inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === "," && !inQuotes) { result.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  result.push(cur.trim());
  return result;
}
```

## File: `outreach/analyzer.js`

```javascript
import { OState, syncCheckpointFromDOM } from "./state.js";
import { api } from "../core/api.js";
import { $ } from "../core/utils.js";

export function bindAnalyzerEvents(onAnalyzed) {
  $("#analyzeOfferBtn").onclick = async () => {
    const txt = $("#offerPropositionInput").value.trim();
    const st = $("#offerAnalysisStatus");
    if (!txt) { st.textContent = "Paste an offer first."; st.className = "status bad"; return; }
    st.textContent = "Analyzing offer via backend AI...";
    st.className = "status";

    const parsed = await api("/outreach/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: txt, model: OState.selectedModel || null })
    }, 90000);

    if (!parsed) {
      st.textContent = "Backend AI analysis failed. Check .env provider / Ollama.";
      st.className = "status bad";
      return;
    }
    if (parsed.contact_type) $("#contactType").value = parsed.contact_type;
    if (parsed.phd_type) $("#phdType").value = parsed.phd_type;
    if (parsed.name) $("#targetName").value = parsed.name;
    if (parsed.email) $("#targetEmail").value = parsed.email;
    if (parsed.university) $("#targetUni").value = parsed.university;
    if (parsed.department) $("#targetDept").value = parsed.department;
    if (parsed.field) $("#targetField").value = parsed.field;
    if (parsed.term) $("#targetTerm").value = parsed.term;
    if (parsed.extra_context) $("#extraContext").value = parsed.extra_context;
    if (parsed.recommended_template) $("#templateVariant").value = parsed.recommended_template;
    if (parsed.cv_track) $("#cvTrack").value = parsed.cv_track;
    if (parsed.doc_type) $("#docType").value = parsed.doc_type;

    $("#docUni").value = `${parsed.university || ""} — ${parsed.department || ""}`;
    $("#docRequirements").value = parsed.key_requirements_summary || txt.slice(0, 600);
    $("#cvTargetDesc").value = txt.slice(0, 1200);

    syncCheckpointFromDOM();
    if (onAnalyzed) onAnalyzed();
    st.textContent = "Auto-configured Email, Letter & A4 CV!";
    st.className = "status good";
  };

  $("#clearOfferBoxBtn").onclick = () => {
    $("#offerPropositionInput").value = "";
    syncCheckpointFromDOM();
  };
}
```

## File: `outreach/app.js`

```javascript
import { OState, hydrateOutreachFromBackend, syncCheckpointFromDOM, persistOutreach } from "./state.js";
import { api } from "../core/api.js";
import { $, esc } from "../core/utils.js";
import { bindGmailEvents } from "./gmail.js";
import { bindAnalyzerEvents } from "./analyzer.js";
import { renderContactsTable, bindTrackerEvents } from "./tracker.js";
import { renderEmail, bindEmailComposerEvents } from "./email_composer.js";
import { bindLetterEvents } from "./letters.js";
import { renderCvPreview, bindCvEvents } from "./cv_builder.js";
import { bindProfileEvents } from "./profile.js";

function applyQueryParams() {
  const q = new URLSearchParams(window.location.search);
  if (q.get("uni")) OState.checkpoint.targetUni = q.get("uni");
  if (q.get("email")) OState.checkpoint.targetEmail = q.get("email");
  if (q.get("name")) OState.checkpoint.targetName = q.get("name");
  if (q.get("field")) OState.checkpoint.targetField = q.get("field");
  if (q.get("offer")) {
    OState.checkpoint.offerProposition = q.get("offer");
    OState.checkpoint.cvTargetDesc = q.get("offer").slice(0, 1200);
  }
}

async function renderApp() {
  const cp = OState.checkpoint;
  const diag = await api("/diagnostics");
  const activeProvider = diag?.ai ? `${diag.ai.provider.toUpperCase()} (${diag.ai.model})` : "Backend AI (.env)";

  $("#outreachRoot").innerHTML = `
    <header>
      <div>
        <h1>PhD Outreach, Gmail Auto-Follow-Up &amp; A4 CV Command Center</h1>
        <div class="sub">Powered by PhD-Radar Backend (${esc(activeProvider)}) • Exact Two-Column A4 CV • Gmail 7-Day Auto-Draft</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <a href="/" style="color:#6ea8fe;font-size:12.5px;text-decoration:none;border:1px solid #2a3344;padding:6px 11px;border-radius:7px;">← Back to PhD-Radar</a>
        <div class="tabs">
          <button class="tab-btn ${OState.activeSubTab === "outreachSubTab" ? "active" : ""}" data-sub="outreachSubTab">1. Offer Analyzer &amp; Emails</button>
          <button class="tab-btn ${OState.activeSubTab === "lettersSubTab" ? "active" : ""}" data-sub="lettersSubTab">2. Motivation &amp; Admission Letters</button>
          <button class="tab-btn ${OState.activeSubTab === "cvSubTab" ? "active" : ""}" data-sub="cvSubTab">3. A4 CV Builder (Exact Layout)</button>
          <button class="tab-btn ${OState.activeSubTab === "profileSubTab" ? "active" : ""}" data-sub="profileSubTab">4. Outreach Profile &amp; JSON</button>
        </div>
      </div>
    </header>

    <div class="pill-bar">
      <strong>Backend AI:</strong>
      <span class="badge badge-lab">${esc(activeProvider)}</span>
      <input type="text" id="backendModelSelect" placeholder="Optional model override" value="${esc(OState.selectedModel)}" style="width:170px;">
      <label style="display:inline-flex;align-items:center;gap:4px;margin:0;color:var(--o-text);cursor:pointer;">
        <input type="checkbox" id="fastTemplateMode" ${OState.fastTemplateMode ? "checked" : ""}> Instant Template
      </label>
      <span style="border-left:1px solid var(--o-border);height:16px;"></span>
      <button class="obtn good sm" id="exportJsonBtn">Export JSON</button>
      <button class="obtn secondary sm" id="loadJsonBtn">Load JSON</button>
      <input type="file" id="jsonImportInput" accept=".json" style="display:none;">
      <button class="obtn danger sm" id="freshDraftBtn">Clear Active Draft</button>
      <span id="checkpointBadge" class="status good" style="margin:0;">Synced</span>
    </div>

    <div class="pill-bar">
      <strong>Gmail Auto-Sync:</strong>
      <input type="text" id="gmailClientId" placeholder="Google OAuth Client ID (xxx.apps.googleusercontent.com)" value="${esc(OState.gmailClientId)}" style="width:310px;">
      <button class="obtn good sm" id="connectGmailBtn">Connect Gmail &amp; Check 7-Day Follow-Ups</button>
      <button class="obtn secondary sm" id="syncAgainBtn" style="display:${OState.gmailAccessToken ? "inline-block" : "none"};">Re-Scan Threads Now</button>
      <label style="display:inline-flex;align-items:center;gap:4px;margin:0;color:var(--o-text);cursor:pointer;">
        <input type="checkbox" id="autoCreateGmailDrafts" ${OState.autoCreateGmailDrafts ? "checked" : ""}> Auto-create Gmail Draft after 7 days without reply
      </label>
      <span id="gmailStatus" class="status" style="margin:0;">${OState.gmailAccessToken ? "Connected" : "Not connected"}</span>
    </div>

    <div id="outreachSubTab" class="tab-content ${OState.activeSubTab === "outreachSubTab" ? "active" : ""}">
      <div class="o-grid">
        <div>
          <div class="panel">
            <h2><span>1. AI Offer / Call Proposition Analyzer</span><span class="badge badge-lab">Backend AI Routing</span></h2>
            <textarea id="offerPropositionInput" rows="3" placeholder="Paste any PhD offer, scholarship call (ESKAS, Marie Curie, lab announcement), or university page text...">${esc(cp.offerProposition)}</textarea>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <button class="obtn" id="analyzeOfferBtn">Analyze Offer &amp; Auto-Configure</button>
              <button class="obtn secondary" id="clearOfferBoxBtn">Clear Box</button>
            </div>
            <div id="offerAnalysisStatus" class="status"></div>
          </div>

          <div class="panel">
            <h2>
              <span>2. Applications &amp; Gmail Follow-Up Tracker</span>
              <div style="display:flex;gap:5px;">
                <button class="obtn secondary sm" id="nextPendingBtn">Next Pending →</button>
                <button class="obtn secondary sm" id="sampleCsvBtn">Sample CSV</button>
                <button class="obtn secondary sm" id="exportCsvBtn">Export CSV</button>
              </div>
            </h2>
            <input type="file" id="contactFileInput" accept=".csv,.json,.txt">
            <textarea id="rawContactInput" rows="2" style="margin-top:6px;" placeholder="Paste CSV or JSON rows (type,phd_type,name,email,university,department,field,term)..."></textarea>
            <div style="display:flex;gap:8px;">
              <button class="obtn sm" style="margin-top:6px;" id="importContactsBtn">Import Contacts</button>
              <button class="obtn secondary sm" style="margin-top:6px;" id="clearContactsBtn">Clear Table</button>
            </div>
            <div style="max-height:210px;overflow:auto;margin-top:6px;">
              <table><thead><tr><th>Type</th><th>Track</th><th>Recipient</th><th>University</th><th>Last Contact</th><th>Status</th></tr></thead><tbody id="contactsTbody"></tbody></table>
            </div>
          </div>

          <div class="panel">
            <h2>3. Active Application Parameters</h2>
            <div class="row">
              <div><label>Contact Category</label><select id="contactType"><option value="Professor" ${cp.contactType === "Professor" ? "selected" : ""}>Professor / Principal Investigator</option><option value="University" ${cp.contactType === "University" ? "selected" : ""}>University / Admissions Office</option></select></div>
              <div><label>PhD Funding / Track Type</label><select id="phdType"><option value="Full Tuition" ${cp.phdType === "Full Tuition" ? "selected" : ""}>PhD with Full Tuition / Scholarship</option><option value="Lab Position" ${cp.phdType === "Lab Position" ? "selected" : ""}>PhD with Laboratory (Funded Offer)</option><option value="Normal PhD" ${cp.phdType === "Normal PhD" ? "selected" : ""}>Normal PhD / General Inquiry</option></select></div>
            </div>
            <div class="row">
              <div><label>Email Template Variant</label><select id="templateVariant">
                <option value="prof_general" ${cp.templateVariant === "prof_general" ? "selected" : ""}>Professor — Concise Outreach (General / Full Tuition)</option>
                <option value="prof_lab" ${cp.templateVariant === "prof_lab" ? "selected" : ""}>Professor — Advertised Lab PhD Position</option>
                <option value="prof_scholarship" ${cp.templateVariant === "prof_scholarship" ? "selected" : ""}>Professor — Scholarship Supervision (ESKAS / Joint Proposal)</option>
                <option value="prof_followup" ${cp.templateVariant === "prof_followup" ? "selected" : ""}>Professor — Short Follow-Up (7+ Days)</option>
                <option value="uni_admissions" ${cp.templateVariant === "uni_admissions" ? "selected" : ""}>University — Admissions &amp; TA/RA Funding Inquiry</option>
              </select></div>
              <div><label>Target Term / Year</label><input type="text" id="targetTerm" value="${esc(cp.targetTerm)}"></div>
            </div>
            <div class="row">
              <div><label>Professor Last Name (or Admissions Office)</label><input type="text" id="targetName" value="${esc(cp.targetName)}"></div>
              <div><label>Recipient Email</label><input type="email" id="targetEmail" value="${esc(cp.targetEmail)}"></div>
            </div>
            <div class="row">
              <div><label>University</label><input type="text" id="targetUni" value="${esc(cp.targetUni)}"></div>
              <div><label>Department / Lab</label><input type="text" id="targetDept" value="${esc(cp.targetDept)}"></div>
            </div>
            <div class="row">
              <div><label>Research Field / Focus Area</label><input type="text" id="targetField" value="${esc(cp.targetField)}"></div>
              <div><label>Scholarship / Source (Optional)</label><input type="text" id="extraContext" value="${esc(cp.extraContext)}"></div>
            </div>
          </div>
        </div>

        <div>
          <div class="panel">
            <h2>4. Ready-to-Send Email &amp; Gmail Draft Action</h2>
            <div class="subject-bar"><span>To:</span><input type="text" id="outTo" readonly value="${esc(cp.targetEmail)}"></div>
            <div class="subject-bar"><span>Subject:</span><input type="text" id="outSubject"></div>
            <div id="emailOutput" class="output-box" contenteditable="true"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              <button class="obtn" id="genEmailBtn">Generate / Refine</button>
              <button class="obtn good" id="pushGmailDraftBtn">Save to Gmail Drafts</button>
              <button class="obtn secondary" id="copyEmailBtn">Copy (Keep Bold)</button>
              <button class="obtn secondary" id="findEmailBtn">Find Email</button>
              <button class="obtn secondary" id="mailClientBtn">Mail App</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              <button class="obtn secondary sm" id="trackDraftBtn">Save to Tracker</button>
              <button class="obtn secondary sm" id="trackSentBtn">Mark Sent (Start 7-Day Timer)</button>
              <button class="obtn secondary sm" id="trackRepliedBtn">Mark Replied</button>
            </div>
            <div id="genStatus" class="status"></div>
          </div>
        </div>
      </div>
    </div>

    <div id="lettersSubTab" class="tab-content ${OState.activeSubTab === "lettersSubTab" ? "active" : ""}">
      <div class="o-grid">
        <div class="panel">
          <h2>1. Letter &amp; Proposal Generator</h2>
          <label>Document Type</label>
          <select id="docType">
            <option value="motivation" ${cp.docType === "motivation" ? "selected" : ""}>Motivation Letter (PhD Admission / Scholarship)</option>
            <option value="admission" ${cp.docType === "admission" ? "selected" : ""}>Formal Admission / Supervision Request Letter</option>
            <option value="sop" ${cp.docType === "sop" ? "selected" : ""}>Statement of Purpose (SoP — Research Focused)</option>
            <option value="proposal" ${cp.docType === "proposal" ? "selected" : ""}>1-Page Preliminary Research Proposal Outline</option>
            <option value="cover" ${cp.docType === "cover" ? "selected" : ""}>Cover Letter for Funded Lab PhD Position</option>
          </select>
          <div class="row">
            <div><label>Language</label><select id="docLang"><option value="English" ${cp.docLang === "English" ? "selected" : ""}>English</option><option value="French" ${cp.docLang === "French" ? "selected" : ""}>French (Français)</option></select></div>
            <div><label>Target Length</label><select id="docLength">
              <option value="Concise (~350 words, 1 page)" ${cp.docLength === "Concise (~350 words, 1 page)" ? "selected" : ""}>Concise (~350 words, 1 page)</option>
              <option value="Standard (~550 words, 1–1.5 pages)" ${cp.docLength === "Standard (~550 words, 1–1.5 pages)" ? "selected" : ""}>Standard (~550 words, 1–1.5 pages)</option>
              <option value="Detailed (~800 words)" ${cp.docLength === "Detailed (~800 words)" ? "selected" : ""}>Detailed (~800 words)</option>
            </select></div>
          </div>
          <label>Target University &amp; Program</label><input type="text" id="docUni" value="${esc(cp.docUni)}">
          <label>Supervisor / Committee Name (Optional)</label><input type="text" id="docSupervisor" value="${esc(cp.docSupervisor)}">
          <label>Application Requirements / Specific Prompt</label><textarea id="docRequirements" rows="6">${esc(cp.docRequirements)}</textarea>
          <button class="obtn" id="genLetterBtn">Generate Document via Backend AI</button>
          <div id="letterStatus" class="status"></div>
        </div>
        <div class="panel">
          <h2>2. Generated Document</h2>
          <div id="letterOutput" class="output-box" contenteditable="true" style="min-height:460px;">${esc(cp.letterOutput || 'Configure the application details on the left and click "Generate Document via Backend AI".')}</div>
          <div style="display:flex;gap:8px;">
            <button class="obtn secondary" id="copyLetterBtn">Copy Text</button>
            <button class="obtn secondary" id="dlLetterBtn">Download .TXT</button>
          </div>
        </div>
      </div>
    </div>

    <div id="cvSubTab" class="tab-content ${OState.activeSubTab === "cvSubTab" ? "active" : ""}">
      <div class="cv-grid">
        <div class="panel">
          <h2>1. Tailor A4 CV (Exact Two-Column Layout)</h2>
          <label>CV Language</label>
          <select id="cvLang"><option value="fr" ${cp.cvLang === "fr" ? "selected" : ""}>Français (Version Originale Exacte)</option><option value="en" ${cp.cvLang === "en" ? "selected" : ""}>English (Academic / PhD Version)</option></select>
          <label>Focus Track (Reorders Projects Automatically)</label>
          <select id="cvTrack">
            <option value="all" ${cp.cvTrack === "all" ? "selected" : ""}>Balanced (Big Data + ML/AI + Cloud)</option>
            <option value="ai" ${cp.cvTrack === "ai" ? "selected" : ""}>Machine Learning, Deep Learning &amp; LLM/RAG</option>
            <option value="systems" ${cp.cvTrack === "systems" ? "selected" : ""}>Data Engineering, Cloud &amp; Distributed Systems</option>
          </select>
          <label>Target Role / Subtitle</label><input type="text" id="cvCustomRole" value="${esc(cp.cvCustomRole)}">
          <label>Upload / Replace CV Photo (202×175 top-left box)</label><input type="file" id="cvPhotoInputQuick" accept="image/*">
          <label>Target Offer / Lab Description (For AI Summary Tailoring)</label><textarea id="cvTargetDesc" rows="5">${esc(cp.cvTargetDesc)}</textarea>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="obtn" id="tailorCvBtn">Tailor Summary with AI</button>
            <button class="obtn secondary" id="resetCvSumBtn">Reset Summary</button>
            <button class="obtn good" onclick="window.print()">Print / Save PDF (A4)</button>
            <button class="obtn secondary" id="exportCvHtmlBtn">Download Standalone HTML</button>
          </div>
          <div id="cvStatus" class="status"></div>
        </div>
        <div class="cv-scroll-container"><div id="cvPrintArea" class="cv-page"></div></div>
      </div>
    </div>

    <div id="profileSubTab" class="tab-content ${OState.activeSubTab === "profileSubTab" ? "active" : ""}">
      <div class="o-grid">
        <div class="panel">
          <h2>1. Candidate Identity &amp; Links</h2>
          <div class="row"><div><label>Full Name</label><input type="text" id="profFullName" value="${esc(OState.profile.fullName)}"></div><div><label>Current Degree / Title</label><input type="text" id="profDegree" value="${esc(OState.profile.degree)}"></div></div>
          <div class="row"><div><label>Institution</label><input type="text" id="profInstitution" value="${esc(OState.profile.institution)}"></div><div><label>Expected Graduation</label><input type="text" id="profGrad" value="${esc(OState.profile.grad)}"></div></div>
          <div class="row"><div><label>Email</label><input type="text" id="profEmail" value="${esc(OState.profile.email)}"></div><div><label>Phone (International)</label><input type="text" id="profPhone" value="${esc(OState.profile.phone)}"></div></div>
          <div class="row"><div><label>Phone (Local Display)</label><input type="text" id="profPhoneLocal" value="${esc(OState.profile.phoneLocal)}"></div><div><label>City &amp; Age (CV Sidebar)</label><input type="text" id="profCity" value="${esc(OState.profile.city)} | ${esc(OState.profile.age)}"></div></div>
          <div class="row"><div><label>GitHub URL</label><input type="text" id="profGithub" value="${esc(OState.profile.github)}"></div><div><label>LinkedIn URL</label><input type="text" id="profLinkedin" value="${esc(OState.profile.linkedin)}"></div><div><label>Portfolio URL</label><input type="text" id="profPortfolio" value="${esc(OState.profile.portfolio)}"></div></div>
          <label>Short Research Summary (Used in Emails)</label><textarea id="profShortSummary" rows="2">${esc(OState.profile.shortSummary)}</textarea>
          <label>Key Technical Skills</label><input type="text" id="profSkills" value="${esc(OState.profile.skills)}">
          <label>Detailed Projects &amp; Internship Context</label><textarea id="profDetailedBg" rows="6">${esc(OState.profile.detailedBg)}</textarea>
          <button class="obtn" id="saveOutreachProfileBtn">Save Profile</button>
        </div>
        <div class="panel">
          <h2>2. Saved Portrait Photo &amp; JSON Persistence</h2>
          <input type="file" id="profilePhotoInput" accept="image/*">
          <div style="margin-top:12px;display:flex;align-items:center;gap:14px;">
            <img id="storedPhotoPreview" src="${esc(OState.images.cvPhoto || "")}" alt="No photo" style="width:101px;height:88px;object-fit:cover;border:1px solid var(--o-border);background:var(--o-panel2);">
            <button class="obtn danger sm" id="removePhotoBtn">Remove Photo</button>
          </div>
          <h2 style="margin-top:22px;">3. Portable JSON Workspace File</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="obtn good" id="dlWorkspaceJsonBtn">Download workspace.json</button>
            <button class="obtn secondary" onclick="document.getElementById('jsonImportInput').click()">Restore from workspace.json</button>
            <button class="obtn danger" id="factoryResetBtn">Factory Reset Everything</button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.onclick = () => {
      OState.activeSubTab = btn.dataset.sub;
      document.querySelectorAll(".tab-content").forEach(el => el.classList.remove("active"));
      document.querySelectorAll(".tab-btn").forEach(el => el.classList.remove("active"));
      $(`#${OState.activeSubTab}`).classList.add("active");
      btn.classList.add("active");
    };
  });

  $("#backendModelSelect").oninput = syncCheckpointFromDOM;
  $("#fastTemplateMode").onchange = syncCheckpointFromDOM;
  $("#gmailClientId").oninput = syncCheckpointFromDOM;

  const refreshAll = () => { renderEmail(); renderCvPreview(); renderContactsTable(() => renderEmail()); };
  bindGmailEvents(() => renderContactsTable(() => renderEmail()));
  bindAnalyzerEvents(refreshAll);
  bindTrackerEvents(() => renderEmail());
  bindEmailComposerEvents(() => renderEmail());
  bindLetterEvents();
  bindCvEvents();
  bindProfileEvents(refreshAll, renderApp);

  refreshAll();
}

(async () => {
  await hydrateOutreachFromBackend();
  applyQueryParams();
  persistOutreach();
  await renderApp();
})();
```

## File: `outreach/cv_builder.js`

```javascript
import { OState, persistOutreach, syncCheckpointFromDOM } from "./state.js";
import { api } from "../core/api.js";
import { $, esc, dlFile } from "../core/utils.js";

export function renderCvPreview() {
  const p = OState.profile;
  const isFr = $("#cvLang").value === "fr";
  const track = $("#cvTrack").value;
  const customRole = $("#cvCustomRole").value.trim();
  const summary = OState.customCvSummary || (isFr
    ? "Étudiant ingénieur spécialisé en Big Data avec un profil polyvalent alliant l'ingénierie des données et la science des données. Candidat au doctorat motivé par la conception d'architectures de données distribuées optimisées et le développement de modèles d'intelligence artificielle."
    : "Engineering student specializing in Big Data with a versatile profile combining data engineering and data science. Prospective PhD candidate motivated by designing optimized distributed data architectures and advancing machine learning and AI research.");

  const projects = [
    { cat: "ai", title: isFr ? "Machine Learning & Data Scientist" : "Machine Learning & Data Scientist (Soil Moisture)", date: isFr ? "Jan 2026 <span>-</span> Mai 2026" : "Jan 2026 <span>-</span> May 2026", org: isFr ? "UEMF, Fès, Maroc" : "UEMF, Fez, Morocco", desc: isFr ? "Déploiement d'un pipeline complet de Machine Learning (XGBoost, Random Forest) pour la prédiction temporelle d'indicateurs environnementaux. Prétraitement, ingénierie de variables (lag features) et évaluation de la précision des modèles (R², RMSE, MAE)." : "Deployed an end-to-end Machine Learning pipeline (XGBoost, Random Forest) for temporal prediction of environmental soil-moisture indicators. Performed preprocessing, lag feature engineering, and rigorous evaluation (R², RMSE, MAE)." },
    { cat: "systems", title: isFr ? "Analyste Big Data (Logs NASA HDFS)" : "Big Data Analyst (NASA HDFS Server Logs)", date: isFr ? "Mai 2026 <span>-</span> Juin 2026" : "May 2026 <span>-</span> Jun 2026", org: isFr ? "UEMF, Fès, Maroc" : "UEMF, Fez, Morocco", desc: isFr ? "Déploiement d'une infrastructure de stockage distribué HDFS sous Docker pour héberger les journaux serveurs de la NASA. Exécution de jobs analytiques MapReduce pour extraire les tendances de trafic et isoler les adresses IP suspectes." : "Deployed a containerized HDFS distributed storage infrastructure under Docker to host NASA web server logs. Executed MapReduce analytical jobs to extract traffic patterns and isolate anomalous IP addresses." },
    { cat: "ai", title: isFr ? "Développeur IA & LLM (RAG Assistant)" : "AI & LLM Developer (Big Data RAG Assistant)", date: isFr ? "Sep 2026 (1 mois)" : "Sep 2026 (1 month)", org: isFr ? "Projet Personnel" : "Independent Research Project", desc: isFr ? "Implémentation d'un assistant RAG avec le modèle Qwen2.5-1.5B pour l'analyse de documents Big Data. Découpage sémantique, indexation vectorielle multilingue (sentence-transformers) et interface web sous Gradio avec module OCR intégré (Tesseract)." : "Implemented a local Retrieval-Augmented Generation (RAG) assistant using Qwen2.5-1.5B for technical Big Data documentation. Built semantic chunking, multilingual vector indexing (sentence-transformers), and a Gradio UI with Tesseract OCR." },
    { cat: "systems", title: isFr ? "Architecte Cloud & Data Warehouse" : "Cloud & Data Warehouse Architect (StreamVision)", date: isFr ? "Nov 2025 <span>-</span> Jan 2026" : "Nov 2025 <span>-</span> Jan 2026", org: isFr ? "UEMF, Fès, Maroc" : "UEMF, Fez, Morocco", desc: isFr ? "Automatisation du pipeline de données pour une plateforme VOD. Configuration de buckets sécurisés sur Amazon S3, déploiement d'un Data Warehouse sur Snowflake, orchestration des workflows via Apache Airflow et restitution des KPI sur Power BI." : "Automated a structured data pipeline for a VOD streaming platform. Configured secure Amazon S3 storage, deployed a centralized Snowflake Data Warehouse, orchestrated workflows via Apache Airflow, and built Power BI KPI dashboards." }
  ].sort((a, b) => (track === "all" ? 0 : (b.cat === track ? 1 : 0) - (a.cat === track ? 1 : 0)));

  const photoSrc = OState.images.cvPhoto || "";
  $("#cvPrintArea").innerHTML = `
    <div class="header">
      <div class="photo">${photoSrc ? `<img src="${photoSrc}" alt="${esc(p.fullName)}">` : '<div style="width:202px;height:175px;border:1px dashed #888;display:flex;align-items:center;justify-content:center;font-size:11px;color:#555;text-align:center;">Upload Photo<br>(202×175)</div>'}</div>
      <div class="intro"><h1>${esc(p.fullName)}</h1><h2>${esc(customRole || (isFr ? "ÉLÈVE INGÉNIEUR BIG DATA | DATA & AI" : "BIG DATA ENGINEERING STUDENT | DATA & AI"))}</h2><p>${esc(summary)}</p></div>
    </div>
    <div class="body">
      <aside class="side">
        <div class="side-section"><h3>Contact</h3><div class="social">
          <div><span class="ic">✉</span> ${esc(p.email)}</div>
          <div><span class="ic">☏</span> ${esc(isFr ? (p.phoneLocal || p.phone) : p.phone)}</div>
          <div><span class="ic">⌂</span> ${esc(isFr ? p.city : "Fez / Rabat, Morocco")}</div>
          <div><span class="ic">⌂</span> ${esc(isFr ? p.age : "22 years old")}</div>
          <div><span class="ic">in</span> <strong>LinkedIn /</strong> ${esc(p.fullName)}</div>
          <div><span class="ic">gh</span> <strong>GitHub /</strong> ${esc(p.github.replace(/^https?:\/\/(www\.)?/, ""))}</div>
          <div><span class="ic">⌂</span> <strong>Portfolio /</strong> ${esc(p.portfolio.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</div>
        </div></div>
        <div class="side-section technical"><h3>${isFr ? "Compétences Techniques" : "Technical Skills"}</h3><ul>
          <li><strong>Cloud & Architectures</strong><small>AWS, Azure, Data Lakehouse, Medallion</small></li>
          <li><strong>Data Science & AI</strong><small>Machine Learning, Deep Learning, RAG / LLM</small></li>
          <li><strong>Frameworks & Tools</strong><small>Spark, Airflow, Hadoop, PyTorch, Power BI</small></li>
          <li><strong>Databases & Code</strong><small>Python, SQL, PostgreSQL, Neo4j</small></li>
        </ul></div>
        <div class="side-section soft"><h3>${isFr ? "Compétences Souples" : "Soft Skills"}</h3><ul>
          <li>${isFr ? "Apprentissage rapide" : "Rapid learning"}</li><li>${isFr ? "Autonomie et résilience" : "Autonomy & resilience"}</li><li>${isFr ? "Esprit d'analyse" : "Analytical mindset"}</li><li>${isFr ? "Travail d'équipe" : "Teamwork"}</li><li>${isFr ? "Rigueur et précision" : "Rigor & precision"}</li>
        </ul></div>
        <div class="side-section interests"><h3>${isFr ? "Centres d'intérêt" : "Interests"}</h3><ul><li>${isFr ? "Bénévolat" : "Volunteering"}</li><li>${isFr ? "Musique" : "Music"}</li><li>Gaming & Modding</li></ul></div>
        <div class="side-section"><h3>${isFr ? "Langues" : "Languages"}</h3><ul class="lang">
          <li>${isFr ? "Arabe" : "Arabic"}<small>${isFr ? "Maternelle" : "Native"}</small></li>
          <li>${isFr ? "Français" : "French"}<small>${isFr ? "Courant (Bilingue)" : "Fluent (Bilingual)"}</small></li>
          <li>${isFr ? "Anglais" : "English"}<small>${isFr ? "Courant (Avancé)" : "Fluent (Advanced)"}</small></li>
        </ul></div>
      </aside>
      <main class="main">
        <h3>${isFr ? "Éducation" : "Education"}</h3>
        <div class="timeline edu">
          <div class="entry"><div class="row"><span class="title">${isFr ? "Cycle d'Ingénieur, Spécialité Big Data" : "Engineering Degree (Master's Level), Big Data"}</span><span class="date">2022 <span>-</span> 2027</span></div><div class="org">${isFr ? "École d'Ingénierie Digitale et d'Intelligence Artificielle (EIDIA) - UEMF, Fès" : "School of Digital Engineering and Artificial Intelligence (EIDIA) - UEMF, Fez"}</div></div>
          <div class="entry"><div class="row"><span class="title">${isFr ? "Baccalauréat Sciences Mathématiques B (SMB)" : "Baccalaureate in Mathematical Sciences B (SMB)"}</span><span class="date">2021 <span>-</span> 2022</span></div><div class="org">${isFr ? "Lycée Ibn Al-Haytam, Fès, Maroc" : "Ibn Al-Haytam High School, Fez, Morocco"}</div></div>
        </div>
        <hr class="section-divider">
        <h3>${isFr ? "Expérience Professionnelle" : "Professional Experience"}</h3>
        <div class="timeline exp">
          <div class="entry"><div class="row"><span class="title">${isFr ? "Stagiaire Data Engineering & Analytics" : "Data Engineering & Analytics Intern"}</span><span class="date">${isFr ? "Juil 2026 <span>-</span> Août 2026" : "Jul 2026 <span>-</span> Aug 2026"}</span></div><div class="org">${isFr ? "Smartovate | Angleterre, Royaume-Uni" : "Smartovate | England, United Kingdom"}</div><p>${isFr ? "Conception d'une architecture Medallion sur Azure Data Lake Gen2. Développement de pipelines ETL/ELT avec Azure Data Factory et Azure Synapse (Spark & Serverless SQL) pour transformer les données Oracle SCM. Création d'un tableau de bord Power BI (DirectQuery) pour le suivi des KPI Supply Chain, sécurisé via Azure Key Vault." : "Designed a Medallion architecture on Azure Data Lake Gen2. Built ETL/ELT pipelines with Azure Data Factory and Azure Synapse (Spark & Serverless SQL) to transform Oracle SCM data. Developed a Power BI (DirectQuery) dashboard for Supply Chain KPIs secured via Azure Key Vault."}</p></div>
        </div>
        <hr class="section-divider">
        <h3>${isFr ? "Projets" : "Projects"}</h3>
        <div class="timeline exp">${projects.map(pr => `<div class="entry"><div class="row"><span class="title">${pr.title}</span><span class="date">${pr.date}</span></div><div class="org">${pr.org}</div><p>${pr.desc}</p></div>`).join("")}</div>
      </main>
    </div>`;
}

export function bindCvEvents() {
  ["#cvLang", "#cvTrack", "#cvCustomRole"].forEach(sel => {
    $(sel).oninput = () => { renderCvPreview(); syncCheckpointFromDOM(); };
  });

  $("#tailorCvBtn").onclick = async () => {
    const st = $("#cvStatus");
    st.textContent = "Tailoring CV summary via backend AI...";
    const res = await api("/outreach/cv/tailor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: OState.profile,
        language: $("#cvLang").value,
        target_desc: $("#cvTargetDesc").value,
        model: OState.selectedModel || null
      })
    }, 60000);

    if (res && res.summary) {
      OState.customCvSummary = res.summary;
      renderCvPreview();
      persistOutreach();
      st.textContent = "CV intro updated!";
      st.className = "status good";
    } else {
      st.textContent = "Failed to tailor CV summary.";
      st.className = "status bad";
    }
  };

  $("#resetCvSumBtn").onclick = () => {
    OState.customCvSummary = null;
    renderCvPreview();
    persistOutreach();
  };

  $("#cvPhotoInputQuick").onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => { OState.images.cvPhoto = ev.target.result; persistOutreach(); renderCvPreview(); };
    r.readAsDataURL(f);
  };

  $("#exportCvHtmlBtn").onclick = () => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>CV - ${esc(OState.profile.fullName)}</title><link rel="stylesheet" href="http://127.0.0.1:8765/frontend/styles/cv-a4.css"></head><body><div class="cv-page">${$("#cvPrintArea").innerHTML}</div></body></html>`;
    dlFile(`CV_${OState.profile.fullName.replace(/\s+/g, "_")}.html`, html, "text/html");
  };
}
```

## File: `outreach/email_composer.js`

```javascript
import { OState, syncCheckpointFromDOM } from "./state.js";
import { api } from "../core/api.js";
import { createGmailDraft } from "./gmail.js";
import { saveCurrentToTracker } from "./tracker.js";
import { $, esc, toast } from "../core/utils.js";

export function getEmailDraft(customAlignment = null) {
  const p = OState.profile;
  const variant = $("#templateVariant").value;
  const phdType = $("#phdType").value;
  const name = $("#targetName").value.trim() || "[Last Name]";
  const uni = $("#targetUni").value.trim() || "[Target University]";
  const dept = $("#targetDept").value.trim() || "Computer Science / Data Engineering";
  const field = $("#targetField").value.trim() || "data systems and applied machine learning";
  const term = $("#targetTerm").value.trim() || "Fall 2027";
  const extra = $("#extraContext").value.trim();

  const fundingLine = phdType === "Full Tuition"
    ? (extra ? `I am applying through the ${extra} (full tuition & stipend funding) and am seeking an academic supervisor.` : `I am applying for fully funded / full-tuition doctoral tracks and fellowships for ${term}.`)
    : (phdType === "Lab Position" ? `I am particularly interested in funded doctoral openings within your laboratory.` : `I am exploring doctoral opportunities in your group for ${term}.`);

  const alignmentText = customAlignment || `My research interests strongly align with your group's work in ${field}, and I am eager to contribute to doctoral research in this direction.`;
  const sig = `Best regards,\n\n${p.fullName}\n${p.degree} | ${p.institution}\nGitHub: ${p.github} | Portfolio: ${p.portfolio}\nLinkedIn: ${p.linkedin} | ${p.phone}`;

  if (variant === "prof_lab") {
    return {
      subject: `Application for PhD Position in ${field} – ${p.fullName}`,
      body: `Dear Professor ${name},\n\nI am writing to express my strong interest in the open PhD position in your lab focusing on ${field}, ${extra ? `which I saw advertised on ${extra}` : "in your laboratory"}.\n\nI am completing my ${p.degree} at ${p.institution} (${p.grad}), where I gained hands-on experience in ${p.shortSummary}. ${alignmentText}\n\nI have attached my CV and academic transcripts for your consideration, and I would welcome the opportunity to discuss how I can contribute to your lab in an interview at your convenience.\n\nThank you for your time and consideration.\n\n${sig}`
    };
  }
  if (variant === "prof_scholarship") {
    const schol = extra || "Switzerland Excellence Scholarship (ESKAS)";
    return {
      subject: `Prospective PhD Applicant (${schol} ${term}) – ${field}`,
      body: `Dear Professor ${name},\n\nI am a ${p.degree} at ${p.institution} (graduating ${p.grad}), preparing an application for the ${schol} to pursue a PhD at ${uni} starting in ${term}.\n\nMy background centers on ${p.shortSummary}. ${alignmentText} Since this fellowship provides full funding and requires a host supervisor's letter of support, I would be grateful to know whether you are open to discussing potential PhD supervision and preparing a joint research proposal aligned with your lab's priorities.\n\nI have attached my CV and academic transcript for your reference. Thank you very much for your time and consideration.\n\n${sig}`
    };
  }
  if (variant === "prof_followup") {
    return {
      subject: `Re: Prospective PhD Student (${term}) – ${field}`,
      body: `Dear Professor ${name},\n\nI hope your week is going well. I wanted to briefly follow up on my previous email regarding potential PhD openings in your group at ${uni} for ${term}.\n\nMy research interests remain closely aligned with your work in ${field}, and I would be grateful to know if you are accepting new doctoral students this cycle. I have re-attached my CV for your convenience.\n\nThank you again for your time.\n\n${sig}`
    };
  }
  if (variant === "uni_admissions") {
    return {
      subject: `PhD Admissions & Funding Inquiry (${term}) – ${dept}`,
      body: `Dear ${dept} Admissions Committee,\n\nI am an international prospective applicant completing a ${p.degree} at ${p.institution} (expected graduation: ${p.grad}). I am preparing my application for the PhD program in ${dept} at ${uni} for ${term} and would appreciate confirming two details before submitting:\n\n1. Are applicants required to secure a faculty supervisor prior to submitting the formal online application?\n2. Are international PhD admits automatically considered for full tuition waivers and Teaching/Research Assistantships (TA/RA), or is a separate fellowship application required?\n\nMy background focuses on ${p.shortSummary}, and I am strongly drawn to ${uni}'s strengths in ${field}.\n\nThank you very much for your guidance and time.\n\nSincerely,\n\n${p.fullName}\n${p.degree} | ${p.institution}\nPortfolio: ${p.portfolio} | ${p.email}`
    };
  }
  return {
    subject: `Prospective PhD Student (${term}) – ${field}`,
    body: `Dear Professor ${name},\n\nI am a ${p.degree} at ${p.institution} (graduating ${p.grad}), planning to apply for the PhD program in ${dept} at ${uni} for ${term}.\n\nDuring my engineering studies and research projects, I worked on ${p.shortSummary}. ${alignmentText} ${fundingLine}\n\nAre you accepting new PhD students for ${term}, and would you be open to a brief 15-minute call to discuss potential research fit? I have attached my CV and academic transcript for your reference.\n\nThank you for your time and consideration.\n\n${sig}`
  };
}

export function renderEmail(customAlignment = null) {
  const { subject, body } = getEmailDraft(customAlignment);
  $("#outTo").value = $("#targetEmail").value.trim();
  $("#outSubject").value = subject;
  let html = esc(body);
  const terms = [OState.profile.fullName, OState.profile.institution, OState.profile.grad, $("#targetUni").value.trim(), $("#targetName").value.trim() ? `Professor ${$("#targetName").value.trim()}` : "", $("#targetField").value.trim()].filter(t => t && t.length > 2 && !t.startsWith("["));
  terms.forEach(term => {
    const rx = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    html = html.replace(rx, m => `<b>${m}</b>`);
  });
  $("#emailOutput").innerHTML = html;
}

export function bindEmailComposerEvents(onSelectContact) {
  ["#contactType", "#phdType", "#templateVariant", "#targetTerm", "#targetName", "#targetEmail", "#targetUni", "#targetDept", "#targetField", "#extraContext"].forEach(sel => {
    $(sel).oninput = () => { renderEmail(); syncCheckpointFromDOM(); };
  });

  $("#genEmailBtn").onclick = async () => {
    const st = $("#genStatus");
    if ($("#fastTemplateMode").checked) {
      renderEmail();
      syncCheckpointFromDOM();
      st.textContent = "Generated instantly via template.";
      st.className = "status good";
      return;
    }
    st.textContent = "Tailoring alignment sentence via backend AI...";
    const res = await api("/outreach/email/align", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: OState.profile,
        university: $("#targetUni").value,
        department: $("#targetDept").value,
        field: $("#targetField").value,
        model: OState.selectedModel || null
      })
    }, 60000);

    if (res && res.sentence) {
      renderEmail(res.sentence);
      syncCheckpointFromDOM();
      st.textContent = "Tailored via backend AI.";
      st.className = "status good";
    } else {
      renderEmail();
      st.textContent = "Fallback to template (check backend AI).";
      st.className = "status warn";
    }
  };

  $("#pushGmailDraftBtn").onclick = async () => {
    const to = $("#targetEmail").value.trim();
    const st = $("#genStatus");
    if (!to || !OState.gmailAccessToken) {
      st.textContent = "Connect Gmail and enter recipient email first.";
      st.className = "status warn";
      return;
    }
    try {
      await createGmailDraft(to, $("#outSubject").value, $("#emailOutput").innerText);
      saveCurrentToTracker("Drafted", onSelectContact);
      st.textContent = `Saved to Gmail Drafts for ${to}!`;
      st.className = "status good";
    } catch (e) {
      st.textContent = e.message;
      st.className = "status bad";
    }
  };

  $("#copyEmailBtn").onclick = async () => { await navigator.clipboard.writeText($("#emailOutput").innerText); toast("Email copied"); };
  $("#findEmailBtn").onclick = () => window.open(`https://www.google.com/search?q=${encodeURIComponent(`${$("#targetName").value} ${$("#targetUni").value} email`)}`, "_blank");
  $("#mailClientBtn").onclick = () => {
    window.open(`mailto:${$("#targetEmail").value}?subject=${encodeURIComponent($("#outSubject").value)}&body=${encodeURIComponent($("#emailOutput").innerText)}`, "_blank");
    saveCurrentToTracker("Sent", onSelectContact);
  };
  $("#trackDraftBtn").onclick = () => saveCurrentToTracker("Drafted", onSelectContact);
  $("#trackSentBtn").onclick = () => saveCurrentToTracker("Sent", onSelectContact);
  $("#trackRepliedBtn").onclick = () => saveCurrentToTracker("Replied", onSelectContact);
}
```

## File: `outreach/gmail.js`

```javascript
import { OState, persistOutreach } from "./state.js";
import { $ } from "../core/utils.js";

export async function gmailApiFetch(endpoint, options = {}) {
  if (!OState.gmailAccessToken) throw new Error("Gmail not connected");
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${OState.gmailAccessToken}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  if (!res.ok) throw new Error(`Gmail API ${res.status}`);
  return res.json();
}

export async function createGmailDraft(to, subject, bodyText, threadId = null) {
  const rawMime = [
    `To: ${to}`,
    `Subject: ${subject}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    ``,
    bodyText
  ].join("\r\n");

  const encoded = btoa(unescape(encodeURIComponent(rawMime)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const payload = { message: { raw: encoded } };
  if (threadId) payload.message.threadId = threadId;
  return gmailApiFetch("drafts", { method: "POST", body: JSON.stringify(payload) });
}

export async function runGmailAudit(onComplete) {
  const st = $("#gmailStatus");
  const sevenDaysMs = 7 * 86400000;
  let replied = 0, drafted = 0;
  for (const c of OState.contacts) {
    if (!c.email) continue;
    const fromRes = await gmailApiFetch(`messages?q=${encodeURIComponent(`from:${c.email}`)}&maxResults=1`);
    const toRes = await gmailApiFetch(`messages?q=${encodeURIComponent(`to:${c.email} in:sent`)}&maxResults=1`);
    let lastSent = c.updatedAt ? new Date(c.updatedAt).getTime() : 0, threadId = null;
    if (toRes.messages?.length) {
      const m = await gmailApiFetch(`messages/${toRes.messages[0].id}?format=metadata`);
      lastSent = Number(m.internalDate);
      threadId = m.threadId;
      c.updatedAt = new Date(lastSent).toISOString();
      if (c.status === "Pending") c.status = "Sent";
    }
    if (fromRes.messages?.length) { c.status = "Replied"; replied++; continue; }
    if (c.status === "Sent" && lastSent > 0 && Date.now() - lastSent >= sevenDaysMs && $("#autoCreateGmailDrafts")?.checked && !c.followupDrafted) {
      await createGmailDraft(
        c.email,
        `Re: Prospective PhD Student (${c.term || "Fall 2027"})`,
        `Dear Professor ${c.name || "Professor"},\n\nFollowing up briefly on my PhD inquiry at ${c.university || "your university"}.\n\nBest regards,\n${OState.profile.fullName}`,
        threadId
      );
      c.followupDrafted = true;
      drafted++;
    }
  }
  persistOutreach();
  if (onComplete) onComplete();
  if (st) st.textContent = `Sync Done: ${replied} replied, ${drafted} 7-day follow-up draft(s) created.`;
}

export function bindGmailEvents(onComplete) {
  $("#connectGmailBtn").onclick = () => {
    const cid = $("#gmailClientId").value.trim();
    const st = $("#gmailStatus");
    if (!cid || typeof google === "undefined" || !google.accounts) {
      st.textContent = "Enter Client ID & ensure Google Identity script is loaded.";
      st.className = "status bad";
      return;
    }
    const tc = google.accounts.oauth2.initTokenClient({
      client_id: cid,
      scope: "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose",
      callback: async resp => {
        if (resp.error) { st.textContent = "OAuth Error: " + resp.error; st.className = "status bad"; return; }
        OState.gmailAccessToken = resp.access_token;
        $("#syncAgainBtn").style.display = "inline-block";
        st.textContent = "Connected! Scanning threads...";
        st.className = "status good";
        await runGmailAudit(onComplete);
      }
    });
    tc.requestAccessToken({ prompt: "" });
  };
  $("#syncAgainBtn").onclick = () => runGmailAudit(onComplete);
}
```

## File: `outreach/letters.js`

```javascript
import { OState, syncCheckpointFromDOM } from "./state.js";
import { api } from "../core/api.js";
import { $, dlFile, toast } from "../core/utils.js";

export function bindLetterEvents() {
  $("#genLetterBtn").onclick = async () => {
    const st = $("#letterStatus");
    st.textContent = "Generating document via backend AI...";
    st.className = "status";

    const res = await api("/outreach/document", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: OState.profile,
        doc_type: $("#docType").value,
        language: $("#docLang").value,
        length: $("#docLength").value,
        university: $("#docUni").value,
        supervisor: $("#docSupervisor").value,
        requirements: $("#docRequirements").value,
        model: OState.selectedModel || null
      })
    }, 120000);

    if (res && res.text) {
      $("#letterOutput").textContent = res.text;
      syncCheckpointFromDOM();
      st.textContent = "Document generated!";
      st.className = "status good";
    } else {
      st.textContent = "Generation failed. Verify backend AI configuration.";
      st.className = "status bad";
    }
  };

  $("#copyLetterBtn").onclick = async () => {
    await navigator.clipboard.writeText($("#letterOutput").innerText);
    toast("Document copied");
  };
  $("#dlLetterBtn").onclick = () => {
    dlFile(`${$("#docType").value || "letter"}.txt`, $("#letterOutput").innerText);
  };
}
```

## File: `outreach/profile.js`

```javascript
import { OState, persistOutreach, syncCheckpointFromDOM } from "./state.js";
import { $, dlFile, toast } from "../core/utils.js";

export function bindProfileEvents(onUpdated, onReloadAll) {
  $("#saveOutreachProfileBtn").onclick = () => {
    const [city, age] = $("#profCity").value.split("|");
    Object.assign(OState.profile, {
      fullName: $("#profFullName").value, degree: $("#profDegree").value, institution: $("#profInstitution").value,
      grad: $("#profGrad").value, email: $("#profEmail").value, phone: $("#profPhone").value,
      phoneLocal: $("#profPhoneLocal").value, city: (city || "").trim(), age: (age || "").trim(),
      github: $("#profGithub").value, linkedin: $("#profLinkedin").value, portfolio: $("#profPortfolio").value,
      shortSummary: $("#profShortSummary").value, skills: $("#profSkills").value, detailedBg: $("#profDetailedBg").value
    });
    persistOutreach();
    if (onUpdated) onUpdated();
    toast("Outreach profile saved");
  };

  $("#profilePhotoInput").onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      OState.images.cvPhoto = ev.target.result;
      $("#storedPhotoPreview").src = ev.target.result;
      persistOutreach();
      if (onUpdated) onUpdated();
    };
    r.readAsDataURL(f);
  };

  $("#removePhotoBtn").onclick = () => {
    OState.images.cvPhoto = "";
    $("#storedPhotoPreview").src = "";
    persistOutreach();
    if (onUpdated) onUpdated();
  };

  $("#exportJsonBtn").onclick = $("#dlWorkspaceJsonBtn").onclick = () => {
    syncCheckpointFromDOM();
    dlFile(`phd_workspace_backup_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(OState, null, 2), "application/json");
  };

  $("#loadJsonBtn").onclick = () => $("#jsonImportInput").click();
  $("#jsonImportInput").onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      Object.assign(OState, JSON.parse(ev.target.result));
      persistOutreach();
      if (onReloadAll) onReloadAll();
      toast("Workspace restored");
    };
    r.readAsText(f);
  };

  $("#freshDraftBtn").onclick = () => {
    OState.customCvSummary = null;
    OState.checkpoint.offerProposition = "";
    OState.checkpoint.targetName = "";
    OState.checkpoint.targetEmail = "";
    OState.checkpoint.targetUni = "";
    persistOutreach();
    if (onReloadAll) onReloadAll();
  };

  $("#factoryResetBtn").onclick = () => {
    if (confirm("Reset outreach workspace?")) {
      localStorage.removeItem("phd_suite_v4_state");
      location.reload();
    }
  };
}
```

## File: `outreach/state.js`

```javascript
import { api } from "../core/api.js";
import { $ } from "../core/utils.js";

export const DEFAULT_OUTREACH_PROFILE = {
  fullName: "Yassir Tagemouati",
  degree: "Final-Year Big Data Engineering Student (Master's Level)",
  institution: "Euro-Mediterranean University of Fès (UEMF), Morocco",
  grad: "July 2027",
  email: "tagemouatiyassir@gmail.com",
  phone: "+212 675 63 00 26",
  phoneLocal: "06 75 63 00 26",
  city: "Rabat, Maroc",
  age: "22 ans",
  github: "https://github.com/TageYassir",
  linkedin: "https://www.linkedin.com/in/yassir-tagemouati-471a6a2a2",
  portfolio: "https://tageyassir.github.io/",
  shortSummary: "building scalable data architectures (Azure Data Lakehouse, Spark, Airflow, Snowflake) and machine learning / RAG pipelines, including predictive modeling on U.S. environmental time-series data",
  skills: "Python, SQL, Java, Apache Spark, Hadoop, Kafka, Airflow, Azure Data Lake Gen2, Synapse, Snowflake, PostgreSQL, Neo4j, PyTorch, XGBoost, RAG / LLMs, Docker, Git",
  detailedBg: `1. Data Engineering & Analytics Intern at Smartovate (UK, Jul–Aug 2026): Architected a Medallion Lakehouse on Azure Data Lake Gen2, built ETL/ELT pipelines with Azure Data Factory and Azure Synapse (Spark & Serverless SQL) transforming Oracle SCM data, and delivered DirectQuery Power BI KPI dashboards secured via Azure Key Vault.
2. Soil Moisture Predictive Modeling Research Project (UEMF, Jan–May 2026): Built an end-to-end ML pipeline (XGBoost, Random Forest) on environmental time-series datasets with lag feature engineering and evaluation (R2, RMSE, MAE).
3. Distributed NASA Web Log Analytics (UEMF, May–Jun 2026): Deployed containerized HDFS clusters under Docker and wrote MapReduce jobs to extract traffic patterns and isolate anomalous IP activity.
4. End-to-End Big Data RAG Assistant (Sep 2026): Built a Retrieval-Augmented Generation assistant using Qwen2.5-1.5B, multilingual sentence-transformers embeddings, Tesseract OCR, and Gradio.
5. StreamVision Cloud Data Warehouse (Nov 2025–Jan 2026): Automated a VOD analytics pipeline on Amazon S3 and Snowflake orchestrated via Apache Airflow and Power BI.`
};

const saved = JSON.parse(localStorage.getItem("phd_suite_v4_state") || "null") || {};

export const OState = {
  activeSubTab: "outreachSubTab",
  selectedModel: saved.selectedModel || "",
  fastTemplateMode: saved.fastTemplateMode ?? true,
  gmailClientId: saved.gmailClientId || "",
  gmailAccessToken: null,
  autoCreateGmailDrafts: saved.autoCreateGmailDrafts ?? true,
  profile: { ...DEFAULT_OUTREACH_PROFILE, ...(saved.profile || {}) },
  images: { cvPhoto: "", ...(saved.images || {}) },
  contacts: saved.contacts || [],
  selectedContactIndex: saved.selectedContactIndex ?? -1,
  customCvSummary: saved.customCvSummary || null,
  checkpoint: {
    offerProposition: "", contactType: "Professor", phdType: "Full Tuition",
    templateVariant: "prof_general", targetTerm: "Fall 2027", targetName: "",
    targetEmail: "", targetUni: "", targetDept: "", targetField: "", extraContext: "",
    docType: "motivation", docLang: "English", docLength: "Concise (~350 words, 1 page)",
    docUni: "", docSupervisor: "", docRequirements: "", letterOutput: "",
    cvLang: "fr", cvTrack: "all", cvCustomRole: "", cvTargetDesc: "",
    ...(saved.checkpoint || {})
  }
};

let syncTimer = null;

export function persistOutreach() {
  const { gmailAccessToken, ...serializable } = OState;
  localStorage.setItem("phd_suite_v4_state", JSON.stringify(serializable));
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    api("/outreach/workspace", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(serializable)
    });
  }, 600);
}

export async function hydrateOutreachFromBackend() {
  const remote = await api("/outreach/workspace");
  if (remote && typeof remote === "object" && Object.keys(remote).length) {
    if (remote.profile) OState.profile = { ...OState.profile, ...remote.profile };
    if (remote.images) OState.images = { ...OState.images, ...remote.images };
    if (Array.isArray(remote.contacts) && remote.contacts.length && !OState.contacts.length) {
      OState.contacts = remote.contacts;
    }
    if (remote.checkpoint) OState.checkpoint = { ...OState.checkpoint, ...remote.checkpoint };
    if (remote.customCvSummary) OState.customCvSummary = remote.customCvSummary;
  }
}

export function syncCheckpointFromDOM() {
  const sel = $("#backendModelSelect");
  if (sel && sel.value) OState.selectedModel = sel.value;
  OState.fastTemplateMode = $("#fastTemplateMode")?.checked ?? true;
  OState.gmailClientId = ($("#gmailClientId")?.value || "").trim();
  OState.autoCreateGmailDrafts = $("#autoCreateGmailDrafts")?.checked ?? true;
  OState.checkpoint = {
    offerProposition: $("#offerPropositionInput")?.value || "",
    contactType: $("#contactType")?.value || "Professor",
    phdType: $("#phdType")?.value || "Full Tuition",
    templateVariant: $("#templateVariant")?.value || "prof_general",
    targetTerm: $("#targetTerm")?.value || "Fall 2027",
    targetName: $("#targetName")?.value || "",
    targetEmail: $("#targetEmail")?.value || "",
    targetUni: $("#targetUni")?.value || "",
    targetDept: $("#targetDept")?.value || "",
    targetField: $("#targetField")?.value || "",
    extraContext: $("#extraContext")?.value || "",
    docType: $("#docType")?.value || "motivation",
    docLang: $("#docLang")?.value || "English",
    docLength: $("#docLength")?.value || "Concise (~350 words, 1 page)",
    docUni: $("#docUni")?.value || "",
    docSupervisor: $("#docSupervisor")?.value || "",
    docRequirements: $("#docRequirements")?.value || "",
    letterOutput: $("#letterOutput")?.innerText || "",
    cvLang: $("#cvLang")?.value || "fr",
    cvTrack: $("#cvTrack")?.value || "all",
    cvCustomRole: $("#cvCustomRole")?.value || "",
    cvTargetDesc: $("#cvTargetDesc")?.value || ""
  };
  persistOutreach();
  const badge = $("#checkpointBadge");
  if (badge) badge.textContent = `Saved ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
}
```

## File: `outreach/tracker.js`

```javascript
import { OState, persistOutreach, syncCheckpointFromDOM } from "./state.js";
import { $, esc, parseCsvLine, dlFile, toast } from "../core/utils.js";

export function renderContactsTable(onSelectContact) {
  const tbody = $("#contactsTbody");
  if (!tbody) return;
  tbody.innerHTML = "";
  const now = Date.now();
  OState.contacts.forEach((c, idx) => {
    const tr = document.createElement("tr");
    if (idx === OState.selectedContactIndex) tr.className = "selected-row";
    let daysAgo = "—", isOverdue = false;
    if (c.updatedAt) {
      const d = Math.floor((now - new Date(c.updatedAt).getTime()) / 86400000);
      daysAgo = `${d}d ago`;
      if (c.status === "Sent" && d >= 7) isOverdue = true;
    }
    tr.innerHTML = `<td><span class="badge ${c.type === "University" ? "badge-uni" : "badge-prof"}">${esc(c.type)}</span></td>
      <td><span class="badge ${c.phd_type === "Lab Position" ? "badge-lab" : c.phd_type === "Normal PhD" ? "badge-normal" : "badge-tuition"}">${esc(c.phd_type)}</span></td>
      <td><strong>${esc(c.name || "—")}</strong><br><small style="color:var(--o-muted)">${esc(c.email)}</small></td>
      <td>${esc(c.university)}</td><td>${daysAgo}</td>
      <td>${esc(c.status)}${isOverdue ? ' <span class="badge badge-due">7d+ No Reply</span>' : ""}${c.followupDrafted ? ' <span class="badge badge-drafted">Draft in Gmail</span>' : ""}</td>`;
    tr.onclick = () => {
      OState.selectedContactIndex = idx;
      $("#contactType").value = c.type;
      $("#phdType").value = c.phd_type;
      $("#targetName").value = c.name;
      $("#targetEmail").value = c.email;
      $("#targetUni").value = c.university;
      $("#targetDept").value = c.department;
      $("#targetField").value = c.field;
      if (c.term) $("#targetTerm").value = c.term;
      renderContactsTable(onSelectContact);
      syncCheckpointFromDOM();
      if (onSelectContact) onSelectContact();
    };
    tbody.appendChild(tr);
  });
}

export function saveCurrentToTracker(status, onSelectContact) {
  const ex = OState.selectedContactIndex >= 0 ? OState.contacts[OState.selectedContactIndex] || {} : {};
  const entry = {
    type: $("#contactType").value, phd_type: $("#phdType").value,
    name: $("#targetName").value.trim(), email: $("#targetEmail").value.trim(),
    university: $("#targetUni").value.trim(), department: $("#targetDept").value.trim(),
    field: $("#targetField").value.trim(), term: $("#targetTerm").value.trim(),
    status, updatedAt: new Date().toISOString(), followupDrafted: ex.followupDrafted || false
  };
  if (OState.selectedContactIndex >= 0 && OState.contacts[OState.selectedContactIndex]) {
    OState.contacts[OState.selectedContactIndex] = entry;
  } else {
    OState.contacts.push(entry);
    OState.selectedContactIndex = OState.contacts.length - 1;
  }
  renderContactsTable(onSelectContact);
  persistOutreach();
}

export function bindTrackerEvents(onSelectContact) {
  $("#contactFileInput").onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => { $("#rawContactInput").value = ev.target.result; };
    r.readAsText(f);
  };
  $("#importContactsBtn").onclick = () => {
    const raw = $("#rawContactInput").value.trim();
    if (!raw) return;
    if (raw.startsWith("[")) {
      const arr = JSON.parse(raw);
      arr.forEach(item => OState.contacts.push({ status: "Pending", updatedAt: null, followupDrafted: false, ...item }));
    } else {
      raw.split(/\r?\n/).filter(Boolean).forEach(l => {
        const c = parseCsvLine(l);
        if (c[0]?.toLowerCase() === "type") return;
        OState.contacts.push({ type: c[0] || "Professor", phd_type: c[1] || "Full Tuition", name: c[2] || "", email: c[3] || "", university: c[4] || "", department: c[5] || "", field: c[6] || "", term: c[7] || "Fall 2027", status: "Pending", updatedAt: null, followupDrafted: false });
      });
    }
    persistOutreach();
    renderContactsTable(onSelectContact);
    toast("Contacts imported");
  };
  $("#clearContactsBtn").onclick = () => {
    OState.contacts = [];
    OState.selectedContactIndex = -1;
    persistOutreach();
    renderContactsTable(onSelectContact);
  };
  $("#nextPendingBtn").onclick = () => {
    const idx = OState.contacts.findIndex(c => c.status === "Pending");
    if (idx >= 0) $("#contactsTbody").children[idx]?.click();
    else toast("No pending contacts");
  };
  $("#sampleCsvBtn").onclick = () => {
    $("#rawContactInput").value = `type,phd_type,name,email,university,department,field,term\nProfessor,Full Tuition,Alonso,gustavo.alonso@inf.ethz.ch,ETH Zurich,Computer Science,distributed data systems,Fall 2027`;
  };
  $("#exportCsvBtn").onclick = () => {
    const header = "type,phd_type,name,email,university,department,field,term,status";
    const rows = OState.contacts.map(c => [c.type, c.phd_type, c.name, c.email, c.university, c.department, c.field, c.term, c.status].map(v => `"${String(v || "").replace(/"/g, '""')}"`).join(","));
    dlFile("outreach_tracker.csv", [header, ...rows].join("\n"), "text/csv");
  };
}
```

## File: `styles/cv-a4.css`

```css
.cv-scroll-container {
  overflow-x: auto; background: #1f242e; padding: 16px;
  border-radius: 8px; display: flex; justify-content: center;
}
.cv-page {
  width: 210mm; height: 297mm; min-height: 297mm; max-height: 297mm;
  background: #fff; color: #111; font-family: 'Inter', Arial, Helvetica, sans-serif;
  font-size: 12.2px; line-height: 1.28; overflow: hidden; position: relative;
  display: flex; flex-direction: column; box-shadow: 0 10px 30px rgba(0,0,0,0.45); flex-shrink: 0;
}
.cv-page * { box-sizing: border-box; margin: 0; padding: 0; }
.cv-page .header { display: flex; }
.cv-page .photo { width: 290px; padding-left: 44px; flex-shrink: 0; }
.cv-page .photo img { width: 202px; height: 175px; object-fit: cover; object-position: center top; display: block; background: #eee; }
.cv-page .intro { flex: 1; padding: 25px 38px 0 37px; }
.cv-page .intro h1 { font-family: 'Inter', Arial, sans-serif; font-size: 29px; font-weight: 600; margin-bottom: 3px; text-transform: uppercase; color: #000; line-height: 1.1; }
.cv-page .intro h2 { font-family: 'Inter', Arial, sans-serif; font-size: 15px; font-weight: 600; color: #000; margin-bottom: 8px; letter-spacing: .2px; }
.cv-page .intro p { font-size: 12.2px; line-height: 1.32; text-align: justify; color: #111; }
.cv-page .body { display: flex; align-items: stretch; flex: 1; min-height: 0; }
.cv-page .side { width: 290px; flex-shrink: 0; background: #fff; padding: 16px 34px 10px; border-right: 1px solid #000; }
.cv-page .side h3 { font-family: 'Inter', Arial, sans-serif; font-size: 18px; font-weight: 700; line-height: 1.05; margin: 0 0 8px; text-transform: uppercase; color: #000; }
.cv-page .side-section { padding-bottom: 8px; margin-bottom: 8px; border-bottom: 1px solid #000; }
.cv-page .side-section:last-child { border-bottom: none; margin-bottom: 0; padding-bottom: 0; }
.cv-page .side ul { list-style: none; margin-bottom: 6px; }
.cv-page .side li { font-weight: 700; font-size: 12.2px; margin-bottom: 4px; color: #111; }
.cv-page .side li small { display: block; font-weight: 400; font-size: 11.8px; color: #444; }
.cv-page .side-section.technical li, .cv-page .side-section.soft li, .cv-page .side-section.interests li, .cv-page .side .lang li { position: relative; padding-left: 12px; }
.cv-page .side-section.technical li::before, .cv-page .side-section.soft li::before, .cv-page .side-section.interests li::before, .cv-page .side .lang li::before { content: "•"; position: absolute; left: 0; top: 0; line-height: 1.1; }
.cv-page .side-section.technical li, .cv-page .side-section.soft li, .cv-page .side-section.interests li { font-weight: 400; }
.cv-page .social { margin-top: 10px; }
.cv-page .social div { display: flex; align-items: center; gap: 7px; font-size: 11px; margin-bottom: 10px; word-break: break-all; color: #111; }
.cv-page .social .ic { min-width: 19px; height: 19px; background: #fff; color: #000; border: 1px solid #000; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; padding: 0 4px; flex-shrink: 0; }
.cv-page .main { flex: 1; min-width: 0; padding: 15px 34px 0 33px; }
.cv-page .main h3 { font-family: 'Inter', Arial, sans-serif; font-size: 18px; font-weight: 700; margin-bottom: 8px; text-transform: uppercase; color: #000; border-bottom: 2px solid #000; padding-bottom: 4px; }
.cv-page .timeline { position: relative; margin-left: 5px; border-left: 2px solid #000; margin-bottom: 14px; }
.cv-page .entry { position: relative; padding-left: 25px; margin-bottom: 7px; }
.cv-page .entry::before { content: ""; position: absolute; left: -7px; top: 3px; width: 10px; height: 10px; border-radius: 50%; background: #fff; border: 2px solid #000; }
.cv-page .entry .row { display: flex; justify-content: space-between; align-items: baseline; }
.cv-page .entry .title { color: #000; font-weight: 700; font-size: 13px; }
.cv-page .entry .date { color: #222; font-size: 11.5px; font-weight: 600; flex-shrink: 0; margin-left: 6px; }
.cv-page .entry .date span { color: #666; }
.cv-page .entry .org { font-weight: 700; font-size: 12.2px; margin: 1px 0 2px; color: #444; }
.cv-page .entry p { font-size: 12px; line-height: 1.33; text-align: justify; margin-top: 3px; color: #111; }
.cv-page .edu .entry { margin-bottom: 10px; }
.cv-page .edu .entry .org { margin-top: 2px; margin-bottom: 0; font-weight: 500; }
.cv-page .timeline.exp .entry { margin-bottom: 9px; }
.cv-page .timeline.exp { margin-bottom: 13px; }
.cv-page .section-divider { border: none; border-top: 1px solid #000; margin: 4px 0 10px; }

@media print {
  body * { visibility: hidden; }
  #cvPrintArea, #cvPrintArea * { visibility: visible; }
  #cvPrintArea { position: fixed; left: 0; top: 0; margin: 0; box-shadow: none; width: 210mm; height: 297mm; }
  @page { size: A4; margin: 0; }
}
```

## File: `styles/outreach.css`

```css
.outreach-scope {
  --o-bg: #0c0f15;
  --o-panel: #141923;
  --o-panel2: #1b2230;
  --o-border: #2a3344;
  --o-text: #e9edf5;
  --o-muted: #93a0b8;
  --o-accent: #6ea8fe;
  --o-accent2: #4c8bf5;
  --o-good: #3fb950;
  --o-warn: #d29922;
  --o-bad: #f85149;
  background: var(--o-bg);
  color: var(--o-text);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Arial, sans-serif;
  padding: 18px;
  border-radius: 10px;
  line-height: 1.5;
}
.outreach-scope header {
  display: flex; justify-content: space-between; align-items: center;
  flex-wrap: wrap; gap: 12px; margin-bottom: 12px;
  border-bottom: 1px solid var(--o-border); padding-bottom: 12px;
}
.outreach-scope h1 { font-family: inherit; font-size: 19px; margin: 0; color: var(--o-text); }
.outreach-scope .sub { color: var(--o-muted); font-size: 12px; margin-top: 2px; }
.outreach-scope .tabs { display: flex; gap: 7px; flex-wrap: wrap; }
.outreach-scope .tab-btn {
  background: var(--o-panel2); color: var(--o-muted); border: 1px solid var(--o-border);
  padding: 7px 13px; border-radius: 7px; font-size: 12.5px; font-weight: 600; cursor: pointer;
}
.outreach-scope .tab-btn.active { background: var(--o-accent2); color: #fff; border-color: var(--o-accent); }
.outreach-scope .tab-content { display: none; }
.outreach-scope .tab-content.active { display: block; }
.outreach-scope .o-grid { display: grid; grid-template-columns: 1.05fr 1fr; gap: 16px; }
.outreach-scope .cv-grid { display: grid; grid-template-columns: 380px 1fr; gap: 16px; align-items: start; }
@media (max-width: 1150px) { .outreach-scope .o-grid, .outreach-scope .cv-grid { grid-template-columns: 1fr; } }
.outreach-scope .panel {
  background: var(--o-panel); border: 1px solid var(--o-border);
  border-radius: 10px; padding: 15px; margin-bottom: 15px;
}
.outreach-scope .panel h2 {
  font-family: inherit; font-size: 13.5px; margin: 0 0 10px; color: var(--o-accent);
  text-transform: uppercase; letter-spacing: 0.4px;
  display: flex; justify-content: space-between; align-items: center;
}
.outreach-scope label { display: block; font-size: 11.5px; color: var(--o-muted); margin: 8px 0 4px; }
.outreach-scope input[type=text], .outreach-scope input[type=email], .outreach-scope textarea, .outreach-scope select {
  width: 100%; background: var(--o-panel2); border: 1px solid var(--o-border);
  color: var(--o-text); border-radius: 6px; padding: 7px 10px; font-size: 12.5px; font-family: inherit;
}
.outreach-scope .row { display: flex; gap: 10px; }
.outreach-scope .row > div { flex: 1; }
.outreach-scope button.obtn {
  background: var(--o-accent2); color: #fff; border: none; border-radius: 6px;
  padding: 8px 12px; font-size: 12px; font-weight: 600; cursor: pointer; margin-top: 8px;
}
.outreach-scope button.obtn:hover { background: var(--o-accent); color: #0b0e14; }
.outreach-scope button.obtn.secondary { background: var(--o-panel2); border: 1px solid var(--o-border); color: var(--o-text); }
.outreach-scope button.obtn.good { background: #238636; }
.outreach-scope button.obtn.danger { background: #8e2424; }
.outreach-scope button.obtn.sm { padding: 4px 8px; font-size: 11px; margin-top: 0; }
.outreach-scope .status { font-size: 12px; color: var(--o-muted); margin-top: 6px; }
.outreach-scope .status.good { color: var(--o-good); }
.outreach-scope .status.bad { color: var(--o-bad); }
.outreach-scope .status.warn { color: var(--o-warn); }
.outreach-scope .output-box {
  white-space: pre-wrap; background: var(--o-panel2); border: 1px solid var(--o-border);
  border-radius: 6px; padding: 13px; font-size: 13px; min-height: 220px; line-height: 1.55; color: var(--o-text);
}
.outreach-scope .subject-bar {
  display: flex; gap: 8px; align-items: center; background: var(--o-panel2);
  border: 1px solid var(--o-border); padding: 7px 10px; border-radius: 6px; margin-bottom: 8px; font-size: 12.5px;
}
.outreach-scope .subject-bar span { color: var(--o-muted); font-weight: 600; }
.outreach-scope .subject-bar input { border: none; background: transparent; padding: 0; font-weight: 600; color: #fff; }
.outreach-scope table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-top: 8px; }
.outreach-scope th, .outreach-scope td { border: 1px solid var(--o-border); padding: 6px 7px; text-align: left; color: var(--o-text); }
.outreach-scope th { background: var(--o-panel2); color: var(--o-accent); }
.outreach-scope tr:hover { background: rgba(110, 168, 254, 0.08); cursor: pointer; }
.outreach-scope tr.selected-row { background: rgba(76, 139, 245, 0.24); }
.outreach-scope .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; }
.outreach-scope .badge-prof { background: #1f3a5f; color: #79c0ff; }
.outreach-scope .badge-uni { background: #3b2e16; color: #e3b341; }
.outreach-scope .badge-tuition { background: #193b27; color: #56d364; }
.outreach-scope .badge-lab { background: #36224a; color: #d2a8ff; }
.outreach-scope .badge-normal { background: #262c36; color: #adbac7; }
.outreach-scope .badge-due { background: #5a1e1e; color: #ff7b72; }
.outreach-scope .badge-drafted { background: #1c3d2e; color: #7ee787; }
.outreach-scope .pill-bar {
  display: flex; gap: 9px; align-items: center; flex-wrap: wrap; background: var(--o-panel2);
  padding: 8px 12px; border-radius: 8px; border: 1px solid var(--o-border); margin-bottom: 10px; font-size: 12px;
}
.outreach-scope .pill-bar input, .outreach-scope .pill-bar select { width: auto; padding: 4px 8px; font-size: 12px; }
```

## File: `styles/radar.css`

```css
:root{--bg:#f3f5f2;--sf:#fff;--ink:#14232b;--mut:#5d6d73;--ln:#d9e0dc;--side:#12303a;--sideink:#cfe3dd;--ac:#0f8b6d;--ac2:#c9831b;--bad:#b3392f;--ok:#0f8b6d;--warn:#c9831b}
*{box-sizing:border-box}
body{margin:0;font:14px/1.5 "Segoe UI",system-ui,sans-serif;background:var(--bg);color:var(--ink);display:flex;min-height:100vh}
h1,h2,h3{font-family:Georgia,"Times New Roman",serif;font-weight:600;margin:0 0 .5em}
h1{font-size:1.6rem}h2{font-size:1.2rem}h3{font-size:1rem}
nav{width:210px;background:var(--side);padding:18px 10px;position:sticky;top:0;height:100vh;flex:none;display:flex;flex-direction:column}
nav .logo{font:600 1.25rem Georgia,serif;color:#fff;padding:0 10px 16px}
nav .logo i{color:var(--ac);font-style:normal}
nav button{display:block;width:100%;text-align:left;background:none;border:0;color:var(--sideink);padding:9px 12px;border-radius:6px;font:inherit;cursor:pointer}
nav button.on{background:rgba(255,255,255,.1);color:#fff;box-shadow:inset 3px 0 var(--ac)}
nav button:hover{background:rgba(255,255,255,.06)}
main{flex:1;padding:22px 26px;min-width:0}
.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
input,select,textarea,button.b{font:inherit;border:1px solid var(--ln);background:var(--sf);color:var(--ink);border-radius:6px;padding:6px 9px}
textarea{width:100%;min-height:70px}
button.b{cursor:pointer}button.b.p{background:var(--ac);border-color:var(--ac);color:#fff}
button.b.warn{border-color:var(--warn);color:var(--warn)}
button.b:hover{filter:brightness(.95)}
.card{background:var(--sf);border:1px solid var(--ln);border-radius:8px;padding:14px 16px;margin-bottom:14px}
.tw{overflow-x:auto;background:var(--sf);border:1px solid var(--ln);border-radius:8px}
table{border-collapse:collapse;width:100%}
th,td{padding:8px 10px;text-align:left;border-bottom:1px solid var(--ln);vertical-align:middle}
th{font-weight:600;color:var(--mut);cursor:pointer;white-space:nowrap;user-select:none}
tr.row:hover{background:color-mix(in srgb,var(--ac) 7%,transparent);cursor:pointer}
.pill{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;border:1px solid currentColor}
.ok{color:var(--ok)}.warn{color:var(--warn)}.bad{color:var(--bad)}.mut{color:var(--mut)}
.meter{width:76px;height:8px;background:var(--ln);border-radius:4px;overflow:hidden;display:inline-block;vertical-align:middle}
.meter b{display:block;height:100%;background:var(--ac)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}
.stat{font:600 1.8rem Georgia,serif}
.chip{display:inline-block;background:var(--bg);border:1px solid var(--ln);border-radius:4px;padding:0 6px;margin:2px;font-size:12px}
.chip.g{border-color:var(--ok);color:var(--ok)}.chip.r{border-color:var(--bad);color:var(--bad)}.chip.w{border-color:var(--warn);color:var(--warn)}
pre{background:var(--bg);padding:10px;border-radius:6px;max-height:240px;overflow:auto;white-space:pre-wrap;font-size:12px}
#toast{position:fixed;bottom:16px;right:16px;background:var(--side);color:#fff;padding:9px 14px;border-radius:6px;display:none;z-index:99}
label{display:block;margin:8px 0 3px;color:var(--mut)}
```

## File: `views/contacts.js`

```javascript
import { S, OState, persistOutreach } from "../core/state.js";
import { $, esc, dlFile } from "../core/utils.js";

export function renderContactsView(go) {
  $("#app").innerHTML = `<h1>Contacts</h1><div class="bar"><button class="b p" id="csv">Download contacts.csv</button></div><div class="tw"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Organization</th><th>Found</th><th>Outreach</th></tr></thead><tbody>
  ${S.contacts.map((c, idx) => `<tr><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td>${esc(c.role)}</td><td>${esc(c.org)}</td><td>${esc(c.date_found)}</td><td><button class="b p c-out" data-ci="${idx}" style="padding:2px 8px;font-size:12px">Email Prof</button></td></tr>`).join("") || '<tr><td colspan="6" class="mut">No contacts yet.</td></tr>'}</tbody></table></div>`;

  $("#csv").onclick = () => {
    const k = ["name", "email", "role", "org", "offer_id", "date_found"];
    dlFile("contacts.csv", [k.join(","), ...S.contacts.map(c => k.map(x => '"' + String(c[x] || "").replace(/"/g, '""') + '"').join(","))].join("\n"), "text/csv");
  };

  document.querySelectorAll(".c-out").forEach(b => (b.onclick = () => {
    const c = S.contacts[+b.dataset.ci];
    if (c) {
      OState.checkpoint.targetName = c.name || "";
      OState.checkpoint.targetEmail = c.email || "";
      OState.checkpoint.targetUni = c.org || "";
      persistOutreach();
    }
    window.open("/outreach", "_blank");
  }));
}
```

## File: `views/offers.js`

```javascript
import { S, OState, clearPageState, persistOutreach } from "../core/state.js";
import { api } from "../core/api.js";
import { $, esc, days, dlBadge, pctVal, meter, dlFile, toast } from "../core/utils.js";
import { runCardHtml, bindRunCard } from "../components/crawl-banner.js";

function filtered() {
  const f = S.f, q = f.q.toLowerCase();
  const hit = o => {
    const h = (o.title + " " + o.institution + " " + o.industry_partner + " " + (o.category || "") + " " + (o.keywords || []).join(" ") + " " + o.description_text).toLowerCase();
    if (!q) return true;
    return q.split(/\s+or\s+/).some(p => p.split(/\s+and\s+|\s+/).filter(Boolean).every(w => (w[0] === "-" ? !h.includes(w.slice(1)) : h.includes(w))));
  };
  return S.offers
    .filter(o => hit(o) && (!f.country || o.country === f.country) && (!f.type || o.program_type === f.type) && (!f.cat || (o.category || "Other STEM") === f.cat) && pctVal(o.chance) >= f.min && (!f.hideExp || days(o.deadline) === null || days(o.deadline) >= 0))
    .sort((a, b) => {
      let x = a[f.sort], y = b[f.sort];
      if (f.sort === "deadline") { x = x || "9"; y = y || "9"; }
      return (x > y ? 1 : x < y ? -1 : 0) * f.dir;
    });
}

export function renderOffersView(go) {
  const L = filtered();
  const opt = k => [...new Set(S.offers.map(o => o[k]).filter(Boolean))].map(v => `<option ${S.f[k === "program_type" ? "type" : k] === v ? "selected" : ""}>${esc(v)}</option>`).join("");
  const soon = S.offers.filter(o => { const n = days(o.deadline); return n !== null && n >= 0 && n <= 14; }).length;
  const thr = S.env.threshold || 50;
  const hi = S.offers.filter(o => pctVal(o.chance) >= thr).length;
  const th = (k, l) => `<th data-s="${k}">${l}${S.f.sort === k ? (S.f.dir < 0 ? " ▾" : " ▴") : ""}</th>`;
  const activeModel = S.env.provider === "gemini" ? S.env.gemini_model : S.env.provider === "openai" ? S.env.openai_model : S.env.model;

  $("#app").innerHTML = `<div class="bar" style="justify-content:space-between"><h1>Offers <small class="mut" style="font:13px sans-serif">.env AI: <b>${esc(S.env.provider)}</b> (${esc(activeModel)})</small></h1><button class="b warn" id="clearTopBtn">Clear Page State</button></div>
  ${runCardHtml()}
  <div class="grid" style="margin-bottom:14px"><div class="card"><div class="stat">${S.offers.length}</div>offers stored</div><div class="card"><div class="stat">${hi}</div>above ${thr}% acceptance</div><div class="card"><div class="stat ${soon ? "warn" : ""}">${soon}</div>deadlines within 14 days</div></div>
  <div class="bar">
    <input id="q" placeholder="Search: spark and azure, -java (press /)" value="${esc(S.f.q)}" style="min-width:220px">
    <select id="fcat"><option value="">All categories (${S.offers.length})</option>${[...new Set(S.offers.map(o => o.category || "Other STEM"))].map(v => `<option value="${esc(v)}" ${S.f.cat === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
    <select id="fc"><option value="">All countries</option>${opt("country")}</select>
    <select id="ft"><option value="">All programs</option>${opt("program_type")}</select>
    <label style="margin:0">Min % <input id="fm" type="number" min="0" max="100" value="${S.f.min}" style="width:60px"></label>
    <label style="margin:0"><input id="fe" type="checkbox" ${S.f.hideExp ? "checked" : ""}> hide expired</label>
    <button class="b p" id="score">Score % (Fast)</button>
    <button class="b" id="reset">Clear DB offers</button>
    <button class="b" id="ics">Deadlines .ics</button>
  </div>
  <div class="tw"><table><thead><tr>${th("title", "Offer")}${th("category", "Category")}${th("country", "Country")}${th("deadline", "Deadline")}${th("chance", "Accepted %")}<th>Action</th></tr></thead><tbody>
  ${L.map(o => `<tr class="row" data-id="${o.id}">
    <td><b>${esc(o.title)}</b><br><span class="mut">${[o.industry_partner, o.institution, o.city].filter(Boolean).map(esc).join(" · ") || esc(o.source)}</span></td>
    <td><span class="chip">${esc(o.category || "Other STEM")}</span></td>
    <td>${esc(o.country)}</td>
    <td>${dlBadge(o)}</td>
    <td>${meter(o.chance)} <button class="b why-btn" data-wid="${o.id}" style="padding:2px 7px;font-size:12px;margin-left:6px">Why ${pctVal(o.chance)}%?</button></td>
    <td><button class="b p outreach-btn" data-oid="${o.id}" style="padding:2px 8px;font-size:12px">Draft Email & CV</button></td>
  </tr>`).join("") || '<tr><td colspan="6" class="mut">No offers match. Run research or adjust filters.</td></tr>'}</tbody></table></div>`;

  bindRunCard(() => { if (S.tab === "dash") renderOffersView(go); });
  $("#clearTopBtn").onclick = clearPageState;

  $("#q").oninput = () => {
    S.f.q = $("#q").value;
    renderOffersView(go);
    const q = $("#q");
    q.focus();
    q.setSelectionRange(99, 99);
  };
  $("#fcat").onchange = e => { S.f.cat = e.target.value; renderOffersView(go); };
  $("#fc").onchange = e => { S.f.country = e.target.value; renderOffersView(go); };
  $("#ft").onchange = e => { S.f.type = e.target.value; renderOffersView(go); };
  $("#fm").onchange = e => { S.f.min = +e.target.value || 0; renderOffersView(go); };
  $("#fe").onchange = e => { S.f.hideExp = e.target.checked; renderOffersView(go); };

  document.querySelectorAll("th[data-s]").forEach(h => (h.onclick = () => {
    const k = h.dataset.s;
    S.f.dir = S.f.sort === k ? -S.f.dir : -1;
    S.f.sort = k;
    renderOffersView(go);
  }));

  document.querySelectorAll(".why-btn").forEach(b => (b.onclick = e => {
    e.stopPropagation();
    S.cur = b.dataset.wid;
    go("detail");
    setTimeout(() => $("#whyBtn")?.click(), 50);
  }));

  document.querySelectorAll(".outreach-btn").forEach(b => (b.onclick = e => {
    e.stopPropagation();
    const offer = S.offers.find(x => x.id === b.dataset.oid);
    if (offer) {
      OState.checkpoint.offerProposition = `${offer.title}\n${offer.institution} (${offer.country})\n${offer.description_text || ""}`;
      OState.checkpoint.targetUni = offer.institution || "";
      OState.checkpoint.targetEmail = (offer.contact_emails && offer.contact_emails[0]) || "";
      OState.checkpoint.targetName = offer.supervisor || "";
      OState.checkpoint.targetField = offer.title || "";
      OState.checkpoint.cvTargetDesc = (offer.description_text || "").slice(0, 1200);
      persistOutreach();
    }
    window.open("/outreach", "_blank");
  }));

  document.querySelectorAll("tr.row").forEach(r => (r.onclick = () => { S.cur = r.dataset.id; go("detail"); }));

  $("#score").onclick = async () => {
    const cfgS = await api("/settings");
    if (cfgS) S.env = cfgS;
    toast(`Fast % scoring via ${S.env.provider.toUpperCase()} (.env)...`);
    const r = await api("/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile: S.profile }) }, 600000);
    if (r) {
      const o = await api("/offers");
      if (o) S.offers = o;
      toast(`Scored ${r.scored} offers`);
      renderOffersView(go);
    } else toast("Scoring failed. Check AI_PROVIDER & API key in .env.");
  };

  $("#reset").onclick = async () => {
    if (!confirm("Delete all collected offers from DB?")) return;
    await api("/offers/reset", { method: "POST" });
    S.offers = [];
    renderOffersView(go);
  };

  $("#ics").onclick = () => {
    const ev = S.offers.filter(o => o.deadline).map(o => `BEGIN:VEVENT\nUID:${o.id}@phdradar\nDTSTART;VALUE=DATE:${o.deadline.replace(/-/g, "")}\nSUMMARY:Deadline: ${o.title.replace(/[,;]/g, " ")}\nEND:VEVENT`).join("\n");
    dlFile("phd-deadlines.ics", "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//PhD-Radar//EN\n" + ev + "\nEND:VCALENDAR", "text/calendar");
  };
}
```

## File: `views/outreach.js`

```javascript
import { OState, DEFAULT_OUTREACH_PROFILE, persistOutreach } from "../core/state.js";
import { fetchOllamaModels, callOllama, gmailApiFetch, createGmailDraft } from "../core/api.js";
import { $, esc, parseCsvLine, toast } from "../core/utils.js";

export async function renderOutreachView() {
  const cp = OState.checkpoint;
  $("#app").innerHTML = `
  <div class="outreach-scope">
    <header>
      <div>
        <h1>PhD Outreach, Gmail Auto-Follow-Up &amp; A4 CV Command Center</h1>
        <div class="sub">Auto-Detected Local Ollama • Exact Two-Column A4 CV • Gmail 7-Day Auto-Draft • JSON Checkpoints</div>
      </div>
      <div class="tabs">
        <button class="tab-btn ${OState.activeSubTab === "outreachSubTab" ? "active" : ""}" data-sub="outreachSubTab">1. Offer Analyzer &amp; Emails</button>
        <button class="tab-btn ${OState.activeSubTab === "lettersSubTab" ? "active" : ""}" data-sub="lettersSubTab">2. Motivation &amp; Admission Letters</button>
        <button class="tab-btn ${OState.activeSubTab === "cvSubTab" ? "active" : ""}" data-sub="cvSubTab">3. A4 CV Builder (Exact Layout)</button>
        <button class="tab-btn ${OState.activeSubTab === "profileSubTab" ? "active" : ""}" data-sub="profileSubTab">4. Outreach Profile &amp; JSON Backup</button>
      </div>
    </header>

    <div class="pill-bar">
      <strong>Ollama:</strong>
      <input type="text" id="ollamaUrl" value="${esc(OState.ollamaUrl)}" style="width:160px;">
      <select id="ollamaModel"></select>
      <button class="obtn secondary sm" id="refreshOllamaBtn">Refresh Models</button>
      <label style="display:inline-flex;align-items:center;gap:4px;margin:0;color:var(--o-text);cursor:pointer;">
        <input type="checkbox" id="fastTemplateMode" ${OState.fastTemplateMode ? "checked" : ""}> Instant Template
      </label>
      <span style="border-left:1px solid var(--o-border);height:16px;"></span>
      <button class="obtn good sm" id="exportJsonBtn">Export JSON</button>
      <button class="obtn secondary sm" id="loadJsonBtn">Load JSON</button>
      <input type="file" id="jsonImportInput" accept=".json" style="display:none;">
      <button class="obtn danger sm" id="freshDraftBtn">Clear Active Draft</button>
      <span id="checkpointBadge" class="status good" style="margin:0;">Checkpoint Saved</span>
    </div>

    <div class="pill-bar">
      <strong>Gmail Auto-Sync:</strong>
      <input type="text" id="gmailClientId" placeholder="Google OAuth Client ID (xxx.apps.googleusercontent.com)" value="${esc(OState.gmailClientId)}" style="width:310px;">
      <button class="obtn good sm" id="connectGmailBtn">Connect Gmail &amp; Check 7-Day Follow-Ups</button>
      <button class="obtn secondary sm" id="syncAgainBtn" style="display:${OState.gmailAccessToken ? "inline-block" : "none"};">Re-Scan Threads Now</button>
      <label style="display:inline-flex;align-items:center;gap:4px;margin:0;color:var(--o-text);cursor:pointer;">
        <input type="checkbox" id="autoCreateGmailDrafts" ${OState.autoCreateGmailDrafts ? "checked" : ""}> Auto-create Gmail Draft after 7 days without reply
      </label>
      <span id="gmailStatus" class="status" style="margin:0;">${OState.gmailAccessToken ? "Connected" : "Not connected"}</span>
    </div>

    <!-- SUB-TAB 1: OFFER ANALYZER & OUTREACH EMAILS -->
    <div id="outreachSubTab" class="tab-content ${OState.activeSubTab === "outreachSubTab" ? "active" : ""}">
      <div class="o-grid">
        <div>
          <div class="panel">
            <h2><span>1. AI Offer / Call Proposition Analyzer</span><span class="badge badge-lab">Auto-Routes Form, CV &amp; Letter</span></h2>
            <textarea id="offerPropositionInput" rows="3" placeholder="Paste any PhD offer, scholarship call (e.g. ESKAS, Marie Curie, lab announcement), or university page text here...">${esc(cp.offerProposition)}</textarea>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <button class="obtn" id="analyzeOfferBtn">Analyze Offer &amp; Auto-Configure</button>
              <button class="obtn secondary" id="clearOfferBoxBtn">Clear Box</button>
            </div>
            <div id="offerAnalysisStatus" class="status"></div>
          </div>

          <div class="panel">
            <h2>
              <span>2. Applications &amp; Gmail Follow-Up Tracker</span>
              <div style="display:flex;gap:5px;">
                <button class="obtn secondary sm" id="nextPendingBtn">Next Pending →</button>
                <button class="obtn secondary sm" id="sampleCsvBtn">Sample CSV</button>
                <button class="obtn secondary sm" id="exportCsvBtn">Export CSV</button>
              </div>
            </h2>
            <input type="file" id="contactFileInput" accept=".csv,.json,.txt">
            <textarea id="rawContactInput" rows="2" style="margin-top:6px;" placeholder="Paste CSV or JSON rows (type,phd_type,name,email,university,department,field,term)..."></textarea>
            <div style="display:flex;gap:8px;">
              <button class="obtn sm" style="margin-top:6px;" id="importContactsBtn">Import Contacts</button>
              <button class="obtn secondary sm" style="margin-top:6px;" id="clearContactsBtn">Clear Table</button>
            </div>
            <div id="importStatus" class="status"></div>
            <div style="max-height:210px;overflow:auto;margin-top:6px;">
              <table><thead><tr><th>Type</th><th>Track</th><th>Recipient</th><th>University</th><th>Last Contact</th><th>Status</th></tr></thead><tbody id="contactsTbody"></tbody></table>
            </div>
          </div>

          <div class="panel">
            <h2>3. Active Application Parameters</h2>
            <div class="row">
              <div><label>Contact Category</label><select id="contactType"><option value="Professor" ${cp.contactType === "Professor" ? "selected" : ""}>Professor / Principal Investigator</option><option value="University" ${cp.contactType === "University" ? "selected" : ""}>University / Admissions Office</option></select></div>
              <div><label>PhD Funding / Track Type</label><select id="phdType"><option value="Full Tuition" ${cp.phdType === "Full Tuition" ? "selected" : ""}>PhD with Full Tuition / Scholarship</option><option value="Lab Position" ${cp.phdType === "Lab Position" ? "selected" : ""}>PhD with Laboratory (Funded Offer)</option><option value="Normal PhD" ${cp.phdType === "Normal PhD" ? "selected" : ""}>Normal PhD / General Inquiry</option></select></div>
            </div>
            <div class="row">
              <div><label>Email Template Variant</label><select id="templateVariant">
                <option value="prof_general" ${cp.templateVariant === "prof_general" ? "selected" : ""}>Professor — Concise Outreach (General / Full Tuition)</option>
                <option value="prof_lab" ${cp.templateVariant === "prof_lab" ? "selected" : ""}>Professor — Advertised Lab PhD Position</option>
                <option value="prof_scholarship" ${cp.templateVariant === "prof_scholarship" ? "selected" : ""}>Professor — Scholarship Supervision (ESKAS / Joint Proposal)</option>
                <option value="prof_followup" ${cp.templateVariant === "prof_followup" ? "selected" : ""}>Professor — Short Follow-Up (7+ Days)</option>
                <option value="uni_admissions" ${cp.templateVariant === "uni_admissions" ? "selected" : ""}>University — Admissions &amp; TA/RA Funding Inquiry</option>
              </select></div>
              <div><label>Target Term / Year</label><input type="text" id="targetTerm" value="${esc(cp.targetTerm)}"></div>
            </div>
            <div class="row">
              <div><label>Professor Last Name (or Admissions Office)</label><input type="text" id="targetName" value="${esc(cp.targetName)}" placeholder="e.g. Alonso"></div>
              <div><label>Recipient Email</label><input type="email" id="targetEmail" value="${esc(cp.targetEmail)}" placeholder="professor@university.edu"></div>
            </div>
            <div class="row">
              <div><label>University</label><input type="text" id="targetUni" value="${esc(cp.targetUni)}" placeholder="e.g. ETH Zurich"></div>
              <div><label>Department / Lab</label><input type="text" id="targetDept" value="${esc(cp.targetDept)}" placeholder="e.g. Computer Science / Systems Group"></div>
            </div>
            <div class="row">
              <div><label>Research Field / Focus Area (No paper citation needed)</label><input type="text" id="targetField" value="${esc(cp.targetField)}" placeholder="e.g. distributed data systems and scalable AI"></div>
              <div><label>Scholarship / Source (Optional)</label><input type="text" id="extraContext" value="${esc(cp.extraContext)}" placeholder="e.g. ESKAS / LinkedIn / Lab Website"></div>
            </div>
          </div>
        </div>

        <div>
          <div class="panel">
            <h2>4. Ready-to-Send Email &amp; Gmail Draft Action</h2>
            <div class="subject-bar"><span>To:</span><input type="text" id="outTo" readonly value="${esc(cp.targetEmail)}"></div>
            <div class="subject-bar"><span>Subject:</span><input type="text" id="outSubject"></div>
            <div id="emailOutput" class="output-box" contenteditable="true"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              <button class="obtn" id="genEmailBtn">Generate / Refine</button>
              <button class="obtn good" id="pushGmailDraftBtn">Save to Gmail Drafts</button>
              <button class="obtn secondary" id="copyEmailBtn">Copy (Keep Bold)</button>
              <button class="obtn secondary" id="findEmailBtn">Find Email</button>
              <button class="obtn secondary" id="mailClientBtn">Mail App</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              <button class="obtn secondary sm" id="trackDraftBtn">Save to Tracker</button>
              <button class="obtn secondary sm" id="trackSentBtn">Mark Sent (Start 7-Day Timer)</button>
              <button class="obtn secondary sm" id="trackRepliedBtn">Mark Replied</button>
            </div>
            <div id="genStatus" class="status"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- SUB-TAB 2: MOTIVATION & ADMISSION LETTERS -->
    <div id="lettersSubTab" class="tab-content ${OState.activeSubTab === "lettersSubTab" ? "active" : ""}">
      <div class="o-grid">
        <div class="panel">
          <h2>1. Letter &amp; Proposal Generator</h2>
          <label>Document Type</label>
          <select id="docType">
            <option value="motivation" ${cp.docType === "motivation" ? "selected" : ""}>Motivation Letter (PhD Admission / Scholarship)</option>
            <option value="admission" ${cp.docType === "admission" ? "selected" : ""}>Formal Admission / Supervision Request Letter</option>
            <option value="sop" ${cp.docType === "sop" ? "selected" : ""}>Statement of Purpose (SoP — Research Focused)</option>
            <option value="proposal" ${cp.docType === "proposal" ? "selected" : ""}>1-Page Preliminary Research Proposal Outline</option>
            <option value="cover" ${cp.docType === "cover" ? "selected" : ""}>Cover Letter for Funded Lab PhD Position</option>
          </select>
          <div class="row">
            <div><label>Language</label><select id="docLang"><option value="English" ${cp.docLang === "English" ? "selected" : ""}>English</option><option value="French" ${cp.docLang === "French" ? "selected" : ""}>French (Français)</option></select></div>
            <div><label>Target Length</label><select id="docLength">
              <option value="Concise (~350 words, 1 page)" ${cp.docLength === "Concise (~350 words, 1 page)" ? "selected" : ""}>Concise (~350 words, 1 page)</option>
              <option value="Standard (~550 words, 1–1.5 pages)" ${cp.docLength === "Standard (~550 words, 1–1.5 pages)" ? "selected" : ""}>Standard (~550 words, 1–1.5 pages)</option>
              <option value="Detailed (~800 words)" ${cp.docLength === "Detailed (~800 words)" ? "selected" : ""}>Detailed (~800 words)</option>
            </select></div>
          </div>
          <label>Target University &amp; Program</label><input type="text" id="docUni" value="${esc(cp.docUni)}" placeholder="e.g. ETH Zurich — PhD in Computer Science (ESKAS)">
          <label>Supervisor / Committee Name (Optional)</label><input type="text" id="docSupervisor" value="${esc(cp.docSupervisor)}" placeholder="e.g. Prof. Gustavo Alonso">
          <label>Application Requirements / Specific Prompt</label><textarea id="docRequirements" rows="6">${esc(cp.docRequirements)}</textarea>
          <button class="obtn" id="genLetterBtn">Generate Document with Ollama</button>
          <div id="letterStatus" class="status"></div>
        </div>
        <div class="panel">
          <h2>2. Generated Document</h2>
          <div id="letterOutput" class="output-box" contenteditable="true" style="min-height:460px;">${esc(cp.letterOutput || 'Configure the application details on the left and click "Generate Document with Ollama".')}</div>
          <div style="display:flex;gap:8px;">
            <button class="obtn secondary" id="copyLetterBtn">Copy Text</button>
            <button class="obtn secondary" id="dlLetterBtn">Download .TXT</button>
          </div>
        </div>
      </div>
    </div>

    <!-- SUB-TAB 3: A4 CV BUILDER -->
    <div id="cvSubTab" class="tab-content ${OState.activeSubTab === "cvSubTab" ? "active" : ""}">
      <div class="cv-grid">
        <div class="panel">
          <h2>1. Tailor A4 CV (Exact Two-Column Layout)</h2>
          <label>CV Language</label>
          <select id="cvLang"><option value="fr" ${cp.cvLang === "fr" ? "selected" : ""}>Français (Version Originale Exacte)</option><option value="en" ${cp.cvLang === "en" ? "selected" : ""}>English (Academic / PhD Version)</option></select>
          <label>Focus Track (Reorders Projects Automatically)</label>
          <select id="cvTrack">
            <option value="all" ${cp.cvTrack === "all" ? "selected" : ""}>Balanced (Big Data + ML/AI + Cloud)</option>
            <option value="ai" ${cp.cvTrack === "ai" ? "selected" : ""}>Machine Learning, Deep Learning &amp; LLM/RAG</option>
            <option value="systems" ${cp.cvTrack === "systems" ? "selected" : ""}>Data Engineering, Cloud &amp; Distributed Systems</option>
          </select>
          <label>Target Role / Subtitle</label><input type="text" id="cvCustomRole" value="${esc(cp.cvCustomRole)}" placeholder="e.g. ÉLÈVE INGÉNIEUR BIG DATA | DATA & AI">
          <label>Upload / Replace CV Photo (202×175 top-left box)</label><input type="file" id="cvPhotoInputQuick" accept="image/*">
          <label>Target Offer / Lab Description (For Ollama Summary Tailoring)</label><textarea id="cvTargetDesc" rows="5">${esc(cp.cvTargetDesc)}</textarea>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="obtn" id="tailorCvBtn">Tailor Summary with Ollama</button>
            <button class="obtn secondary" id="resetCvSumBtn">Reset Summary</button>
            <button class="obtn good" onclick="window.print()">Print / Save PDF (A4)</button>
            <button class="obtn secondary" id="exportCvHtmlBtn">Download Standalone HTML</button>
          </div>
          <div id="cvStatus" class="status"></div>
        </div>
        <div class="cv-scroll-container"><div id="cvPrintArea" class="cv-page"></div></div>
      </div>
    </div>

    <!-- SUB-TAB 4: OUTREACH PROFILE & JSON BACKUP -->
    <div id="profileSubTab" class="tab-content ${OState.activeSubTab === "profileSubTab" ? "active" : ""}">
      <div class="o-grid">
        <div class="panel">
          <h2>1. Candidate Identity &amp; Links</h2>
          <div class="row"><div><label>Full Name</label><input type="text" id="profFullName" value="${esc(OState.profile.fullName)}"></div><div><label>Current Degree / Title</label><input type="text" id="profDegree" value="${esc(OState.profile.degree)}"></div></div>
          <div class="row"><div><label>Institution</label><input type="text" id="profInstitution" value="${esc(OState.profile.institution)}"></div><div><label>Expected Graduation</label><input type="text" id="profGrad" value="${esc(OState.profile.grad)}"></div></div>
          <div class="row"><div><label>Email</label><input type="text" id="profEmail" value="${esc(OState.profile.email)}"></div><div><label>Phone (International)</label><input type="text" id="profPhone" value="${esc(OState.profile.phone)}"></div></div>
          <div class="row"><div><label>Phone (Local Display)</label><input type="text" id="profPhoneLocal" value="${esc(OState.profile.phoneLocal)}"></div><div><label>City &amp; Age (CV Sidebar)</label><input type="text" id="profCity" value="${esc(OState.profile.city)} | ${esc(OState.profile.age)}"></div></div>
          <div class="row"><div><label>GitHub URL</label><input type="text" id="profGithub" value="${esc(OState.profile.github)}"></div><div><label>LinkedIn URL</label><input type="text" id="profLinkedin" value="${esc(OState.profile.linkedin)}"></div><div><label>Portfolio URL</label><input type="text" id="profPortfolio" value="${esc(OState.profile.portfolio)}"></div></div>
          <label>Short Research Summary (Used in Emails)</label><textarea id="profShortSummary" rows="2">${esc(OState.profile.shortSummary)}</textarea>
          <label>Key Technical Skills</label><input type="text" id="profSkills" value="${esc(OState.profile.skills)}">
          <label>Detailed Projects &amp; Internship Context (Used by Ollama)</label><textarea id="profDetailedBg" rows="6">${esc(OState.profile.detailedBg)}</textarea>
          <button class="obtn" id="saveOutreachProfileBtn">Save Profile</button>
          <div id="profileStatus" class="status"></div>
        </div>
        <div class="panel">
          <h2>2. Saved Portrait Photo &amp; JSON Persistence</h2>
          <input type="file" id="profilePhotoInput" accept="image/*">
          <div style="margin-top:12px;display:flex;align-items:center;gap:14px;">
            <img id="storedPhotoPreview" src="${esc(OState.images.cvPhoto || "")}" alt="No photo" style="width:101px;height:88px;object-fit:cover;border:1px solid var(--o-border);background:var(--o-panel2);">
            <button class="obtn danger sm" id="removePhotoBtn">Remove Photo</button>
          </div>
          <h2 style="margin-top:22px;">3. Portable JSON Workspace File</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="obtn good" id="dlWorkspaceJsonBtn">Download workspace.json</button>
            <button class="obtn secondary" onclick="document.getElementById('jsonImportInput').click()">Restore from workspace.json</button>
            <button class="obtn danger" id="factoryResetBtn">Factory Reset Everything</button>
          </div>
        </div>
      </div>
    </div>
  </div>`;

  bindOutreachEvents();
  renderContactsTable();
  renderEmail();
  renderCvPreview();
  await populateOllamaDropdown(false);
}

function syncCheckpointFromDOM() {
  const sel = $("#ollamaModel");
  if (sel && sel.value) OState.selectedOllamaModel = sel.value;
  OState.ollamaUrl = $("#ollamaUrl").value;
  OState.fastTemplateMode = $("#fastTemplateMode").checked;
  OState.gmailClientId = $("#gmailClientId").value.trim();
  OState.autoCreateGmailDrafts = $("#autoCreateGmailDrafts").checked;
  OState.checkpoint = {
    offerProposition: $("#offerPropositionInput").value,
    contactType: $("#contactType").value,
    phdType: $("#phdType").value,
    templateVariant: $("#templateVariant").value,
    targetTerm: $("#targetTerm").value,
    targetName: $("#targetName").value,
    targetEmail: $("#targetEmail").value,
    targetUni: $("#targetUni").value,
    targetDept: $("#targetDept").value,
    targetField: $("#targetField").value,
    extraContext: $("#extraContext").value,
    docType: $("#docType").value,
    docLang: $("#docLang").value,
    docLength: $("#docLength").value,
    docUni: $("#docUni").value,
    docSupervisor: $("#docSupervisor").value,
    docRequirements: $("#docRequirements").value,
    letterOutput: $("#letterOutput").innerText,
    cvLang: $("#cvLang").value,
    cvTrack: $("#cvTrack").value,
    cvCustomRole: $("#cvCustomRole").value,
    cvTargetDesc: $("#cvTargetDesc").value
  };
  persistOutreach();
  const badge = $("#checkpointBadge");
  if (badge) badge.textContent = `Checkpoint ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
}

async function populateOllamaDropdown(showAlert = false) {
  const sel = $("#ollamaModel");
  try {
    const models = await fetchOllamaModels();
    sel.innerHTML = "";
    if (!models.length) {
      sel.innerHTML = '<option value="gemma4:latest">No models found</option>';
      return;
    }
    models.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      sel.appendChild(opt);
    });
    if (OState.selectedOllamaModel && models.includes(OState.selectedOllamaModel)) {
      sel.value = OState.selectedOllamaModel;
    } else {
      const pref = models.find(m => m.includes("gemma4")) || models.find(m => m.includes("qwen")) || models[0];
      sel.value = pref;
      OState.selectedOllamaModel = pref;
      persistOutreach();
    }
    if (showAlert) toast(`Ollama connected: ${sel.value}`);
  } catch {
    sel.innerHTML = `<option value="${esc(OState.selectedOllamaModel || "gemma4:latest")}">${esc(OState.selectedOllamaModel || "gemma4:latest")} (Offline)</option>`;
    if (showAlert) toast("Cannot reach Ollama. Ensure OLLAMA_ORIGINS='*'.");
  }
}

function getEmailDraft(customAlignment = null) {
  const p = OState.profile;
  const variant = $("#templateVariant").value;
  const phdType = $("#phdType").value;
  const name = $("#targetName").value.trim() || "[Last Name]";
  const uni = $("#targetUni").value.trim() || "[Target University]";
  const dept = $("#targetDept").value.trim() || "Computer Science / Data Engineering";
  const field = $("#targetField").value.trim() || "data systems and applied machine learning";
  const term = $("#targetTerm").value.trim() || "Fall 2027";
  const extra = $("#extraContext").value.trim();

  const fundingLine = phdType === "Full Tuition"
    ? (extra ? `I am applying through the ${extra} (full tuition & stipend funding) and am seeking an academic supervisor.` : `I am applying for fully funded / full-tuition doctoral tracks and fellowships for ${term}.`)
    : (phdType === "Lab Position" ? `I am particularly interested in funded doctoral openings within your laboratory.` : `I am exploring doctoral opportunities in your group for ${term}.`);

  const alignmentText = customAlignment || `My research interests strongly align with your group's work in ${field}, and I am eager to contribute to doctoral research in this direction.`;
  const sig = `Best regards,\n\n${p.fullName}\n${p.degree} | ${p.institution}\nGitHub: ${p.github} | Portfolio: ${p.portfolio}\nLinkedIn: ${p.linkedin} | ${p.phone}`;

  if (variant === "prof_lab") {
    return {
      subject: `Application for PhD Position in ${field} – ${p.fullName}`,
      body: `Dear Professor ${name},\n\nI am writing to express my strong interest in the open PhD position in your lab focusing on ${field}, ${extra ? `which I saw advertised on ${extra}` : "in your laboratory"}.\n\nI am completing my ${p.degree} at ${p.institution} (${p.grad}), where I gained hands-on experience in ${p.shortSummary}. ${alignmentText}\n\nI have attached my CV and academic transcripts for your consideration, and I would welcome the opportunity to discuss how I can contribute to your lab in an interview at your convenience.\n\nThank you for your time and consideration.\n\n${sig}`
    };
  }
  if (variant === "prof_scholarship") {
    const schol = extra || "Switzerland Excellence Scholarship (ESKAS)";
    return {
      subject: `Prospective PhD Applicant (${schol} ${term}) – ${field}`,
      body: `Dear Professor ${name},\n\nI am a ${p.degree} at ${p.institution} (graduating ${p.grad}), preparing an application for the ${schol} to pursue a PhD at ${uni} starting in ${term}.\n\nMy background centers on ${p.shortSummary}. ${alignmentText} Since this fellowship provides full funding and requires a host supervisor's letter of support, I would be grateful to know whether you are open to discussing potential PhD supervision and preparing a joint research proposal aligned with your lab's priorities.\n\nI have attached my CV and academic transcript for your reference. Thank you very much for your time and consideration.\n\n${sig}`
    };
  }
  if (variant === "prof_followup") {
    return {
      subject: `Re: Prospective PhD Student (${term}) – ${field}`,
      body: `Dear Professor ${name},\n\nI hope your week is going well. I wanted to briefly follow up on my previous email regarding potential PhD openings in your group at ${uni} for ${term}.\n\nMy research interests remain closely aligned with your work in ${field}, and I would be grateful to know if you are accepting new doctoral students this cycle. I have re-attached my CV for your convenience.\n\nThank you again for your time.\n\n${sig}`
    };
  }
  if (variant === "uni_admissions") {
    return {
      subject: `PhD Admissions & Funding Inquiry (${term}) – ${dept}`,
      body: `Dear ${dept} Admissions Committee,\n\nI am an international prospective applicant completing a ${p.degree} at ${p.institution} (expected graduation: ${p.grad}). I am preparing my application for the PhD program in ${dept} at ${uni} for ${term} and would appreciate confirming two details before submitting:\n\n1. Are applicants required to secure a faculty supervisor prior to submitting the formal online application?\n2. Are international PhD admits automatically considered for full tuition waivers and Teaching/Research Assistantships (TA/RA), or is a separate fellowship application required?\n\nMy background focuses on ${p.shortSummary}, and I am strongly drawn to ${uni}'s strengths in ${field}.\n\nThank you very much for your guidance and time.\n\nSincerely,\n\n${p.fullName}\n${p.degree} | ${p.institution}\nPortfolio: ${p.portfolio} | ${p.email}`
    };
  }
  return {
    subject: `Prospective PhD Student (${term}) – ${field}`,
    body: `Dear Professor ${name},\n\nI am a ${p.degree} at ${p.institution} (graduating ${p.grad}), planning to apply for the PhD program in ${dept} at ${uni} for ${term}.\n\nDuring my engineering studies and research projects, I worked on ${p.shortSummary}. ${alignmentText} ${fundingLine}\n\nAre you accepting new PhD students for ${term}, and would you be open to a brief 15-minute call to discuss potential research fit? I have attached my CV and academic transcript for your reference.\n\nThank you for your time and consideration.\n\n${sig}`
  };
}

function renderEmail(customAlignment = null) {
  const { subject, body } = getEmailDraft(customAlignment);
  $("#outTo").value = $("#targetEmail").value.trim();
  $("#outSubject").value = subject;
  let html = esc(body);
  const terms = [OState.profile.fullName, OState.profile.institution, OState.profile.grad, $("#targetUni").value.trim(), $("#targetName").value.trim() ? `Professor ${$("#targetName").value.trim()}` : "", $("#targetField").value.trim()].filter(t => t && t.length > 2 && !t.startsWith("["));
  terms.forEach(term => {
    const rx = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    html = html.replace(rx, m => `<b>${m}</b>`);
  });
  $("#emailOutput").innerHTML = html;
}

function renderContactsTable() {
  const tbody = $("#contactsTbody");
  if (!tbody) return;
  tbody.innerHTML = "";
  const now = Date.now();
  OState.contacts.forEach((c, idx) => {
    const tr = document.createElement("tr");
    if (idx === OState.selectedContactIndex) tr.className = "selected-row";
    let daysAgo = "—", isOverdue = false;
    if (c.updatedAt) {
      const d = Math.floor((now - new Date(c.updatedAt).getTime()) / 86400000);
      daysAgo = `${d}d ago`;
      if (c.status === "Sent" && d >= 7) isOverdue = true;
    }
    tr.innerHTML = `<td><span class="badge ${c.type === "University" ? "badge-uni" : "badge-prof"}">${esc(c.type)}</span></td>
      <td><span class="badge ${c.phd_type === "Lab Position" ? "badge-lab" : c.phd_type === "Normal PhD" ? "badge-normal" : "badge-tuition"}">${esc(c.phd_type)}</span></td>
      <td><strong>${esc(c.name || "—")}</strong><br><small style="color:var(--o-muted)">${esc(c.email)}</small></td>
      <td>${esc(c.university)}</td><td>${daysAgo}</td>
      <td>${esc(c.status)}${isOverdue ? ' <span class="badge badge-due">7d+ No Reply</span>' : ""}${c.followupDrafted ? ' <span class="badge badge-drafted">Draft in Gmail</span>' : ""}</td>`;
    tr.onclick = () => {
      OState.selectedContactIndex = idx;
      $("#contactType").value = c.type;
      $("#phdType").value = c.phd_type;
      $("#targetName").value = c.name;
      $("#targetEmail").value = c.email;
      $("#targetUni").value = c.university;
      $("#targetDept").value = c.department;
      $("#targetField").value = c.field;
      if (c.term) $("#targetTerm").value = c.term;
      renderEmail();
      renderContactsTable();
      syncCheckpointFromDOM();
    };
    tbody.appendChild(tr);
  });
}

function saveCurrentToTracker(status) {
  const ex = OState.selectedContactIndex >= 0 ? OState.contacts[OState.selectedContactIndex] || {} : {};
  const entry = {
    type: $("#contactType").value, phd_type: $("#phdType").value,
    name: $("#targetName").value.trim(), email: $("#targetEmail").value.trim(),
    university: $("#targetUni").value.trim(), department: $("#targetDept").value.trim(),
    field: $("#targetField").value.trim(), term: $("#targetTerm").value.trim(),
    status, updatedAt: new Date().toISOString(), followupDrafted: ex.followupDrafted || false
  };
  if (OState.selectedContactIndex >= 0 && OState.contacts[OState.selectedContactIndex]) OState.contacts[OState.selectedContactIndex] = entry;
  else { OState.contacts.push(entry); OState.selectedContactIndex = OState.contacts.length - 1; }
  renderContactsTable();
  persistOutreach();
}

function renderCvPreview() {
  const p = OState.profile;
  const isFr = $("#cvLang").value === "fr";
  const track = $("#cvTrack").value;
  const customRole = $("#cvCustomRole").value.trim();
  const summary = OState.customCvSummary || (isFr
    ? "Étudiant ingénieur spécialisé en Big Data avec un profil polyvalent alliant l'ingénierie des données et la science des données. Candidat au doctorat motivé par la conception d'architectures de données distribuées optimisées et le développement de modèles d'intelligence artificielle."
    : "Engineering student specializing in Big Data with a versatile profile combining data engineering and data science. Prospective PhD candidate motivated by designing optimized distributed data architectures and advancing machine learning and AI research.");

  const projects = [
    { cat: "ai", title: isFr ? "Machine Learning & Data Scientist" : "Machine Learning & Data Scientist (Soil Moisture)", date: isFr ? "Jan 2026 <span>-</span> Mai 2026" : "Jan 2026 <span>-</span> May 2026", org: isFr ? "UEMF, Fès, Maroc" : "UEMF, Fez, Morocco", desc: isFr ? "Déploiement d'un pipeline complet de Machine Learning (XGBoost, Random Forest) pour la prédiction temporelle d'indicateurs environnementaux. Prétraitement, ingénierie de variables (lag features) et évaluation de la précision des modèles (R², RMSE, MAE)." : "Deployed an end-to-end Machine Learning pipeline (XGBoost, Random Forest) for temporal prediction of environmental soil-moisture indicators. Performed preprocessing, lag feature engineering, and rigorous evaluation (R², RMSE, MAE)." },
    { cat: "systems", title: isFr ? "Analyste Big Data (Logs NASA HDFS)" : "Big Data Analyst (NASA HDFS Server Logs)", date: isFr ? "Mai 2026 <span>-</span> Juin 2026" : "May 2026 <span>-</span> Jun 2026", org: isFr ? "UEMF, Fès, Maroc" : "UEMF, Fez, Morocco", desc: isFr ? "Déploiement d'une infrastructure de stockage distribué HDFS sous Docker pour héberger les journaux serveurs de la NASA. Exécution de jobs analytiques MapReduce pour extraire les tendances de trafic et isoler les adresses IP suspectes." : "Deployed a containerized HDFS distributed storage infrastructure under Docker to host NASA web server logs. Executed MapReduce analytical jobs to extract traffic patterns and isolate anomalous IP addresses." },
    { cat: "ai", title: isFr ? "Développeur IA & LLM (RAG Assistant)" : "AI & LLM Developer (Big Data RAG Assistant)", date: isFr ? "Sep 2026 (1 mois)" : "Sep 2026 (1 month)", org: isFr ? "Projet Personnel" : "Independent Research Project", desc: isFr ? "Implémentation d'un assistant RAG avec le modèle Qwen2.5-1.5B pour l'analyse de documents Big Data. Découpage sémantique, indexation vectorielle multilingue (sentence-transformers) et interface web sous Gradio avec module OCR intégré (Tesseract)." : "Implemented a local Retrieval-Augmented Generation (RAG) assistant using Qwen2.5-1.5B for technical Big Data documentation. Built semantic chunking, multilingual vector indexing (sentence-transformers), and a Gradio UI with Tesseract OCR." },
    { cat: "systems", title: isFr ? "Architecte Cloud & Data Warehouse" : "Cloud & Data Warehouse Architect (StreamVision)", date: isFr ? "Nov 2025 <span>-</span> Jan 2026" : "Nov 2025 <span>-</span> Jan 2026", org: isFr ? "UEMF, Fès, Maroc" : "UEMF, Fez, Morocco", desc: isFr ? "Automatisation du pipeline de données pour une plateforme VOD. Configuration de buckets sécurisés sur Amazon S3, déploiement d'un Data Warehouse sur Snowflake, orchestration des workflows via Apache Airflow et restitution des KPI sur Power BI." : "Automated a structured data pipeline for a VOD streaming platform. Configured secure Amazon S3 storage, deployed a centralized Snowflake Data Warehouse, orchestrated workflows via Apache Airflow, and built Power BI KPI dashboards." }
  ].sort((a, b) => (track === "all" ? 0 : (b.cat === track ? 1 : 0) - (a.cat === track ? 1 : 0)));

  const photoSrc = OState.images.cvPhoto || "";
  $("#cvPrintArea").innerHTML = `
    <div class="header">
      <div class="photo">${photoSrc ? `<img src="${photoSrc}" alt="${esc(p.fullName)}">` : '<div style="width:202px;height:175px;border:1px dashed #888;display:flex;align-items:center;justify-content:center;font-size:11px;color:#555;text-align:center;">Upload Photo<br>(202×175)</div>'}</div>
      <div class="intro"><h1>${esc(p.fullName)}</h1><h2>${esc(customRole || (isFr ? "ÉLÈVE INGÉNIEUR BIG DATA | DATA & AI" : "BIG DATA ENGINEERING STUDENT | DATA & AI"))}</h2><p>${esc(summary)}</p></div>
    </div>
    <div class="body">
      <aside class="side">
        <div class="side-section"><h3>Contact</h3><div class="social">
          <div><span class="ic">✉</span> ${esc(p.email)}</div>
          <div><span class="ic">☏</span> ${esc(isFr ? (p.phoneLocal || p.phone) : p.phone)}</div>
          <div><span class="ic">⌂</span> ${esc(isFr ? p.city : "Fez / Rabat, Morocco")}</div>
          <div><span class="ic">⌂</span> ${esc(isFr ? p.age : "22 years old")}</div>
          <div><span class="ic">in</span> <strong>LinkedIn /</strong> ${esc(p.fullName)}</div>
          <div><span class="ic">gh</span> <strong>GitHub /</strong> ${esc(p.github.replace(/^https?:\/\/(www\.)?/, ""))}</div>
          <div><span class="ic">⌂</span> <strong>Portfolio /</strong> ${esc(p.portfolio.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</div>
        </div></div>
        <div class="side-section technical"><h3>${isFr ? "Compétences Techniques" : "Technical Skills"}</h3><ul>
          <li><strong>Cloud & Architectures</strong><small>AWS, Azure, Data Lakehouse, Medallion</small></li>
          <li><strong>Data Science & AI</strong><small>Machine Learning, Deep Learning, RAG / LLM</small></li>
          <li><strong>Frameworks & Tools</strong><small>Spark, Airflow, Hadoop, PyTorch, Power BI</small></li>
          <li><strong>Databases & Code</strong><small>Python, SQL, PostgreSQL, Neo4j</small></li>
        </ul></div>
        <div class="side-section soft"><h3>${isFr ? "Compétences Souples" : "Soft Skills"}</h3><ul>
          <li>${isFr ? "Apprentissage rapide" : "Rapid learning"}</li><li>${isFr ? "Autonomie et résilience" : "Autonomy & resilience"}</li><li>${isFr ? "Esprit d'analyse" : "Analytical mindset"}</li><li>${isFr ? "Travail d'équipe" : "Teamwork"}</li><li>${isFr ? "Rigueur et précision" : "Rigor & precision"}</li>
        </ul></div>
        <div class="side-section interests"><h3>${isFr ? "Centres d'intérêt" : "Interests"}</h3><ul><li>${isFr ? "Bénévolat" : "Volunteering"}</li><li>${isFr ? "Musique" : "Music"}</li><li>Gaming & Modding</li></ul></div>
        <div class="side-section"><h3>${isFr ? "Langues" : "Languages"}</h3><ul class="lang">
          <li>${isFr ? "Arabe" : "Arabic"}<small>${isFr ? "Maternelle" : "Native"}</small></li>
          <li>${isFr ? "Français" : "French"}<small>${isFr ? "Courant (Bilingue)" : "Fluent (Bilingual)"}</small></li>
          <li>${isFr ? "Anglais" : "English"}<small>${isFr ? "Courant (Avancé)" : "Fluent (Advanced)"}</small></li>
        </ul></div>
      </aside>
      <main class="main">
        <h3>${isFr ? "Éducation" : "Education"}</h3>
        <div class="timeline edu">
          <div class="entry"><div class="row"><span class="title">${isFr ? "Cycle d'Ingénieur, Spécialité Big Data" : "Engineering Degree (Master's Level), Big Data"}</span><span class="date">2022 <span>-</span> 2027</span></div><div class="org">${isFr ? "École d'Ingénierie Digitale et d'Intelligence Artificielle (EIDIA) - UEMF, Fès" : "School of Digital Engineering and Artificial Intelligence (EIDIA) - UEMF, Fez"}</div></div>
          <div class="entry"><div class="row"><span class="title">${isFr ? "Baccalauréat Sciences Mathématiques B (SMB)" : "Baccalaureate in Mathematical Sciences B (SMB)"}</span><span class="date">2021 <span>-</span> 2022</span></div><div class="org">${isFr ? "Lycée Ibn Al-Haytam, Fès, Maroc" : "Ibn Al-Haytam High School, Fez, Morocco"}</div></div>
        </div>
        <hr class="section-divider">
        <h3>${isFr ? "Expérience Professionnelle" : "Professional Experience"}</h3>
        <div class="timeline exp">
          <div class="entry"><div class="row"><span class="title">${isFr ? "Stagiaire Data Engineering & Analytics" : "Data Engineering & Analytics Intern"}</span><span class="date">${isFr ? "Juil 2026 <span>-</span> Août 2026" : "Jul 2026 <span>-</span> Aug 2026"}</span></div><div class="org">${isFr ? "Smartovate | Angleterre, Royaume-Uni" : "Smartovate | England, United Kingdom"}</div><p>${isFr ? "Conception d'une architecture Medallion sur Azure Data Lake Gen2. Développement de pipelines ETL/ELT avec Azure Data Factory et Azure Synapse (Spark & Serverless SQL) pour transformer les données Oracle SCM. Création d'un tableau de bord Power BI (DirectQuery) pour le suivi des KPI Supply Chain, sécurisé via Azure Key Vault." : "Designed a Medallion architecture on Azure Data Lake Gen2. Built ETL/ELT pipelines with Azure Data Factory and Azure Synapse (Spark & Serverless SQL) to transform Oracle SCM data. Developed a Power BI (DirectQuery) dashboard for Supply Chain KPIs secured via Azure Key Vault."}</p></div>
        </div>
        <hr class="section-divider">
        <h3>${isFr ? "Projets" : "Projects"}</h3>
        <div class="timeline exp">${projects.map(pr => `<div class="entry"><div class="row"><span class="title">${pr.title}</span><span class="date">${pr.date}</span></div><div class="org">${pr.org}</div><p>${pr.desc}</p></div>`).join("")}</div>
      </main>
    </div>`;
}

function bindOutreachEvents() {
  document.querySelectorAll(".outreach-scope .tab-btn").forEach(btn => {
    btn.onclick = () => {
      OState.activeSubTab = btn.dataset.sub;
      document.querySelectorAll(".outreach-scope .tab-content").forEach(el => el.classList.remove("active"));
      document.querySelectorAll(".outreach-scope .tab-btn").forEach(el => el.classList.remove("active"));
      $(`#${OState.activeSubTab}`).classList.add("active");
      btn.classList.add("active");
    };
  });

  $("#refreshOllamaBtn").onclick = () => { OState.ollamaUrl = $("#ollamaUrl").value; populateOllamaDropdown(true); };
  $("#ollamaModel").onchange = syncCheckpointFromDOM;
  $("#fastTemplateMode").onchange = syncCheckpointFromDOM;
  $("#gmailClientId").oninput = syncCheckpointFromDOM;

  // Live email re-render inputs
  ["#contactType", "#phdType", "#templateVariant", "#targetTerm", "#targetName", "#targetEmail", "#targetUni", "#targetDept", "#targetField", "#extraContext"].forEach(sel => {
    $(sel).oninput = () => { renderEmail(); syncCheckpointFromDOM(); };
  });

  $("#genEmailBtn").onclick = async () => {
    const st = $("#genStatus");
    if ($("#fastTemplateMode").checked) {
      renderEmail();
      syncCheckpointFromDOM();
      st.textContent = "Generated instantly via template.";
      st.className = "status good";
      return;
    }
    st.textContent = `Refining with Ollama (${OState.selectedOllamaModel})...`;
    try {
      const p = OState.profile;
      const prompt = `Write ONLY ONE concise academic sentence (25-35 words) for a PhD inquiry email from ${p.fullName}. Do NOT cite any paper title. State that interests in ${p.shortSummary} align with ${$("#targetDept").value || "the group"} at ${$("#targetUni").value || "the university"} in ${$("#targetField").value || "data & AI"}.`;
      const sentence = await callOllama(prompt);
      renderEmail(sentence.replace(/^["']|["']$/g, ""));
      syncCheckpointFromDOM();
      st.textContent = "Tailored via Ollama.";
      st.className = "status good";
    } catch (e) {
      renderEmail();
      st.textContent = `Fallback (${e.message})`;
      st.className = "status warn";
    }
  };

  $("#analyzeOfferBtn").onclick = async () => {
    const txt = $("#offerPropositionInput").value.trim();
    const st = $("#offerAnalysisStatus");
    if (!txt) { st.textContent = "Paste an offer first."; st.className = "status bad"; return; }
    st.textContent = `Analyzing with Ollama (${OState.selectedOllamaModel})...`;
    try {
      const raw = await callOllama(`Analyze this PhD offer and return ONLY JSON with keys: contact_type ("Professor" or "University"), phd_type ("Full Tuition" or "Lab Position" or "Normal PhD"), recommended_template ("prof_general" or "prof_lab" or "prof_scholarship" or "uni_admissions"), cv_track ("systems" or "ai" or "all"), doc_type ("motivation" or "cover" or "proposal"), name, email, university, department, field, term, extra_context, key_requirements_summary.\n\nTEXT:\n"""${txt.slice(0, 8000)}"""`, true);
      const parsed = JSON.parse(raw.replace(/```json|```/g, "").trim());
      if (parsed.name) $("#targetName").value = parsed.name;
      if (parsed.email) $("#targetEmail").value = parsed.email;
      if (parsed.university) $("#targetUni").value = parsed.university;
      if (parsed.department) $("#targetDept").value = parsed.department;
      if (parsed.field) $("#targetField").value = parsed.field;
      if (parsed.term) $("#targetTerm").value = parsed.term;
      if (parsed.recommended_template) $("#templateVariant").value = parsed.recommended_template;
      if (parsed.cv_track) $("#cvTrack").value = parsed.cv_track;
      $("#docUni").value = `${parsed.university || ""} — ${parsed.department || ""}`;
      $("#docRequirements").value = parsed.key_requirements_summary || txt.slice(0, 600);
      $("#cvTargetDesc").value = txt.slice(0, 1200);
      renderEmail();
      renderCvPreview();
      syncCheckpointFromDOM();
      st.textContent = "Auto-configured Email, Letter & A4 CV!";
      st.className = "status good";
    } catch (e) {
      st.textContent = "Analysis error: " + e.message;
      st.className = "status bad";
    }
  };

  $("#clearOfferBoxBtn").onclick = () => { $("#offerPropositionInput").value = ""; syncCheckpointFromDOM(); };

  // Gmail OAuth & 7-Day Audit
  $("#connectGmailBtn").onclick = () => {
    const cid = $("#gmailClientId").value.trim();
    const st = $("#gmailStatus");
    if (!cid || typeof google === "undefined" || !google.accounts) { st.textContent = "Enter Client ID & ensure Google script loaded."; st.className = "status bad"; return; }
    const tc = google.accounts.oauth2.initTokenClient({
      client_id: cid,
      scope: "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose",
      callback: async resp => {
        if (resp.error) { st.textContent = "OAuth Error: " + resp.error; st.className = "status bad"; return; }
        OState.gmailAccessToken = resp.access_token;
        $("#syncAgainBtn").style.display = "inline-block";
        st.textContent = "Connected! Scanning threads...";
        st.className = "status good";
        await runGmailAudit();
      }
    });
    tc.requestAccessToken({ prompt: "" });
  };

  $("#syncAgainBtn").onclick = runGmailAudit;
  $("#pushGmailDraftBtn").onclick = async () => {
    const to = $("#targetEmail").value.trim();
    const st = $("#genStatus");
    if (!to || !OState.gmailAccessToken) { st.textContent = "Connect Gmail and enter recipient email first."; st.className = "status warn"; return; }
    try {
      await createGmailDraft(to, $("#outSubject").value, $("#emailOutput").innerText);
      saveCurrentToTracker("Drafted");
      st.textContent = `Saved to Gmail Drafts for ${to}!`;
      st.className = "status good";
    } catch (e) { st.textContent = e.message; st.className = "status bad"; }
  };

  $("#copyEmailBtn").onclick = async () => { await navigator.clipboard.writeText($("#emailOutput").innerText); toast("Email copied"); };
  $("#findEmailBtn").onclick = () => window.open(`https://www.google.com/search?q=${encodeURIComponent(`${$("#targetName").value} ${$("#targetUni").value} email`)}`, "_blank");
  $("#mailClientBtn").onclick = () => { window.open(`mailto:${$("#targetEmail").value}?subject=${encodeURIComponent($("#outSubject").value)}&body=${encodeURIComponent($("#emailOutput").innerText)}`, "_blank"); saveCurrentToTracker("Sent"); };
  $("#trackDraftBtn").onclick = () => saveCurrentToTracker("Drafted");
  $("#trackSentBtn").onclick = () => saveCurrentToTracker("Sent");
  $("#trackRepliedBtn").onclick = () => saveCurrentToTracker("Replied");

  // Tracker CSV/JSON
  $("#importContactsBtn").onclick = () => {
    const raw = $("#rawContactInput").value.trim();
    if (!raw) return;
    const lines = raw.split(/\r?\n/).filter(Boolean);
    lines.forEach(l => {
      const c = parseCsvLine(l);
      if (c[0]?.toLowerCase() === "type") return;
      OState.contacts.push({ type: c[0] || "Professor", phd_type: c[1] || "Full Tuition", name: c[2] || "", email: c[3] || "", university: c[4] || "", department: c[5] || "", field: c[6] || "", term: c[7] || "Fall 2027", status: "Pending", updatedAt: null, followupDrafted: false });
    });
    persistOutreach();
    renderContactsTable();
  };
  $("#clearContactsBtn").onclick = () => { OState.contacts = []; OState.selectedContactIndex = -1; persistOutreach(); renderContactsTable(); };
  $("#nextPendingBtn").onclick = () => { const idx = OState.contacts.findIndex(c => c.status === "Pending"); if (idx >= 0) $("#contactsTbody").children[idx]?.click(); else toast("No pending contacts"); };

  // Letters Tab
  $("#genLetterBtn").onclick = async () => {
    const st = $("#letterStatus");
    st.textContent = "Generating document with Ollama...";
    try {
      const p = OState.profile;
      const res = await callOllama(`Write a formal ${$("#docType").value} in ${$("#docLang").value} (${$("#docLength").value}) for ${p.fullName} (${p.degree}, ${p.institution}, grad ${p.grad}) applying to ${$("#docUni").value}.\nBackground:\n${p.detailedBg}\nRequirements:\n${$("#docRequirements").value}`);
      $("#letterOutput").textContent = res;
      syncCheckpointFromDOM();
      st.textContent = "Generated!";
      st.className = "status good";
    } catch (e) { st.textContent = e.message; st.className = "status bad"; }
  };
  $("#copyLetterBtn").onclick = async () => { await navigator.clipboard.writeText($("#letterOutput").innerText); toast("Copied"); };

  // CV Tab
  ["#cvLang", "#cvTrack", "#cvCustomRole"].forEach(sel => { $(sel).oninput = () => { renderCvPreview(); syncCheckpointFromDOM(); }; });
  $("#tailorCvBtn").onclick = async () => {
    const st = $("#cvStatus");
    st.textContent = "Tailoring CV intro with Ollama...";
    try {
      OState.customCvSummary = await callOllama(`Write a 3-sentence CV summary (40-52 words) in ${$("#cvLang").value === "fr" ? "French" : "English"} for ${OState.profile.fullName} tailored to:\n${$("#cvTargetDesc").value}`);
      renderCvPreview();
      persistOutreach();
      st.textContent = "CV intro updated!";
      st.className = "status good";
    } catch (e) { st.textContent = e.message; st.className = "status bad"; }
  };
  $("#resetCvSumBtn").onclick = () => { OState.customCvSummary = null; renderCvPreview(); persistOutreach(); };
  $("#cvPhotoInputQuick").onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => { OState.images.cvPhoto = ev.target.result; persistOutreach(); renderCvPreview(); };
    r.readAsDataURL(f);
  };

  // Profile & JSON Export/Import
  $("#saveOutreachProfileBtn").onclick = () => {
    const [city, age] = $("#profCity").value.split("|");
    Object.assign(OState.profile, {
      fullName: $("#profFullName").value, degree: $("#profDegree").value, institution: $("#profInstitution").value,
      grad: $("#profGrad").value, email: $("#profEmail").value, phone: $("#profPhone").value,
      phoneLocal: $("#profPhoneLocal").value, city: (city || "").trim(), age: (age || "").trim(),
      github: $("#profGithub").value, linkedin: $("#profLinkedin").value, portfolio: $("#profPortfolio").value,
      shortSummary: $("#profShortSummary").value, skills: $("#profSkills").value, detailedBg: $("#profDetailedBg").value
    });
    persistOutreach();
    renderEmail();
    renderCvPreview();
    toast("Outreach profile saved");
  };
  $("#exportJsonBtn").onclick = $("#dlWorkspaceJsonBtn").onclick = () => {
    syncCheckpointFromDOM();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(OState, null, 2)], { type: "application/json" }));
    a.download = `phd_workspace_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  $("#loadJsonBtn").onclick = () => $("#jsonImportInput").click();
  $("#jsonImportInput").onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      Object.assign(OState, JSON.parse(ev.target.result));
      persistOutreach();
      renderOutreachView();
      toast("Workspace restored");
    };
    r.readAsText(f);
  };
  $("#freshDraftBtn").onclick = () => {
    OState.customCvSummary = null;
    OState.checkpoint.offerProposition = "";
    OState.checkpoint.targetName = "";
    OState.checkpoint.targetEmail = "";
    OState.checkpoint.targetUni = "";
    persistOutreach();
    renderOutreachView();
  };
  $("#factoryResetBtn").onclick = () => {
    if (confirm("Reset outreach workspace?")) {
      localStorage.removeItem("phd_suite_v4_state");
      location.reload();
    }
  };
}

async function runGmailAudit() {
  const st = $("#gmailStatus");
  const sevenDaysMs = 7 * 86400000;
  let replied = 0, drafted = 0;
  for (const c of OState.contacts) {
    if (!c.email) continue;
    const fromRes = await gmailApiFetch(`messages?q=${encodeURIComponent(`from:${c.email}`)}&maxResults=1`);
    const toRes = await gmailApiFetch(`messages?q=${encodeURIComponent(`to:${c.email} in:sent`)}&maxResults=1`);
    let lastSent = c.updatedAt ? new Date(c.updatedAt).getTime() : 0, threadId = null;
    if (toRes.messages?.length) {
      const m = await gmailApiFetch(`messages/${toRes.messages[0].id}?format=metadata`);
      lastSent = Number(m.internalDate);
      threadId = m.threadId;
      c.updatedAt = new Date(lastSent).toISOString();
      if (c.status === "Pending") c.status = "Sent";
    }
    if (fromRes.messages?.length) { c.status = "Replied"; replied++; continue; }
    if (c.status === "Sent" && lastSent > 0 && Date.now() - lastSent >= sevenDaysMs && $("#autoCreateGmailDrafts").checked && !c.followupDrafted) {
      await createGmailDraft(c.email, `Re: Prospective PhD Student (${c.term || "Fall 2027"})`, `Dear Professor ${c.name || "Professor"},\n\nFollowing up on my PhD inquiry at ${c.university || "your university"}.\n\nBest regards,\n${OState.profile.fullName}`, threadId);
      c.followupDrafted = true;
      drafted++;
    }
  }
  persistOutreach();
  renderContactsTable();
  st.textContent = `Sync Done: ${replied} replied, ${drafted} 7-day follow-up draft(s) created.`;
}
```

## File: `views/profile.js`

```javascript
import { S, OState, save, persistOutreach } from "../core/state.js";
import { api } from "../core/api.js";
import { $, esc, toast } from "../core/utils.js";

export function renderProfileView() {
  const p = S.profile;
  $("#app").innerHTML = `<h1>Profile & CVs</h1><div class="card"><label>Name</label><input id="pn" value="${esc(p.name)}" style="width:100%"><label>Headline</label><input id="ph" value="${esc(p.headline)}" style="width:100%">
  <label>Skills (comma separated)</label><textarea id="ps">${esc(p.skills.join(", "))}</textarea><label>Languages</label><input id="pl" value="${esc(p.languages)}" style="width:100%">
  <label>Preferences & Eligibility Notes</label><textarea id="pp">${esc(p.prefs)}</textarea>
  <div class="bar" style="margin-top:10px"><button class="b p" id="sp">Save profile</button></div></div>
  <div class="card"><h3>CV Versions (Full Text Extracted for AI)</h3><input type="file" id="cv" accept=".pdf,.docx,.txt,.md" multiple>
  ${p.cvs.map((c, i) => `<div class="bar" style="margin-top:8px"><b>${esc(c.name)}</b><span class="mut">${c.size} KB · ${c.chars || 0} chars extracted</span><button class="b" data-d="${i}">Remove</button></div>`).join("") || '<p class="mut">Upload your PDF/DOCX CV so all projects, internships, and skills are used by the AI.</p>'}</div>
  <div class="card"><h3>A4 CV Portrait Photo (Stored in Workspace JSON)</h3>
    <input type="file" id="profPhotoUp" accept="image/*">
    <div class="bar" style="margin-top:10px">
      <img id="profPhotoPrev" src="${esc(OState.images.cvPhoto || "")}" alt="No photo" style="width:101px;height:88px;object-fit:cover;border:1px solid var(--ln)">
      <button class="b warn" id="remPhotoBtn">Remove Photo</button>
    </div>
  </div>`;

  $("#sp").onclick = async () => {
    Object.assign(p, { name: $("#pn").value, headline: $("#ph").value, skills: $("#ps").value.split(",").map(s => s.trim()).filter(Boolean), languages: $("#pl").value, prefs: $("#pp").value });
    save();
    await api("/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
    toast("Profile saved");
  };
  $("#cv").onchange = async e => {
    for (const f of e.target.files) {
      const fd = new FormData();
      fd.append("file", f);
      const res = await api("/cvs", { method: "POST", body: fd });
      p.cvs = p.cvs.filter(x => x.name !== f.name);
      p.cvs.push({ name: f.name, size: Math.round(f.size / 1024), chars: res?.chars || 0 });
      toast(`Extracted ${res?.chars || 0} chars from ${f.name}`);
    }
    renderProfileView();
  };
  document.querySelectorAll("[data-d]").forEach(b => (b.onclick = async () => {
    const rem = p.cvs.splice(+b.dataset.d, 1)[0];
    if (rem) await api("/cvs/" + encodeURIComponent(rem.name), { method: "DELETE" });
    renderProfileView();
  }));
  $("#profPhotoUp").onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      OState.images.cvPhoto = ev.target.result;
      persistOutreach();
      renderProfileView();
      toast("Portrait photo saved");
    };
    reader.readAsDataURL(file);
  };
  $("#remPhotoBtn").onclick = () => {
    OState.images.cvPhoto = "";
    persistOutreach();
    renderProfileView();
  };
}
```

## File: `views/report.js`

```javascript
import { S, OState, save, persistOutreach } from "../core/state.js";
import { $, esc, dlBadge, pctVal, meter, dlFile, toast } from "../core/utils.js";

export function renderReportView(go) {
  const o = S.offers.find(x => x.id === S.cur);
  if (!o) {
    $("#app").innerHTML = '<h1>Report</h1><p class="mut">Select an offer in Offers to inspect it.</p>';
    return;
  }
  const rep = S.reports[o.id], ch = pctVal(o.chance);
  $("#app").innerHTML = `<div class="bar">
    <button class="b" id="back">Back to offers</button>
    <button class="b p" id="whyBtn">Why ${ch}%? (Explain Score)</button>
    <button class="b" id="deep">Full Deep Report</button>
    <button class="b p" id="sendOutreach">Open in Outreach & A4 CV</button>
    <button class="b" id="md">Export Markdown</button>
  </div>
  <h1>${esc(o.title)}</h1><p class="mut">${esc(o.industry_partner)} · ${esc(o.institution)} · ${esc(o.city)}, ${esc(o.country)} · ${esc(o.program_type)} · <a href="${esc(o.url)}" target="_blank" rel="noopener">open original page</a></p>
  <div class="grid">
    <div class="card"><h3>Acceptance Chance</h3><div class="stat">${ch}%</div>${meter(ch)}<p class="mut">Skill match: ${pctVal(o.match)}%</p></div>
    <div class="card"><h3>Deadline & Funding</h3>${dlBadge(o)}<p>${esc(o.funding || "Funding not stated")}</p></div>
    <div class="card"><h3>Category</h3><span class="chip">${esc(o.category || "Other STEM")}</span><p class="mut">${(o.requires || []).map(r => esc(r)).join(", ")}</p></div>
  </div>
  <div class="card"><h3>Why ${ch}%? (On-Demand Explanation)</h3>${o.score_explanation ? `<pre>${esc(o.score_explanation)}</pre>` : '<p class="mut">Click <b>Why ' + ch + '%?</b> above to generate the explanation on demand (saves tokens during bulk scoring).</p>'}</div>
  <div class="card"><h3>Offer Text</h3><p>${esc(o.description_text)}</p></div>
  <div class="card"><h3>Full Deep Report</h3>${rep ? `<pre>${esc(rep)}</pre>` : '<p class="mut">Click <b>Full Deep Report</b> for a cited section-by-section evaluation.</p>'}</div>`;

  $("#back").onclick = () => go("dash");
  $("#sendOutreach").onclick = () => {
    OState.checkpoint.offerProposition = `${o.title}\n${o.institution} (${o.country})\n${o.description_text || ""}`;
    OState.checkpoint.targetUni = o.institution || "";
    OState.checkpoint.targetEmail = (o.contact_emails && o.contact_emails[0]) || "";
    OState.checkpoint.targetName = o.supervisor || "";
    OState.checkpoint.targetField = o.title || "";
    OState.checkpoint.cvTargetDesc = (o.description_text || "").slice(0, 1200);
    persistOutreach();
    window.open("/outreach", "_blank");
  };
  $("#whyBtn").onclick = async () => {
    toast("Generating score explanation...");
    const res = await fetch("/api/offers/" + o.id + "/explain", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile: S.profile }) });
    const r = await res.json();
    if (res.ok) { o.score_explanation = r.explanation; save(); renderReportView(go); }
    else toast("Error: " + (r.error || res.statusText));
  };
  $("#deep").onclick = async () => {
    toast("Running deep analysis...");
    const res = await fetch("/api/offers/" + o.id + "/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile: S.profile }) });
    const r = await res.json();
    S.reports[o.id] = res.ok ? r.markdown : `# Error (${res.status})\n\n${r.error || res.statusText}`;
    renderReportView(go);
  };
  $("#md").onclick = () => dlFile(o.id + "-report.md", S.reports[o.id] || o.score_explanation || "# " + o.title);
}
```

## File: `views/sources.js`

```javascript
import { S, clearPageState, save } from "../core/state.js";
import { api } from "../core/api.js";
import { $, esc, toast } from "../core/utils.js";
import { runCardHtml, bindRunCard } from "../components/crawl-banner.js";

export async function renderSourcesView() {
  const v = await api("/version"), diag = await api("/diagnostics"), r = await api("/sources");
  if (Array.isArray(r)) S.sources = r;

  $("#app").innerHTML = `<div class="bar" style="justify-content:space-between"><h1>Sources & Discovery <small class="mut" style="font:13px sans-serif">${v ? "v" + esc(v.version) + " · .env: " + (v.env_loaded ? "loaded" : "missing") + " · data: " + esc(v.data_dir) : ""}</small></h1><button class="b warn" id="clearSrcState">Clear Page State</button></div>
  ${runCardHtml()}
  ${diag ? `<div class="card"><h3>System Status (Configured via <code>.env</code>)</h3><div class="bar" style="margin:0">
    <span class="pill ${diag.env_loaded ? "ok" : "warn"}">.env: ${diag.env_loaded ? "Loaded" : "Not found"}</span>
    <span class="pill ${diag.ai.ok ? "ok" : "bad"}">AI (${esc(diag.ai.provider)}): ${diag.ai.ok ? esc(diag.ai.model) : esc(diag.ai.error)}</span>
    <span class="pill ${diag.playwright_installed ? "ok" : "warn"}">Playwright: ${diag.playwright_installed ? "Ready" : "Missing"}</span>
    <span class="pill ok">DB: ${diag.db.offers} offers · ${diag.db.contacts} contacts</span>
    <span class="pill ${diag.cvs.length ? "ok" : "warn"}">CVs: ${diag.cvs.length} indexed</span>
  </div></div>` : ""}
  <div class="bar"><button class="b p" id="hc">Run health check</button><button class="b" id="rs">Reset sources to defaults</button></div>
  <div class="card"><h3>Assisted Login Browser (ANRT CIFRE, ADUM & Login Portals)</h3><p class="mut" style="margin:0 0 8px;font-size:12px">Cookies saved here are shared automatically with the background crawler.</p><input id="bu" value="https://offres-et-candidatures-cifre.anrt.asso.fr/" style="width:55%"> <button class="b p" id="brOpenBtn">Open browser</button> <button class="b" id="brCapBtn">Capture this page</button> <button class="b" id="brCloseBtn">Close</button></div>
  <div class="card"><h3>University Portal Discovery Agent (<code>config/universities.yaml</code>)</h3>
    <div class="bar" style="margin:0">
      <select id="dcountry"><option value="">All countries (${v ? v.universities : 0} unis)</option><option>France</option><option>Germany</option><option>Switzerland</option><option>United Kingdom</option><option>Netherlands</option><option>Belgium</option><option>Denmark</option><option>Norway</option><option>Sweden</option><option>Spain</option></select>
      <input id="dlim" type="number" value="150" min="1" max="500" style="width:75px">
      <button class="b p" id="drun">Discover University Portals</button>
    </div><div id="dstat" class="mut" style="font-size:12px;margin-top:6px"></div>
  </div>
  <div class="card"><input id="nu" placeholder="Paste offer URL or text" style="width:60%"> <button class="b p" id="addOfferBtn">Add as offer</button> <button class="b" id="au">Watch as source</button></div>
  <div class="tw"><table><thead><tr><th>On</th><th>Country</th><th>Program</th><th>URL</th><th>Health</th></tr></thead><tbody>${S.sources.map((s, i) => `<tr><td><input type="checkbox" data-i="${i}" ${s.enabled ? "checked" : ""}></td><td>${esc(s.country)}</td><td>${esc(s.program)}</td><td style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a></td><td class="${s.health === "ok" ? "ok" : String(s.health).startsWith("broken") ? "bad" : "mut"}">${esc(s.health)}</td></tr>`).join("")}</tbody></table></div>
  <h3 style="margin-top:16px">Crawl log</h3><pre>${esc(S.logs.join("\n") || "No activity yet.")}</pre>`;

  bindRunCard(() => { if (S.tab === "src") renderSourcesView(); });
  $("#clearSrcState").onclick = clearPageState;
  $("#brOpenBtn").onclick = async () => { const res = await api("/browser/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: $("#bu").value.trim() }) }); toast(res ? "Browser opened" : "Install Playwright first"); };
  $("#brCapBtn").onclick = async () => { toast("Capturing page proposals..."); const res = await api("/browser/capture", { method: "POST" }); if (res) { const o = await api("/offers"); if (o) S.offers = o; toast(res.added + " offer(s) added"); } else toast("Open browser first"); };
  $("#brCloseBtn").onclick = async () => { await api("/browser/close", { method: "POST" }); toast("Browser closed"); };
  $("#addOfferBtn").onclick = async () => { const val = $("#nu").value.trim(); if (!val) return; const res = await api("/offers/add", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(/^https?:\/\//.test(val) ? { url: val } : { text: val }) }); if (res && res.id) { const o = await api("/offers"); if (o) S.offers = o; $("#nu").value = ""; toast("Offer added"); } else toast("Could not read URL"); };

  document.querySelectorAll("[data-i]").forEach(c => (c.onchange = () => {
    S.sources[+c.dataset.i].enabled = c.checked;
    save();
    api("/sources/" + S.sources[+c.dataset.i].id, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: c.checked }) });
  }));
  $("#hc").onclick = async () => { toast("Checking all sources..."); const h = await api("/sources/health", { method: "POST" }, 180000); if (h) S.sources = h; renderSourcesView(); };
  $("#rs").onclick = async () => { if (!confirm("Reset sources.yaml to defaults?")) return; const h = await api("/sources/reset", { method: "POST" }); if (h) S.sources = h; renderSourcesView(); };
  $("#au").onclick = async () => { const u = $("#nu").value.trim(); if (!u) return; await api("/sources", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: u }) }); const h = await api("/sources"); if (h) S.sources = h; renderSourcesView(); };
  $("#drun").onclick = async () => {
    const btn = $("#drun");
    btn.disabled = true;
    $("#dstat").innerHTML = "<b>Starting university portal discovery...</b>";
    const res = await api("/discover/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ country: $("#dcountry").value, limit: +$("#dlim").value || 150 }) });
    if (!res) { btn.disabled = false; $("#dstat").innerHTML = '<span class="bad">Could not start discovery.</span>'; return; }
    const pollD = async () => {
      const st = await api("/discover/status");
      if (!st) { btn.disabled = false; return; }
      const html = `<b>${st.running ? "Discovering" : "Finished"}:</b> ${st.done}/${st.total} · <b>${st.found}</b> portals added · ${esc(st.current)}<pre style="max-height:140px">${esc((st.log || []).slice(0, 30).join("\n"))}</pre>`;
      $("#dstat").innerHTML = html;
      if (st.running) setTimeout(pollD, 1200);
      else { btn.disabled = false; const h = await api("/sources"); if (h) S.sources = h; renderSourcesView(); if ($("#dstat")) $("#dstat").innerHTML = html; }
    };
    pollD();
  };
}
```

