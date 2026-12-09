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
