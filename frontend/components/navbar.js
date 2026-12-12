import { S, TABS, clearPageState } from "../core/state.js";
import { $ } from "../core/utils.js";

const HAMBURGER_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>`;
const CHEVRON_LEFT_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>`;

export function renderNavbar(onNavigate, {
  activeOutreach = false,
  outreachModules = [],
  activeModule = "",
  onModuleNavigate = () => {}
} = {}) {
  const nav = $("#nav");
  const brand = activeOutreach ? "PhD Outreach" : "PhD·Radar";
  const icons = { dash: "⌂", detail: "↗", profile: "◉", src: "⌘", contacts: "◎" };
  const groups = [
    { label: "Research", tabs: ["dash", "detail"] },
    { label: "Workspace", tabs: ["profile", "src", "contacts"] }
  ];
  
  // Check if the sidebar was previously collapsed
  const isCollapsed = localStorage.getItem("sidebar-collapsed") === "true";
  if (isCollapsed) {
    document.body.classList.add("sidebar-collapsed");
  } else {
    document.body.classList.remove("sidebar-collapsed");
  }

  // 1. Render the navigation links inside the sidebar
  nav.innerHTML = `
    <div class="logo">
      <span class="logo-mark" aria-hidden="true">⌁</span>
      <span class="logo-copy"><span>${brand}</span><small>${activeOutreach ? "Application workspace" : "Research workspace"}</small></span>
    </div>
    ${!activeOutreach ? groups.map(group => `
      <div class="nav-group">
        <div class="nav-label">${group.label}</div>
        ${group.tabs.map(key => {
          const tab = TABS.find(item => item[0] === key);
          const index = TABS.indexOf(tab) + 1;
          const active = !activeOutreach && S.tab === tab[0];
          return `<button data-t="${tab[0]}" class="${active ? "on" : ""}" title="${tab[1]} · shortcut ${index}" ${active ? 'aria-current="page"' : ""}><span class="nav-icon" aria-hidden="true">${icons[tab[0]]}</span>${tab[1]}</button>`;
        }).join("")}
      </div>
    `).join("") : ""}
    ${outreachModules.length ? `
      <div class="nav-group">
        <div class="nav-label">Outreach</div>
        ${outreachModules.map((module, index) => `
          <button class="module-nav-btn ${activeModule === module.id ? "on" : ""}" data-outreach-module="${module.id}" ${activeModule === module.id ? 'aria-current="page"' : ""}>
            <span class="nav-icon" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>${module.label}
          </button>
        `).join("")}
      </div>
    ` : ""}
    <div class="nav-footer">
      <button id="outreachNavBtn" class="outreach-link ${activeOutreach ? "on" : ""}" title="${activeOutreach ? "Back to PhD Radar" : "Open outreach studio"}" ${activeOutreach ? 'aria-current="page"' : ""}><span class="nav-icon" aria-hidden="true">${activeOutreach ? "⌂" : "✉"}</span>${activeOutreach ? "PhD Radar" : "Outreach studio"}</button>
      ${activeOutreach ? "" : '<button id="clearStateNav" title="Clear saved page state">Clear page state</button>'}
    </div>
  `;

  // 2. Create the floating toggle button OUTSIDE the sidebar so it never disappears
  let toggleBtn = $("#sidebarToggle");
  if (!toggleBtn) {
    toggleBtn = document.createElement("button");
    toggleBtn.id = "sidebarToggle";
    toggleBtn.className = "sidebar-toggle";
    toggleBtn.title = "Toggle Sidebar";
    document.body.appendChild(toggleBtn); // Append to body, not nav
  }
  
  // Set the icon based on current state
  toggleBtn.innerHTML = isCollapsed ? HAMBURGER_SVG : CHEVRON_LEFT_SVG;

  // 3. Toggle Logic
  toggleBtn.onclick = () => {
    document.body.classList.toggle("sidebar-collapsed");
    const collapsed = document.body.classList.contains("sidebar-collapsed");
    localStorage.setItem("sidebar-collapsed", collapsed);
    toggleBtn.innerHTML = collapsed ? HAMBURGER_SVG : CHEVRON_LEFT_SVG;
  };

  // Original navigation logic
  nav.querySelectorAll("button[data-t]").forEach(btn => {
    btn.onclick = () => onNavigate(btn.dataset.t);
  });
  nav.querySelectorAll("button[data-outreach-module]").forEach(btn => {
    btn.onclick = () => onModuleNavigate(btn.dataset.outreachModule);
  });
  $("#outreachNavBtn").onclick = () => {
    window.location.href = activeOutreach ? "/" : "/outreach";
  };
  $("#clearStateNav")?.addEventListener("click", clearPageState);
}