import { OState, persistOutreach } from "./state.js";
import { $ } from "../core/utils.js";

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
  if (!res.ok) throw new Error(`Gmail API ${res.status}`);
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

export async function runGmailAudit(onComplete) {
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
    if (c.status === "Sent" && lastSent > 0 && Date.now() - lastSent >= sevenDaysMs && $("#autoCreateGmailDrafts")?.checked && !c.followupDrafted) {
      await createGmailDraft(
        c.email,
        `Re: Prospective PhD Student (${c.term || "Fall 2027"})`,
        `Dear Professor ${c.name || "Professor"},\n\nFollowing up briefly on my PhD inquiry at ${c.university || "your university"}.\n\nBest regards,\n${OState.profile.fullName}`,
        threadId
      );
      c.followupDrafted = true;
      drafted++;
    }
  }
  persistOutreach();
  if (onComplete) onComplete();
  if (st) st.textContent = `Sync Done: ${replied} replied, ${drafted} 7-day follow-up draft(s) created.`;
}

export function bindGmailEvents(onComplete) {
  $("#connectGmailBtn").onclick = () => {
    const cid = $("#gmailClientId").value.trim();
    const st = $("#gmailStatus");
    if (!cid || typeof google === "undefined" || !google.accounts) {
      st.textContent = "Enter Client ID & ensure Google Identity script is loaded.";
      st.className = "status bad";
      return;
    }
    const tc = google.accounts.oauth2.initTokenClient({
      client_id: cid,
      scope: "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose",
      callback: async resp => {
        if (resp.error) { st.textContent = "OAuth Error: " + resp.error; st.className = "status bad"; return; }
        OState.gmailAccessToken = resp.access_token;
        $("#syncAgainBtn").style.display = "inline-block";
        st.textContent = "Connected! Scanning threads...";
        st.className = "status good";
        await runGmailAudit(onComplete);
      }
    });
    tc.requestAccessToken({ prompt: "" });
  };
  $("#syncAgainBtn").onclick = () => runGmailAudit(onComplete);
}
