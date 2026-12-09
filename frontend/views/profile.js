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
