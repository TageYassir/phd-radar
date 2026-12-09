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
