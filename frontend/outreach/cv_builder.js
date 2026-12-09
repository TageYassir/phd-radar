import { OState, persistOutreach, syncCheckpointFromDOM } from "./state.js";
import { api } from "../core/api.js";
import { $, esc, dlFile } from "../core/utils.js";

export function renderCvPreview() {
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

export function bindCvEvents() {
  ["#cvLang", "#cvTrack", "#cvCustomRole"].forEach(sel => {
    $(sel).oninput = () => { renderCvPreview(); syncCheckpointFromDOM(); };
  });

  $("#tailorCvBtn").onclick = async () => {
    const st = $("#cvStatus");
    st.textContent = "Tailoring CV summary via backend AI...";
    const res = await api("/outreach/cv/tailor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: OState.profile,
        language: $("#cvLang").value,
        target_desc: $("#cvTargetDesc").value,
        model: OState.selectedModel || null
      })
    }, 60000);

    if (res && res.summary) {
      OState.customCvSummary = res.summary;
      renderCvPreview();
      persistOutreach();
      st.textContent = "CV intro updated!";
      st.className = "status good";
    } else {
      st.textContent = "Failed to tailor CV summary.";
      st.className = "status bad";
    }
  };

  $("#resetCvSumBtn").onclick = () => {
    OState.customCvSummary = null;
    renderCvPreview();
    persistOutreach();
  };

  $("#cvPhotoInputQuick").onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = ev => { OState.images.cvPhoto = ev.target.result; persistOutreach(); renderCvPreview(); };
    r.readAsDataURL(f);
  };

  $("#exportCvHtmlBtn").onclick = () => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>CV - ${esc(OState.profile.fullName)}</title><link rel="stylesheet" href="http://127.0.0.1:8765/frontend/styles/cv-a4.css"></head><body><div class="cv-page">${$("#cvPrintArea").innerHTML}</div></body></html>`;
    dlFile(`CV_${OState.profile.fullName.replace(/\s+/g, "_")}.html`, html, "text/html");
  };
}
