import { OState, syncCheckpointFromDOM } from "./state.js";
import { api } from "../core/api.js";
import { $ } from "../core/utils.js";

export function bindAnalyzerEvents(onAnalyzed) {
  $("#analyzeOfferBtn").onclick = async () => {
    const txt = $("#offerPropositionInput").value.trim();
    const st = $("#offerAnalysisStatus");
    if (!txt) { st.textContent = "Paste an offer first."; st.className = "status bad"; return; }
    st.textContent = "Analyzing offer via backend AI...";
    st.className = "status";

    const parsed = await api("/outreach/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: txt, model: OState.selectedModel || null })
    }, 90000);

    if (!parsed) {
      st.textContent = "Backend AI analysis failed. Check .env provider / Ollama.";
      st.className = "status bad";
      return;
    }
    if (parsed.contact_type) $("#contactType").value = parsed.contact_type;
    if (parsed.phd_type) $("#phdType").value = parsed.phd_type;
    if (parsed.name) $("#targetName").value = parsed.name;
    if (parsed.email) $("#targetEmail").value = parsed.email;
    if (parsed.university) $("#targetUni").value = parsed.university;
    if (parsed.department) $("#targetDept").value = parsed.department;
    if (parsed.field) $("#targetField").value = parsed.field;
    if (parsed.term) $("#targetTerm").value = parsed.term;
    if (parsed.extra_context) $("#extraContext").value = parsed.extra_context;
    if (parsed.recommended_template) $("#templateVariant").value = parsed.recommended_template;
    if (parsed.cv_track) $("#cvTrack").value = parsed.cv_track;
    if (parsed.doc_type) $("#docType").value = parsed.doc_type;

    $("#docUni").value = `${parsed.university || ""} — ${parsed.department || ""}`;
    $("#docRequirements").value = parsed.key_requirements_summary || txt.slice(0, 600);
    $("#cvTargetDesc").value = txt.slice(0, 1200);

    syncCheckpointFromDOM();
    if (onAnalyzed) onAnalyzed();
    st.textContent = "Auto-configured Email, Letter & A4 CV!";
    st.className = "status good";
  };

  $("#clearOfferBoxBtn").onclick = () => {
    $("#offerPropositionInput").value = "";
    syncCheckpointFromDOM();
  };
}
