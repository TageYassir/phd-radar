import { OState, syncCheckpointFromDOM } from "./state.js";
import { api } from "../core/api.js";
import { createGmailDraft } from "./gmail.js";
import { saveCurrentToTracker } from "./tracker.js";
import { $, esc, toast } from "../core/utils.js";

export function getEmailDraft(customAlignment = null) {
  const p = OState.profile;
  const variant = $("#templateVariant").value;
  const phdType = $("#phdType").value;
  const name = $("#targetName").value.trim() || "[Last Name]";
  const uni = $("#targetUni").value.trim() || "[Target University]";
  const dept = $("#targetDept").value.trim() || "Computer Science / Data Engineering";
  const field = $("#targetField").value.trim() || "data systems and applied machine learning";
  const term = $("#targetTerm").value.trim() || "Fall 2027";
  const extra = $("#extraContext").value.trim();

  const fundingLine = phdType === "Full Tuition"
    ? (extra ? `I am applying through the ${extra} (full tuition & stipend funding) and am seeking an academic supervisor.` : `I am applying for fully funded / full-tuition doctoral tracks and fellowships for ${term}.`)
    : (phdType === "Lab Position" ? `I am particularly interested in funded doctoral openings within your laboratory.` : `I am exploring doctoral opportunities in your group for ${term}.`);

  const alignmentText = customAlignment || `My research interests strongly align with your group's work in ${field}, and I am eager to contribute to doctoral research in this direction.`;
  const sig = `Best regards,\n\n${p.fullName}\n${p.degree} | ${p.institution}\nGitHub: ${p.github} | Portfolio: ${p.portfolio}\nLinkedIn: ${p.linkedin} | ${p.phone}`;

  if (variant === "prof_lab") {
    return {
      subject: `Application for PhD Position in ${field} – ${p.fullName}`,
      body: `Dear Professor ${name},\n\nI am writing to express my strong interest in the open PhD position in your lab focusing on ${field}, ${extra ? `which I saw advertised on ${extra}` : "in your laboratory"}.\n\nI am completing my ${p.degree} at ${p.institution} (${p.grad}), where I gained hands-on experience in ${p.shortSummary}. ${alignmentText}\n\nI have attached my CV and academic transcripts for your consideration, and I would welcome the opportunity to discuss how I can contribute to your lab in an interview at your convenience.\n\nThank you for your time and consideration.\n\n${sig}`
    };
  }
  if (variant === "prof_scholarship") {
    const schol = extra || "Switzerland Excellence Scholarship (ESKAS)";
    return {
      subject: `Prospective PhD Applicant (${schol} ${term}) – ${field}`,
      body: `Dear Professor ${name},\n\nI am a ${p.degree} at ${p.institution} (graduating ${p.grad}), preparing an application for the ${schol} to pursue a PhD at ${uni} starting in ${term}.\n\nMy background centers on ${p.shortSummary}. ${alignmentText} Since this fellowship provides full funding and requires a host supervisor's letter of support, I would be grateful to know whether you are open to discussing potential PhD supervision and preparing a joint research proposal aligned with your lab's priorities.\n\nI have attached my CV and academic transcript for your reference. Thank you very much for your time and consideration.\n\n${sig}`
    };
  }
  if (variant === "prof_followup") {
    return {
      subject: `Re: Prospective PhD Student (${term}) – ${field}`,
      body: `Dear Professor ${name},\n\nI hope your week is going well. I wanted to briefly follow up on my previous email regarding potential PhD openings in your group at ${uni} for ${term}.\n\nMy research interests remain closely aligned with your work in ${field}, and I would be grateful to know if you are accepting new doctoral students this cycle. I have re-attached my CV for your convenience.\n\nThank you again for your time.\n\n${sig}`
    };
  }
  if (variant === "uni_admissions") {
    return {
      subject: `PhD Admissions & Funding Inquiry (${term}) – ${dept}`,
      body: `Dear ${dept} Admissions Committee,\n\nI am an international prospective applicant completing a ${p.degree} at ${p.institution} (expected graduation: ${p.grad}). I am preparing my application for the PhD program in ${dept} at ${uni} for ${term} and would appreciate confirming two details before submitting:\n\n1. Are applicants required to secure a faculty supervisor prior to submitting the formal online application?\n2. Are international PhD admits automatically considered for full tuition waivers and Teaching/Research Assistantships (TA/RA), or is a separate fellowship application required?\n\nMy background focuses on ${p.shortSummary}, and I am strongly drawn to ${uni}'s strengths in ${field}.\n\nThank you very much for your guidance and time.\n\nSincerely,\n\n${p.fullName}\n${p.degree} | ${p.institution}\nPortfolio: ${p.portfolio} | ${p.email}`
    };
  }
  return {
    subject: `Prospective PhD Student (${term}) – ${field}`,
    body: `Dear Professor ${name},\n\nI am a ${p.degree} at ${p.institution} (graduating ${p.grad}), planning to apply for the PhD program in ${dept} at ${uni} for ${term}.\n\nDuring my engineering studies and research projects, I worked on ${p.shortSummary}. ${alignmentText} ${fundingLine}\n\nAre you accepting new PhD students for ${term}, and would you be open to a brief 15-minute call to discuss potential research fit? I have attached my CV and academic transcript for your reference.\n\nThank you for your time and consideration.\n\n${sig}`
  };
}

