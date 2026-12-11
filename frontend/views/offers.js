import { S, OState, persistOutreach } from "../core/state.js";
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
  const activeModel = S.env.provider === "gemini" ? S.env.gemini_model : S.env.provider === "openai" ? S.env.openai_model : S.env.model;

  $("#app").innerHTML = `<div class="page-heading">
    <div><p class="eyebrow">PhD opportunity finder</p><h1>Research dashboard</h1>
      <p class="page-subtitle">Discover funded PhD opportunities, compare your fit, and keep every next step in one place.</p>
    </div>
    <div class="heading-context"><span class="status-dot"></span><span>AI scoring</span><b>${esc(S.env.provider)}</b><span>·</span><span>${esc(activeModel)}</span></div>
  </div>
  ${runCardHtml()}
  <div class="metrics-grid">
    <div class="metric-card"><span class="metric-label">Opportunities saved</span><div class="stat">${S.offers.length}</div><span class="metric-hint">Across all tracked sources</span></div>
    <div class="metric-card"><span class="metric-label">Strong profile match</span><div class="stat metric-accent">${hi}</div><span class="metric-hint">At or above ${thr}% predicted fit</span></div>
    <div class="metric-card"><span class="metric-label">Closing soon</span><div class="stat ${soon ? "warn" : ""}">${soon}</div><span class="metric-hint">Deadlines in the next 14 days</span></div>
  </div>
  <section class="filter-panel">
    <div class="filter-heading"><h2>Find your next opportunity</h2><span class="filter-count">${L.length} of ${S.offers.length} shown</span></div>
    <div class="bar">
    <input id="q" placeholder="Search terms: spark and azure, -java (press /)" value="${esc(S.f.q)}">
    <select id="fcat"><option value="">All categories (${S.offers.length})</option>${[...new Set(S.offers.map(o => o.category || "Other STEM"))].map(v => `<option value="${esc(v)}" ${S.f.cat === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
    <select id="fc"><option value="">All countries</option>${opt("country")}</select>
    <select id="ft"><option value="">All programs</option>${opt("program_type")}</select>
    <label style="margin:0">Min % <input id="fm" type="number" min="0" max="100" value="${S.f.min}" style="width:60px"></label>
    <label style="margin:0"><input id="fe" type="checkbox" ${S.f.hideExp ? "checked" : ""}> hide expired</label>
    <button class="b p" id="score">Score % (Fast)</button>
    <button class="b" id="reset">Clear DB offers</button>
    <button class="b" id="ics">Deadlines .ics</button>
    </div>
  </section>
  <div class="results-heading">
    <div><p class="eyebrow">YOUR SHORTLIST</p><h2>Opportunities</h2></div>
    <div class="results-tools"><span class="filter-count">${L.length} results</span>
      <label for="offerSort">Sort by</label>
      <select id="offerSort">
        ${[["chance", "Predicted fit"], ["deadline", "Deadline"], ["title", "Title"], ["country", "Country"], ["category", "Category"]].map(([key, label]) => `<option value="${key}" ${S.f.sort === key ? "selected" : ""}>${label}</option>`).join("")}
      </select>
      <button class="b sort-direction" id="sortDirection" aria-label="Toggle sort direction">${S.f.dir < 0 ? "↓" : "↑"}</button>
    </div>
  </div>
  <div class="opportunity-grid">
  ${L.map(o => `<article class="opportunity-card">
    <div class="offer-card-top"><span class="chip">${esc(o.category || "Other STEM")}</span>${dlBadge(o)}</div>
    <h3><button class="offer-title detail-btn" data-id="${o.id}">${esc(o.title)}</button></h3>
    <p class="offer-institution">${[o.industry_partner, o.institution, o.city].filter(Boolean).map(esc).join(" · ") || esc(o.source)}</p>
    <div class="offer-meta"><span>${esc(o.country || "Location not listed")}</span><span>${esc(o.program_type || "PhD opportunity")}</span></div>
    <div class="offer-fit"><div class="fit-heading"><span>Predicted profile fit</span><strong>${pctVal(o.chance)}%</strong></div>${meter(o.chance)}</div>
    <div class="offer-actions">
      <button class="b p outreach-btn" data-oid="${o.id}">Prepare outreach</button>
      <button class="b detail-btn" data-id="${o.id}">View details</button>
      <button class="b why-btn" data-wid="${o.id}">Why ${pctVal(o.chance)}%?</button>
    </div>
  </article>`).join("") || '<div class="empty-state"><span class="empty-mark">✳</span><h3>No matching opportunities</h3><p>Start a research run or adjust your filters to fill your shortlist.</p></div>'}
  </div>`;

  bindRunCard(() => { if (S.tab === "dash") renderOffersView(go); });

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

  $("#offerSort").onchange = e => { S.f.sort = e.target.value; renderOffersView(go); };
  $("#sortDirection").onclick = () => { S.f.dir *= -1; renderOffersView(go); };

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

  document.querySelectorAll(".detail-btn").forEach(b => (b.onclick = e => {
    e.stopPropagation();
    S.cur = b.dataset.id;
    go("detail");
  }));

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
