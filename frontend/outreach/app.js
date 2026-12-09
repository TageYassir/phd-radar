import { OState, hydrateOutreachFromBackend, syncCheckpointFromDOM, persistOutreach } from "./state.js";
import { api } from "../core/api.js";
import { $, esc } from "../core/utils.js";
import { bindGmailEvents } from "./gmail.js";
import { bindAnalyzerEvents } from "./analyzer.js";
import { renderContactsTable, bindTrackerEvents } from "./tracker.js";
import { renderEmail, bindEmailComposerEvents } from "./email_composer.js";
import { bindLetterEvents } from "./letters.js";
import { renderCvPreview, bindCvEvents } from "./cv_builder.js";
import { bindProfileEvents } from "./profile.js";

function applyQueryParams() {
  const q = new URLSearchParams(window.location.search);
  if (q.get("uni")) OState.checkpoint.targetUni = q.get("uni");
  if (q.get("email")) OState.checkpoint.targetEmail = q.get("email");
  if (q.get("name")) OState.checkpoint.targetName = q.get("name");
  if (q.get("field")) OState.checkpoint.targetField = q.get("field");
  if (q.get("offer")) {
    OState.checkpoint.offerProposition = q.get("offer");
    OState.checkpoint.cvTargetDesc = q.get("offer").slice(0, 1200);
  }
}

