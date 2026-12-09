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
