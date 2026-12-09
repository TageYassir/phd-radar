import { OState } from "./state.js";

export async function api(path, opt, ms = 30000) {
  try {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), ms);
    const r = await fetch("/api" + path, { ...opt, signal: ctrl.signal });
    clearTimeout(timeout);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

export async function fetchOllamaModels() {
  const baseUrl = OState.ollamaUrl.trim().replace(/\/+$/, "");
  const res = await fetch(`${baseUrl}/api/tags`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (data.models || []).map(m => m.name);
}

export async function callOllama(promptText, jsonMode = false) {
  const baseUrl = OState.ollamaUrl.trim().replace(/\/+$/, "");
  const model = OState.selectedOllamaModel || "gemma4:latest";
  const bodyObj = { model, prompt: promptText, stream: false, options: { temperature: 0.25 } };
  if (jsonMode) bodyObj.format = "json";

  const res = await fetch(`${baseUrl}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(bodyObj)
  });
  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Ollama ${res.status} (${model}): ${errBody.slice(0, 120)}`);
  }
  const data = await res.json();
  return (data.response || "").trim();
}

export async function gmailApiFetch(endpoint, options = {}) {
  if (!OState.gmailAccessToken) throw new Error("Gmail not connected");
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${OState.gmailAccessToken}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gmail API ${res.status}: ${errText.slice(0, 160)}`);
  }
  return res.json();
}

export async function createGmailDraft(to, subject, bodyText, threadId = null) {
  const rawMime = [
    `To: ${to}`,
    `Subject: ${subject}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    ``,
    bodyText
  ].join("\r\n");

  const encoded = btoa(unescape(encodeURIComponent(rawMime)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const payload = { message: { raw: encoded } };
  if (threadId) payload.message.threadId = threadId;
  return gmailApiFetch("drafts", { method: "POST", body: JSON.stringify(payload) });
}
