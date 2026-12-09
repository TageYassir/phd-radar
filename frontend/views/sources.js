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