export function renderEmail(customAlignment = null) {
  const { subject, body } = getEmailDraft(customAlignment);
  $("#outTo").value = $("#targetEmail").value.trim();
  $("#outSubject").value = subject;
  let html = esc(body);
  const terms = [OState.profile.fullName, OState.profile.institution, OState.profile.grad, $("#targetUni").value.trim(), $("#targetName").value.trim() ? `Professor ${$("#targetName").value.trim()}` : "", $("#targetField").value.trim()].filter(t => t && t.length > 2 && !t.startsWith("["));
  terms.forEach(term => {
    const rx = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    html = html.replace(rx, m => `<b>${m}</b>`);
  });
  $("#emailOutput").innerHTML = html;
}

export function bindEmailComposerEvents(onSelectContact) {
  ["#contactType", "#phdType", "#templateVariant", "#targetTerm", "#targetName", "#targetEmail", "#targetUni", "#targetDept", "#targetField", "#extraContext"].forEach(sel => {
    $(sel).oninput = () => { renderEmail(); syncCheckpointFromDOM(); };
  });

  $("#genEmailBtn").onclick = async () => {
    const st = $("#genStatus");
    if ($("#fastTemplateMode").checked) {
      renderEmail();
      syncCheckpointFromDOM();
      st.textContent = "Generated instantly via template.";
      st.className = "status good";
      return;
    }
    st.textContent = "Tailoring alignment sentence via backend AI...";
    const res = await api("/outreach/email/align", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: OState.profile,
        university: $("#targetUni").value,
        department: $("#targetDept").value,
        field: $("#targetField").value,
        model: OState.selectedModel || null
      })
    }, 60000);

    if (res && res.sentence) {
      renderEmail(res.sentence);
      syncCheckpointFromDOM();
      st.textContent = "Tailored via backend AI.";
      st.className = "status good";
    } else {
      renderEmail();
      st.textContent = "Fallback to template (check backend AI).";
      st.className = "status warn";
    }
  };

  $("#pushGmailDraftBtn").onclick = async () => {
    const to = $("#targetEmail").value.trim();
    const st = $("#genStatus");
    if (!to || !OState.gmailAccessToken) {
      st.textContent = "Connect Gmail and enter recipient email first.";
      st.className = "status warn";
      return;
    }
    try {
      await createGmailDraft(to, $("#outSubject").value, $("#emailOutput").innerText);
      saveCurrentToTracker("Drafted", onSelectContact);
      st.textContent = `Saved to Gmail Drafts for ${to}!`;
      st.className = "status good";
    } catch (e) {
      st.textContent = e.message;
      st.className = "status bad";
    }
  };

  $("#copyEmailBtn").onclick = async () => { await navigator.clipboard.writeText($("#emailOutput").innerText); toast("Email copied"); };
  $("#findEmailBtn").onclick = () => window.open(`https://www.google.com/search?q=${encodeURIComponent(`${$("#targetName").value} ${$("#targetUni").value} email`)}`, "_blank");
  $("#mailClientBtn").onclick = () => {
    window.open(`mailto:${$("#targetEmail").value}?subject=${encodeURIComponent($("#outSubject").value)}&body=${encodeURIComponent($("#emailOutput").innerText)}`, "_blank");
    saveCurrentToTracker("Sent", onSelectContact);
  };
  $("#trackDraftBtn").onclick = () => saveCurrentToTracker("Drafted", onSelectContact);
  $("#trackSentBtn").onclick = () => saveCurrentToTracker("Sent", onSelectContact);
  $("#trackRepliedBtn").onclick = () => saveCurrentToTracker("Replied", onSelectContact);
}
