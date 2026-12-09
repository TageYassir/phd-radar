import { OState, DEFAULT_OUTREACH_PROFILE, persistOutreach } from "../core/state.js";
import { fetchOllamaModels, callOllama, gmailApiFetch, createGmailDraft } from "../core/api.js";
import { $, esc, parseCsvLine, toast } from "../core/utils.js";

export async function renderOutreachView() {
  const cp = OState.checkpoint;
  $("#app").innerHTML = `
  <div class="outreach-scope">
    <header>
      <div>
        <h1>PhD Outreach, Gmail Auto-Follow-Up &amp; A4 CV Command Center</h1>
        <div class="sub">Auto-Detected Local Ollama • Exact Two-Column A4 CV • Gmail 7-Day Auto-Draft • JSON Checkpoints</div>
      </div>
      <div class="tabs">
        <button class="tab-btn ${OState.activeSubTab === "outreachSubTab" ? "active" : ""}" data-sub="outreachSubTab">1. Offer Analyzer &amp; Emails</button>
        <button class="tab-btn ${OState.activeSubTab === "lettersSubTab" ? "active" : ""}" data-sub="lettersSubTab">2. Motivation &amp; Admission Letters</button>
        <button class="tab-btn ${OState.activeSubTab === "cvSubTab" ? "active" : ""}" data-sub="cvSubTab">3. A4 CV Builder (Exact Layout)</button>
        <button class="tab-btn ${OState.activeSubTab === "profileSubTab" ? "active" : ""}" data-sub="profileSubTab">4. Outreach Profile &amp; JSON Backup</button>
      </div>
    </header>

    <div class="pill-bar">
      <strong>Ollama:</strong>
      <input type="text" id="ollamaUrl" value="${esc(OState.ollamaUrl)}" style="width:160px;">
      <select id="ollamaModel"></select>
      <button class="obtn secondary sm" id="refreshOllamaBtn">Refresh Models</button>
      <label style="display:inline-flex;align-items:center;gap:4px;margin:0;color:var(--o-text);cursor:pointer;">
        <input type="checkbox" id="fastTemplateMode" ${OState.fastTemplateMode ? "checked" : ""}> Instant Template
      </label>
      <span style="border-left:1px solid var(--o-border);height:16px;"></span>
      <button class="obtn good sm" id="exportJsonBtn">Export JSON</button>
      <button class="obtn secondary sm" id="loadJsonBtn">Load JSON</button>
      <input type="file" id="jsonImportInput" accept=".json" style="display:none;">
      <button class="obtn danger sm" id="freshDraftBtn">Clear Active Draft</button>
      <span id="checkpointBadge" class="status good" style="margin:0;">Checkpoint Saved</span>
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

    <!-- SUB-TAB 1: OFFER ANALYZER & OUTREACH EMAILS -->
    <div id="outreachSubTab" class="tab-content ${OState.activeSubTab === "outreachSubTab" ? "active" : ""}">
      <div class="o-grid">
        <div>
          <div class="panel">
            <h2><span>1. AI Offer / Call Proposition Analyzer</span><span class="badge badge-lab">Auto-Routes Form, CV &amp; Letter</span></h2>
            <textarea id="offerPropositionInput" rows="3" placeholder="Paste any PhD offer, scholarship call (e.g. ESKAS, Marie Curie, lab announcement), or university page text here...">${esc(cp.offerProposition)}</textarea>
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
            <div id="importStatus" class="status"></div>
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
              <div><label>Professor Last Name (or Admissions Office)</label><input type="text" id="targetName" value="${esc(cp.targetName)}" placeholder="e.g. Alonso"></div>
              <div><label>Recipient Email</label><input type="email" id="targetEmail" value="${esc(cp.targetEmail)}" placeholder="professor@university.edu"></div>
            </div>
            <div class="row">
              <div><label>University</label><input type="text" id="targetUni" value="${esc(cp.targetUni)}" placeholder="e.g. ETH Zurich"></div>
              <div><label>Department / Lab</label><input type="text" id="targetDept" value="${esc(cp.targetDept)}" placeholder="e.g. Computer Science / Systems Group"></div>
            </div>
            <div class="row">
              <div><label>Research Field / Focus Area (No paper citation needed)</label><input type="text" id="targetField" value="${esc(cp.targetField)}" placeholder="e.g. distributed data systems and scalable AI"></div>
              <div><label>Scholarship / Source (Optional)</label><input type="text" id="extraContext" value="${esc(cp.extraContext)}" placeholder="e.g. ESKAS / LinkedIn / Lab Website"></div>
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

    <!-- SUB-TAB 2: MOTIVATION & ADMISSION LETTERS -->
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
          <label>Target University &amp; Program</label><input type="text" id="docUni" value="${esc(cp.docUni)}" placeholder="e.g. ETH Zurich — PhD in Computer Science (ESKAS)">
          <label>Supervisor / Committee Name (Optional)</label><input type="text" id="docSupervisor" value="${esc(cp.docSupervisor)}" placeholder="e.g. Prof. Gustavo Alonso">
          <label>Application Requirements / Specific Prompt</label><textarea id="docRequirements" rows="6">${esc(cp.docRequirements)}</textarea>
          <button class="obtn" id="genLetterBtn">Generate Document with Ollama</button>
          <div id="letterStatus" class="status"></div>
        </div>
        <div class="panel">
          <h2>2. Generated Document</h2>
          <div id="letterOutput" class="output-box" contenteditable="true" style="min-height:460px;">${esc(cp.letterOutput || 'Configure the application details on the left and click "Generate Document with Ollama".')}</div>
          <div style="display:flex;gap:8px;">
            <button class="obtn secondary" id="copyLetterBtn">Copy Text</button>
            <button class="obtn secondary" id="dlLetterBtn">Download .TXT</button>
          </div>
        </div>
      </div>
    </div>

    <!-- SUB-TAB 3: A4 CV BUILDER -->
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
          <label>Target Role / Subtitle</label><input type="text" id="cvCustomRole" value="${esc(cp.cvCustomRole)}" placeholder="e.g. ÉLÈVE INGÉNIEUR BIG DATA | DATA & AI">
          <label>Upload / Replace CV Photo (202×175 top-left box)</label><input type="file" id="cvPhotoInputQuick" accept="image/*">
          <label>Target Offer / Lab Description (For Ollama Summary Tailoring)</label><textarea id="cvTargetDesc" rows="5">${esc(cp.cvTargetDesc)}</textarea>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="obtn" id="tailorCvBtn">Tailor Summary with Ollama</button>
            <button class="obtn secondary" id="resetCvSumBtn">Reset Summary</button>
            <button class="obtn good" onclick="window.print()">Print / Save PDF (A4)</button>
            <button class="obtn secondary" id="exportCvHtmlBtn">Download Standalone HTML</button>
          </div>
          <div id="cvStatus" class="status"></div>
        </div>
        <div class="cv-scroll-container"><div id="cvPrintArea" class="cv-page"></div></div>
      </div>
    </div>

    <!-- SUB-TAB 4: OUTREACH PROFILE & JSON BACKUP -->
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
          <label>Detailed Projects &amp; Internship Context (Used by Ollama)</label><textarea id="profDetailedBg" rows="6">${esc(OState.profile.detailedBg)}</textarea>
          <button class="obtn" id="saveOutreachProfileBtn">Save Profile</button>
          <div id="profileStatus" class="status"></div>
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
  </div>`;

  bindOutreachEvents();
  renderContactsTable();
  renderEmail();
  renderCvPreview();
  await populateOllamaDropdown(false);
}