async function renderApp() {
  const cp = OState.checkpoint;
  const diag = await api("/diagnostics");
  const activeProvider = diag?.ai ? `${diag.ai.provider.toUpperCase()} (${diag.ai.model})` : "Backend AI (.env)";

  $("#outreachRoot").innerHTML = `
    <header>
      <div>
        <h1>PhD Outreach, Gmail Auto-Follow-Up &amp; A4 CV Command Center</h1>
        <div class="sub">Powered by PhD-Radar Backend (${esc(activeProvider)}) • Exact Two-Column A4 CV • Gmail 7-Day Auto-Draft</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <a href="/" style="color:#6ea8fe;font-size:12.5px;text-decoration:none;border:1px solid #2a3344;padding:6px 11px;border-radius:7px;">← Back to PhD-Radar</a>
        <div class="tabs">
          <button class="tab-btn ${OState.activeSubTab === "outreachSubTab" ? "active" : ""}" data-sub="outreachSubTab">1. Offer Analyzer &amp; Emails</button>
          <button class="tab-btn ${OState.activeSubTab === "lettersSubTab" ? "active" : ""}" data-sub="lettersSubTab">2. Motivation &amp; Admission Letters</button>
          <button class="tab-btn ${OState.activeSubTab === "cvSubTab" ? "active" : ""}" data-sub="cvSubTab">3. A4 CV Builder (Exact Layout)</button>
          <button class="tab-btn ${OState.activeSubTab === "profileSubTab" ? "active" : ""}" data-sub="profileSubTab">4. Outreach Profile &amp; JSON</button>
        </div>
      </div>
    </header>

    <div class="pill-bar">
      <strong>Backend AI:</strong>
      <span class="badge badge-lab">${esc(activeProvider)}</span>
      <input type="text" id="backendModelSelect" placeholder="Optional model override" value="${esc(OState.selectedModel)}" style="width:170px;">
      <label style="display:inline-flex;align-items:center;gap:4px;margin:0;color:var(--o-text);cursor:pointer;">
        <input type="checkbox" id="fastTemplateMode" ${OState.fastTemplateMode ? "checked" : ""}> Instant Template
      </label>
      <span style="border-left:1px solid var(--o-border);height:16px;"></span>
      <button class="obtn good sm" id="exportJsonBtn">Export JSON</button>
      <button class="obtn secondary sm" id="loadJsonBtn">Load JSON</button>
      <input type="file" id="jsonImportInput" accept=".json" style="display:none;">
      <button class="obtn danger sm" id="freshDraftBtn">Clear Active Draft</button>
      <span id="checkpointBadge" class="status good" style="margin:0;">Synced</span>
    </div>

    <div class="pill-bar">
      <strong>Gmail Auto-Sync:</strong>
      <input type="text" id="gmailClientId" placeholder="Google OAuth Client ID (xxx.apps.googleusercontent.com)" value="${esc(OState.gmailClientId)}" style="width:310px;">
      <button class="obtn good sm" id="connectGmailBtn">Connect Gmail &amp; Check 7-Day Follow-Ups</button>
      <button class="obtn secondary sm" id="syncAgainBtn" style="display:${OState.gmailAccessToken ? "inline-block" : "none"};">Re-Scan Threads Now</button>
      <label style="display:inline-flex;align-items:center;gap:4px;margin:0;color:var(--o-text);cursor:pointer;">
        <input type="checkbox" id="autoCreateGmailDrafts" ${OState.autoCreateGmailDrafts ? "checked" : ""}> Auto-create Gmail Draft after 7 days without reply
      </label>
      <span id="gmailStatus" class="status" style="margin:0;">${OState.gmailAccessToken ? "Connected" : "Not connected"}</span>
    </div>

    <div id="outreachSubTab" class="tab-content ${OState.activeSubTab === "outreachSubTab" ? "active" : ""}">
      <div class="o-grid">
        <div>
          <div class="panel">
            <h2><span>1. AI Offer / Call Proposition Analyzer</span><span class="badge badge-lab">Backend AI Routing</span></h2>
            <textarea id="offerPropositionInput" rows="3" placeholder="Paste any PhD offer, scholarship call (ESKAS, Marie Curie, lab announcement), or university page text...">${esc(cp.offerProposition)}</textarea>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <button class="obtn" id="analyzeOfferBtn">Analyze Offer &amp; Auto-Configure</button>
              <button class="obtn secondary" id="clearOfferBoxBtn">Clear Box</button>
            </div>
            <div id="offerAnalysisStatus" class="status"></div>
          </div>

          <div class="panel">
            <h2>
              <span>2. Applications &amp; Gmail Follow-Up Tracker</span>
              <div style="display:flex;gap:5px;">
                <button class="obtn secondary sm" id="nextPendingBtn">Next Pending →</button>
                <button class="obtn secondary sm" id="sampleCsvBtn">Sample CSV</button>
                <button class="obtn secondary sm" id="exportCsvBtn">Export CSV</button>
              </div>
            </h2>
            <input type="file" id="contactFileInput" accept=".csv,.json,.txt">
            <textarea id="rawContactInput" rows="2" style="margin-top:6px;" placeholder="Paste CSV or JSON rows (type,phd_type,name,email,university,department,field,term)..."></textarea>
            <div style="display:flex;gap:8px;">
              <button class="obtn sm" style="margin-top:6px;" id="importContactsBtn">Import Contacts</button>
              <button class="obtn secondary sm" style="margin-top:6px;" id="clearContactsBtn">Clear Table</button>
            </div>
            <div style="max-height:210px;overflow:auto;margin-top:6px;">
              <table><thead><tr><th>Type</th><th>Track</th><th>Recipient</th><th>University</th><th>Last Contact</th><th>Status</th></tr></thead><tbody id="contactsTbody"></tbody></table>
            </div>
          </div>

          <div class="panel">
            <h2>3. Active Application Parameters</h2>
            <div class="row">
              <div><label>Contact Category</label><select id="contactType"><option value="Professor" ${cp.contactType === "Professor" ? "selected" : ""}>Professor / Principal Investigator</option><option value="University" ${cp.contactType === "University" ? "selected" : ""}>University / Admissions Office</option></select></div>
              <div><label>PhD Funding / Track Type</label><select id="phdType"><option value="Full Tuition" ${cp.phdType === "Full Tuition" ? "selected" : ""}>PhD with Full Tuition / Scholarship</option><option value="Lab Position" ${cp.phdType === "Lab Position" ? "selected" : ""}>PhD with Laboratory (Funded Offer)</option><option value="Normal PhD" ${cp.phdType === "Normal PhD" ? "selected" : ""}>Normal PhD / General Inquiry</option></select></div>
            </div>
            <div class="row">
              <div><label>Email Template Variant</label><select id="templateVariant">
                <option value="prof_general" ${cp.templateVariant === "prof_general" ? "selected" : ""}>Professor — Concise Outreach (General / Full Tuition)</option>
                <option value="prof_lab" ${cp.templateVariant === "prof_lab" ? "selected" : ""}>Professor — Advertised Lab PhD Position</option>
                <option value="prof_scholarship" ${cp.templateVariant === "prof_scholarship" ? "selected" : ""}>Professor — Scholarship Supervision (ESKAS / Joint Proposal)</option>
                <option value="prof_followup" ${cp.templateVariant === "prof_followup" ? "selected" : ""}>Professor — Short Follow-Up (7+ Days)</option>
                <option value="uni_admissions" ${cp.templateVariant === "uni_admissions" ? "selected" : ""}>University — Admissions &amp; TA/RA Funding Inquiry</option>
              </select></div>
              <div><label>Target Term / Year</label><input type="text" id="targetTerm" value="${esc(cp.targetTerm)}"></div>
            </div>
            <div class="row">
              <div><label>Professor Last Name (or Admissions Office)</label><input type="text" id="targetName" value="${esc(cp.targetName)}"></div>
              <div><label>Recipient Email</label><input type="email" id="targetEmail" value="${esc(cp.targetEmail)}"></div>
            </div>
            <div class="row">
              <div><label>University</label><input type="text" id="targetUni" value="${esc(cp.targetUni)}"></div>
              <div><label>Department / Lab</label><input type="text" id="targetDept" value="${esc(cp.targetDept)}"></div>
            </div>
            <div class="row">
              <div><label>Research Field / Focus Area</label><input type="text" id="targetField" value="${esc(cp.targetField)}"></div>
              <div><label>Scholarship / Source (Optional)</label><input type="text" id="extraContext" value="${esc(cp.extraContext)}"></div>
            </div>
          </div>
        </div>

        <div>
          <div class="panel">
            <h2>4. Ready-to-Send Email &amp; Gmail Draft Action</h2>
            <div class="subject-bar"><span>To:</span><input type="text" id="outTo" readonly value="${esc(cp.targetEmail)}"></div>
            <div class="subject-bar"><span>Subject:</span><input type="text" id="outSubject"></div>
            <div id="emailOutput" class="output-box" contenteditable="true"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              <button class="obtn" id="genEmailBtn">Generate / Refine</button>
              <button class="obtn good" id="pushGmailDraftBtn">Save to Gmail Drafts</button>
              <button class="obtn secondary" id="copyEmailBtn">Copy (Keep Bold)</button>
              <button class="obtn secondary" id="findEmailBtn">Find Email</button>
              <button class="obtn secondary" id="mailClientBtn">Mail App</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              <button class="obtn secondary sm" id="trackDraftBtn">Save to Tracker</button>
              <button class="obtn secondary sm" id="trackSentBtn">Mark Sent (Start 7-Day Timer)</button>
              <button class="obtn secondary sm" id="trackRepliedBtn">Mark Replied</button>
            </div>
            <div id="genStatus" class="status"></div>
          </div>
        </div>
      </div>
    </div>

    <div id="lettersSubTab" class="tab-content ${OState.activeSubTab === "lettersSubTab" ? "active" : ""}">
      <div class="o-grid">
        <div class="panel">
          <h2>1. Letter &amp; Proposal Generator</h2>
          <label>Document Type</label>
          <select id="docType">
            <option value="motivation" ${cp.docType === "motivation" ? "selected" : ""}>Motivation Letter (PhD Admission / Scholarship)</option>
            <option value="admission" ${cp.docType === "admission" ? "selected" : ""}>Formal Admission / Supervision Request Letter</option>
            <option value="sop" ${cp.docType === "sop" ? "selected" : ""}>Statement of Purpose (SoP — Research Focused)</option>
            <option value="proposal" ${cp.docType === "proposal" ? "selected" : ""}>1-Page Preliminary Research Proposal Outline</option>
            <option value="cover" ${cp.docType === "cover" ? "selected" : ""}>Cover Letter for Funded Lab PhD Position</option>
          </select>
          <div class="row">
            <div><label>Language</label><select id="docLang"><option value="English" ${cp.docLang === "English" ? "selected" : ""}>English</option><option value="French" ${cp.docLang === "French" ? "selected" : ""}>French (Français)</option></select></div>
            <div><label>Target Length</label><select id="docLength">
              <option value="Concise (~350 words, 1 page)" ${cp.docLength === "Concise (~350 words, 1 page)" ? "selected" : ""}>Concise (~350 words, 1 page)</option>
              <option value="Standard (~550 words, 1–1.5 pages)" ${cp.docLength === "Standard (~550 words, 1–1.5 pages)" ? "selected" : ""}>Standard (~550 words, 1–1.5 pages)</option>
              <option value="Detailed (~800 words)" ${cp.docLength === "Detailed (~800 words)" ? "selected" : ""}>Detailed (~800 words)</option>
            </select></div>
          </div>
          <label>Target University &amp; Program</label><input type="text" id="docUni" value="${esc(cp.docUni)}">
          <label>Supervisor / Committee Name (Optional)</label><input type="text" id="docSupervisor" value="${esc(cp.docSupervisor)}">
          <label>Application Requirements / Specific Prompt</label><textarea id="docRequirements" rows="6">${esc(cp.docRequirements)}</textarea>
          <button class="obtn" id="genLetterBtn">Generate Document via Backend AI</button>
          <div id="letterStatus" class="status"></div>
        </div>
        <div class="panel">
          <h2>2. Generated Document</h2>
          <div id="letterOutput" class="output-box" contenteditable="true" style="min-height:460px;">${esc(cp.letterOutput || 'Configure the application details on the left and click "Generate Document via Backend AI".')}</div>
          <div style="display:flex;gap:8px;">
            <button class="obtn secondary" id="copyLetterBtn">Copy Text</button>
            <button class="obtn secondary" id="dlLetterBtn">Download .TXT</button>
          </div>
        </div>
      </div>
    </div>

    <div id="cvSubTab" class="tab-content ${OState.activeSubTab === "cvSubTab" ? "active" : ""}">
      <div class="cv-grid">
        <div class="panel">
          <h2>1. Tailor A4 CV (Exact Two-Column Layout)</h2>
          <label>CV Language</label>
          <select id="cvLang"><option value="fr" ${cp.cvLang === "fr" ? "selected" : ""}>Français (Version Originale Exacte)</option><option value="en" ${cp.cvLang === "en" ? "selected" : ""}>English (Academic / PhD Version)</option></select>
          <label>Focus Track (Reorders Projects Automatically)</label>
          <select id="cvTrack">
            <option value="all" ${cp.cvTrack === "all" ? "selected" : ""}>Balanced (Big Data + ML/AI + Cloud)</option>
            <option value="ai" ${cp.cvTrack === "ai" ? "selected" : ""}>Machine Learning, Deep Learning &amp; LLM/RAG</option>
            <option value="systems" ${cp.cvTrack === "systems" ? "selected" : ""}>Data Engineering, Cloud &amp; Distributed Systems</option>
          </select>
          <label>Target Role / Subtitle</label><input type="text" id="cvCustomRole" value="${esc(cp.cvCustomRole)}">
          <label>Upload / Replace CV Photo (202×175 top-left box)</label><input type="file" id="cvPhotoInputQuick" accept="image/*">
          <label>Target Offer / Lab Description (For AI Summary Tailoring)</label><textarea id="cvTargetDesc" rows="5">${esc(cp.cvTargetDesc)}</textarea>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="obtn" id="tailorCvBtn">Tailor Summary with AI</button>
            <button class="obtn secondary" id="resetCvSumBtn">Reset Summary</button>
            <button class="obtn good" onclick="window.print()">Print / Save PDF (A4)</button>
            <button class="obtn secondary" id="exportCvHtmlBtn">Download Standalone HTML</button>
          </div>
          <div id="cvStatus" class="status"></div>
        </div>
        <div class="cv-scroll-container"><div id="cvPrintArea" class="cv-page"></div></div>
      </div>
    </div>

    <div id="profileSubTab" class="tab-content ${OState.activeSubTab === "profileSubTab" ? "active" : ""}">
      <div class="o-grid">
        <div class="panel">
          <h2>1. Candidate Identity &amp; Links</h2>
          <div class="row"><div><label>Full Name</label><input type="text" id="profFullName" value="${esc(OState.profile.fullName)}"></div><div><label>Current Degree / Title</label><input type="text" id="profDegree" value="${esc(OState.profile.degree)}"></div></div>
          <div class="row"><div><label>Institution</label><input type="text" id="profInstitution" value="${esc(OState.profile.institution)}"></div><div><label>Expected Graduation</label><input type="text" id="profGrad" value="${esc(OState.profile.grad)}"></div></div>
          <div class="row"><div><label>Email</label><input type="text" id="profEmail" value="${esc(OState.profile.email)}"></div><div><label>Phone (International)</label><input type="text" id="profPhone" value="${esc(OState.profile.phone)}"></div></div>
          <div class="row"><div><label>Phone (Local Display)</label><input type="text" id="profPhoneLocal" value="${esc(OState.profile.phoneLocal)}"></div><div><label>City &amp; Age (CV Sidebar)</label><input type="text" id="profCity" value="${esc(OState.profile.city)} | ${esc(OState.profile.age)}"></div></div>
          <div class="row"><div><label>GitHub URL</label><input type="text" id="profGithub" value="${esc(OState.profile.github)}"></div><div><label>LinkedIn URL</label><input type="text" id="profLinkedin" value="${esc(OState.profile.linkedin)}"></div><div><label>Portfolio URL</label><input type="text" id="profPortfolio" value="${esc(OState.profile.portfolio)}"></div></div>
          <label>Short Research Summary (Used in Emails)</label><textarea id="profShortSummary" rows="2">${esc(OState.profile.shortSummary)}</textarea>
          <label>Key Technical Skills</label><input type="text" id="profSkills" value="${esc(OState.profile.skills)}">
          <label>Detailed Projects &amp; Internship Context</label><textarea id="profDetailedBg" rows="6">${esc(OState.profile.detailedBg)}</textarea>
          <button class="obtn" id="saveOutreachProfileBtn">Save Profile</button>
        </div>
        <div class="panel">
          <h2>2. Saved Portrait Photo &amp; JSON Persistence</h2>
          <input type="file" id="profilePhotoInput" accept="image/*">
          <div style="margin-top:12px;display:flex;align-items:center;gap:14px;">
            <img id="storedPhotoPreview" src="${esc(OState.images.cvPhoto || "")}" alt="No photo" style="width:101px;height:88px;object-fit:cover;border:1px solid var(--o-border);background:var(--o-panel2);">
            <button class="obtn danger sm" id="removePhotoBtn">Remove Photo</button>
          </div>
          <h2 style="margin-top:22px;">3. Portable JSON Workspace File</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="obtn good" id="dlWorkspaceJsonBtn">Download workspace.json</button>
            <button class="obtn secondary" onclick="document.getElementById('jsonImportInput').click()">Restore from workspace.json</button>
            <button class="obtn danger" id="factoryResetBtn">Factory Reset Everything</button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.onclick = () => {
      OState.activeSubTab = btn.dataset.sub;
      document.querySelectorAll(".tab-content").forEach(el => el.classList.remove("active"));
      document.querySelectorAll(".tab-btn").forEach(el => el.classList.remove("active"));
      $(`#${OState.activeSubTab}`).classList.add("active");
      btn.classList.add("active");
    };
  });

  $("#backendModelSelect").oninput = syncCheckpointFromDOM;
  $("#fastTemplateMode").onchange = syncCheckpointFromDOM;
  $("#gmailClientId").oninput = syncCheckpointFromDOM;

  const refreshAll = () => { renderEmail(); renderCvPreview(); renderContactsTable(() => renderEmail()); };
  bindGmailEvents(() => renderContactsTable(() => renderEmail()));
  bindAnalyzerEvents(refreshAll);
  bindTrackerEvents(() => renderEmail());
  bindEmailComposerEvents(() => renderEmail());
  bindLetterEvents();
  bindCvEvents();
  bindProfileEvents(refreshAll, renderApp);

  refreshAll();
}

(async () => {
  await hydrateOutreachFromBackend();
  applyQueryParams();
  persistOutreach();
  await renderApp();
})();
