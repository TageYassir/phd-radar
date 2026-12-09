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