function syncCheckpointFromDOM() {
  const sel = $("#ollamaModel");
  if (sel && sel.value) OState.selectedOllamaModel = sel.value;
  OState.ollamaUrl = $("#ollamaUrl").value;
  OState.fastTemplateMode = $("#fastTemplateMode").checked;
  OState.gmailClientId = $("#gmailClientId").value.trim();
  OState.autoCreateGmailDrafts = $("#autoCreateGmailDrafts").checked;
  OState.checkpoint = {
    offerProposition: $("#offerPropositionInput").value,
    contactType: $("#contactType").value,
    phdType: $("#phdType").value,
    templateVariant: $("#templateVariant").value,
    targetTerm: $("#targetTerm").value,
    targetName: $("#targetName").value,
    targetEmail: $("#targetEmail").value,
    targetUni: $("#targetUni").value,
    targetDept: $("#targetDept").value,
    targetField: $("#targetField").value,
    extraContext: $("#extraContext").value,
    docType: $("#docType").value,
    docLang: $("#docLang").value,
    docLength: $("#docLength").value,
    docUni: $("#docUni").value,
    docSupervisor: $("#docSupervisor").value,
    docRequirements: $("#docRequirements").value,
    letterOutput: $("#letterOutput").innerText,
    cvLang: $("#cvLang").value,
    cvTrack: $("#cvTrack").value,
    cvCustomRole: $("#cvCustomRole").value,
    cvTargetDesc: $("#cvTargetDesc").value
  };
  persistOutreach();
  const badge = $("#checkpointBadge");
  if (badge) badge.textContent = `Checkpoint ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
}

async function populateOllamaDropdown(showAlert = false) {
  const sel = $("#ollamaModel");
  try {
    const models = await fetchOllamaModels();
    sel.innerHTML = "";
    if (!models.length) {
      sel.innerHTML = '<option value="gemma4:latest">No models found</option>';
      return;
    }
    models.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      sel.appendChild(opt);
    });
    if (OState.selectedOllamaModel && models.includes(OState.selectedOllamaModel)) {
      sel.value = OState.selectedOllamaModel;
    } else {
      const pref = models.find(m => m.includes("gemma4")) || models.find(m => m.includes("qwen")) || models[0];
      sel.value = pref;
      OState.selectedOllamaModel = pref;
      persistOutreach();
    }
    if (showAlert) toast(`Ollama connected: ${sel.value}`);
  } catch {
    sel.innerHTML = `<option value="${esc(OState.selectedOllamaModel || "gemma4:latest")}">${esc(OState.selectedOllamaModel || "gemma4:latest")} (Offline)</option>`;
    if (showAlert) toast("Cannot reach Ollama. Ensure OLLAMA_ORIGINS='*'.");
  }
}

function getEmailDraft(customAlignment = null) {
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

function renderEmail(customAlignment = null) {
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

function renderContactsTable() {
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
      renderEmail();
      renderContactsTable();
      syncCheckpointFromDOM();
    };
    tbody.appendChild(tr);
  });
}

function saveCurrentToTracker(status) {
  const ex = OState.selectedContactIndex >= 0 ? OState.contacts[OState.selectedContactIndex] || {} : {};
  const entry = {
    type: $("#contactType").value, phd_type: $("#phdType").value,
    name: $("#targetName").value.trim(), email: $("#targetEmail").value.trim(),
    university: $("#targetUni").value.trim(), department: $("#targetDept").value.trim(),
    field: $("#targetField").value.trim(), term: $("#targetTerm").value.trim(),
    status, updatedAt: new Date().toISOString(), followupDrafted: ex.followupDrafted || false
  };
  if (OState.selectedContactIndex >= 0 && OState.contacts[OState.selectedContactIndex]) OState.contacts[OState.selectedContactIndex] = entry;
  else { OState.contacts.push(entry); OState.selectedContactIndex = OState.contacts.length - 1; }
  renderContactsTable();
  persistOutreach();
}

function renderCvPreview() {
  const p = OState.profile;
  const isFr = $("#cvLang").value === "fr";
  const track = $("#cvTrack").value;
  const customRole = $("#cvCustomRole").value.trim();
  const summary = OState.customCvSummary || (isFr
    ? "Étudiant ingénieur spécialisé en Big Data avec un profil polyvalent alliant l'ingénierie des données et la science des données. Candidat au doctorat motivé par la conception d'architectures de données distribuées optimisées et le développement de modèles d'intelligence artificielle."
    : "Engineering student specializing in Big Data with a versatile profile combining data engineering and data science. Prospective PhD candidate motivated by designing optimized distributed data architectures and advancing machine learning and AI research.");

  const projects = [
    { cat: "ai", title: isFr ? "Machine Learning & Data Scientist" : "Machine Learning & Data Scientist (Soil Moisture)", date: isFr ? "Jan 2026 <span>-</span> Mai 2026" : "Jan 2026 <span>-</span> May 2026", org: isFr ? "UEMF, Fès, Maroc" : "UEMF, Fez, Morocco", desc: isFr ? "Déploiement d'un pipeline complet de Machine Learning (XGBoost, Random Forest) pour la prédiction temporelle d'indicateurs environnementaux. Prétraitement, ingénierie de variables (lag features) et évaluation de la précision des modèles (R², RMSE, MAE)." : "Deployed an end-to-end Machine Learning pipeline (XGBoost, Random Forest) for temporal prediction of environmental soil-moisture indicators. Performed preprocessing, lag feature engineering, and rigorous evaluation (R², RMSE, MAE)." },
    { cat: "systems", title: isFr ? "Analyste Big Data (Logs NASA HDFS)" : "Big Data Analyst (NASA HDFS Server Logs)", date: isFr ? "Mai 2026 <span>-</span> Juin 2026" : "May 2026 <span>-</span> Jun 2026", org: isFr ? "UEMF, Fès, Maroc" : "UEMF, Fez, Morocco", desc: isFr ? "Déploiement d'une infrastructure de stockage distribué HDFS sous Docker pour héberger les journaux serveurs de la NASA. Exécution de jobs analytiques MapReduce pour extraire les tendances de trafic et isoler les adresses IP suspectes." : "Deployed a containerized HDFS distributed storage infrastructure under Docker to host NASA web server logs. Executed MapReduce analytical jobs to extract traffic patterns and isolate anomalous IP addresses." },
    { cat: "ai", title: isFr ? "Développeur IA & LLM (RAG Assistant)" : "AI & LLM Developer (Big Data RAG Assistant)", date: isFr ? "Sep 2026 (1 mois)" : "Sep 2026 (1 month)", org: isFr ? "Projet Personnel" : "Independent Research Project", desc: isFr ? "Implémentation d'un assistant RAG avec le modèle Qwen2.5-1.5B pour l'analyse de documents Big Data. Découpage sémantique, indexation vectorielle multilingue (sentence-transformers) et interface web sous Gradio avec module OCR intégré (Tesseract)." : "Implemented a local Retrieval-Augmented Generation (RAG) assistant using Qwen2.5-1.5B for technical Big Data documentation. Built semantic chunking, multilingual vector indexing (sentence-transformers), and a Gradio UI with Tesseract OCR." },
    { cat: "systems", title: isFr ? "Architecte Cloud & Data Warehouse" : "Cloud & Data Warehouse Architect (StreamVision)", date: isFr ? "Nov 2025 <span>-</span> Jan 2026" : "Nov 2025 <span>-</span> Jan 2026", org: isFr ? "UEMF, Fès, Maroc" : "UEMF, Fez, Morocco", desc: isFr ? "Automatisation du pipeline de données pour une plateforme VOD. Configuration de buckets sécurisés sur Amazon S3, déploiement d'un Data Warehouse sur Snowflake, orchestration des workflows via Apache Airflow et restitution des KPI sur Power BI." : "Automated a structured data pipeline for a VOD streaming platform. Configured secure Amazon S3 storage, deployed a centralized Snowflake Data Warehouse, orchestrated workflows via Apache Airflow, and built Power BI KPI dashboards." }
  ].sort((a, b) => (track === "all" ? 0 : (b.cat === track ? 1 : 0) - (a.cat === track ? 1 : 0)));

  const photoSrc = OState.images.cvPhoto || "";
  $("#cvPrintArea").innerHTML = `
    <div class="header">
      <div class="photo">${photoSrc ? `<img src="${photoSrc}" alt="${esc(p.fullName)}">` : '<div style="width:202px;height:175px;border:1px dashed #888;display:flex;align-items:center;justify-content:center;font-size:11px;color:#555;text-align:center;">Upload Photo<br>(202×175)</div>'}</div>
      <div class="intro"><h1>${esc(p.fullName)}</h1><h2>${esc(customRole || (isFr ? "ÉLÈVE INGÉNIEUR BIG DATA | DATA & AI" : "BIG DATA ENGINEERING STUDENT | DATA & AI"))}</h2><p>${esc(summary)}</p></div>
    </div>
    <div class="body">
      <aside class="side">
        <div class="side-section"><h3>Contact</h3><div class="social">
          <div><span class="ic">✉</span> ${esc(p.email)}</div>
          <div><span class="ic">☏</span> ${esc(isFr ? (p.phoneLocal || p.phone) : p.phone)}</div>
          <div><span class="ic">⌂</span> ${esc(isFr ? p.city : "Fez / Rabat, Morocco")}</div>
          <div><span class="ic">⌂</span> ${esc(isFr ? p.age : "22 years old")}</div>
          <div><span class="ic">in</span> <strong>LinkedIn /</strong> ${esc(p.fullName)}</div>
          <div><span class="ic">gh</span> <strong>GitHub /</strong> ${esc(p.github.replace(/^https?:\/\/(www\.)?/, ""))}</div>
          <div><span class="ic">⌂</span> <strong>Portfolio /</strong> ${esc(p.portfolio.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</div>
        </div></div>
        <div class="side-section technical"><h3>${isFr ? "Compétences Techniques" : "Technical Skills"}</h3><ul>
          <li><strong>Cloud & Architectures</strong><small>AWS, Azure, Data Lakehouse, Medallion</small></li>
          <li><strong>Data Science & AI</strong><small>Machine Learning, Deep Learning, RAG / LLM</small></li>
          <li><strong>Frameworks & Tools</strong><small>Spark, Airflow, Hadoop, PyTorch, Power BI</small></li>
          <li><strong>Databases & Code</strong><small>Python, SQL, PostgreSQL, Neo4j</small></li>
        </ul></div>
        <div class="side-section soft"><h3>${isFr ? "Compétences Souples" : "Soft Skills"}</h3><ul>
          <li>${isFr ? "Apprentissage rapide" : "Rapid learning"}</li><li>${isFr ? "Autonomie et résilience" : "Autonomy & resilience"}</li><li>${isFr ? "Esprit d'analyse" : "Analytical mindset"}</li><li>${isFr ? "Travail d'équipe" : "Teamwork"}</li><li>${isFr ? "Rigueur et précision" : "Rigor & precision"}</li>
        </ul></div>
        <div class="side-section interests"><h3>${isFr ? "Centres d'intérêt" : "Interests"}</h3><ul><li>${isFr ? "Bénévolat" : "Volunteering"}</li><li>${isFr ? "Musique" : "Music"}</li><li>Gaming & Modding</li></ul></div>
        <div class="side-section"><h3>${isFr ? "Langues" : "Languages"}</h3><ul class="lang">
          <li>${isFr ? "Arabe" : "Arabic"}<small>${isFr ? "Maternelle" : "Native"}</small></li>
          <li>${isFr ? "Français" : "French"}<small>${isFr ? "Courant (Bilingue)" : "Fluent (Bilingual)"}</small></li>
          <li>${isFr ? "Anglais" : "English"}<small>${isFr ? "Courant (Avancé)" : "Fluent (Advanced)"}</small></li>
        </ul></div>
      </aside>
      <main class="main">
        <h3>${isFr ? "Éducation" : "Education"}</h3>
        <div class="timeline edu">
          <div class="entry"><div class="row"><span class="title">${isFr ? "Cycle d'Ingénieur, Spécialité Big Data" : "Engineering Degree (Master's Level), Big Data"}</span><span class="date">2022 <span>-</span> 2027</span></div><div class="org">${isFr ? "École d'Ingénierie Digitale et d'Intelligence Artificielle (EIDIA) - UEMF, Fès" : "School of Digital Engineering and Artificial Intelligence (EIDIA) - UEMF, Fez"}</div></div>
          <div class="entry"><div class="row"><span class="title">${isFr ? "Baccalauréat Sciences Mathématiques B (SMB)" : "Baccalaureate in Mathematical Sciences B (SMB)"}</span><span class="date">2021 <span>-</span> 2022</span></div><div class="org">${isFr ? "Lycée Ibn Al-Haytam, Fès, Maroc" : "Ibn Al-Haytam High School, Fez, Morocco"}</div></div>
        </div>
        <hr class="section-divider">
        <h3>${isFr ? "Expérience Professionnelle" : "Professional Experience"}</h3>
        <div class="timeline exp">
          <div class="entry"><div class="row"><span class="title">${isFr ? "Stagiaire Data Engineering & Analytics" : "Data Engineering & Analytics Intern"}</span><span class="date">${isFr ? "Juil 2026 <span>-</span> Août 2026" : "Jul 2026 <span>-</span> Aug 2026"}</span></div><div class="org">${isFr ? "Smartovate | Angleterre, Royaume-Uni" : "Smartovate | England, United Kingdom"}</div><p>${isFr ? "Conception d'une architecture Medallion sur Azure Data Lake Gen2. Développement de pipelines ETL/ELT avec Azure Data Factory et Azure Synapse (Spark & Serverless SQL) pour transformer les données Oracle SCM. Création d'un tableau de bord Power BI (DirectQuery) pour le suivi des KPI Supply Chain, sécurisé via Azure Key Vault." : "Designed a Medallion architecture on Azure Data Lake Gen2. Built ETL/ELT pipelines with Azure Data Factory and Azure Synapse (Spark & Serverless SQL) to transform Oracle SCM data. Developed a Power BI (DirectQuery) dashboard for Supply Chain KPIs secured via Azure Key Vault."}</p></div>
        </div>
        <hr class="section-divider">
        <h3>${isFr ? "Projets" : "Projects"}</h3>
        <div class="timeline exp">${projects.map(pr => `<div class="entry"><div class="row"><span class="title">${pr.title}</span><span class="date">${pr.date}</span></div><div class="org">${pr.org}</div><p>${pr.desc}</p></div>`).join("")}</div>
      </main>
    </div>`;
}

function bindOutreachEvents() {
  document.querySelectorAll(".outreach-scope .tab-btn").forEach(btn => {
    btn.onclick = () => {
      OState.activeSubTab = btn.dataset.sub;
      document.querySelectorAll(".outreach-scope .tab-content").forEach(el => el.classList.remove("active"));
      document.querySelectorAll(".outreach-scope .tab-btn").forEach(el => el.classList.remove("active"));
      $(`#${OState.activeSubTab}`).classList.add("active");
      btn.classList.add("active");
    };
  });

  $("#refreshOllamaBtn").onclick = () => { OState.ollamaUrl = $("#ollamaUrl").value; populateOllamaDropdown(true); };
  $("#ollamaModel").onchange = syncCheckpointFromDOM;
  $("#fastTemplateMode").onchange = syncCheckpointFromDOM;
  $("#gmailClientId").oninput = syncCheckpointFromDOM;

  // Live email re-render inputs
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
    st.textContent = `Refining with Ollama (${OState.selectedOllamaModel})...`;
    try {
      const p = OState.profile;
      const prompt = `Write ONLY ONE concise academic sentence (25-35 words) for a PhD inquiry email from ${p.fullName}. Do NOT cite any paper title. State that interests in ${p.shortSummary} align with ${$("#targetDept").value || "the group"} at ${$("#targetUni").value || "the university"} in ${$("#targetField").value || "data & AI"}.`;
      const sentence = await callOllama(prompt);
      renderEmail(sentence.replace(/^["']|["']$/g, ""));
      syncCheckpointFromDOM();
      st.textContent = "Tailored via Ollama.";
      st.className = "status good";
    } catch (e) {
      renderEmail();
      st.textContent = `Fallback (${e.message})`;
      st.className = "status warn";
    }
  };

  $("#analyzeOfferBtn").onclick = async () => {
    const txt = $("#offerPropositionInput").value.trim();
    const st = $("#offerAnalysisStatus");
    if (!txt) { st.textContent = "Paste an offer first."; st.className = "status bad"; return; }
    st.textContent = `Analyzing with Ollama (${OState.selectedOllamaModel})...`;
    try {
      const raw = await callOllama(`Analyze this PhD offer and return ONLY JSON with keys: contact_type ("Professor" or "University"), phd_type ("Full Tuition" or "Lab Position" or "Normal PhD"), recommended_template ("prof_general" or "prof_lab" or "prof_scholarship" or "uni_admissions"), cv_track ("systems" or "ai" or "all"), doc_type ("motivation" or "cover" or "proposal"), name, email, university, department, field, term, extra_context, key_requirements_summary.\n\nTEXT:\n"""${txt.slice(0, 8000)}"""`, true);
      const parsed = JSON.parse(raw.replace(/```json|```/g, "").trim());
      if (parsed.name) $("#targetName").value = parsed.name;
      if (parsed.email) $("#targetEmail").value = parsed.email;
      if (parsed.university) $("#targetUni").value = parsed.university;
      if (parsed.department) $("#targetDept").value = parsed.department;
      if (parsed.field) $("#targetField").value = parsed.field;
      if (parsed.term) $("#targetTerm").value = parsed.term;
      if (parsed.recommended_template) $("#templateVariant").value = parsed.recommended_template;
      if (parsed.cv_track) $("#cvTrack").value = parsed.cv_track;
      $("#docUni").value = `${parsed.university || ""} — ${parsed.department || ""}`;
      $("#docRequirements").value = parsed.key_requirements_summary || txt.slice(0, 600);
      $("#cvTargetDesc").value = txt.slice(0, 1200);
      renderEmail();
      renderCvPreview();
      syncCheckpointFromDOM();
      st.textContent = "Auto-configured Email, Letter & A4 CV!";
      st.className = "status good";
    } catch (e) {
      st.textContent = "Analysis error: " + e.message;
      st.className = "status bad";
    }
  };

  $("#clearOfferBoxBtn").onclick = () => { $("#offerPropositionInput").value = ""; syncCheckpointFromDOM(); };

  // Gmail OAuth & 7-Day Audit
  $("#connectGmailBtn").onclick = () => {
    const cid = $("#gmailClientId").value.trim();
    const st = $("#gmailStatus");
    if (!cid || typeof google === "undefined" || !google.accounts) { st.textContent = "Enter Client ID & ensure Google script loaded."; st.className = "status bad"; return; }
    const tc = google.accounts.oauth2.initTokenClient({
      client_id: cid,
      scope: "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose",
      callback: async resp => {
        if (resp.error) { st.textContent = "OAuth Error: " + resp.error; st.className = "status bad"; return; }
        OState.gmailAccessToken = resp.access_token;
        $("#syncAgainBtn").style.display = "inline-block";
        st.textContent = "Connected! Scanning threads...";
        st.className = "status good";
        await runGmailAudit();
      }
    });
    tc.requestAccessToken({ prompt: "" });
  };

  $("#syncAgainBtn").onclick = runGmailAudit;
  $("#pushGmailDraftBtn").onclick = async () => {
    const to = $("#targetEmail").value.trim();
    const st = $("#genStatus");
    if (!to || !OState.gmailAccessToken) { st.textContent = "Connect Gmail and enter recipient email first."; st.className = "status warn"; return; }
    try {
      await createGmailDraft(to, $("#outSubject").value, $("#emailOutput").innerText);
      saveCurrentToTracker("Drafted");
      st.textContent = `Saved to Gmail Drafts for ${to}!`;
      st.className = "status good";
    } catch (e) { st.textContent = e.message; st.className = "status bad"; }
  };

  $("#copyEmailBtn").onclick = async () => { await navigator.clipboard.writeText($("#emailOutput").innerText); toast("Email copied"); };
  $("#findEmailBtn").onclick = () => window.open(`https://www.google.com/search?q=${encodeURIComponent(`${$("#targetName").value} ${$("#targetUni").value} email`)}`, "_blank");
  $("#mailClientBtn").onclick = () => { window.open(`mailto:${$("#targetEmail").value}?subject=${encodeURIComponent($("#outSubject").value)}&body=${encodeURIComponent($("#emailOutput").innerText)}`, "_blank"); saveCurrentToTracker("Sent"); };
  $("#trackDraftBtn").onclick = () => saveCurrentToTracker("Drafted");
  $("#trackSentBtn").onclick = () => saveCurrentToTracker("Sent");
  $("#trackRepliedBtn").onclick = () => saveCurrentToTracker("Replied");

  // Tracker CSV/JSON
  $("#importContactsBtn").onclick = () => {
    const raw = $("#rawContactInput").value.trim();
    if (!raw) return;
    const lines = raw.split(/\r?\n/).filter(Boolean);
    lines.forEach(l => {
      const c = parseCsvLine(l);
      if (c[0]?.toLowerCase() === "type") return;
      OState.contacts.push({ type: c[0] || "Professor", phd_type: c[1] || "Full Tuition", name: c[2] || "", email: c[3] || "", university: c[4] || "", department: c[5] || "", field: c[6] || "", term: c[7] || "Fall 2027", status: "Pending", updatedAt: null, followupDrafted: false });
    });
    persistOutreach();
    renderContactsTable();
  };
  $("#clearContactsBtn").onclick = () => { OState.contacts = []; OState.selectedContactIndex = -1; persistOutreach(); renderContactsTable(); };
  $("#nextPendingBtn").onclick = () => { const idx = OState.contacts.findIndex(c => c.status === "Pending"); if (idx >= 0) $("#contactsTbody").children[idx]?.click(); else toast("No pending contacts"); };

  // Letters Tab
  $("#genLetterBtn").onclick = async () => {
    const st = $("#letterStatus");
    st.textContent = "Generating document with Ollama...";
    try {
      const p = OState.profile;
      const res = await callOllama(`Write a formal ${$("#docType").value} in ${$("#docLang").value} (${$("#docLength").value}) for ${p.fullName} (${p.degree}, ${p.institution}, grad ${p.grad}) applying to ${$("#docUni").value}.\nBackground:\n${p.detailedBg}\nRequirements:\n${$("#docRequirements").value}`);
      $("#letterOutput").textContent = res;
      syncCheckpointFromDOM();
      st.textContent = "Generated!";
      st.className = "status good";
    } catch (e) { st.textContent = e.message; st.className = "status bad"; }
  };
  $("#copyLetterBtn").onclick = async () => { await navigator.clipboard.writeText($("#letterOutput").innerText); toast("Copied"); };

  // CV Tab
  ["#cvLang", "#cvTrack", "#cvCustomRole"].forEach(sel => { $(sel).oninput = () => { renderCvPreview(); syncCheckpointFromDOM(); }; });
  $("#tailorCvBtn").onclick = async () => {
    const st = $("#cvStatus");
    st.textContent = "Tailoring CV intro with Ollama...";
    try {
      OState.customCvSummary = await callOllama(`Write a 3-sentence CV summary (40-52 words) in ${$("#cvLang").value === "fr" ? "French" : "English"} for ${OState.profile.fullName} tailored to:\n${$("#cvTargetDesc").value}`);
      renderCvPreview();
      persistOutreach();
      st.textContent = "CV intro updated!";
      st.className = "status good";
    } catch (e) { st.textContent = e.message; st.className = "status bad"; }
  };
  $("#resetCvSumBtn").onclick = () => { OState.customCvSummary = null; renderCvPreview(); persistOutreach(); };
  $("#cvPhotoInputQuick").onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => { OState.images.cvPhoto = ev.target.result; persistOutreach(); renderCvPreview(); };
    r.readAsDataURL(f);
  };

  // Profile & JSON Export/Import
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
    renderEmail();
    renderCvPreview();
    toast("Outreach profile saved");
  };
  $("#exportJsonBtn").onclick = $("#dlWorkspaceJsonBtn").onclick = () => {
    syncCheckpointFromDOM();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(OState, null, 2)], { type: "application/json" }));
    a.download = `phd_workspace_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  $("#loadJsonBtn").onclick = () => $("#jsonImportInput").click();
  $("#jsonImportInput").onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      Object.assign(OState, JSON.parse(ev.target.result));
      persistOutreach();
      renderOutreachView();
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
    renderOutreachView();
  };
  $("#factoryResetBtn").onclick = () => {
    if (confirm("Reset outreach workspace?")) {
      localStorage.removeItem("phd_suite_v4_state");
      location.reload();
    }
  };
}

async function runGmailAudit() {
  const st = $("#gmailStatus");
  const sevenDaysMs = 7 * 86400000;
  let replied = 0, drafted = 0;
  for (const c of OState.contacts) {
    if (!c.email) continue;
    const fromRes = await gmailApiFetch(`messages?q=${encodeURIComponent(`from:${c.email}`)}&maxResults=1`);
    const toRes = await gmailApiFetch(`messages?q=${encodeURIComponent(`to:${c.email} in:sent`)}&maxResults=1`);
    let lastSent = c.updatedAt ? new Date(c.updatedAt).getTime() : 0, threadId = null;
    if (toRes.messages?.length) {
      const m = await gmailApiFetch(`messages/${toRes.messages[0].id}?format=metadata`);
      lastSent = Number(m.internalDate);
      threadId = m.threadId;
      c.updatedAt = new Date(lastSent).toISOString();
      if (c.status === "Pending") c.status = "Sent";
    }
    if (fromRes.messages?.length) { c.status = "Replied"; replied++; continue; }
    if (c.status === "Sent" && lastSent > 0 && Date.now() - lastSent >= sevenDaysMs && $("#autoCreateGmailDrafts").checked && !c.followupDrafted) {
      await createGmailDraft(c.email, `Re: Prospective PhD Student (${c.term || "Fall 2027"})`, `Dear Professor ${c.name || "Professor"},\n\nFollowing up on my PhD inquiry at ${c.university || "your university"}.\n\nBest regards,\n${OState.profile.fullName}`, threadId);
      c.followupDrafted = true;
      drafted++;
    }
  }
  persistOutreach();
  renderContactsTable();
  st.textContent = `Sync Done: ${replied} replied, ${drafted} 7-day follow-up draft(s) created.`;
}
