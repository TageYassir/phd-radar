import { api } from "../core/api.js";
import { $ } from "../core/utils.js";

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

const saved = JSON.parse(localStorage.getItem("phd_suite_v4_state") || "null") || {};

export const OState = {
  activeSubTab: "outreachSubTab",
  selectedModel: saved.selectedModel || "",
  fastTemplateMode: saved.fastTemplateMode ?? true,
  gmailClientId: saved.gmailClientId || "",
  gmailAccessToken: null,
  autoCreateGmailDrafts: saved.autoCreateGmailDrafts ?? true,
  profile: { ...DEFAULT_OUTREACH_PROFILE, ...(saved.profile || {}) },
  images: { cvPhoto: "", ...(saved.images || {}) },
  contacts: saved.contacts || [],
  selectedContactIndex: saved.selectedContactIndex ?? -1,
  customCvSummary: saved.customCvSummary || null,
  checkpoint: {
    offerProposition: "", contactType: "Professor", phdType: "Full Tuition",
    templateVariant: "prof_general", targetTerm: "Fall 2027", targetName: "",
    targetEmail: "", targetUni: "", targetDept: "", targetField: "", extraContext: "",
    docType: "motivation", docLang: "English", docLength: "Concise (~350 words, 1 page)",
    docUni: "", docSupervisor: "", docRequirements: "", letterOutput: "",
    cvLang: "fr", cvTrack: "all", cvCustomRole: "", cvTargetDesc: "",
    ...(saved.checkpoint || {})
  }
};

let syncTimer = null;

export function persistOutreach() {
  const { gmailAccessToken, ...serializable } = OState;
  localStorage.setItem("phd_suite_v4_state", JSON.stringify(serializable));
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    api("/outreach/workspace", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(serializable)
    });
  }, 600);
}

export async function hydrateOutreachFromBackend() {
  const remote = await api("/outreach/workspace");
  if (remote && typeof remote === "object" && Object.keys(remote).length) {
    if (remote.profile) OState.profile = { ...OState.profile, ...remote.profile };
    if (remote.images) OState.images = { ...OState.images, ...remote.images };
    if (Array.isArray(remote.contacts) && remote.contacts.length && !OState.contacts.length) {
      OState.contacts = remote.contacts;
    }
    if (remote.checkpoint) OState.checkpoint = { ...OState.checkpoint, ...remote.checkpoint };
    if (remote.customCvSummary) OState.customCvSummary = remote.customCvSummary;
  }
}

export function syncCheckpointFromDOM() {
  const sel = $("#backendModelSelect");
  if (sel && sel.value) OState.selectedModel = sel.value;
  OState.fastTemplateMode = $("#fastTemplateMode")?.checked ?? true;
  OState.gmailClientId = ($("#gmailClientId")?.value || "").trim();
  OState.autoCreateGmailDrafts = $("#autoCreateGmailDrafts")?.checked ?? true;
  OState.checkpoint = {
    offerProposition: $("#offerPropositionInput")?.value || "",
    contactType: $("#contactType")?.value || "Professor",
    phdType: $("#phdType")?.value || "Full Tuition",
    templateVariant: $("#templateVariant")?.value || "prof_general",
    targetTerm: $("#targetTerm")?.value || "Fall 2027",
    targetName: $("#targetName")?.value || "",
    targetEmail: $("#targetEmail")?.value || "",
    targetUni: $("#targetUni")?.value || "",
    targetDept: $("#targetDept")?.value || "",
    targetField: $("#targetField")?.value || "",
    extraContext: $("#extraContext")?.value || "",
    docType: $("#docType")?.value || "motivation",
    docLang: $("#docLang")?.value || "English",
    docLength: $("#docLength")?.value || "Concise (~350 words, 1 page)",
    docUni: $("#docUni")?.value || "",
    docSupervisor: $("#docSupervisor")?.value || "",
    docRequirements: $("#docRequirements")?.value || "",
    letterOutput: $("#letterOutput")?.innerText || "",
    cvLang: $("#cvLang")?.value || "fr",
    cvTrack: $("#cvTrack")?.value || "all",
    cvCustomRole: $("#cvCustomRole")?.value || "",
    cvTargetDesc: $("#cvTargetDesc")?.value || ""
  };
  persistOutreach();
  const badge = $("#checkpointBadge");
  if (badge) badge.textContent = `Saved ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
}
