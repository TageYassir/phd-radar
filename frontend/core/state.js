export const TABS = [
  ["dash", "Offers"],
  ["detail", "Report"],
  ["outreach", "Outreach & A4 CV"],
  ["profile", "Profile & CVs"],
  ["src", "Sources"],
  ["contacts", "Contacts"]
];

export const DEFAULT_OUTREACH_PROFILE = {
  fullName: "Yassir Tagemouati",
  degree: "Final-Year Big Data Engineering Student (Master's Level)",
  institution: "Euro-Mediterranean University of Fès (UEMF), Morocco",
  grad: "July 2027",
  email: "tagemouatiyassir@gmail.com",
  phone: "+212 675 63 00 26",
  phoneLocal: "06 75 63 00 26",
  city: "Rabat, Maroc",
  age: "22 ans",
  github: "https://github.com/TageYassir",
  linkedin: "https://www.linkedin.com/in/yassir-tagemouati-471a6a2a2",
  portfolio: "https://tageyassir.github.io/",
  shortSummary: "building scalable data architectures (Azure Data Lakehouse, Spark, Airflow, Snowflake) and machine learning / RAG pipelines, including predictive modeling on U.S. environmental time-series data",
  skills: "Python, SQL, Java, Apache Spark, Hadoop, Kafka, Airflow, Azure Data Lake Gen2, Synapse, Snowflake, PostgreSQL, Neo4j, PyTorch, XGBoost, RAG / LLMs, Docker, Git",
  detailedBg: `1. Data Engineering & Analytics Intern at Smartovate (UK, Jul–Aug 2026): Architected a Medallion Lakehouse on Azure Data Lake Gen2, built ETL/ELT pipelines with Azure Data Factory and Azure Synapse (Spark & Serverless SQL) transforming Oracle SCM data, and delivered DirectQuery Power BI KPI dashboards secured via Azure Key Vault.
2. Soil Moisture Predictive Modeling Research Project (UEMF, Jan–May 2026): Built an end-to-end ML pipeline (XGBoost, Random Forest) on environmental time-series datasets with lag feature engineering and evaluation (R2, RMSE, MAE).
3. Distributed NASA Web Log Analytics (UEMF, May–Jun 2026): Deployed containerized HDFS clusters under Docker and wrote MapReduce jobs to extract traffic patterns and isolate anomalous IP activity.
4. End-to-End Big Data RAG Assistant (Sep 2026): Built a Retrieval-Augmented Generation assistant using Qwen2.5-1.5B, multilingual sentence-transformers embeddings, Tesseract OCR, and Gradio.
5. StreamVision Cloud Data Warehouse (Nov 2025–Jan 2026): Automated a VOD analytics pipeline on Amazon S3 and Snowflake orchestrated via Apache Airflow and Power BI.`
};

const DEFAULT_RADAR_STATE = {
  offers: [],
  profile: {
    name: "Yassir Tagemouati",
    headline: "Big Data engineering student, EIDIA, UEMF, Fès (2022–2027)",
    skills: ["AWS S3","Azure Synapse","ADF","ADLS Gen2","Key Vault","Snowflake","Spark","Hadoop/HDFS","MapReduce","Airflow","PostgreSQL","SQL","Power BI","Python","Docker","Git","Medallion architecture"],
    links: { github: "https://github.com/TageYassir", linkedin: "https://www.linkedin.com/in/yassir-tagemouati-471a6a2a2", portfolio: "https://tageyassir.github.io/" },
    languages: "French (advanced), English (advanced), Arabic (native)",
    prefs: "Funded or industrial PhD in data engineering, big data, cloud data architecture. Non-EU candidate based in Morocco.",
    cvs: []
  },
  sources: [],
  contacts: [],
  env: { provider: "ollama", model: "gemma4:26b", gemini_model: "gemini-4-hydrogen", openai_model: "gpt-6.1-sol", threshold: 50 }
};

export const S = JSON.parse(localStorage.getItem("phdradar") || "null") || structuredClone(DEFAULT_RADAR_STATE);
delete S.run;
delete S.apps;
delete S.settings;
S.env = S.env || structuredClone(DEFAULT_RADAR_STATE.env);
S.logs = [];
S.reports = S.reports || {};
S.f = S.f || { q: "", country: "", type: "", cat: "", min: 0, hideExp: true, sort: "chance", dir: -1 };
S.cur = null;
S.stopping = false;
S.tab = document.cookie.replace(/(?:(?:^|.*;\s*)phdradar_tab\s*\=\s*([^;]*).*$)|^.*$/, "$1") || "dash";
if (!TABS.some(t => t[0] === S.tab)) S.tab = "dash";

// Outreach V4 State (merged cleanly into centralized store)
const savedOutreach = JSON.parse(localStorage.getItem("phd_suite_v4_state") || "null") || {};
export const OState = {
  activeSubTab: "outreachSubTab",
  ollamaUrl: "http://localhost:11434",
  selectedOllamaModel: savedOutreach.selectedOllamaModel || "",
  fastTemplateMode: true,
  gmailClientId: savedOutreach.gmailClientId || "",
  gmailAccessToken: null,
  autoCreateGmailDrafts: true,
  profile: { ...DEFAULT_OUTREACH_PROFILE, ...(savedOutreach.profile || {}) },
  images: { cvPhoto: "", ...(savedOutreach.images || {}) },
  contacts: savedOutreach.contacts || [],
  selectedContactIndex: savedOutreach.selectedContactIndex ?? -1,
  customCvSummary: savedOutreach.customCvSummary || null,
  checkpoint: {
    offerProposition: "", contactType: "Professor", phdType: "Full Tuition",
    templateVariant: "prof_general", targetTerm: "Fall 2027", targetName: "",
    targetEmail: "", targetUni: "", targetDept: "", targetField: "", extraContext: "",
    docType: "motivation", docLang: "English", docLength: "Concise (~350 words, 1 page)",
    docUni: "", docSupervisor: "", docRequirements: "", letterOutput: "",
    cvLang: "fr", cvTrack: "all", cvCustomRole: "", cvTargetDesc: "",
    ...(savedOutreach.checkpoint || {})
  }
};

export function save() {
  const { cur, stopping, run, logs, ...rest } = S;
  localStorage.setItem("phdradar", JSON.stringify(rest));
  document.cookie = `phdradar_tab=${S.tab};path=/;max-age=2592000`;
}

export function persistOutreach() {
  const { gmailAccessToken, ...serializable } = OState;
  localStorage.setItem("phd_suite_v4_state", JSON.stringify(serializable));
}

export const log = m => {
  S.logs.unshift(new Date().toLocaleTimeString() + "  " + m);
  S.logs = S.logs.slice(0, 200);
};

export function clearPageState() {
  delete S.run;
  save();
  location.reload();
}
