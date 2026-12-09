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