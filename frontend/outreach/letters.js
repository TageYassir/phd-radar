import { OState, syncCheckpointFromDOM } from "./state.js";
import { api } from "../core/api.js";
import { $, dlFile, toast } from "../core/utils.js";

export function bindLetterEvents() {
  $("#genLetterBtn").onclick = async () => {
    const st = $("#letterStatus");
    st.textContent = "Generating document via backend AI...";
    st.className = "status";

    const res = await api("/outreach/document", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: OState.profile,
        doc_type: $("#docType").value,
        language: $("#docLang").value,
        length: $("#docLength").value,
        university: $("#docUni").value,
        supervisor: $("#docSupervisor").value,
        requirements: $("#docRequirements").value,
        model: OState.selectedModel || null
      })
    }, 120000);

    if (res && res.text) {
      $("#letterOutput").textContent = res.text;
      syncCheckpointFromDOM();
      st.textContent = "Document generated!";
      st.className = "status good";
    } else {
      st.textContent = "Generation failed. Verify backend AI configuration.";
      st.className = "status bad";
    }
  };

  $("#copyLetterBtn").onclick = async () => {
    await navigator.clipboard.writeText($("#letterOutput").innerText);
    toast("Document copied");
  };
  $("#dlLetterBtn").onclick = () => {
    dlFile(`${$("#docType").value || "letter"}.txt`, $("#letterOutput").innerText);
  };
}
