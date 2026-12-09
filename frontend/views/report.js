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
